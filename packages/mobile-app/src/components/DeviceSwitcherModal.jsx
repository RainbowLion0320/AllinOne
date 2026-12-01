import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  Copy,
  KeyRound,
  Laptop,
  Loader2,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  Terminal,
  Trash2,
  User,
  X,
} from 'lucide-react'
import {
  formatPlatformLabel,
  getDeviceDisplayName,
} from '../lib/deviceStore.js'
import { probeDeviceStatus } from '../lib/wsClient.js'
import { useI18n } from '../lib/i18n.jsx'
import { translate } from '../lib/i18n.js'
import { copyTextToClipboard, formatSafeSetupCmd } from '../lib/clientHelpers.js'
import deviceBridgeArt from '../assets/art/device-bridge.webp'

function PlatformIcon({ platform = '', className = 'h-4.5 w-4.5' }) {
  const p = String(platform || '').trim().toLowerCase()
  if (p === 'darwin' || p.includes('mac')) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
        <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.09-.52 2.72-1.3z" />
      </svg>
    )
  }
  if (p === 'win32' || p.includes('win')) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
        <rect x="3" y="3" width="8.2" height="8.2" rx="1.2" />
        <rect x="12.8" y="3" width="8.2" height="8.2" rx="1.2" />
        <rect x="3" y="12.8" width="8.2" height="8.2" rx="1.2" />
        <rect x="12.8" y="12.8" width="8.2" height="8.2" rx="1.2" />
      </svg>
    )
  }
  if (p === 'linux' || p.includes('linux')) {
    return <Terminal aria-hidden="true" className={className} />
  }
  return <Monitor aria-hidden="true" className={className} />
}

function StatusPill({ status, onlineCount = 0 }) {
  const { bi, t } = useI18n()
  if (status === 'probing' || status === 'connecting') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#FF9500]/12 px-2 py-0.5 text-[10.5px] font-medium text-[#9A5B00] dark:bg-[#FF9F0A]/18 dark:text-[#FFD170]">
        <Loader2 className="h-2.5 w-2.5 animate-spin" />
        <span>{status === 'connecting' ? t('common.connecting') : bi('检测中', 'Checking')}</span>
      </span>
    )
  }
  if (status === 'online') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/12 px-2 py-0.5 text-[10.5px] font-medium text-[#1B7A34] dark:bg-[#30D158]/16 dark:text-[#6EE78F]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#34C759] dark:bg-[#30D158]" />
        <span>{onlineCount > 1 ? bi(`${onlineCount} 在线`, `${onlineCount} online`) : t('common.online')}</span>
      </span>
    )
  }
  if (status === 'expired') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#FF3B30]/12 px-2 py-0.5 text-[10.5px] font-medium text-[#C92A22] dark:bg-[#FF453A]/16 dark:text-[#FF8A80]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#FF3B30] dark:bg-[#FF453A]" />
        <span>{t('common.expired')}</span>
      </span>
    )
  }
  if (status === 'unreachable') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-2 py-0.5 text-[10.5px] font-medium text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#98989D]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#8E8E93]" />
        <span>{t('common.error')}</span>
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-2 py-0.5 text-[10.5px] font-medium text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#98989D]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#8E8E93]" />
      <span>{t('common.offline')}</span>
    </span>
  )
}

function formatRelativeSeen(ts, lang) {
  if (!ts) return ''
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (diffSec < 60) return translate(lang, 'time.justNow')
  if (diffSec < 3600) return translate(lang, 'time.minsAgo', { n: Math.floor(diffSec / 60) })
  if (diffSec < 86400) return translate(lang, 'time.hoursAgo', { n: Math.floor(diffSec / 3600) })
  return translate(lang, 'time.daysAgo', { n: Math.floor(diffSec / 86400) })
}

