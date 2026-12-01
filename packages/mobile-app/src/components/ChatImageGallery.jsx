import React, { useEffect, useRef, useState } from 'react'
import {
  Globe,
  Image as ImageIcon,
  ImageOff,
  Loader2,
  Maximize2,
  RefreshCw,
  ShieldAlert,
  Zap,
} from 'lucide-react'
import {
  getImageLabel,
  isExternalHttpImageUrl,
  isPrivateOrLoopbackUrl,
  resolveImageSrc,
} from '../lib/imageUrls.js'
import {
  acquireBlobUrl,
  getCachedE2eeImageUrl,
  invalidateCachedE2eeImageUrl,
  loadE2eeImageUrl,
  loadPersistedE2eeImageUrl,
  needsE2eeMediaLoad,
  releaseBlobUrl,
} from '../lib/e2eeMedia.js'
import { useI18n } from '../lib/i18n.jsx'
import { useImageActions, useImageLiveState } from '../state/ImageContext.jsx'

/**
 * Sleek inline image preview card rendered inside chat messages.
 * Always keeps <img> eagerly mounted (never display:none with loading="lazy") so mobile
 * browsers & Android WebView load images reliably every single time.
 * Supports Zero-Knowledge E2EE image decryption over direct WebRTC P2P (`RPC.FILE_READ` + `aio-bulk`).
 * Subscribes to `ImageLiveStateContext` only at this leaf so transport/cache updates never re-render parent rows.
 */
