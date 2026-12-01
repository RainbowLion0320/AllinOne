import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, Download, Loader2, Share2, ShieldCheck, X } from 'lucide-react'
import { useI18n } from '../lib/i18n.jsx'
import {
  canNativeShareFiles,
  scheduleEphemeralDeliverableRevoke,
  shareDeliverableFile,
  triggerDeliverableDownload,
} from '../lib/e2eeFiles.js'
import { formatBytesCompact } from '../lib/sessionCache.js'
import { BACK_LAYER_PRIORITY, useRegisterBackLayer } from '../hooks/useModalBackLayer.js'

/**
 * Fullscreen sandboxed HTML preview modal for AI-generated interactive HTML reports/dashboards.
 * Loads `./sandbox-preview.html` (which carries its own HTTP `Content-Security-Policy: sandbox allow-scripts ...`
 * without `allow-same-origin`) and delivers the decrypted HTML locally via `postMessage`.
 * This keeps the host app's strict `script-src 'self'` CSP untouched while allowing inline scripts/charts
 * inside an opaque null-origin sandbox with zero access to cookies, localStorage, or E2EE keys.
 */
export function HtmlPreviewModal({ state, onClose }) {
  const { bi } = useI18n()
  const iframeRef = useRef(null)
  const deliveredRef = useRef(false)
  const [busyAction, setBusyAction] = useState('') // '' | 'download' | 'share'
  const [actionError, setActionError] = useState('')
  const open = Boolean(state && typeof state.html === 'string')
  const isDesktopApp = Boolean(typeof window !== 'undefined' && window.allinoneDesktop?.isDesktop)
  const isMacDesktop = isDesktopApp && window.allinoneDesktop?.platform === 'darwin'
  // On Electron Desktop, Web Share API is unsupported; hide share gracefully while keeping local download.
  const showShare = open && !isDesktopApp && Boolean(state.entry) && canNativeShareFiles()
  const canDownload = open && Boolean(state.entry)

  useRegisterBackLayer(open, () => onClose?.(), BACK_LAYER_PRIORITY.HTML_PREVIEW)

  useEffect(() => {
    setActionError('')
    setBusyAction('')
    const entry = state?.entry
    return () => {
      if (entry?.ephemeralUrl) {
        scheduleEphemeralDeliverableRevoke(entry, 10_000)
      }
    }
  }, [open, state?.entry, state?.filename])

  useEffect(() => {
    deliveredRef.current = false
    if (!open) return undefined
    const deliverHtml = () => {
      if (deliveredRef.current) return
      const win = iframeRef.current?.contentWindow
      if (!win) return
      deliveredRef.current = true
      try {
        win.postMessage({ type: 'allinone-sandbox-html', html: state.html }, '*')
      } catch (err) {
        setActionError(String(err?.message || err || bi('预览内容注入失败', 'Failed to render HTML preview')))
      }
    }
    const onMessage = (e) => {
      if (e.source === iframeRef.current?.contentWindow && e.data?.type === 'allinone-sandbox-ready') {
        deliverHtml()
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [open, state?.html, bi])

  if (!open || typeof document === 'undefined') return null

  const filename = state.filename || 'preview.html'
  const sizeText = Number(state.size) > 0 ? formatBytesCompact(state.size) : ''

  const handleIframeLoad = () => {
    if (deliveredRef.current) return
    const win = iframeRef.current?.contentWindow
    if (!win) return
    deliveredRef.current = true
    try {
      win.postMessage({ type: 'allinone-sandbox-html', html: state.html }, '*')
    } catch (err) {
      setActionError(String(err?.message || err || bi('预览内容注入失败', 'Failed to render HTML preview')))
    }
  }

  const handleShare = async () => {
    if (!state.entry || busyAction) return
    setBusyAction('share')
    setActionError('')
    try {
      const shared = await shareDeliverableFile(state.entry)
      if (!shared) {
        setActionError(
          bi(
            '当前环境不支持系统分享，请点击「下载」保存 HTML 文件',
            'System share is unavailable here; tap Download to save the HTML file.',
          ),
        )
      }
    } catch (err) {
      setActionError(String(err?.message || err || bi('分享文件失败', 'Failed to share HTML file')))
    } finally {
      setBusyAction('')
    }
  }

  const handleDownload = async () => {
    if (!state.entry || busyAction) return
    setBusyAction('download')
    setActionError('')
    try {
      const ok = await triggerDeliverableDownload(state.entry)
      if (!ok) {
        setActionError(bi('当前环境暂不支持导出该文件', 'Exporting this file is not supported here'))
      }
    } catch (err) {
      setActionError(String(err?.message || err || bi('下载 HTML 文件失败', 'Failed to download HTML file')))
    } finally {
      setBusyAction('')
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={filename}
      className="animate-fullscreen-in fixed inset-0 z-[95] flex flex-col bg-white dark:bg-[#0A0A0C]"
    >
      {/* Top toolbar with proper notch / status-bar & macOS traffic-light safe area */}
      <div
        className={`${
          isMacDesktop ? 'pt-9' : 'pt-safe'
        } apple-glass-header shrink-0 px-3 pb-2.5`}
      >
        <div className="flex items-center justify-between gap-2 pt-1.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#34C759]/12 px-2 py-0.5 text-[11px] font-semibold text-[#1B7A34] dark:bg-[#30D158]/16 dark:text-[#6EE78F]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span className="hidden xs:inline sm:inline">{bi('安全沙盒', 'Sandbox')}</span>
            </span>
            <div className="min-w-0">
              <div className="truncate text-[13.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                {filename}
              </div>
              {sizeText && (
                <div className="truncate text-[11px] text-[#8E8E93]">
                  {sizeText} · {bi('已隔离密钥与主站权限', 'Isolated from keys & storage')}
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {showShare && (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => void handleShare()}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-black/[0.09] bg-white px-2.5 text-xs font-medium text-[#1D1D1F] transition hover:bg-black/[0.04] active:scale-95 disabled:opacity-55 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-[#F5F5F7] dark:hover:bg-white/[0.1]"
                title={bi('分享或用其他应用打开', 'Share or open with...')}
                aria-label={bi('分享', 'Share')}
              >
                {busyAction === 'share' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
                ) : (
                  <Share2 className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">{bi('分享', 'Share')}</span>
              </button>
            )}
            {canDownload ? (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => void handleDownload()}
                className="apple-btn-primary inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold active:scale-95 disabled:opacity-60"
              >
                {busyAction === 'download' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>{bi('下载', 'Download')}</span>
              </button>
            ) : (
              <span
                title={bi('当前仅支持沙盒内预览', 'Sandbox preview only')}
                className="inline-flex h-8 items-center rounded-full border border-black/[0.08] bg-black/[0.03] px-2.5 text-[11px] font-medium text-[#8E8E93] dark:border-white/[0.1] dark:bg-white/[0.05]"
              >
                {bi('仅预览', 'Preview Only')}
              </span>
            )}
            <button
              type="button"
              onClick={() => onClose?.()}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#6E6E73] transition hover:bg-black/[0.05] hover:text-[#1D1D1F] active:scale-95 dark:text-[#98989D] dark:hover:bg-white/[0.09] dark:hover:text-[#F5F5F7]"
              aria-label={bi('关闭预览', 'Close preview')}
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {actionError && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-[12px] border border-[#FF3B30]/25 bg-[#FF3B30]/[0.08] px-3 py-1.5 text-xs text-[#C92A22] dark:border-[#FF453A]/30 dark:bg-[#FF453A]/[0.14] dark:text-[#FF8A80]">
            <div className="flex min-w-0 items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">{actionError}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionError('')}
              aria-label={bi('关闭错误提示', 'Dismiss error')}
              className="shrink-0 rounded-lg p-0.5 hover:bg-[#FF3B30]/15 dark:hover:bg-[#FF453A]/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Sandboxed HTML viewport with bottom gesture-bar safe area */}
      <div className="min-h-0 flex-1 bg-white pb-[env(safe-area-inset-bottom,0px)]">
        <iframe
          key={`${filename}:${state.size || 0}`}
          ref={iframeRef}
          title={filename}
          src="./sandbox-preview.html"
          onLoad={handleIframeLoad}
          sandbox="allow-scripts allow-forms"
          referrerPolicy="no-referrer"
          className="h-full w-full border-0 bg-white"
        />
      </div>
    </div>,
    document.body,
  )
}
