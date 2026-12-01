import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react'
import {
  computeE2eeKeyId,
  computeGrantCommitment,
  decryptGrantPayload,
  deriveGrantSas,
  encodeE2eeGrantQrUri,
  encodeE2eeQrUri,
  formatE2eeFingerprint,
  generateGrantKeyPair,
  generateGrantNonce,
  generateGrantReqId,
  generateGrantSecret,
  parseE2eeGrantQrInput,
  parseE2eeQrInput,
} from '@allinone/shared/e2ee'
import { renderQrDataUrl } from '@allinone/shared/qr-svg'
import { useI18n } from '../lib/i18n.jsx'
import { copyTextToClipboard } from '../lib/clientHelpers.js'

const QrScannerModal = React.lazy(() =>
  import('./QrScannerModal.jsx').then((m) => ({ default: m.QrScannerModal })),
)

export function E2eeSyncModal({
  open,
  onClose,
  roomId = '',
  username = '',
  bridgeName = '',
  bridgeE2ee = null,
  isBridgeLocked = false,
  activeKey = '',
  activeKeyId = '',
  isDesktopApp = false,
  client = null,
  initialTab = 'auto', // 'auto' | 'show' | 'request' | 'import'
  autoOpenScanner = false,
  onImportKey = null,
  onImportKeyring = null,
  onScanGrantQr = null,
  onRotateDesktopKey = null,
}) {
  const { bi, t } = useI18n()
  const isLocked = Boolean(isBridgeLocked || (bridgeE2ee?.enabled && !activeKey))
  // Strictly mutually exclusive: an unlocked device ONLY shows its own key QR;
  // a locked / keyless device ONLY shows the remote phone-approval request QR.
  const canShowMyKey = Boolean(activeKey && !isLocked)
  const canRequestGrant = Boolean(client && roomId && !canShowMyKey)

  const resolveInitialTab = useCallback(() => {
    if (initialTab === 'import') return 'import'
    if (initialTab === 'show' && canShowMyKey) return 'show'
    if (initialTab === 'request' && canRequestGrant) return 'request'
    if (canShowMyKey) return 'show'
    if (isDesktopApp && canRequestGrant) return 'request'
    return 'import'
  }, [initialTab, canShowMyKey, canRequestGrant, isDesktopApp])

  const [tab, setTab] = useState(resolveInitialTab)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [manualInput, setManualInput] = useState('')
  const [applyToDesktop, setApplyToDesktop] = useState(true)
  const [showPlainKey, setShowPlainKey] = useState(false)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmRotate, setConfirmRotate] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  // Reverse-Auth / Device-to-Device Grant state (Computer C waiting for Phone B)
  const [grantState, setGrantState] = useState(null)
  // { reqId, reqNonce, commit, pubKeyRaw, pubKeyFp, qrDataUrl, expiresAt, phase: 'waiting'|'sas'|'rejected'|'expired', sasCode, approverDeviceName, approverIp, approverPubKey, approverNonce }
  const [grantCountdownSec, setGrantCountdownSec] = useState(0)
  const grantPrivateKeyRef = useRef(null)
  const grantSecretRef = useRef('')
  const offerLockedReqIdRef = useRef('')
  const bufferedOffersRef = useRef(new Map())
  const grantStateRef = useRef(null)
  grantStateRef.current = grantState
  const grantSessionGenRef = useRef(0)
  const applyToDesktopRef = useRef(applyToDesktop)
  applyToDesktopRef.current = applyToDesktop
  const didAutoOpenScannerRef = useRef(false)
  const prevOpenRef = useRef(false)
  const resolveInitialTabRef = useRef(resolveInitialTab)
  resolveInitialTabRef.current = resolveInitialTab

  const cancelActiveGrant = useCallback(() => {
    grantSessionGenRef.current += 1
    const cur = grantStateRef.current
    grantStateRef.current = null
    if (cur?.reqId) {
      try {
        client?.sendGrantCancel?.({ reqId: cur.reqId })
      } catch {}
    }
    grantPrivateKeyRef.current = null
    grantSecretRef.current = ''
    offerLockedReqIdRef.current = ''
    bufferedOffersRef.current.clear()
    setGrantState(null)
    setGrantCountdownSec(0)
  }, [client])

  const processGrantOffer = useCallback(
    async (cur, payload) => {
      if (!cur || !payload?.approverPubKey || payload.reqId !== cur.reqId) return
      if (cur.phase !== 'waiting' || offerLockedReqIdRef.current === cur.reqId) return
      const appNonce = String(payload.approverNonce || '').trim()
      if (!appNonce || !cur.reqNonce) return
      offerLockedReqIdRef.current = cur.reqId
      try {
        client?.sendGrantReveal?.({ reqId: cur.reqId, requesterNonce: cur.reqNonce })
        const sas = await deriveGrantSas({
          requesterPubKey: cur.pubKeyRaw,
          approverPubKey: payload.approverPubKey,
          reqId: cur.reqId,
          roomId,
          requesterNonce: cur.reqNonce,
          approverNonce: appNonce,
        })
        setGrantState((prev) => {
          if (!prev || prev.reqId !== cur.reqId || prev.phase !== 'waiting') return prev
          const next = {
            ...prev,
            phase: 'sas',
            sasCode: sas,
            approverPubKey: payload.approverPubKey,
            approverNonce: appNonce,
            approverDeviceName: payload.approverDeviceName || bi('已授权设备', 'Authorized Device'),
            approverIp: payload.approverIp || '',
          }
          grantStateRef.current = next
          return next
        })
      } catch {
        if (offerLockedReqIdRef.current === cur.reqId) {
          offerLockedReqIdRef.current = ''
        }
      }
    },
    [client, roomId, bi],
  )

  const startGrantSession = useCallback(async () => {
    if (!client || !roomId) return
    cancelActiveGrant()
    const gen = ++grantSessionGenRef.current
    setError('')
    setInfo('')
    try {
      const pair = await generateGrantKeyPair()
      if (grantSessionGenRef.current !== gen) return
      const reqId = generateGrantReqId()
      const reqNonce = generateGrantNonce()
      const commit = await computeGrantCommitment({
        reqId,
        roomId,
        pubKey: pair.publicKeyRaw,
        nonce: reqNonce,
      })
      if (grantSessionGenRef.current !== gen) return
      const grantSecret = generateGrantSecret()
      const uri = encodeE2eeGrantQrUri({
        reqId,
        roomId,
        pubKeyFp: pair.publicKeyFp,
        grantSecret,
      })
      const qrDataUrl = renderQrDataUrl(uri, { pixelSize: 224, darkColor: '#0F172A', lightColor: '#FFFFFF' })
      if (grantSessionGenRef.current !== gen) return

      const expiresAt = Date.now() + 120_000
      const nextGrantState = {
        reqId,
        reqNonce,
        commit,
        pubKeyRaw: pair.publicKeyRaw,
        pubKeyFp: pair.publicKeyFp,
        qrDataUrl,
        expiresAt,
        phase: 'waiting',
        sasCode: '',
        approverDeviceName: '',
        approverIp: '',
        approverPubKey: '',
        approverNonce: '',
      }
      // Populate refs synchronously BEFORE sending so a fast `e2ee.grant.offer` is NEVER dropped
      grantPrivateKeyRef.current = pair.privateKey
      grantSecretRef.current = grantSecret
      offerLockedReqIdRef.current = ''
      grantStateRef.current = nextGrantState

      const sent = client.sendGrantRequest({
        reqId,
        pubKey: pair.publicKeyRaw,
        commit,
        wantedKeyId: bridgeE2ee?.keyId || '',
      })
      if (!sent) {
        grantPrivateKeyRef.current = null
        grantSecretRef.current = ''
        grantStateRef.current = null
        if (grantSessionGenRef.current === gen) {
          setError(bi('尚未连接到中转服务器，请稍候重试', 'Not connected to relay server yet.'))
        }
        return
      }
      setGrantState(nextGrantState)
      setGrantCountdownSec(120)
      const bufferedOffer = bufferedOffersRef.current.get(reqId)
      if (bufferedOffer) {
        bufferedOffersRef.current.delete(reqId)
        void processGrantOffer(nextGrantState, bufferedOffer)
      }
    } catch (err) {
      if (grantSessionGenRef.current === gen) {
        setError(String(err?.message || err))
      }
    }
  }, [client, roomId, bridgeE2ee?.keyId, cancelActiveGrant, processGrantOffer, bi])

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false
      didAutoOpenScannerRef.current = false
      cancelActiveGrant()
      setScannerOpen(false)
      setManualInput('')
      setShowPlainKey(false)
      setCopied(false)
      setConfirmRotate(false)
      setError('')
      setInfo('')
      return
    }
    if (!prevOpenRef.current) {
      prevOpenRef.current = true
      const nextTab = resolveInitialTabRef.current()
      setTab(nextTab)
      if (autoOpenScanner && nextTab === 'import' && !didAutoOpenScannerRef.current) {
        didAutoOpenScannerRef.current = true
        setScannerOpen(true)
      }
    }
  }, [open, autoOpenScanner, cancelActiveGrant])

  // Auto-start Reverse-Auth grant session whenever entering the `request` tab
  useEffect(() => {
    if (!open || tab !== 'request' || !canRequestGrant) {
      if (grantStateRef.current) cancelActiveGrant()
      return
    }
    if (!grantStateRef.current) {
      void startGrantSession()
    }
    return () => {
      cancelActiveGrant()
    }
  }, [open, tab, canRequestGrant, startGrantSession, cancelActiveGrant])

  // Live countdown for pending grant session
  useEffect(() => {
    if (!open || !grantState || (grantState.phase !== 'waiting' && grantState.phase !== 'sas')) return
    const tick = () => {
      const left = Math.max(0, Math.ceil((grantState.expiresAt - Date.now()) / 1000))
      setGrantCountdownSec(left)
      if (left <= 0) {
        setGrantState((prev) => (prev && prev.reqId === grantState.reqId ? { ...prev, phase: 'expired' } : prev))
      }
    }
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [open, grantState])

  // Drain any early buffered `e2ee.grant.offer` once grantState commits into 'waiting'
  useEffect(() => {
    if (!open || tab !== 'request' || !grantState || grantState.phase !== 'waiting') return
    const buffered = bufferedOffersRef.current.get(grantState.reqId)
    if (buffered) {
      bufferedOffersRef.current.delete(grantState.reqId)
      void processGrantOffer(grantState, buffered)
    }
  }, [open, tab, grantState, processGrantOffer])

  // Listen for approver `offer`, `deliver`, `reject` events on this client
  useEffect(() => {
    if (!open || !client || tab !== 'request') return
    const unsub = client.onEvent(async (event, payload) => {
      if (!payload?.reqId) return
      const cur = grantStateRef.current

      if (event === 'e2ee.grant.offer' && payload.approverPubKey) {
        if (!cur || payload.reqId !== cur.reqId) {
          // Buffer early offer in case it arrived during grant setup before state committed
          bufferedOffersRef.current.set(payload.reqId, payload)
          if (bufferedOffersRef.current.size > 8) {
            const oldest = bufferedOffersRef.current.keys().next().value
            if (oldest) bufferedOffersRef.current.delete(oldest)
          }
          return
        }
        await processGrantOffer(cur, payload)
        return
      }

      if (!cur || payload.reqId !== cur.reqId) return

      if (event === 'e2ee.grant.cancel') {
        grantPrivateKeyRef.current = null
        grantSecretRef.current = ''
        offerLockedReqIdRef.current = ''
        setGrantState((prev) =>
          prev && prev.reqId === cur.reqId
            ? {
                ...prev,
                phase: 'expired',
                sasCode: '',
                approverPubKey: '',
                approverNonce: '',
              }
            : prev,
        )
        return
      }

      if (event === 'e2ee.grant.reject') {
        grantPrivateKeyRef.current = null
        grantSecretRef.current = ''
        offerLockedReqIdRef.current = ''
        setGrantState((prev) =>
          prev && prev.reqId === cur.reqId
            ? {
                ...prev,
                phase: 'rejected',
                approverDeviceName: payload.approverDeviceName || bi('已授权设备', 'Authorized Device'),
              }
            : prev,
        )
        return
      }

      if (event === 'e2ee.grant.deliver' && payload.envelope) {
        if (cur.phase !== 'waiting' && cur.phase !== 'sas') return
        const privKey = grantPrivateKeyRef.current
        if (!privKey) return
        const isWaitingQrPath = cur.phase === 'waiting'
        const qrSecret = isWaitingQrPath ? String(grantSecretRef.current || '').trim() : ''
        if (isWaitingQrPath && !qrSecret) {
          setError(bi('缺少扫码防篡改凭证，已拒绝接收授权包', 'Missing QR verification secret; rejected authorization payload.'))
          return
        }
        if (!isWaitingQrPath && (!cur.approverPubKey || !cur.reqNonce || !cur.approverNonce)) {
          setError(bi('缺少已验证的授权方公钥或安全随机数，已拒绝接收授权包', 'Missing verified approver public key or nonces; rejected authorization payload.'))
          return
        }
        setBusy(true)
        setError('')
        try {
          const decrypted = await decryptGrantPayload({
            requesterPrivateKey: privKey,
            requesterPubKeyRaw: cur.pubKeyRaw,
            envelope: payload.envelope,
            roomId,
            expectedReqId: cur.reqId,
            expectedApproverPubKey: isWaitingQrPath ? '' : cur.approverPubKey,
            grantSecret: isWaitingQrPath ? qrSecret : '',
            requesterNonce: isWaitingQrPath ? '' : cur.reqNonce,
            approverNonce: isWaitingQrPath ? '' : cur.approverNonce,
          })
          const rawKeys = Array.isArray(decrypted?.keys) ? decrypted.keys : []
          const verifiedKeys = []
          for (const entry of rawKeys) {
            if (!entry?.key) continue
            try {
              const cid = (await computeE2eeKeyId(entry.key)).toLowerCase()
              const declaredId = String(entry.keyId || '').trim().toLowerCase()
              if (!declaredId || declaredId === cid) {
                verifiedKeys.push({ keyId: cid, key: entry.key })
              }
            } catch {}
          }
          if (verifiedKeys.length === 0) {
            throw new Error(bi('授权包中未包含有效密钥', 'No valid keys in authorization payload'))
          }
          grantPrivateKeyRef.current = null
          grantSecretRef.current = ''
          offerLockedReqIdRef.current = ''
          grantStateRef.current = null
          setGrantState(null)
          const bridgeKid = String(bridgeE2ee?.keyId || '').trim().toLowerCase()
          const decPrefKid = String(decrypted?.preferredKeyId || '').trim().toLowerCase()
          const preferredKeyId =
            (bridgeKid && verifiedKeys.some((k) => k.keyId === bridgeKid) ? bridgeKid : '') ||
            (decPrefKid && verifiedKeys.some((k) => k.keyId === decPrefKid)
              ? decPrefKid
              : verifiedKeys[0].keyId)

          const shouldApplyDesktop = Boolean(isDesktopApp && applyToDesktopRef.current)
          if (onImportKeyring) {
            await onImportKeyring(verifiedKeys, preferredKeyId, {
              applyToDesktopBridge: shouldApplyDesktop,
              approverName: payload.approverDeviceName || '',
            })
          } else if (onImportKey) {
            for (const item of verifiedKeys) {
              await onImportKey(item.key, item.keyId, {
                applyToDesktopBridge: shouldApplyDesktop && item.keyId === preferredKeyId,
              })
            }
          }
          onClose?.()
        } catch (err) {
          setError(String(err?.message || err))
        } finally {
          setBusy(false)
        }
      }
    })
    return () => unsub?.()
  }, [open, client, tab, roomId, bridgeE2ee?.keyId, isDesktopApp, onImportKeyring, onImportKey, onClose, processGrantOffer, bi])

  const isBridgeLockedRef = useRef(isBridgeLocked)
  isBridgeLockedRef.current = isBridgeLocked

  // When a locked device opens the QR scanner, nudge any online unlocked device (e.g. PC) to surface its QR button
  useEffect(() => {
    if (!open || !scannerOpen || canShowMyKey || !client) return
    const wantedKeyId = String(bridgeE2ee?.keyId || '').trim().toLowerCase()
    client.sendQrNudge?.({ wantedKeyId, action: 'scanning' })
    return () => {
      if (!isBridgeLockedRef.current) {
        client.sendQrNudge?.({ wantedKeyId, action: 'done' })
      }
    }
  }, [open, scannerOpen, canShowMyKey, client, bridgeE2ee?.keyId])

  const qrDataUrl = useMemo(() => {
    if (!activeKey) return ''
    try {
      const uri = encodeE2eeQrUri({ key: activeKey, roomId })
      return renderQrDataUrl(uri, { pixelSize: 240, darkColor: '#0F172A', lightColor: '#FFFFFF' })
    } catch {
      return ''
    }
  }, [activeKey, roomId])

  if (!open) return null

  const expectedFp = formatE2eeFingerprint(bridgeE2ee?.keyId || '')
  const activeFp = formatE2eeFingerprint(activeKeyId || bridgeE2ee?.keyId || '')

  const handleCopyKey = async () => {
    if (!activeKey) return
    const ok = await copyTextToClipboard(activeKey)
    if (!ok) return
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const processImportedText = async (rawText) => {
    setError('')
    setInfo('')

    // Dual-purpose QR detection: if user scanned a Reverse-Auth Grant QR (`allinone-e2ee-grant://v1?...`)
    const grantQr = parseE2eeGrantQrInput(rawText)
    if (grantQr) {
      if (!activeKey) {
        setError(
          bi(
            '这是新设备的「请求授权二维码」，请用已解锁的手机（持有密钥的设备）扫描它来完成授权。',
            'This is a new-device authorization request QR. Scan it from a device that already holds your E2EE key.',
          ),
        )
        return
      }
      if (grantQr.roomId && roomId && grantQr.roomId !== roomId) {
        setError(bi('该授权二维码属于其他账号，无法授权', 'This authorization QR belongs to a different account.'))
        return
      }
      if (onScanGrantQr) {
        setBusy(true)
        try {
          const ok = await onScanGrantQr(grantQr)
          if (ok) {
            onClose?.()
          } else {
            setError(bi('未找到对应的待授权请求（可能已过期或对方已关闭页面），请让对方刷新二维码后重试。', 'Pending request not found or expired. Ask the other device to refresh the QR code.'))
          }
        } catch (err) {
          setError(String(err?.message || err))
        } finally {
          setBusy(false)
        }
      }
      return
    }

    const parsed = parseE2eeQrInput(rawText)
    if (!parsed?.key) {
      setError(bi('未识别到有效的端到端密钥，请扫描电脑端二维码或粘贴 43 位恢复密钥', 'Invalid E2EE key or QR code.'))
      return
    }
    if (parsed.roomId && roomId && parsed.roomId !== roomId) {
      setError(bi('该密钥属于其他账号，无法导入当前账号', 'This key belongs to a different account.'))
      return
    }
    setBusy(true)
    try {
      const importedKeyId = (await computeE2eeKeyId(parsed.key)).toLowerCase()
      const expectedKeyId = String(bridgeE2ee?.keyId || '').trim().toLowerCase()
      const shouldUpdateDesktop = Boolean(isDesktopApp && applyToDesktop)
      if (
        !shouldUpdateDesktop &&
        bridgeE2ee?.enabled &&
        expectedKeyId &&
        importedKeyId !== expectedKeyId
      ) {
        await onImportKey?.(parsed.key, importedKeyId, { applyToDesktopBridge: false })
        setError(
          bi(
            `已保存该密钥（指纹 ${formatE2eeFingerprint(importedKeyId)}），但与当前电脑「${bridgeName}」所需指纹（${expectedFp}）不匹配，请扫描这台电脑的二维码。`,
            `Key saved (${formatE2eeFingerprint(importedKeyId)}), but it does not match ${bridgeName} (${expectedFp}). Scan that computer's QR code.`,
          ),
        )
        return
      }
      await onImportKey?.(parsed.key, importedKeyId, { applyToDesktopBridge: shouldUpdateDesktop })
      setManualInput('')
      onClose?.()
    } catch (err) {
      setError(String(err?.message || err))
    } finally {
      setBusy(false)
    }
  }

  const handleManualSubmit = async (e) => {
    e.preventDefault()
    await processImportedText(manualInput)
  }

  const handleRotate = async () => {
    if (!onRotateDesktopKey || busy) return
    setBusy(true)
    setError('')
    setInfo('')
    try {
      await onRotateDesktopKey()
      setConfirmRotate(false)
      setInfo(bi('已重置本机密钥，其他设备需重新扫码。', 'Key rotated. Re-scan on other devices.'))
    } catch (err) {
      setError(String(err?.message || err))
    } finally {
      setBusy(false)
    }
  }

  const tabs = []
  if (canShowMyKey) {
    tabs.push({ id: 'show', icon: QrCode, label: bi('本机密钥', 'My Key') })
  }
  if (canRequestGrant) {
    tabs.push({ id: 'request', icon: Smartphone, label: bi('请求手机授权', 'Approve via Phone') })
  }
  tabs.push({ id: 'import', icon: ScanLine, label: bi('扫码 / 导入', 'Scan / Import') })

  return (
    <>
      <div
        className="animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[6px] sm:items-center sm:p-4"
        onClick={onClose}
      >
        <div
          className="apple-sheet animate-sheet-in pb-safe flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-black/[0.06] px-4 py-3.5 dark:border-white/[0.08]">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-[10px] ${
                  isLocked
                    ? 'bg-[#FF9500]/14 text-[#FF9500] dark:bg-[#FF9F0A]/18 dark:text-[#FF9F0A]'
                    : activeKey
                      ? 'bg-[#34C759]/14 text-[#34C759] dark:bg-[#30D158]/18 dark:text-[#30D158]'
                      : 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/18 dark:text-[#409CFF]'
                }`}
              >
                {isLocked ? <Lock className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
              </div>
              <div>
                <h2 className="text-[15px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {bi('端到端加密', 'End-to-End Encryption')}
                </h2>
                <p className="text-[11px] text-[#8E8E93]">
                  {bridgeName || (username ? `@${username}` : 'AES-256-GCM')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={bi('关闭', 'Close')}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-black/[0.06] text-[#6E6E73] transition hover:bg-black/[0.1] hover:text-[#1D1D1F] dark:bg-white/[0.1] dark:text-[#AEAEB2] dark:hover:bg-white/[0.16] dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Tabs */}
          {tabs.length > 1 && (
            <div className="px-4 pt-3">
              <div
                className={`grid gap-1 rounded-[12px] bg-black/[0.06] p-0.5 dark:bg-white/[0.08] ${
                  tabs.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
                }`}
              >
                {tabs.map((item) => {
                  const Icon = item.icon
                  const active = tab === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTab(item.id)
                        setError('')
                        setInfo('')
                      }}
                      className={`flex items-center justify-center gap-1 rounded-[10px] py-1.5 text-[11.5px] font-semibold transition ${
                        active
                          ? 'bg-white text-[#1D1D1F] shadow-2xs dark:bg-[#2C2C2E] dark:text-white'
                          : 'text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#98989D] dark:hover:text-[#F5F5F7]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Body */}
          <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5">
            {tab === 'show' && canShowMyKey ? (
              <>
                <div className="apple-card flex flex-col items-center rounded-[20px] p-4 text-center">
                  {qrDataUrl && (
                    <div className="rounded-[18px] bg-white p-3 shadow-sm ring-1 ring-black/[0.08]">
                      <img
                        src={qrDataUrl}
                        alt="E2EE Sync QR"
                        className="h-48 w-48 select-none"
                      />
                    </div>
                  )}
                  <p className="mt-3 text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {bi('用手机 All in One 扫此码即可解锁', 'Scan with All in One on your phone to unlock')}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#6E6E73] dark:text-[#98989D]">
                    {bi('手机登录同账号后点击「扫一扫」（请勿使用微信扫码）', 'Sign in on your phone and tap Scan QR (do not use WeChat)')}
                  </p>
                  <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#34C759]/12 px-2.5 py-1 text-[11px] font-semibold text-[#1B7A34] dark:bg-[#30D158]/16 dark:text-[#6EE78F]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>{activeFp}</span>
                  </div>
                </div>

                {/* Reverse-QR scanner shortcut for Phone B -> Computer C */}
                {onScanGrantQr && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setError('')
                      setScannerOpen(true)
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-[18px] border border-[#007AFF]/25 bg-[#007AFF]/[0.07] px-3.5 py-2.5 text-left transition hover:border-[#007AFF]/45 hover:bg-[#007AFF]/[0.11] active:scale-[0.99] disabled:opacity-60 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/[0.12] dark:hover:bg-[#0A84FF]/[0.18]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#007AFF] text-white dark:bg-[#0A84FF]">
                        <ScanLine className="h-4 w-4" />
                      </div>
                      <span className="truncate text-xs font-semibold text-[#0055B3] dark:text-white">
                        {bi('扫一扫授权新设备', 'Scan to Authorize New Device')}
                      </span>
                    </div>
                    <QrCode className="h-4 w-4 shrink-0 text-[#007AFF] dark:text-[#409CFF]" />
                  </button>
                )}

                {/* Recovery key box */}
                <div className="apple-card rounded-[18px] p-3">
                  <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      <KeyRound className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" />
                      <span>{bi('恢复密钥', 'Recovery Key')}</span>
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setShowPlainKey((v) => !v)}
                        className="rounded-lg p-1 text-[#8E8E93] hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:hover:bg-white/[0.08] dark:hover:text-[#F5F5F7]"
                        title={showPlainKey ? bi('隐藏密钥', 'Hide key') : bi('显示密钥', 'Show key')}
                      >
                        {showPlainKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyKey}
                        className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-2.5 py-1 text-[11px] font-medium text-[#1D1D1F] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:text-[#F5F5F7]"
                      >
                        {copied ? <Check className="h-3 w-3 text-[#34C759] dark:text-[#30D158]" /> : <Copy className="h-3 w-3" />}
                        <span>{copied ? t('common.copied') : t('common.copy')}</span>
                      </button>
                    </div>
                  </div>
                  <div className="break-all rounded-[12px] bg-black/[0.035] px-2.5 py-2 font-mono text-[11px] text-[#1D1D1F] select-all dark:bg-white/[0.04] dark:text-[#E5E5EA]">
                    {showPlainKey
                      ? activeKey
                      : `${activeKey.slice(0, 6)}•••••••••••••••••••••••••••••••${activeKey.slice(-6)}`}
                  </div>
                </div>

                {/* Desktop key rotation */}
                {isDesktopApp && onRotateDesktopKey && (
                  <div className="apple-card rounded-[18px] p-3">
                    {!confirmRotate ? (
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {bi('重置本机密钥', 'Rotate Local Key')}
                        </div>
                        <button
                          type="button"
                          onClick={() => setConfirmRotate(true)}
                          className="shrink-0 rounded-full border border-black/[0.09] px-3 py-1.5 text-[11.5px] font-medium text-[#1D1D1F] hover:border-[#FF9500]/50 hover:text-[#FF9500] dark:border-white/[0.12] dark:text-[#F5F5F7] dark:hover:border-[#FF9F0A]/50 dark:hover:text-[#FF9F0A]"
                        >
                          {bi('重置', 'Rotate')}
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2 text-xs">
                        <div className="flex items-start gap-2 text-[#9A5B00] dark:text-[#FFD170]">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF9500] dark:text-[#FF9F0A]" />
                          <span>
                            {bi(
                              '重置后，已同步的手机需重新扫码才能访问本电脑。',
                              'Synced devices will need to scan the new QR code after rotating.',
                            )}
                          </span>
                        </div>
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmRotate(false)}
                            className="rounded-full px-2.5 py-1 text-[11px] text-[#6E6E73] hover:bg-black/[0.05] dark:text-[#98989D] dark:hover:bg-white/[0.08]"
                          >
                            {t('common.cancel')}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleRotate}
                            className="inline-flex items-center gap-1 rounded-full bg-[#FF9500] px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-60 dark:bg-[#FF9F0A] dark:text-[#0A0A0C]"
                          >
                            {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                            <span>{bi('确认重置', 'Confirm')}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : tab === 'request' && canRequestGrant ? (
              <>
                {grantState?.phase === 'sas' ? (
                  <div className="flex flex-col items-center rounded-[20px] border border-[#007AFF]/28 bg-[#007AFF]/[0.07] p-5 text-center dark:border-[#0A84FF]/35 dark:bg-[#0A84FF]/[0.12]">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-[#007AFF] shadow-xs dark:bg-[#17171B] dark:text-[#409CFF]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>{grantState.approverDeviceName}</span>
                    </div>
                    <div className="mt-4 font-mono text-4xl font-bold tracking-[0.22em] text-[#007AFF] dark:text-white">
                      {grantState.sasCode.replace('-', ' · ')}
                    </div>
                    <p className="mt-3 text-xs text-[#6E6E73] dark:text-[#AEAEB2]">
                      {bi('核对手机上的 6 位数字一致后，在手机点击确认', 'Confirm this code matches your phone, then approve')}
                    </p>
                    <div className="mt-2 font-mono text-[11px] text-[#8E8E93]">
                      {grantState.approverIp ? `${grantState.approverIp} · ${grantCountdownSec}s` : `${grantCountdownSec}s`}
                    </div>
                  </div>
                ) : grantState?.phase === 'rejected' || grantState?.phase === 'expired' ? (
                  <div className="apple-card flex flex-col items-center rounded-[20px] p-5 text-center">
                    <AlertTriangle className="h-8 w-8 text-[#FF9500] dark:text-[#FF9F0A]" />
                    <div className="mt-2 text-sm font-semibold text-[#1D1D1F] dark:text-white">
                      {grantState.phase === 'rejected'
                        ? bi(`已被「${grantState.approverDeviceName}」拒绝`, `Declined by ${grantState.approverDeviceName}`)
                        : bi('授权请求已过期', 'Request expired')}
                    </div>
                    <button
                      type="button"
                      onClick={() => void startGrantSession()}
                      className="apple-btn-primary mt-4 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>{bi('重新生成', 'Try Again')}</span>
                    </button>
                  </div>
                ) : (
                  <div className="apple-card flex flex-col items-center rounded-[20px] p-4 text-center">
                    {grantState?.qrDataUrl ? (
                      <div className="rounded-[18px] bg-white p-3 shadow-sm ring-1 ring-black/[0.08]">
                        <img
                          src={grantState.qrDataUrl}
                          alt="E2EE Reverse Auth QR"
                          className="h-44 w-44 select-none"
                        />
                      </div>
                    ) : (
                      <div className="flex h-44 w-44 items-center justify-center rounded-[18px] bg-black/[0.03] dark:bg-white/[0.05]">
                        <Loader2 className="h-6 w-6 animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
                      </div>
                    )}
                    <div className="mt-3 flex items-center gap-2">
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#007AFF]/10 px-2.5 py-1 text-[11px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/18 dark:text-[#409CFF]">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>{bi(`等待授权 (${grantCountdownSec || 120}s)`, `Waiting (${grantCountdownSec || 120}s)`)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void startGrantSession()}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-[#007AFF] hover:bg-[#007AFF]/10 dark:text-[#409CFF] dark:hover:bg-[#0A84FF]/15"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>{bi('刷新', 'Refresh')}</span>
                      </button>
                    </div>
                    <p className="mt-2 text-[11.5px] text-[#6E6E73] dark:text-[#98989D]">
                      {bi('用已授权手机扫码，或直接确认手机弹窗', 'Scan with your phone, or approve the popup on it')}
                    </p>
                  </div>
                )}

                {isDesktopApp && (
                  <label className="apple-card flex cursor-pointer items-center gap-2 rounded-[16px] px-3.5 py-2.5 text-[11.5px] text-[#6E6E73] dark:text-[#AEAEB2]">
                    <input
                      type="checkbox"
                      checked={applyToDesktop}
                      onChange={(e) => setApplyToDesktop(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-[#007AFF]"
                    />
                    <span>{bi('同步至本机桌面桥接', 'Also apply to local bridge')}</span>
                  </label>
                )}
              </>
            ) : (
              <>
                {isLocked && expectedFp && (
                  <div className="flex items-center justify-between gap-2 rounded-[16px] border border-[#FF9500]/30 bg-[#FF9500]/[0.08] px-3.5 py-2.5 text-xs text-[#9A5B00] dark:border-[#FF9F0A]/30 dark:bg-[#FF9F0A]/[0.12] dark:text-[#FFD170]">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-[#FF9500] dark:text-[#FF9F0A]" />
                      <span>{bridgeName || bi('目标电脑', 'Target PC')}</span>
                    </span>
                    <span className="font-mono text-[11px] font-semibold">{expectedFp}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setError('')
                    setScannerOpen(true)
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-[18px] border border-[#007AFF]/25 bg-[#007AFF]/[0.07] px-3.5 py-3 text-left transition hover:border-[#007AFF]/45 hover:bg-[#007AFF]/[0.11] active:scale-[0.99] disabled:opacity-60 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/[0.12] dark:hover:bg-[#0A84FF]/[0.18]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[#007AFF] text-white dark:bg-[#0A84FF]">
                      <ScanLine className="h-4.5 w-4.5" />
                    </div>
                    <span className="truncate text-[13px] font-semibold text-[#0055B3] dark:text-white">
                      {bi('扫一扫二维码', 'Scan QR Code')}
                    </span>
                  </div>
                  <QrCode className="h-4.5 w-4.5 shrink-0 text-[#007AFF] dark:text-[#409CFF]" />
                </button>

                <form onSubmit={handleManualSubmit} className="apple-card space-y-2.5 rounded-[18px] p-3">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    <KeyRound className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" />
                    <span>{bi('恢复密钥', 'Recovery Key')}</span>
                  </label>
                  <input
                    type="text"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder={bi('粘贴恢复密钥', 'Paste recovery key')}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="w-full rounded-[12px] border border-black/[0.08] bg-black/[0.025] px-3 py-2 font-mono text-xs text-[#1D1D1F] outline-none placeholder:font-sans focus:border-[#007AFF] focus:bg-white dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#F5F5F7] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C20]"
                  />

                  {isDesktopApp && (
                    <label className="flex cursor-pointer items-center gap-2 text-[11.5px] text-[#6E6E73] dark:text-[#AEAEB2]">
                      <input
                        type="checkbox"
                        checked={applyToDesktop}
                        onChange={(e) => setApplyToDesktop(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-[#007AFF]"
                      />
                      <span>{bi('同步至本机桌面桥接', 'Also apply to local bridge')}</span>
                    </label>
                  )}

                  <button
                    type="submit"
                    disabled={busy || !manualInput.trim()}
                    className="apple-btn-primary flex w-full items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold transition active:scale-[0.99] disabled:opacity-50"
                  >
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                    <span>{bi('导入并解锁', 'Import & Unlock')}</span>
                  </button>
                </form>
              </>
            )}

            {info && (
              <div className="rounded-[12px] bg-[#34C759]/[0.1] px-3 py-2 text-xs text-[#1B7A34] dark:bg-[#30D158]/[0.14] dark:text-[#6EE78F]">
                {info}
              </div>
            )}

            {error && (
              <div className="rounded-[12px] bg-[#FF3B30]/[0.1] px-3 py-2 text-xs text-[#C92A22] dark:bg-[#FF453A]/[0.14] dark:text-[#FF8A80]">
                {error}
              </div>
            )}
          </div>
        </div>
      </div>

      <Suspense fallback={null}>
        {scannerOpen && (
          <QrScannerModal
            open={scannerOpen}
            onClose={() => setScannerOpen(false)}
            onDetected={(raw) => {
              setScannerOpen(false)
              void processImportedText(raw)
            }}
          />
        )}
      </Suspense>
    </>
  )
}