function ChatImageCard({
  item,
  onOpen,
  compact = false,
}) {
  const { bi } = useI18n()
  const imageActions = useImageActions()
  const liveState = useImageLiveState()
  const [status, setStatus] = useState('loading') // 'loading' | 'loaded' | 'error'
  const [retryNonce, setRetryNonce] = useState(0)
  const [e2eeSrc, setE2eeSrc] = useState('')
  const [previewFailed, setPreviewFailed] = useState(false)
  const [manualLoadAllowed, setManualLoadAllowed] = useState(false)
  const imgRef = useRef(null)
  const rehydrateAttemptedRef = useRef(false)
  const imageActionsRef = useRef(imageActions)
  imageActionsRef.current = imageActions

  useEffect(() => {
    rehydrateAttemptedRef.current = false
    setPreviewFailed(false)
    setManualLoadAllowed(false)
    setRetryNonce(0)
    setE2eeSrc('')
  }, [
    item?.localPreviewUrl,
    item?.url,
    item?.path,
    imageActions?.roomId,
    imageActions?.bridgeId,
    imageActions?.cwd,
    imageActions?.e2eeKeyId,
  ])

  const effectiveItem =
    previewFailed && item && typeof item === 'object'
      ? { ...item, localPreviewUrl: '' }
      : item

  const isOnline = liveState?.connState === 'connected' && Boolean(liveState?.bridgeOnline)
  const p2pState = liveState?.p2pState || 'idle'
  const p2pTransport = liveState?.p2pTransport || ''

  const needsE2ee = needsE2eeMediaLoad(effectiveItem)
  const cachedE2eeSrc = needsE2ee ? getCachedE2eeImageUrl(effectiveItem, imageActions) : ''
  const resolvedE2eeSrc = e2eeSrc || cachedE2eeSrc
  const waitingForTransport = Boolean(
    needsE2ee &&
      !resolvedE2eeSrc &&
      isOnline &&
      (p2pState === 'idle' || p2pState === 'connecting'),
  )
  const transportUnavailable = Boolean(
    needsE2ee &&
      !resolvedE2eeSrc &&
      (!isOnline || p2pState === 'failed'),
  )
  const deferForRelay = Boolean(
    needsE2ee &&
      !resolvedE2eeSrc &&
      !manualLoadAllowed &&
      isOnline &&
      p2pState === 'connected' &&
      liveState?.dataSaver &&
      p2pTransport === 'relay',
  )
  const directSrc = needsE2ee
    ? ''
    : (typeof effectiveItem === 'object' && effectiveItem?.localPreviewUrl) || resolveImageSrc(effectiveItem)
  const isLocalPreview = Boolean(typeof effectiveItem === 'object' && effectiveItem?.localPreviewUrl)
  const isExternalHttp = Boolean(!needsE2ee && !isLocalPreview && isExternalHttpImageUrl(directSrc))
  const isBlockedExternal = Boolean(isExternalHttp && isPrivateOrLoopbackUrl(directSrc))
  const deferExternalHttp = Boolean(isExternalHttp && !isBlockedExternal && !manualLoadAllowed)
  const externalHostname = (() => {
    if (!isExternalHttp || !directSrc) return ''
    try {
      return new URL(directSrc).hostname || ''
    } catch {
      return ''
    }
  })()
  const baseSrc = needsE2ee
    ? resolvedE2eeSrc
    : isBlockedExternal || deferExternalHttp
      ? ''
      : directSrc
  const src = retryNonce > 0 && baseSrc && !baseSrc.startsWith('data:') && !baseSrc.startsWith('blob:')
    ? `${baseSrc}${baseSrc.includes('?') ? '&' : '?'}_r=${retryNonce}`
    : baseSrc

  const label = item?.name || getImageLabel(item?.path || item?.url || item?.raw || '')
  const rawHint = item?.path || item?.raw || ''

  // Retain ref-counted Blob URL while mounted so LRU cache eviction never breaks a visible image
  useEffect(() => {
    if (!src || !src.startsWith('blob:')) return undefined
    acquireBlobUrl(src)
    return () => releaseBlobUrl(src)
  }, [src])

  // Hydrate previously viewed images from persistent IndexedDB first (0 network bytes, works offline & on Relay Saver)
  useEffect(() => {
    if (!needsE2ee || retryNonce > 0) return
    const latestCached = getCachedE2eeImageUrl(effectiveItem, imageActionsRef.current)
    if (latestCached) {
      setE2eeSrc(latestCached)
      return
    }
    let cancelled = false
    loadPersistedE2eeImageUrl(effectiveItem, imageActionsRef.current)
      .then((persistedUrl) => {
        if (!cancelled && persistedUrl) {
          setE2eeSrc(persistedUrl)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [
    needsE2ee,
    retryNonce,
    previewFailed,
    effectiveItem?.path,
    effectiveItem?.url,
    effectiveItem?.raw,
    imageActions?.roomId,
    imageActions?.bridgeId,
    imageActions?.cwd,
    imageActions?.e2eeKeyId,
    liveState?.mediaCacheRev,
  ])

  useEffect(() => {
    if (!needsE2ee) {
      setE2eeSrc('')
      return
    }
    const latestCached = getCachedE2eeImageUrl(effectiveItem, imageActionsRef.current)
    if (latestCached && retryNonce === 0) {
      setE2eeSrc(latestCached)
      return
    }
    if (deferForRelay) {
      return
    }
    if (!isOnline || p2pState !== 'connected') {
      if (waitingForTransport) setStatus('loading')
      return
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    let cancelled = false
    const isForceRetry = retryNonce > 0
    setStatus('loading')
    loadE2eeImageUrl(effectiveItem, imageActionsRef.current, {
      forceRefresh: isForceRetry,
      signal: controller?.signal || null,
    })
      .then((blobUrl) => {
        if (cancelled) return
        if (!blobUrl) {
          setStatus('error')
          return
        }
        setE2eeSrc(blobUrl)
        if (isForceRetry) setRetryNonce(0)
      })
      .catch((err) => {
        if (cancelled || err?.name === 'AbortError') return
        setE2eeSrc('')
        setStatus('error')
      })
    return () => {
      cancelled = true
      try { controller?.abort() } catch {}
    }
  }, [
    needsE2ee,
    deferForRelay,
    waitingForTransport,
    isOnline,
    p2pState,
    previewFailed,
    effectiveItem?.path,
    effectiveItem?.url,
    effectiveItem?.raw,
    imageActions?.roomId,
    imageActions?.bridgeId,
    imageActions?.cwd,
    imageActions?.e2eeKeyId,
    imageActions?.client,
    retryNonce,
  ])

  useEffect(() => {
    if (isBlockedExternal || deferExternalHttp) return
    if (!src) {
      if (!needsE2ee) {
        setStatus('error')
      }
      return
    }
    const el = imgRef.current
    if (el && el.complete && el.naturalWidth > 0) {
      setStatus('loaded')
    } else {
      setStatus('loading')
    }
  }, [src, needsE2ee, isBlockedExternal, deferExternalHttp])

  if (!needsE2ee && !directSrc) return null

  const handleRetryTransport = () => {
    setManualLoadAllowed(true)
    if (isOnline && p2pState === 'failed' && imageActions?.client?.retryP2p) {
      setStatus('loading')
      void imageActions.client.retryP2p(imageActions.bridgeId || '').catch(() => {
        setStatus('error')
      })
      return
    }
    setStatus('loading')
    setRetryNonce((n) => n + 1)
  }

  return (
    <div
      className={`apple-card group relative overflow-hidden rounded-[18px] ${
        compact ? 'w-[220px] max-w-full' : 'w-full max-w-[340px]'
      }`}
    >
      {isBlockedExternal ? (
        <div className="flex w-full flex-col items-center justify-center gap-2 px-4 py-5 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-[#FF3B30]/12 text-[#FF3B30] dark:bg-[#FF453A]/16 dark:text-[#FF8A80]">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="max-w-full truncate text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            {externalHostname || label}
          </div>
          <div className="inline-flex items-center gap-1 rounded-full bg-[#FF3B30]/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#C92A22] dark:bg-[#FF453A]/16 dark:text-[#FF8A80]">
            <span>{bi('已拦截不安全/内网图片地址', 'Blocked unsafe / private image URL')}</span>
          </div>
        </div>
      ) : deferExternalHttp ? (
        <button
          type="button"
          onClick={() => {
            setStatus('loading')
            setManualLoadAllowed(true)
          }}
          className="flex w-full flex-col items-center justify-center gap-2 px-4 py-5 text-center transition hover:bg-black/[0.03] active:scale-[0.99] dark:hover:bg-white/[0.04]"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-black/[0.06] text-[#6E6E73] dark:bg-white/[0.09] dark:text-[#AEAEB2]">
            <Globe className="h-5 w-5" />
          </div>
          <div className="max-w-full truncate text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            {label}
          </div>
          <div className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#007AFF]/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/16 dark:text-[#409CFF]">
            <span className="truncate">
              {externalHostname
                ? bi(`加载外部图片 · ${externalHostname}`, `Load external image · ${externalHostname}`)
                : bi('点击加载外部图片', 'Load external image')}
            </span>
          </div>
        </button>
      ) : deferForRelay ? (
        <button
          type="button"
          onClick={() => {
            setStatus('loading')
            setManualLoadAllowed(true)
          }}
          className="flex w-full flex-col items-center justify-center gap-2 px-4 py-5 text-center transition hover:bg-black/[0.03] active:scale-[0.99] dark:hover:bg-white/[0.04]"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-[#007AFF]/11 text-[#007AFF] dark:bg-[#0A84FF]/16 dark:text-[#409CFF]">
            <ImageIcon className="h-5 w-5" />
          </div>
          <div className="max-w-full truncate text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            {label}
          </div>
          <div className="inline-flex items-center gap-1 rounded-full bg-[#007AFF]/11 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/16 dark:text-[#409CFF]">
            <Zap className="h-2.5 w-2.5" />
            <span>{bi('中继省流 · 点击加载原图', 'Relay Saver · Tap to load')}</span>
          </div>
        </button>
      ) : transportUnavailable ? (
        isOnline && p2pState === 'failed' ? (
          <button
            type="button"
            onClick={handleRetryTransport}
            className="flex w-full flex-col items-center justify-center gap-2 px-4 py-5 text-center transition hover:bg-black/[0.03] active:scale-[0.99] dark:hover:bg-white/[0.04]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-[#FF9500]/12 text-[#FF9500] dark:bg-[#FF9F0A]/16 dark:text-[#FF9F0A]">
              <ImageOff className="h-5 w-5" />
            </div>
            <div className="max-w-full truncate text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              {label}
            </div>
            <div className="inline-flex items-center gap-1 rounded-full bg-[#FF9500]/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#9A5B00] dark:bg-[#FF9F0A]/16 dark:text-[#FFD170]">
              <RefreshCw className="h-2.5 w-2.5" />
              <span>{bi('P2P 已暂停 · 点击重试加载', 'P2P paused · Tap to retry')}</span>
            </div>
          </button>
        ) : (
          <div className="flex w-full flex-col items-center justify-center gap-2 px-4 py-5 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-black/[0.05] text-[#8E8E93] dark:bg-white/[0.08]">
              <ImageOff className="h-5 w-5" />
            </div>
            <div className="max-w-full truncate text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              {label}
            </div>
            <div className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[10.5px] font-medium text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#98989D]">
              <span>
                {liveState?.connState === 'connected' && !liveState?.bridgeOnline
                  ? bi('电脑离线 · 暂无法加载', 'Computer offline · Paused')
                  : bi('连接已断开 · 暂无法加载', 'Disconnected · Paused')}
              </span>
            </div>
          </div>
        )
      ) : status === 'error' ? (
        <div className="flex flex-col items-start gap-2 p-3 text-xs text-[#6E6E73] dark:text-[#98989D]">
          <div className="flex items-center gap-1.5 font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
            <ImageOff className="h-4 w-4 shrink-0 text-[#FF9500] dark:text-[#FF9F0A]" />
            <span className="truncate">{label}</span>
          </div>
          {rawHint && (
            <div className="w-full break-all font-mono text-[10.5px] text-[#8E8E93]">
              {rawHint}
            </div>
          )}
          <button
            type="button"
            onClick={handleRetryTransport}
            className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-2.5 py-1 text-[11px] font-semibold text-[#007AFF] active:scale-95 dark:bg-white/[0.08] dark:text-[#409CFF]"
          >
            <RefreshCw className="h-3 w-3" />
            <span>{bi('重试加载', 'Retry')}</span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => status === 'loaded' && onOpen?.({ src, label, rawPath: rawHint })}
          className="relative block w-full overflow-hidden text-left focus:outline-none"
        >
          <div className="relative flex max-h-[340px] min-h-[150px] w-full items-center justify-center bg-black/[0.04] dark:bg-black/40">
            {status === 'loading' && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#F5F5F7]/90 text-xs text-[#8E8E93] dark:bg-[#17171B]/90">
                <Loader2 className="h-5 w-5 animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
                <span className="max-w-[85%] truncate">{bi(`正在加载 ${label}...`, `Loading ${label}...`)}</span>
              </div>
            )}
            {src && (
              <img
                ref={imgRef}
                src={src}
                alt={label}
                loading="eager"
                decoding="async"
                referrerPolicy="no-referrer"
                onLoad={() => setStatus('loaded')}
                onError={() => {
                  if (!previewFailed && typeof item === 'object' && item?.localPreviewUrl) {
                    setPreviewFailed(true)
                    setStatus('loading')
                    return
                  }
                  if (needsE2ee && typeof src === 'string' && src.startsWith('blob:') && !rehydrateAttemptedRef.current) {
                    rehydrateAttemptedRef.current = true
                    invalidateCachedE2eeImageUrl(effectiveItem, imageActionsRef.current)
                    setE2eeSrc('')
                    setStatus('loading')
                    setRetryNonce((n) => n + 1)
                    return
                  }
                  setStatus('error')
                }}
                className={`max-h-[340px] w-full object-contain transition duration-200 ${
                  status === 'loaded' ? 'opacity-100 group-hover:scale-[1.01]' : 'opacity-0'
                }`}
              />
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-black/[0.06] bg-white/95 px-3 py-1.5 text-[11px] text-[#6E6E73] dark:border-white/[0.07] dark:bg-[#17171B]/95 dark:text-[#98989D]">
            <span className="truncate font-medium">{label}</span>
            <span className="inline-flex shrink-0 items-center gap-1 text-[10.5px] font-medium text-[#007AFF] dark:text-[#409CFF]">
              <Maximize2 className="h-3 w-3" />
              <span>{bi('查看大图', 'View full')}</span>
            </span>
          </div>
        </button>
      )}
    </div>
  )
}

/**
 * Renders a responsive gallery of images attached to or referenced by a chat message.
 */
export const ChatImageGallery = React.memo(function ChatImageGallery({ images = [], compact = false }) {
  const imageActions = useImageActions()
  if (!Array.isArray(images) || images.length === 0) return null

  return (
    <div className={`mt-2.5 flex flex-wrap gap-2 ${compact ? 'justify-end' : ''}`}>
      {images.map((item, idx) => {
        const rawPath = item?.path || item?.raw || ''
        return (
          <ChatImageCard
            key={`${rawPath || item?.id || item?.url || idx}-${idx}`}
            item={item}
            compact={compact || images.length > 1}
            onOpen={(opened) => {
              const resolvedList = images.map((it, i) => {
                const needsE2ee = needsE2eeMediaLoad(it)
                const rawDirect = needsE2ee
                  ? getCachedE2eeImageUrl(it, imageActions)
                  : (typeof it === 'object' && it?.localPreviewUrl) || resolveImageSrc(it)
                const safeSrc =
                  !needsE2ee && isExternalHttpImageUrl(rawDirect) && isPrivateOrLoopbackUrl(rawDirect)
                    ? ''
                    : rawDirect
                const label = it?.name || getImageLabel(it?.path || it?.url || it?.raw || '')
                return {
                  item: it,
                  src: i === idx && opened?.src ? opened.src : safeSrc,
                  label,
                  rawPath: it?.path || it?.raw || '',
                }
              })
              imageActions?.onOpenImage?.({
                images: resolvedList,
                index: idx,
              })
            }}
          />
        )
      })}
    </div>
  )
})