export function DeviceSwitcherModal({
  open,
  onClose,
  devices = [],
  activeDeviceId = null,
  activeBridgeId = '',
  activeConnState = 'disconnected',
  accountDevices = [],
  onSelectDevice,
  onAddDevice,
  onRemoveDevice,
  onSyncDeviceMeta,
  onRenameAccountDevice,
  onRemoveAccountDevice,
  onRefreshAccountDevices,
}) {
  const { lang, bi, t } = useI18n()
  const [probes, setProbes] = useState({})
  const [probingAll, setProbingAll] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editDraft, setEditDraft] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [copiedCmd, setCopiedCmd] = useState('')
  const [showCliBind, setShowCliBind] = useState(false)
  const copiedCmdTimerRef = useRef(null)

  const devicesRef = useRef(devices)
  devicesRef.current = devices

  const activeEntry = devices.find((d) => d.id === activeDeviceId) || null
  const otherEntries = devices.filter((d) => d.id !== activeDeviceId)

  const runProbeAll = useCallback(async (list) => {
    const targets = (list || []).filter((d) => d.id !== activeDeviceId)
    setProbingAll(true)
    await onRefreshAccountDevices?.().catch(() => {})
    if (targets.length === 0) {
      setProbingAll(false)
      return
    }
    setProbes((prev) => {
      const next = { ...prev }
      for (const d of targets) {
        next[d.id] = { ...(next[d.id] || {}), status: 'probing' }
      }
      return next
    })
    try {
      await Promise.all(
        targets.map(async (d) => {
          const result = await probeDeviceStatus(d, 5000)
          setProbes((prev) => ({ ...prev, [d.id]: result }))
          const firstOnline = result.bridges.find((b) => b.online) || result.bridges[0] || null
          if (firstOnline || result.label || result.username || result.email || result.role || result.tier) {
            onSyncDeviceMeta?.(d.id, {
              ...(result.label ? { label: result.label } : {}),
              ...(result.username ? { username: result.username } : {}),
              ...(result.email !== undefined ? { email: result.email } : {}),
              ...(result.role ? { role: result.role } : {}),
              ...(result.tier ? { tier: result.tier } : {}),
              ...(firstOnline?.hostname ? { lastHostname: firstOnline.hostname } : {}),
              ...(firstOnline?.platform ? { lastPlatform: firstOnline.platform } : {}),
            })
          }
        }),
      )
    } finally {
      setProbingAll(false)
    }
  }, [activeDeviceId, onRefreshAccountDevices, onSyncDeviceMeta])

  useEffect(() => {
    return () => {
      if (copiedCmdTimerRef.current) clearTimeout(copiedCmdTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!open) {
      setEditingId(null)
      setConfirmDeleteId(null)
      setShowCliBind(false)
      return
    }
    void runProbeAll(devicesRef.current)
  }, [open, devices.length, runProbeAll])

  if (!open) return null

  const copyBindCmd = async (kind, cmd) => {
    await copyTextToClipboard(cmd)
    setCopiedCmd(kind)
    if (copiedCmdTimerRef.current) clearTimeout(copiedCmdTimerRef.current)
    copiedCmdTimerRef.current = setTimeout(() => {
      copiedCmdTimerRef.current = null
      setCopiedCmd((cur) => (cur === kind ? '' : cur))
    }, 1800)
  }

  const startRename = (id, currentName) => {
    setConfirmDeleteId(null)
    setEditingId(id)
    setEditDraft(currentName || '')
  }

  const commitRename = async (id) => {
    const clean = editDraft.trim()
    setEditingId(null)
    setEditDraft('')
    if (!clean) return
    await onRenameAccountDevice?.(id, clean)
  }

  const onlineAcctCount = accountDevices.filter((pc) => pc.online).length
  const acctServerBase = String(activeEntry?.baseUrl || '').replace(/\/+$/, '')
  const activeUsername = activeEntry
    ? `@${activeEntry.username || activeEntry.label?.replace(/^@/, '') || activeEntry.roomId}`
    : ''
  const unixBindCmd = formatSafeSetupCmd(acctServerBase, 'unix')
  const winBindCmd = formatSafeSetupCmd(acctServerBase, 'win')
  const bindCmdRows = unixBindCmd && winBindCmd
    ? [
        { key: 'unix', label: 'Mac/Linux', cmd: unixBindCmd },
        { key: 'win', label: 'Windows', cmd: winBindCmd },
      ]
    : []

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[6px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="apple-sheet animate-sheet-in pb-safe flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/[0.06] px-5 pt-4 pb-3.5 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#007AFF]/11 text-[#007AFF] dark:bg-[#0A84FF]/18 dark:text-[#409CFF]">
              <Laptop className="h-4 w-4" />
            </div>
            <h2 className="text-[15.5px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
              {bi('我的电脑', 'My Computers')}
              <span className="ml-1.5 text-xs font-medium text-[#8E8E93]">
                ({accountDevices.length})
              </span>
            </h2>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => runProbeAll(devices)}
              aria-label={bi('刷新设备在线状态', 'Refresh online status')}
              title={bi('刷新在线状态', 'Refresh status')}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#6E6E73] transition hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:text-[#98989D] dark:hover:bg-white/[0.09] dark:hover:text-[#F5F5F7]"
            >
              <RefreshCw className={`h-4 w-4 ${probingAll ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={bi('关闭电脑列表', 'Close computers list')}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-black/[0.06] text-[#6E6E73] transition hover:bg-black/[0.1] hover:text-[#1D1D1F] dark:bg-white/[0.1] dark:text-[#AEAEB2] dark:hover:bg-white/[0.16] dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3.5">
          {/* Active Account Computers */}
          {activeEntry && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-1 text-[11px] font-medium text-[#8E8E93]">
                <span className="truncate">{activeUsername}</span>
                {accountDevices.length > 0 && (
                  <span className="shrink-0">
                    {bi(`${onlineAcctCount}/${accountDevices.length} 在线`, `${onlineAcctCount}/${accountDevices.length} online`)}
                  </span>
                )}
              </div>

              {activeConnState === 'unauthorized' && (
                <div className="flex items-center justify-between gap-2 rounded-[16px] border border-[#FF3B30]/25 bg-[#FF3B30]/[0.08] px-3 py-2 text-[11.5px] text-[#C92A22] dark:border-[#FF453A]/30 dark:bg-[#FF453A]/[0.14] dark:text-[#FF8A80]">
                  <span>{bi('当前账号登录已失效，请重新登录', 'Session expired. Please sign in again.')}</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onAddDevice?.(activeEntry.baseUrl)
                    }}
                    className="shrink-0 rounded-full bg-[#FF3B30] px-3 py-1 text-[11px] font-semibold text-white dark:bg-[#FF453A]"
                  >
                    {bi('重新登录', 'Sign In')}
                  </button>
                </div>
              )}

              {accountDevices.length === 0 ? (
                <div className="apple-card overflow-hidden rounded-[20px] p-4 text-center">
                  <div className="apple-hero-frame mx-auto mb-3 h-28 w-full max-w-[240px] rounded-[16px]">
                    <img
                      src={deviceBridgeArt}
                      alt=""
                      className="h-full w-full object-cover object-center"
                    />
                  </div>
                  <div className="text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {bi('尚未绑定电脑', 'No Computers Linked')}
                  </div>
                  <p className="mt-1 text-[11.5px] text-[#6E6E73] dark:text-[#98989D]">
                    {lang === 'en' ? (
                      <>
                        Run the command below on your computer and sign in as <strong className="text-[#1D1D1F] dark:text-white">{activeUsername}</strong>
                      </>
                    ) : (
                      <>
                        在电脑终端运行下方命令并登录 <strong className="text-[#1D1D1F] dark:text-white">{activeUsername}</strong>
                      </>
                    )}
                  </p>
                  <div className="mt-3 space-y-1.5 text-left">
                    {bindCmdRows.map((row) => (
                      <div key={row.key} className="flex items-center gap-1.5 rounded-[12px] bg-[#141417] px-2.5 py-2 font-mono text-[10px] text-[#F5F5F7] ring-1 ring-white/[0.08]">
                        <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-sans text-[9.5px] text-white/75">{row.label}</span>
                        <span className="flex-1 truncate">{row.cmd}</span>
                        <button
                          type="button"
                          onClick={() => copyBindCmd(row.key, row.cmd)}
                          className="shrink-0 rounded-lg bg-white/10 p-1 text-white hover:bg-white/20"
                        >
                          {copiedCmd === row.key ? <Check className="h-3 w-3 text-[#30D158]" /> : <Copy className="h-3 w-3" />}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                accountDevices.map((pc) => {
                  const isSelected = pc.bridgeId === activeBridgeId
                  const editKey = `pc:${pc.deviceId}`
                  const isEditing = editingId === editKey
                  const isConfirmingUnbind = confirmDeleteId === editKey
                  const platformLabel = formatPlatformLabel(pc.platform)
                  return (
                    <div
                      key={pc.deviceId}
                      className={`rounded-[18px] p-3 transition ${
                        isSelected ? 'apple-card-active' : 'apple-card'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          disabled={isEditing}
                          onClick={() => {
                            if (isEditing) return
                            onSelectDevice?.(activeEntry.id, pc.bridgeId)
                            onClose()
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          <div
                            title={platformLabel || undefined}
                            aria-label={platformLabel || undefined}
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] ${
                              isSelected
                                ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
                                : pc.online
                                  ? 'bg-[#34C759]/12 text-[#1B7A34] dark:bg-[#30D158]/16 dark:text-[#6EE78F]'
                                  : 'bg-black/[0.05] text-[#8E8E93] dark:bg-white/[0.08]'
                            }`}
                          >
                            <PlatformIcon platform={pc.platform} className="h-4.5 w-4.5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-[13.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                                {pc.label || pc.hostname || pc.bridgeId}
                              </span>
                              <StatusPill status={pc.online ? 'online' : 'offline'} />
                            </div>
                            {!pc.online && pc.lastSeenAt > 0 && (
                              <div className="mt-0.5 text-[11px] text-[#8E8E93]">
                                {formatRelativeSeen(pc.lastSeenAt, lang)}
                              </div>
                            )}
                          </div>
                        </button>

                        {!isEditing && !isConfirmingUnbind && (
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => startRename(editKey, pc.label || pc.hostname)}
                              title={bi('重命名电脑', 'Rename computer')}
                              className="rounded-lg p-1.5 text-[#8E8E93] hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:hover:bg-white/[0.08] dark:hover:text-[#F5F5F7]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null)
                                setConfirmDeleteId(editKey)
                              }}
                              title={bi('解绑此电脑', 'Unlink computer')}
                              className="rounded-lg p-1.5 text-[#8E8E93] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] dark:hover:bg-[#FF453A]/15 dark:hover:text-[#FF8A80]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {isEditing && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault()
                            void commitRename(pc.deviceId)
                          }}
                          className="mt-2.5 flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            autoFocus
                            maxLength={40}
                            placeholder={bi('输入备注名', 'Enter nickname')}
                            className="min-w-0 flex-1 rounded-[11px] border border-[#007AFF] bg-white px-2.5 py-1.5 text-xs text-[#1D1D1F] outline-none dark:border-[#0A84FF] dark:bg-[#141418] dark:text-[#F5F5F7]"
                          />
                          <button
                            type="submit"
                            className="apple-btn-primary inline-flex h-7.5 items-center gap-1 rounded-full px-3 text-xs font-semibold"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>{t('common.save')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => { setEditingId(null); setEditDraft('') }}
                            className="rounded-full p-1.5 text-[#8E8E93]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </form>
                      )}

                      {isConfirmingUnbind && (
                        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[12px] bg-[#FF3B30]/[0.09] px-3 py-2 text-xs text-[#C92A22] dark:bg-[#FF453A]/[0.14] dark:text-[#FF8A80]">
                          <span>{bi('解绑此电脑？', 'Unlink this computer?')}</span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#6E6E73] dark:bg-white/[0.1] dark:text-[#F5F5F7]"
                            >
                              {t('common.cancel')}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null)
                                void onRemoveAccountDevice?.(pc.deviceId, pc.bridgeId)
                              }}
                              className="rounded-full bg-[#FF3B30] px-2.5 py-1 text-[11px] font-semibold text-white dark:bg-[#FF453A]"
                            >
                              {bi('确认解绑', 'Unlink')}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })
              )}

              {accountDevices.length > 0 && bindCmdRows.length > 0 && (
                <div className="rounded-[16px] border border-dashed border-black/[0.1] bg-black/[0.02] dark:border-white/[0.1] dark:bg-white/[0.025]">
                  <button
                    type="button"
                    onClick={() => setShowCliBind((v) => !v)}
                    aria-expanded={showCliBind}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-[11.5px] font-medium text-[#6E6E73] transition hover:text-[#1D1D1F] dark:text-[#98989D] dark:hover:text-[#F5F5F7]"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Terminal className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" />
                      <span>{bi('命令行绑定其他电脑', 'Link another PC via CLI')}</span>
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-[#8E8E93] transition-transform ${showCliBind ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {showCliBind && (
                    <div className="space-y-1.5 px-3 pb-3">
                      <p className="text-[10.5px] text-[#8E8E93]">
                        {lang === 'en' ? (
                          <>
                            Run on another PC / Linux server and sign in as <strong>{activeUsername}</strong>
                          </>
                        ) : (
                          <>
                            在另一台电脑或 Linux 服务器运行并登录 <strong>{activeUsername}</strong>
                          </>
                        )}
                      </p>
                      {bindCmdRows.map((row) => (
                        <div key={row.key} className="flex items-center gap-1.5 rounded-[12px] bg-[#141417] px-2.5 py-2 font-mono text-[10px] text-[#F5F5F7] ring-1 ring-white/[0.08]">
                          <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-sans text-[9.5px] text-white/75">{row.label}</span>
                          <span className="flex-1 truncate">{row.cmd}</span>
                          <button
                            type="button"
                            onClick={() => copyBindCmd(row.key, row.cmd)}
                            className="shrink-0 rounded-lg bg-white/10 p-1 text-white hover:bg-white/20"
                          >
                            {copiedCmd === row.key ? <Check className="h-3 w-3 text-[#30D158]" /> : <Copy className="h-3 w-3" />}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Other saved accounts (shown only when multi-account) */}
          {otherEntries.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="px-1 text-[11px] font-medium text-[#8E8E93]">
                {bi('其他账号', 'Other Accounts')}
              </div>
              {otherEntries.map((device) => {
                const probe = probes[device.id]
                const bridges = probe?.bridges || []
                const onlineBridges = bridges.filter((b) => b.online)
                const primaryBridge =
                  onlineBridges.find((b) => b.bridgeId === device.selectedBridgeId) ||
                  onlineBridges[0] ||
                  null

                const status = probe ? probe.status : 'probing'
                const displayName = getDeviceDisplayName(device, primaryBridge, lang)
                const platformLabel = formatPlatformLabel(primaryBridge?.platform || device.lastPlatform)
                const isConfirmingDelete = confirmDeleteId === device.id

                return (
                  <div
                    key={device.id}
                    className="apple-card rounded-[18px] p-3 transition"
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDevice?.(device.id, primaryBridge?.bridgeId || device.selectedBridgeId || '')
                          onClose()
                        }}
                        className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                      >
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-[#6E6E73] dark:bg-white/[0.09] dark:text-[#AEAEB2]">
                          <User className="h-4.5 w-4.5" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-[13.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                              {device.username ? `@${device.username}` : displayName}
                            </span>
                            <StatusPill status={status} onlineCount={onlineBridges.length} />
                          </div>

                          {platformLabel && (
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#8E8E93]">
                              <span>{platformLabel}</span>
                            </div>
                          )}
                        </div>
                      </button>

                      {!isConfirmingDelete && (
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null)
                              setConfirmDeleteId(device.id)
                            }}
                            title={t('common.remove')}
                            className="rounded-lg p-1.5 text-[#8E8E93] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] dark:hover:bg-[#FF453A]/15 dark:hover:text-[#FF8A80]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {isConfirmingDelete && (
                      <div className="mt-2.5 space-y-2 rounded-[12px] bg-[#FF3B30]/[0.09] px-3 py-2 text-xs text-[#C92A22] dark:bg-[#FF453A]/[0.14] dark:text-[#FF8A80]">
                        <div className="flex items-center justify-between gap-2">
                          <span>{bi('移除此账号并清空本地缓存？', 'Remove account and clear local cache?')}</span>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#6E6E73] dark:bg-white/[0.1] dark:text-[#F5F5F7]"
                          >
                            {t('common.cancel')}
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null)
                              onRemoveDevice?.(device.id, { revokeAll: false })
                            }}
                            className="rounded-full border border-[#FF3B30]/35 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#C92A22] dark:border-[#FF453A]/35 dark:bg-white/[0.08] dark:text-[#FF8A80]"
                          >
                            {bi('仅移除本机', 'This Device Only')}
                          </button>
                          {status !== 'expired' && (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null)
                                onRemoveDevice?.(device.id, { revokeAll: true })
                              }}
                              className="rounded-full bg-[#FF3B30] px-2.5 py-1 text-[11px] font-semibold text-white dark:bg-[#FF453A]"
                            >
                              {bi('移除并吊销全部设备', 'Remove & Revoke All')}
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {status === 'expired' && !isConfirmingDelete && (
                      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[12px] bg-[#FF3B30]/[0.08] px-3 py-1.5 text-[11px] text-[#C92A22] dark:bg-[#FF453A]/[0.12] dark:text-[#FF8A80]">
                        <span>{bi('登录已过期，重新登录即可恢复', 'Session expired. Sign in again to reconnect.')}</span>
                        <button
                          type="button"
                          onClick={() => {
                            onClose()
                            onAddDevice?.(device.baseUrl)
                          }}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FF3B30] px-2.5 py-1 font-semibold text-white dark:bg-[#FF453A]"
                        >
                          <KeyRound className="h-3 w-3" />
                          <span>{bi('重新登录', 'Sign In')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="border-t border-black/[0.06] px-4 pt-3 pb-3.5 dark:border-white/[0.08]">
          <button
            type="button"
            onClick={() => {
              onClose()
              onAddDevice?.('')
            }}
            className="apple-btn-primary flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-sm font-semibold active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            <span>{bi('添加账号', 'Add Account')}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
