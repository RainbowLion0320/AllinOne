import React, { useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  Loader2,
  Monitor,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react'
import {
  computeGrantCommitment,
  computeGrantPubKeyFp,
  deriveGrantSas,
  encryptGrantPayload,
  formatE2eeFingerprint,
  generateGrantKeyPair,
  generateGrantNonce,
} from '@allinone/shared/e2ee'
import { useI18n } from '../lib/i18n.jsx'

/**
 * Approval modal shown on an ALREADY-UNLOCKED device (e.g. Phone B) when a newly signed-in
 * device (e.g. Computer C) requests zero-knowledge E2EE keyring sync.
 *
 * Two MITM-proof verification paths:
 *  - `qrVerified = true` (Phone B scanned Computer C's Reverse-Auth QR code):
 *      64-bit `pubKeyFp` was already verified out-of-band via camera -> 1-tap instant approval!
 *  - `qrVerified = false` (Remote real-time push without camera):
 *      2-party ECDH P-256 SAS -> Phone B sends ephemeral `pubB` (`offer`), both screens display
 *      the exact same 6-digit SAS code (`482-917`), user confirms match and approves!
 */
export function E2eeGrantApproveModal({
  open,
  grant = null, // { reqId, roomId, deviceName, clientKind, ip, pubKey, wantedKeyId, qrVerified?, qrPubKeyFp? }
  e2eeKeys = {},
  preferredKeyId = '',
  client = null,
  onDone = null,
  onNotify = null,
  onClose = null,
}) {
  const { bi } = useI18n()
  const [step, setStep] = useState('prompt') // 'prompt' | 'waiting-reveal' | 'sas' | 'sending' | 'done'
  const [sasCode, setSasCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pairRef = useRef(null)
  const approverNonceRef = useRef('')
  const requesterNonceRef = useRef('')
  const closeTimerRef = useRef(null)
  const stepRef = useRef(step)
  stepRef.current = step
  const rejectedOrDoneRef = useRef(false)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const onNotifyRef = useRef(onNotify)
  onNotifyRef.current = onNotify

  const grantReqId = grant?.reqId || ''
  const qrVerified = Boolean(grant?.qrVerified)

  const clearCloseTimer = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }

  useEffect(() => {
    clearCloseTimer()
    rejectedOrDoneRef.current = false
    if (!open || !grantReqId) {
      setStep('prompt')
      setSasCode('')
      setBusy(false)
      setError('')
      pairRef.current = null
      approverNonceRef.current = ''
      requesterNonceRef.current = ''
      return
    }
    setStep('prompt')
    setSasCode('')
    setBusy(false)
    setError('')
    pairRef.current = null
    approverNonceRef.current = ''
    requesterNonceRef.current = ''
    return () => {
      clearCloseTimer()
      // NEVER send e2ee.grant.reject if this grant was already claimed/cancelled externally
      if (
        (stepRef.current === 'sas' || stepRef.current === 'waiting-reveal') &&
        !rejectedOrDoneRef.current &&
        !client?.isGrantCancelled?.(grantReqId)
      ) {
        rejectedOrDoneRef.current = true
        try {
          client?.sendGrantReject?.({ reqId: grantReqId })
        } catch {}
      }
    }
  }, [open, grantReqId, client])

  // Listen for `e2ee.grant.cancel` (multi-approver claimed_by_other / already_claimed) & `e2ee.grant.reveal`
  useEffect(() => {
    if (!open || !client || !grantReqId) return
    let cancelled = false
    const unsub = client.onEvent(async (event, payload) => {
      if (cancelled || !payload || payload.reqId !== grantReqId) return

      if (event === 'e2ee.grant.cancel') {
        clearCloseTimer()
        rejectedOrDoneRef.current = true
        const reason = String(payload.reason || '').trim().toLowerCase()
        if (reason === 'claimed_by_other' || reason === 'already_claimed' || reason === 'delivered') {
          onNotifyRef.current?.(
            bi('该授权请求已被其他设备处理', 'This authorization request was already handled by another device'),
          )
        }
        onCloseRef.current?.()
        return
      }

      if (event !== 'e2ee.grant.reveal') return
      if (stepRef.current !== 'waiting-reveal') return
      const reqNonce = String(payload.requesterNonce || '').trim()
      const pair = pairRef.current
      const appNonce = approverNonceRef.current
      if (!reqNonce || !pair || !appNonce) return
      try {
        const expectedCommit = await computeGrantCommitment({
          reqId: grant.reqId,
          roomId: grant.roomId,
          pubKey: grant.pubKey,
          nonce: reqNonce,
        })
        if (cancelled) return
        if (expectedCommit !== String(grant.commit || '').trim().toLowerCase()) {
          rejectedOrDoneRef.current = true
          try {
            client.sendGrantReject?.({ reqId: grant.reqId })
          } catch {}
          stepRef.current = 'prompt'
          setStep('prompt')
          setError(
            bi(
              '安全校验失败：请求方承诺校验不匹配，可能存在中间人攻击，已拒绝授权！',
              'Security check failed: requester commitment mismatch (possible MITM). Rejected!',
            ),
          )
          return
        }
        const sas = await deriveGrantSas({
          requesterPubKey: grant.pubKey,
          approverPubKey: pair.publicKeyRaw,
          reqId: grant.reqId,
          roomId: grant.roomId,
          requesterNonce: reqNonce,
          approverNonce: appNonce,
        })
        if (cancelled) return
        requesterNonceRef.current = reqNonce
        setSasCode(sas)
        stepRef.current = 'sas'
        setStep('sas')
      } catch (err) {
        if (!cancelled) {
          stepRef.current = 'prompt'
          setStep('prompt')
          setError(String(err?.message || err))
        }
      }
    })
    return () => {
      cancelled = true
      unsub?.()
    }
  }, [open, client, grantReqId, grant?.reqId, grant?.roomId, grant?.pubKey, grant?.commit, bi])

  if (!open || !grant) return null

  const normalizedKeys = {}
  for (const [keyId, key] of Object.entries(e2eeKeys || {})) {
    const cleanKid = String(keyId || '').trim().toLowerCase()
    if (cleanKid && typeof key === 'string' && key.length >= 42) {
      normalizedKeys[cleanKid] = key
    }
  }
  const keyEntries = Object.entries(normalizedKeys).map(([keyId, key]) => ({ keyId, key }))
  const wantedKid = String(grant.wantedKeyId || '').trim().toLowerCase()
  const prefKid = String(preferredKeyId || '').trim().toLowerCase()
  const hasWantedKey = !wantedKid || Boolean(normalizedKeys[wantedKid])
  const isDesktopRequester = grant.clientKind === 'desktop' || /desktop|桌面|mac|win/i.test(grant.deviceName || '')

  const handleReject = () => {
    clearCloseTimer()
    rejectedOrDoneRef.current = true
    try {
      client?.sendGrantReject?.({ reqId: grant.reqId })
    } catch {}
    onClose?.()
  }

  const handleDismiss = () => {
    clearCloseTimer()
    if (
      (stepRef.current === 'sas' || stepRef.current === 'waiting-reveal') &&
      !rejectedOrDoneRef.current &&
      grant?.reqId &&
      !client?.isGrantCancelled?.(grant.reqId)
    ) {
      rejectedOrDoneRef.current = true
      try {
        client?.sendGrantReject?.({ reqId: grant.reqId })
      } catch {}
    }
    onClose?.()
  }

  const handleStartSasVerification = async () => {
    if (busy || !client) return
    if (keyEntries.length === 0) {
      setError(bi('本设备暂无可同步的端到端密钥', 'This device has no E2EE keys to share.'))
      return
    }
    setBusy(true)
    setError('')
    try {
      const commit = String(grant.commit || '').trim().toLowerCase()
      if (!/^[0-9a-f]{64}$/.test(commit)) {
        throw new Error(
          bi(
            '对方版本过旧或缺少安全承诺值，请将新设备更新到最新版 All in One 后重试',
            'Requester is missing a valid cryptographic commitment; please update the new device and try again.',
          ),
        )
      }
      const pair = await generateGrantKeyPair()
      const approverNonce = generateGrantNonce()
      pairRef.current = pair
      approverNonceRef.current = approverNonce
      requesterNonceRef.current = ''
      stepRef.current = 'waiting-reveal'
      setStep('waiting-reveal')
      const sent = client.sendGrantOffer({
        reqId: grant.reqId,
        approverPubKey: pair.publicKeyRaw,
        approverNonce,
      })
      if (!sent) {
        stepRef.current = 'prompt'
        setStep('prompt')
        throw new Error(bi('当前未连接到中转服务器，请稍后重试', 'Not connected to relay server.'))
      }
    } catch (err) {
      setError(String(err?.message || err))
    } finally {
      setBusy(false)
    }
  }

  const handleDeliverKeyring = async () => {
    if (busy || !client) return
    if (keyEntries.length === 0) {
      setError(bi('本设备暂无可同步的端到端密钥', 'This device has no E2EE keys to share.'))
      return
    }
    setBusy(true)
    setError('')
    try {
      // For QR-verified path, double-check the 64-bit out-of-band public-key commitment right before encrypting
      if (qrVerified && grant.qrPubKeyFp) {
        const computedFp = await computeGrantPubKeyFp(grant.pubKey)
        if (computedFp !== String(grant.qrPubKeyFp).toLowerCase()) {
          throw new Error(
            bi(
              '安全校验失败：请求方公钥指纹与扫码内容不符，可能存在中间人篡改，已中止授权！',
              'Security mismatch: requester public key fingerprint does not match scanned QR code. Aborted.',
            ),
          )
        }
      }

      const pair = pairRef.current || (await generateGrantKeyPair())
      pairRef.current = pair
      const resolvedPreferred =
        (wantedKid && normalizedKeys[wantedKid] ? wantedKid : '') ||
        (prefKid && normalizedKeys[prefKid] ? prefKid : '') ||
        keyEntries[0]?.keyId ||
        ''

      if (!qrVerified && (!requesterNonceRef.current || !approverNonceRef.current)) {
        throw new Error(
          bi(
            '安全校验阶段未完成（缺少双端随机数），请拒绝并重新发起授权',
            'Commit-then-reveal verification incomplete (missing nonces); please restart authorization.',
          ),
        )
      }

      const envelope = await encryptGrantPayload({
        approverPrivateKey: pair.privateKey,
        approverPubKeyRaw: pair.publicKeyRaw,
        requesterPubKeyRaw: grant.pubKey,
        reqId: grant.reqId,
        roomId: grant.roomId,
        grantSecret: qrVerified ? String(grant.qrGrantSecret || '') : '',
        requesterNonce: qrVerified ? '' : requesterNonceRef.current,
        approverNonce: qrVerified ? '' : approverNonceRef.current,
        payload: {
          keys: keyEntries,
          preferredKeyId: resolvedPreferred,
          sentAt: Date.now(),
        },
      })
      setStep('sending')
      const sent = client.sendGrantDeliver({ reqId: grant.reqId, envelope })
      if (!sent) {
        throw new Error(bi('发送授权密文失败，请检查网络连接', 'Failed to deliver encrypted keyring.'))
      }
      rejectedOrDoneRef.current = true
      setStep('done')
      onDone?.(grant)
      clearCloseTimer()
      closeTimerRef.current = setTimeout(() => {
        closeTimerRef.current = null
        onClose?.()
      }, 900)
    } catch (err) {
      setStep(qrVerified ? 'prompt' : 'sas')
      setError(String(err?.message || err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-[60] flex items-end justify-center bg-black/55 backdrop-blur-[6px] sm:items-center sm:p-4"
      onClick={handleDismiss}
    >
      <div
        className="apple-sheet animate-sheet-in pb-safe w-full max-w-sm rounded-t-[28px] p-5 sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] ${
                step === 'done'
                  ? 'bg-[#34C759]/14 text-[#34C759] dark:bg-[#30D158]/18 dark:text-[#30D158]'
                  : qrVerified
                    ? 'bg-[#34C759]/14 text-[#34C759] dark:bg-[#30D158]/18 dark:text-[#30D158]'
                    : 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/18 dark:text-[#409CFF]'
              }`}
            >
              {step === 'done' ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : isDesktopRequester ? (
                <Monitor className="h-5 w-5" />
              ) : (
                <Smartphone className="h-5 w-5" />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-[15.5px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
                {step === 'done'
                  ? bi('已授权同步', 'Authorized')
                  : bi('授权新设备', 'Authorize New Device')}
              </h3>
              {qrVerified && step !== 'done' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/12 px-2 py-0.5 text-[10.5px] font-semibold text-[#1B7A34] dark:bg-[#30D158]/16 dark:text-[#6EE78F]">
                  <ShieldCheck className="h-3 w-3" />
                  <span>{bi('扫码已验证', 'QR Verified')}</span>
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={bi('关闭', 'Close')}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-black/[0.06] text-[#6E6E73] transition hover:bg-black/[0.1] hover:text-[#1D1D1F] dark:bg-white/[0.1] dark:text-[#AEAEB2] dark:hover:bg-white/[0.16] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Requester summary card */}
        <div className="mt-4 space-y-1.5 rounded-[16px] border border-black/[0.06] bg-black/[0.025] px-3.5 py-3 text-xs dark:border-white/[0.08] dark:bg-white/[0.035]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#8E8E93]">{bi('设备', 'Device')}</span>
            <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              {grant.deviceName || bi('未知设备', 'Unknown Device')}
            </span>
          </div>
          {grant.ip && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#8E8E93]">{bi('来源 IP', 'IP')}</span>
              <span className="font-mono text-[11.5px] text-[#6E6E73] dark:text-[#AEAEB2]">{grant.ip}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#8E8E93]">{bi('同步密钥', 'Keys')}</span>
            <span className="font-medium text-[#1D1D1F] dark:text-[#E5E5EA]">
              {bi(`${keyEntries.length} 把`, `${keyEntries.length}`)}
            </span>
          </div>
          {grant.wantedKeyId && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#8E8E93]">{bi('目标指纹', 'Fingerprint')}</span>
              <span className={`font-mono text-[11px] font-semibold ${hasWantedKey ? 'text-[#34C759] dark:text-[#30D158]' : 'text-[#FF9500] dark:text-[#FF9F0A]'}`}>
                {formatE2eeFingerprint(grant.wantedKeyId)}
              </span>
            </div>
          )}
        </div>

        {!hasWantedKey && (
          <div className="mt-3 flex items-start gap-2 rounded-[12px] bg-[#FF9500]/[0.09] px-3 py-2 text-[11.5px] text-[#9A5B00] dark:bg-[#FF9F0A]/[0.14] dark:text-[#FFD170]">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF9500] dark:text-[#FF9F0A]" />
            <span>
              {bi(
                '本设备暂未存有该目标指纹，仅同步已有密钥。',
                'This device lacks that fingerprint; only existing keys will be synced.',
              )}
            </span>
          </div>
        )}

        {step === 'waiting-reveal' && (
          <div className="mt-3.5 flex items-center justify-center gap-2 rounded-[16px] border border-[#007AFF]/25 bg-[#007AFF]/[0.07] px-4 py-3.5 text-xs font-medium text-[#0055B3] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/[0.12] dark:text-[#70B8FF]">
            <Loader2 className="h-4 w-4 animate-spin shrink-0" />
            <span>{bi('正在校验新设备安全承诺并生成安全码...', 'Verifying device commitment & generating code...')}</span>
          </div>
        )}

        {step === 'sas' && sasCode && (
          <div className="mt-3.5 rounded-[18px] border border-[#007AFF]/28 bg-[#007AFF]/[0.07] px-4 py-3.5 text-center dark:border-[#0A84FF]/35 dark:bg-[#0A84FF]/[0.12]">
            <div className="text-[11.5px] font-medium text-[#6E6E73] dark:text-[#AEAEB2]">
              {bi('核对新设备上的 6 位安全码', 'Match 6-digit code on new device')}
            </div>
            <div className="mt-1.5 font-mono text-3xl font-bold tracking-[0.22em] text-[#007AFF] dark:text-white">
              {sasCode.replace('-', ' · ')}
            </div>
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-[12px] bg-[#FF3B30]/[0.1] px-3 py-2 text-xs text-[#C92A22] dark:bg-[#FF453A]/[0.14] dark:text-[#FF8A80]">
            {error}
          </div>
        )}

        {/* Actions */}
        {step === 'done' ? (
          <div className="mt-4 rounded-full bg-[#34C759]/12 py-2.5 text-center text-xs font-semibold text-[#1B7A34] dark:bg-[#30D158]/16 dark:text-[#6EE78F]">
            {bi('已授权同步', 'Authorized')}
          </div>
        ) : qrVerified ? (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleReject}
              className="rounded-full border border-black/[0.1] py-2.5 text-xs font-semibold text-[#6E6E73] hover:bg-black/[0.04] disabled:opacity-50 dark:border-white/[0.12] dark:text-[#AEAEB2] dark:hover:bg-white/[0.06]"
            >
              {bi('拒绝', 'Decline')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleDeliverKeyring}
              className="apple-btn-primary flex items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
              <span>{bi('确认授权', 'Approve')}</span>
            </button>
          </div>
        ) : step === 'prompt' ? (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleReject}
              className="rounded-full border border-black/[0.1] py-2.5 text-xs font-semibold text-[#6E6E73] hover:bg-black/[0.04] disabled:opacity-50 dark:border-white/[0.12] dark:text-[#AEAEB2] dark:hover:bg-white/[0.06]"
            >
              {bi('拒绝', 'Decline')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleStartSasVerification}
              className="apple-btn-primary flex items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
              <span>{bi('验证授权', 'Verify')}</span>
            </button>
          </div>
        ) : step === 'waiting-reveal' ? (
          <div className="mt-4">
            <button
              type="button"
              onClick={handleReject}
              className="w-full rounded-full border border-black/[0.1] py-2.5 text-xs font-semibold text-[#6E6E73] hover:bg-black/[0.04] dark:border-white/[0.12] dark:text-[#AEAEB2] dark:hover:bg-white/[0.06]"
            >
              {bi('取消授权', 'Cancel')}
            </button>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleReject}
              className="rounded-full border border-[#FF3B30]/35 py-2.5 text-xs font-semibold text-[#FF3B30] hover:bg-[#FF3B30]/[0.06] disabled:opacity-50 dark:border-[#FF453A]/35 dark:text-[#FF453A] dark:hover:bg-[#FF453A]/[0.12]"
            >
              {bi('不符 · 拒绝', 'Mismatch')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleDeliverKeyring}
              className="flex items-center justify-center gap-1.5 rounded-full bg-[#34C759] py-2.5 text-xs font-semibold text-white transition hover:bg-[#2DB84E] active:scale-[0.98] disabled:opacity-60 dark:bg-[#30D158] dark:text-[#0A0A0C]"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              <span>{bi('确认一致', 'Confirm Match')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
