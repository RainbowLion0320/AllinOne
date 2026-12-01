import React, { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  ExternalLink,
  Globe,
  Laptop,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  Smartphone,
  Trash2,
  User,
} from 'lucide-react'
import { useI18n } from '../../lib/i18n.jsx'
import { launchGithubOAuthFlow, startGithubOAuthPolling } from '../../lib/githubOAuthClient.js'
import {
  HelpButton,
  HelpCallout,
  ToggleSwitch,
  formatClientDeviceLabel,
  formatRelativeSeen,
} from './SettingsPrimitives.jsx'

function GithubMark({ className = 'h-3.5 w-3.5' }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.64 3.01 8.57 7.18 9.96.53.1.72-.23.72-.5 0-.25-.01-1.08-.01-1.96-2.92.63-3.54-1.24-3.54-1.24-.48-1.21-1.17-1.53-1.17-1.53-.96-.65.07-.64.07-.64 1.06.07 1.62 1.09 1.62 1.09.94 1.61 2.47 1.15 3.07.88.1-.68.37-1.15.67-1.41-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.26-.47-1.33.1-2.78 0 0 .88-.28 2.89 1.08a10.02 10.02 0 0 1 5.26 0c2.01-1.36 2.89-1.08 2.89-1.08.57 1.45.21 2.52.1 2.78.68.73 1.08 1.67 1.08 2.82 0 4.03-2.46 4.92-4.8 5.18.38.32.71.97.71 1.95 0 1.41-.01 2.55-.01 2.9 0 .28.19.61.73.5A10.5 10.5 0 0 0 22.5 12C22.5 6.2 17.8 1.5 12 1.5Z" />
    </svg>
  )
}

export function AccountSection({
  open,
  activeDevice,
  displayUser,
  serverDisplay,
  isAdmin,
  emailEnabled,
  githubEnabled = false,
  connState,
  bridgeOnline,
  turnQuota,
  clientSessions,
  onlineClientCount,
  openHelpKey,
  toggleHelp,
  onRefreshClientSessions,
  onRevokeClientSession,
  onRevokeOtherClientSessions,
  onSendBindEmailCode,
  onBindAccountEmail,
  onToggleLogin2fa,
  onGithubLinked,
  onUnlinkGithub,
  onDeleteAccount,
  onClose,
}) {
  const { lang, bi, t } = useI18n()

  const [showSessions, setShowSessions] = useState(false)
  const [refreshingSessions, setRefreshingSessions] = useState(false)
  const [confirmKickOthers, setConfirmKickOthers] = useState(false)
  const [kickingKey, setKickingKey] = useState('')
  const [kickingOthers, setKickingOthers] = useState(false)

  const [showEmailForm, setShowEmailForm] = useState(false)
  const [emailDraft, setEmailDraft] = useState('')
  const [emailCodeDraft, setEmailCodeDraft] = useState('')
  const [emailPasswordDraft, setEmailPasswordDraft] = useState('')
  const [emailSending, setEmailSending] = useState(false)
  const [emailBinding, setEmailBinding] = useState(false)
  const [emailCooldown, setEmailCooldown] = useState(0)
  const [emailInfo, setEmailInfo] = useState('')
  const [emailError, setEmailError] = useState('')

  const [showDisable2faForm, setShowDisable2faForm] = useState(false)
  const [disable2faPassword, setDisable2faPassword] = useState('')
  const [disable2faBusy, setDisable2faBusy] = useState(false)
  const [disable2faError, setDisable2faError] = useState('')

  const [githubBind, setGithubBind] = useState({ starting: false, pending: false, authorizeUrl: '', error: '' })
  const [confirmUnlinkGithub, setConfirmUnlinkGithub] = useState(false)
  const [unlinkingGithub, setUnlinkingGithub] = useState(false)

  const [showDeleteForm, setShowDeleteForm] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteConfirmUser, setDeleteConfirmUser] = useState('')
  const [deletingAccount, setDeletingAccount] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const githubPollStopRef = useRef(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      try { githubPollStopRef.current?.() } catch {}
      githubPollStopRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!open) {
      try { githubPollStopRef.current?.() } catch {}
      githubPollStopRef.current = null
      setShowSessions(false)
      setConfirmKickOthers(false)
      setKickingKey('')
      setShowEmailForm(false)
      setEmailDraft('')
      setEmailCodeDraft('')
      setEmailPasswordDraft('')
      setEmailInfo('')
      setEmailError('')
      setShowDisable2faForm(false)
      setDisable2faPassword('')
      setDisable2faBusy(false)
      setDisable2faError('')
      setGithubBind({ starting: false, pending: false, authorizeUrl: '', error: '' })
      setConfirmUnlinkGithub(false)
      setUnlinkingGithub(false)
      setShowDeleteForm(false)
      setDeletePassword('')
      setDeleteConfirmUser('')
      setDeletingAccount(false)
      setDeleteError('')
    }
  }, [open])

  useEffect(() => {
    if (emailCooldown <= 0) return undefined
    const timer = setTimeout(() => {
      setEmailCooldown((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => clearTimeout(timer)
  }, [emailCooldown])

  const boundEmail = activeDevice?.email || ''
  const githubLinked = Boolean(activeDevice?.githubLinked || activeDevice?.githubLogin)
  const githubLogin = String(activeDevice?.githubLogin || '').trim()
  const hasPassword = activeDevice?.hasPassword !== false

  const cancelGithubBind = () => {
    try { githubPollStopRef.current?.() } catch {}
    githubPollStopRef.current = null
    setGithubBind({ starting: false, pending: false, authorizeUrl: '', error: '' })
  }

  const handleStartGithubBind = async () => {
    if (!activeDevice?.baseUrl || !activeDevice?.token || githubBind.starting) return
    cancelGithubBind()
    setConfirmUnlinkGithub(false)
    setGithubBind({ starting: true, pending: false, authorizeUrl: '', error: '' })
    try {
      const flow = await launchGithubOAuthFlow({
        serverUrl: activeDevice.baseUrl,
        mode: 'bind',
        token: activeDevice.token,
        deviceId: activeDevice.id || '',
      })
      if (!mountedRef.current || flow.redirected) return
      setGithubBind({ starting: false, pending: true, authorizeUrl: flow.authorizeUrl, error: '' })
      githubPollStopRef.current = startGithubOAuthPolling({
        serverUrl: flow.baseUrl,
        pollToken: flow.pollToken,
        token: activeDevice.token,
        popup: flow.popup,
        onComplete: (res) => {
          githubPollStopRef.current = null
          if (!mountedRef.current) return
          setGithubBind({ starting: false, pending: false, authorizeUrl: '', error: '' })
          if (res?.user) onGithubLinked?.(res.user)
        },
        onError: (msg) => {
          githubPollStopRef.current = null
          if (!mountedRef.current) return
          setGithubBind({ starting: false, pending: false, authorizeUrl: '', error: msg })
        },
      })
    } catch (err) {
      if (!mountedRef.current) return
      setGithubBind({ starting: false, pending: false, authorizeUrl: '', error: String(err?.message || err) })
    }
  }

  const handleConfirmUnlinkGithub = async () => {
    if (!onUnlinkGithub || unlinkingGithub) return
    setUnlinkingGithub(true)
    setGithubBind((prev) => ({ ...prev, error: '' }))
    try {
      await onUnlinkGithub()
      if (mountedRef.current) setConfirmUnlinkGithub(false)
    } catch (err) {
      if (mountedRef.current) {
        setGithubBind((prev) => ({ ...prev, error: String(err?.message || err) }))
      }
    } finally {
      if (mountedRef.current) setUnlinkingGithub(false)
    }
  }
  const sessionList = Array.isArray(clientSessions?.sessions) ? clientSessions.sessions : []
  const effectiveOnlineClients = Math.max(
    Number(onlineClientCount) || 0,
    Number(clientSessions?.onlineCount) || 0,
  )
  const hasOtherSessions = sessionList.some((s) => !s.isCurrent) || effectiveOnlineClients > 1

  const handleRefreshSessions = async () => {
    if (!onRefreshClientSessions || refreshingSessions) return
    setRefreshingSessions(true)
    try {
      await onRefreshClientSessions()
    } finally {
      setRefreshingSessions(false)
    }
  }

  const handleSendBindCode = async () => {
    if (!onSendBindEmailCode || emailSending || emailCooldown > 0) return
    const clean = emailDraft.trim()
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) {
      setEmailError(bi('请输入有效的邮箱地址', 'Please enter a valid email address'))
      return
    }
    setEmailSending(true)
    setEmailError('')
    setEmailInfo('')
    try {
      const res = await onSendBindEmailCode(clean)
      setEmailCooldown(res?.cooldownSec || 60)
      setEmailInfo(res?.message || bi('验证码已发送，请查收邮件', 'Verification code sent.'))
    } catch (err) {
      if (err?.retryAfterSec) setEmailCooldown(err.retryAfterSec)
      setEmailError(String(err?.message || err))
    } finally {
      setEmailSending(false)
    }
  }

  const handleCommitBindEmail = async (e) => {
    e.preventDefault()
    if (!onBindAccountEmail || emailBinding) return
    const clean = emailDraft.trim()
    const code = emailCodeDraft.trim()
    const pwd = emailPasswordDraft
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) {
      setEmailError(bi('请输入有效的邮箱地址', 'Please enter a valid email address'))
      return
    }
    if (!/^\d{6}$/.test(code)) {
      setEmailError(bi('请输入 6 位邮箱验证码', 'Please enter the 6-digit code'))
      return
    }
    if (!pwd) {
      setEmailError(bi('请输入当前账号密码以确认身份', 'Please enter your current password'))
      return
    }
    setEmailBinding(true)
    setEmailError('')
    try {
      await onBindAccountEmail(clean, code, pwd)
      setShowEmailForm(false)
      setEmailDraft('')
      setEmailCodeDraft('')
      setEmailPasswordDraft('')
    } catch (err) {
      setEmailError(String(err?.message || err))
    } finally {
      setEmailBinding(false)
    }
  }

  const handleConfirmDisable2fa = async (e) => {
    e.preventDefault()
    if (!onToggleLogin2fa || disable2faBusy) return
    const pwd = disable2faPassword
    if (!pwd) {
      setDisable2faError(bi('请输入当前账号密码', 'Please enter your current password'))
      return
    }
    setDisable2faBusy(true)
    setDisable2faError('')
    try {
      await onToggleLogin2fa(false, pwd)
      setShowDisable2faForm(false)
      setDisable2faPassword('')
      setDisable2faError('')
    } catch (err) {
      setDisable2faError(String(err?.message || err))
    } finally {
      setDisable2faBusy(false)
    }
  }

  const handleConfirmDeleteAccount = async (e) => {
    e.preventDefault()
    if (!onDeleteAccount || deletingAccount) return
    if (hasPassword) {
      if (!deletePassword) {
        setDeleteError(bi('请输入当前账号密码以确认注销', 'Please enter your current password to confirm'))
        return
      }
    } else {
      const expected = String(activeDevice?.username || '').trim().toLowerCase()
      if (!deleteConfirmUser.trim() || deleteConfirmUser.trim().toLowerCase() !== expected) {
        setDeleteError(bi(`请输入用户名 ${activeDevice?.username || ''} 以确认`, `Type ${activeDevice?.username || ''} to confirm`))
        return
      }
    }
    setDeletingAccount(true)
    setDeleteError('')
    try {
      await onDeleteAccount({
        currentPassword: hasPassword ? deletePassword : '',
        confirmUsername: hasPassword ? '' : deleteConfirmUser.trim(),
      })
      if (mountedRef.current) {
        setShowDeleteForm(false)
        setDeletePassword('')
        setDeleteConfirmUser('')
      }
      onClose?.()
    } catch (err) {
      if (mountedRef.current) {
        setDeleteError(String(err?.message || err))
      }
    } finally {
      if (mountedRef.current) setDeletingAccount(false)
    }
  }

  const effTier = String(turnQuota?.tier || activeDevice?.tier || (isAdmin ? 'admin' : 'free')).toLowerCase()

  return (
    <section>
      <div className="mb-1.5 px-3 text-[11px] font-medium tracking-wide text-[#8E8E93]">
        {bi('账号与安全', 'Account & Security')}
      </div>
      <div className="apple-inset-group overflow-hidden rounded-[18px]">
        {/* Profile Header */}
        <div className="flex items-center gap-3 px-3.5 py-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1D1D1F] text-sm font-semibold text-white dark:bg-white/[0.14] dark:text-[#F5F5F7]">
            {activeDevice?.username ? activeDevice.username.slice(0, 1).toUpperCase() : <User className="h-4 w-4" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[14px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">{displayUser}</span>
              {effTier === 'admin' ? (
                <span className="shrink-0 rounded-full bg-[#007AFF]/12 px-2 py-0.5 text-[10px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/18 dark:text-[#409CFF]">
                  {t('common.admin')}
                </span>
              ) : effTier === 'ultra' ? (
                <span className="shrink-0 rounded-full bg-[#AF52DE]/14 px-2 py-0.5 text-[10px] font-semibold text-[#AF52DE] dark:bg-[#BF5AF2]/18 dark:text-[#DA8FFF]">
                  Ultra
                </span>
              ) : effTier === 'pro' ? (
                <span className="shrink-0 rounded-full bg-[#007AFF]/12 px-2 py-0.5 text-[10px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/18 dark:text-[#409CFF]">
                  Pro
                </span>
              ) : (
                <span className="shrink-0 rounded-full bg-black/[0.06] px-2 py-0.5 text-[10px] font-semibold text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#98989D]">
                  Free
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#8E8E93]">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  connState === 'connected' && bridgeOnline
                    ? 'bg-[#34C759] dark:bg-[#30D158]'
                    : connState === 'connecting'
                      ? 'bg-[#FF9500] dark:bg-[#FF9F0A]'
                      : 'bg-[#8E8E93]'
                }`}
              />
              <span className="truncate">{serverDisplay || bi('默认服务器', 'Default server')}</span>
            </div>
          </div>
        </div>

        {/* Signed-in Devices */}
        {activeDevice && (sessionList.length > 0 || effectiveOnlineClients > 0) && (
          <div className="border-t border-black/[0.06] dark:border-white/[0.07]">
            <button
              type="button"
              aria-expanded={showSessions}
              onClick={() => {
                const next = !showSessions
                setShowSessions(next)
                setConfirmKickOthers(false)
                if (next) void handleRefreshSessions()
              }}
              className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition hover:bg-black/[0.025] dark:hover:bg-white/[0.04]"
            >
              <div className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#007AFF] dark:text-[#0A84FF]" />
                <span className="truncate">{bi('已登录终端', 'Signed-in Devices')}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    effectiveOnlineClients > 1
                      ? 'bg-[#FF9500]/14 text-[#9A5B00] dark:bg-[#FF9F0A]/18 dark:text-[#FFD170]'
                      : 'bg-[#34C759]/12 text-[#1B7A34] dark:bg-[#30D158]/16 dark:text-[#6EE78F]'
                  }`}
                >
                  {bi(`${effectiveOnlineClients} 在线`, `${effectiveOnlineClients} online`)}
                </span>
                <ChevronDown className={`h-3.5 w-3.5 text-[#8E8E93] transition-transform ${showSessions ? 'rotate-180' : ''}`} />
              </div>
            </button>

            {showSessions && (
              <div className="space-y-2 border-t border-black/[0.06] bg-[#F5F5F7]/75 px-3 py-2.5 dark:border-white/[0.07] dark:bg-white/[0.025]">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <span className="text-[10.5px] text-[#8E8E93]">
                    {bi(`共 ${sessionList.length || effectiveOnlineClients} 台设备记录`, `${sessionList.length || effectiveOnlineClients} devices`)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {onRefreshClientSessions && (
                      <button
                        type="button"
                        onClick={() => void handleRefreshSessions()}
                        aria-label={bi('刷新终端列表', 'Refresh devices')}
                        className="rounded-lg p-1 text-[#8E8E93] hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:hover:bg-white/[0.08] dark:hover:text-[#F5F5F7]"
                      >
                        <RefreshCw className={`h-3 w-3 ${refreshingSessions ? 'animate-spin text-[#007AFF] dark:text-[#0A84FF]' : ''}`} />
                      </button>
                    )}
                    {hasOtherSessions && onRevokeOtherClientSessions && (
                      <button
                        type="button"
                        disabled={kickingOthers}
                        onClick={() => setConfirmKickOthers((v) => !v)}
                        className="rounded-full px-2 py-0.5 text-[11px] font-medium text-[#FF3B30] hover:bg-[#FF3B30]/10 disabled:opacity-50 dark:text-[#FF453A] dark:hover:bg-[#FF453A]/15"
                      >
                        {bi('下线其他', 'Sign Out Others')}
                      </button>
                    )}
                  </div>
                </div>

                {confirmKickOthers && (
                  <div className="flex items-center justify-between gap-2 rounded-[12px] bg-[#FF3B30]/[0.09] px-2.5 py-2 text-[11.5px] text-[#C92A22] dark:bg-[#FF453A]/[0.14] dark:text-[#FF8A80]">
                    <span>{bi('下线除本机外的所有终端？', 'Sign out all other devices?')}</span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmKickOthers(false)}
                        className="rounded-full bg-white px-2.5 py-0.5 text-[11px] text-[#6E6E73] dark:bg-white/[0.1] dark:text-[#F5F5F7]"
                      >
                        {t('common.cancel')}
                      </button>
                      <button
                        type="button"
                        disabled={kickingOthers}
                        onClick={async () => {
                          setKickingOthers(true)
                          try {
                            await onRevokeOtherClientSessions?.()
                            setConfirmKickOthers(false)
                          } finally {
                            setKickingOthers(false)
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-[#FF3B30] px-2.5 py-0.5 text-[11px] font-semibold text-white disabled:opacity-60 dark:bg-[#FF453A]"
                      >
                        {kickingOthers && <Loader2 className="h-3 w-3 animate-spin" />}
                        <span>{bi('确认', 'Confirm')}</span>
                      </button>
                    </div>
                  </div>
                )}

                {sessionList.length > 0 && (
                  <div className="divide-y divide-black/[0.06] overflow-hidden rounded-[14px] border border-black/[0.06] bg-white dark:divide-white/[0.06] dark:border-white/[0.07] dark:bg-[#17171B]">
                    {sessionList.map((s, idx) => {
                      const rowKey = s.sid || s.clientId || `sess-${idx}`
                      const isKicking = kickingKey === rowKey
                      const IconComp = s.clientKind === 'desktop' ? Laptop : s.clientKind === 'mobile' ? Smartphone : Globe
                      return (
                        <div key={rowKey} className="flex items-center justify-between gap-2 px-2.5 py-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <div
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] ${
                                s.isCurrent
                                  ? 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/18 dark:text-[#409CFF]'
                                  : s.online
                                    ? 'bg-[#34C759]/12 text-[#1B7A34] dark:bg-[#30D158]/16 dark:text-[#6EE78F]'
                                    : 'bg-black/[0.05] text-[#8E8E93] dark:bg-white/[0.07]'
                              }`}
                            >
                              <IconComp className="h-3.5 w-3.5" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-[11.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                                  {formatClientDeviceLabel(s.deviceName, s.clientKind, lang)}
                                </span>
                                {s.isCurrent && (
                                  <span className="shrink-0 rounded-full bg-[#007AFF]/12 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/18 dark:text-[#409CFF]">
                                    {bi('本机', 'This device')}
                                  </span>
                                )}
                                {s.connectionCount > 1 && (
                                  <span className="shrink-0 rounded-full bg-black/[0.05] px-1.5 py-0.5 text-[9.5px] font-medium text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#98989D]">
                                    {bi(`${s.connectionCount} 窗口`, `${s.connectionCount} tabs`)}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[#8E8E93]">
                                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${s.online ? 'bg-[#34C759] dark:bg-[#30D158]' : 'bg-[#8E8E93]'}`} />
                                <span>
                                  {s.online
                                    ? t('common.online')
                                    : s.lastSeenAt
                                      ? `${t('common.offline')} · ${formatRelativeSeen(s.lastSeenAt, lang)}`
                                      : t('common.offline')}
                                </span>
                                {s.ip && (
                                  <>
                                    <span>·</span>
                                    <span className="truncate font-mono">{s.ip}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {!s.isCurrent && onRevokeClientSession && (
                            <button
                              type="button"
                              disabled={isKicking}
                              onClick={async () => {
                                setKickingKey(rowKey)
                                try {
                                  await onRevokeClientSession({ sid: s.sid || '', clientId: s.clientId || '' })
                                } finally {
                                  setKickingKey('')
                                }
                              }}
                              title={bi('踢出此设备', 'Sign out this device')}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-black/[0.08] px-2.5 py-1 text-[10.5px] font-medium text-[#6E6E73] transition hover:border-[#FF3B30]/35 hover:bg-[#FF3B30]/8 hover:text-[#FF3B30] disabled:opacity-50 dark:border-white/[0.1] dark:text-[#98989D] dark:hover:border-[#FF453A]/35 dark:hover:bg-[#FF453A]/14 dark:hover:text-[#FF8A80]"
                            >
                              {isKicking ? <Loader2 className="h-3 w-3 animate-spin" /> : <LogOut className="h-3 w-3" />}
                              <span>{bi('踢下线', 'Kick')}</span>
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Email & Login 2FA */}
        {activeDevice && (
          <div className="border-t border-black/[0.06] px-3.5 py-2.5 dark:border-white/[0.07]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-[#1D1D1F] dark:text-[#F5F5F7]">
                <Mail className="h-3.5 w-3.5 shrink-0 text-[#8E8E93]" />
                <span className="truncate" title={boundEmail || undefined}>
                  {boundEmail || bi('未绑定邮箱', 'No email linked')}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowEmailForm((v) => {
                      if (v) setEmailPasswordDraft('')
                      return !v
                    })
                    setEmailError('')
                    setEmailInfo('')
                  }}
                  className="shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-medium text-[#007AFF] hover:bg-[#007AFF]/10 dark:text-[#409CFF] dark:hover:bg-[#0A84FF]/15"
                >
                  {showEmailForm ? bi('收起', 'Hide') : boundEmail ? bi('换绑', 'Change') : bi('绑定', 'Link')}
                </button>
                {emailEnabled && boundEmail && onToggleLogin2fa && (
                  <>
                    <span aria-hidden="true" className="h-3.5 w-px bg-black/[0.1] dark:bg-white/[0.12]" />
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-[#6E6E73] dark:text-[#98989D]">
                        {bi('二次验证', '2FA')}
                      </span>
                      <HelpButton
                        active={openHelpKey === '2fa'}
                        onClick={() => toggleHelp('2fa')}
                        label={bi('查看邮箱二次验证说明', 'About email login 2FA')}
                      />
                      <ToggleSwitch
                        checked={Boolean(activeDevice?.loginEmail2fa)}
                        disabled={disable2faBusy}
                        onChange={() => {
                          if (!activeDevice?.loginEmail2fa) {
                            setShowDisable2faForm(false)
                            setDisable2faPassword('')
                            setDisable2faError('')
                            void onToggleLogin2fa(true)
                          } else {
                            setShowDisable2faForm((v) => !v)
                            setDisable2faPassword('')
                            setDisable2faError('')
                          }
                        }}
                        label={bi('切换登录邮箱二次验证', 'Toggle email login 2FA')}
                      />
                    </div>
                  </>
                )}
              </div>
            </div>

            {showEmailForm && (
              <div className="mt-2.5 rounded-[14px] border border-black/[0.06] bg-[#F5F5F7]/80 p-2.5 dark:border-white/[0.08] dark:bg-white/[0.035]">
                {emailEnabled ? (
                  <form onSubmit={handleCommitBindEmail} className="space-y-2">
                    <input
                      type="email"
                      value={emailDraft}
                      onChange={(e) => setEmailDraft(e.target.value)}
                      placeholder={boundEmail ? bi(`新邮箱（当前：${boundEmail}）`, `New email (${boundEmail})`) : bi('输入邮箱地址', 'Email address')}
                      autoComplete="email"
                      className="w-full rounded-[11px] border border-black/[0.08] bg-white px-3 py-1.5 text-xs text-[#1D1D1F] outline-none focus:border-[#007AFF] dark:border-white/[0.1] dark:bg-[#17171B] dark:text-[#F5F5F7] dark:focus:border-[#0A84FF]"
                    />
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={emailCodeDraft}
                        onChange={(e) => setEmailCodeDraft(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder={bi('6 位验证码', '6-digit code')}
                        className="min-w-0 flex-1 rounded-[11px] border border-black/[0.08] bg-white px-3 py-1.5 font-mono text-xs tracking-widest text-[#1D1D1F] outline-none placeholder:font-sans placeholder:tracking-normal focus:border-[#007AFF] dark:border-white/[0.1] dark:bg-[#17171B] dark:text-[#F5F5F7] dark:focus:border-[#0A84FF]"
                      />
                      <button
                        type="button"
                        disabled={emailSending || emailCooldown > 0}
                        onClick={handleSendBindCode}
                        className="shrink-0 rounded-[11px] border border-[#007AFF]/30 bg-[#007AFF]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#007AFF] disabled:opacity-55 dark:border-[#0A84FF]/35 dark:bg-[#0A84FF]/16 dark:text-[#409CFF]"
                      >
                        {emailSending ? bi('发送中', 'Sending') : emailCooldown > 0 ? `${emailCooldown}s` : bi('获取验证码', 'Send Code')}
                      </button>
                    </div>
                    <input
                      type="password"
                      value={emailPasswordDraft}
                      onChange={(e) => setEmailPasswordDraft(e.target.value)}
                      placeholder={bi('当前账号密码', 'Current password')}
                      autoComplete="current-password"
                      className="w-full rounded-[11px] border border-black/[0.08] bg-white px-3 py-1.5 text-xs text-[#1D1D1F] outline-none focus:border-[#007AFF] dark:border-white/[0.1] dark:bg-[#17171B] dark:text-[#F5F5F7] dark:focus:border-[#0A84FF]"
                    />
                    {emailInfo && (
                      <div className="rounded-[10px] bg-[#34C759]/12 px-2.5 py-1.5 text-[11px] text-[#1B7A34] dark:bg-[#30D158]/16 dark:text-[#6EE78F]">
                        {emailInfo}
                      </div>
                    )}
                    {emailError && (
                      <div className="rounded-[10px] bg-[#FF3B30]/10 px-2.5 py-1.5 text-[11px] text-[#C92A22] dark:bg-[#FF453A]/15 dark:text-[#FF8A80]">
                        {emailError}
                      </div>
                    )}
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowEmailForm(false)
                          setEmailPasswordDraft('')
                          setEmailError('')
                        }}
                        className="rounded-full px-2.5 py-1 text-[11px] text-[#6E6E73] hover:bg-black/[0.05] dark:text-[#98989D] dark:hover:bg-white/[0.08]"
                      >
                        {t('common.cancel')}
                      </button>
                      <button
                        type="submit"
                        disabled={emailBinding}
                        className="apple-btn-primary inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold disabled:opacity-60"
                      >
                        {emailBinding && <Loader2 className="h-3 w-3 animate-spin" />}
                        <span>{bi('确认绑定', 'Confirm')}</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D]">
                    {bi('服务器尚未配置邮件服务（SMTP / Resend）。', 'Email service (SMTP / Resend) not configured on server.')}
                  </div>
                )}
              </div>
            )}

            {showDisable2faForm && activeDevice?.loginEmail2fa && (
              <form
                onSubmit={handleConfirmDisable2fa}
                className="mt-2.5 space-y-2 rounded-[14px] border border-[#FF3B30]/25 bg-[#FF3B30]/[0.07] p-2.5 dark:border-[#FF453A]/30 dark:bg-[#FF453A]/[0.12]"
              >
                <div className="text-[11px] font-medium text-[#C92A22] dark:text-[#FF8A80]">
                  {bi('输入当前密码以关闭二次验证', 'Enter current password to disable 2FA')}
                </div>
                <input
                  type="password"
                  value={disable2faPassword}
                  onChange={(e) => setDisable2faPassword(e.target.value)}
                  placeholder={bi('当前账号密码', 'Current password')}
                  autoComplete="current-password"
                  className="w-full rounded-[11px] border border-black/[0.08] bg-white px-3 py-1.5 text-xs text-[#1D1D1F] outline-none focus:border-[#007AFF] dark:border-white/[0.1] dark:bg-[#17171B] dark:text-[#F5F5F7] dark:focus:border-[#0A84FF]"
                />
                {disable2faError && (
                  <div className="rounded-[10px] bg-[#FF3B30]/12 px-2.5 py-1.5 text-[11px] text-[#C92A22] dark:bg-[#FF453A]/18 dark:text-[#FF8A80]">
                    {disable2faError}
                  </div>
                )}
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={disable2faBusy}
                    onClick={() => {
                      setShowDisable2faForm(false)
                      setDisable2faPassword('')
                      setDisable2faError('')
                    }}
                    className="rounded-full px-2.5 py-1 text-[11px] text-[#6E6E73] hover:bg-black/[0.05] dark:text-[#98989D] dark:hover:bg-white/[0.08]"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={disable2faBusy}
                    className="inline-flex items-center gap-1 rounded-full bg-[#FF3B30] px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-60 dark:bg-[#FF453A]"
                  >
                    {disable2faBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                    <span>{bi('确认关闭', 'Confirm')}</span>
                  </button>
                </div>
              </form>
            )}

            {emailEnabled && boundEmail && onToggleLogin2fa && (
              <HelpCallout show={openHelpKey === '2fa'}>
                {bi(
                  '开启后，使用密码登录账号时需要额外输入发送到绑定邮箱的 6 位一次性验证码，防止密码泄露后被他人登录。',
                  'When enabled, signing in with your password also requires a 6-digit one-time code sent to your linked email.',
                )}
              </HelpCallout>
            )}
          </div>
        )}

        {/* GitHub OAuth Link / Unlink */}
        {activeDevice && (githubEnabled || githubLinked) && (
          <div className="border-t border-black/[0.06] px-3.5 py-2.5 dark:border-white/[0.07]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 text-[13px] text-[#1D1D1F] dark:text-[#F5F5F7]">
                <GithubMark className="h-3.5 w-3.5 shrink-0 text-[#6E6E73] dark:text-[#98989D]" />
                <span className="truncate">
                  {githubLinked
                    ? githubLogin
                      ? `GitHub · @${githubLogin}`
                      : bi('已绑定 GitHub', 'GitHub linked')
                    : bi('未绑定 GitHub', 'GitHub not linked')}
                </span>
              </div>
              {githubLinked ? (
                hasPassword && onUnlinkGithub ? (
                  <button
                    type="button"
                    disabled={unlinkingGithub}
                    onClick={() => {
                      setConfirmUnlinkGithub((v) => !v)
                      setGithubBind((prev) => ({ ...prev, error: '' }))
                    }}
                    className="shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-medium text-[#FF3B30] hover:bg-[#FF3B30]/10 disabled:opacity-50 dark:text-[#FF453A] dark:hover:bg-[#FF453A]/15"
                  >
                    {confirmUnlinkGithub ? bi('收起', 'Hide') : bi('解绑', 'Unlink')}
                  </button>
                ) : (
                  <span
                    title={bi('由 GitHub 注册，需先设置密码后才可解绑', 'Created via GitHub — set a password before unlinking')}
                    className="shrink-0 rounded-full bg-black/[0.05] px-2 py-0.5 text-[10px] font-medium text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#98989D]"
                  >
                    {bi('已绑定', 'Linked')}
                  </span>
                )
              ) : (
                <button
                  type="button"
                  disabled={githubBind.starting || githubBind.pending}
                  onClick={() => void handleStartGithubBind()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-medium text-[#007AFF] hover:bg-[#007AFF]/10 disabled:opacity-50 dark:text-[#409CFF] dark:hover:bg-[#0A84FF]/15"
                >
                  {githubBind.starting && <Loader2 className="h-3 w-3 animate-spin" />}
                  <span>{githubBind.starting ? bi('连接中', 'Opening') : bi('绑定', 'Link')}</span>
                </button>
              )}
            </div>

            {githubBind.pending && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-[12px] border border-[#007AFF]/25 bg-[#007AFF]/[0.07] px-2.5 py-2 text-[11px] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/[0.12]">
                <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-[#0055B3] dark:text-[#70B8FF]">
                  <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                  <span className="truncate">{bi('等待浏览器完成 GitHub 授权…', 'Waiting for GitHub auth…')}</span>
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <a
                    href={githubBind.authorizeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-medium text-[#007AFF] hover:underline dark:text-[#409CFF]"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>{bi('重开', 'Open')}</span>
                  </a>
                  <button
                    type="button"
                    onClick={cancelGithubBind}
                    className="rounded-full px-1.5 py-0.5 text-[#6E6E73] hover:bg-black/[0.05] dark:text-[#98989D] dark:hover:bg-white/[0.08]"
                  >
                    {t('common.cancel')}
                  </button>
                </div>
              </div>
            )}

            {confirmUnlinkGithub && githubLinked && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-[12px] bg-[#FF3B30]/[0.09] px-2.5 py-2 text-[11.5px] text-[#C92A22] dark:bg-[#FF453A]/[0.14] dark:text-[#FF8A80]">
                <span>{bi('确认解绑当前 GitHub 账号？', 'Unlink this GitHub account?')}</span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={unlinkingGithub}
                    onClick={() => setConfirmUnlinkGithub(false)}
                    className="rounded-full bg-white px-2.5 py-0.5 text-[11px] text-[#6E6E73] dark:bg-white/[0.1] dark:text-[#F5F5F7]"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    disabled={unlinkingGithub}
                    onClick={() => void handleConfirmUnlinkGithub()}
                    className="inline-flex items-center gap-1 rounded-full bg-[#FF3B30] px-2.5 py-0.5 text-[11px] font-semibold text-white disabled:opacity-60 dark:bg-[#FF453A]"
                  >
                    {unlinkingGithub && <Loader2 className="h-3 w-3 animate-spin" />}
                    <span>{bi('确认', 'Confirm')}</span>
                  </button>
                </div>
              </div>
            )}

            {githubBind.error && (
              <div className="mt-2 rounded-[10px] bg-[#FF3B30]/10 px-2.5 py-1.5 text-[11px] text-[#C92A22] dark:bg-[#FF453A]/15 dark:text-[#FF8A80]">
                {githubBind.error}
              </div>
            )}
          </div>
        )}

        {/* Permanent Account Deletion (App Store Guideline 5.1.1(v)) */}
        {activeDevice?.username && onDeleteAccount && (
          <div className="border-t border-black/[0.06] px-3.5 py-2.5 dark:border-white/[0.07]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 text-[13px] text-[#1D1D1F] dark:text-[#F5F5F7]">
                <Trash2 className="h-3.5 w-3.5 shrink-0 text-[#FF3B30] dark:text-[#FF453A]" />
                <span className="truncate">{bi('注销账号', 'Delete Account')}</span>
              </div>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => {
                  setShowDeleteForm((v) => {
                    if (v) {
                      setDeletePassword('')
                      setDeleteConfirmUser('')
                    }
                    return !v
                  })
                  setDeleteError('')
                }}
                className="shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-medium text-[#FF3B30] hover:bg-[#FF3B30]/10 disabled:opacity-50 dark:text-[#FF453A] dark:hover:bg-[#FF453A]/15"
              >
                {showDeleteForm ? bi('收起', 'Hide') : bi('永久删除', 'Delete')}
              </button>
            </div>

            {showDeleteForm && (
              <form
                onSubmit={handleConfirmDeleteAccount}
                className="mt-2.5 space-y-2 rounded-[14px] border border-[#FF3B30]/25 bg-[#FF3B30]/[0.07] p-2.5 dark:border-[#FF453A]/30 dark:bg-[#FF453A]/[0.12]"
              >
                <p className="text-[11px] leading-relaxed text-[#C92A22] dark:text-[#FF8A80]">
                  {bi(
                    '此操作将永久删除你的中继账号、已绑定电脑凭证和所有设备会话，且不可恢复（本地电脑上的项目文件与对话不会受到影响）。',
                    'This permanently deletes your relay account, linked computer credentials, and all active sessions. This cannot be undone (files on your computers are unaffected).',
                  )}
                </p>
                {hasPassword ? (
                  <input
                    type="password"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder={bi('输入当前账号密码以确认注销', 'Enter current password to confirm')}
                    autoComplete="current-password"
                    className="w-full rounded-[11px] border border-[#FF3B30]/30 bg-white px-3 py-1.5 text-xs text-[#1D1D1F] outline-none focus:border-[#FF3B30] dark:border-[#FF453A]/35 dark:bg-[#17171B] dark:text-[#F5F5F7]"
                  />
                ) : (
                  <input
                    type="text"
                    value={deleteConfirmUser}
                    onChange={(e) => setDeleteConfirmUser(e.target.value)}
                    placeholder={bi(`输入用户名 ${activeDevice.username} 确认`, `Type ${activeDevice.username} to confirm`)}
                    autoComplete="off"
                    className="w-full rounded-[11px] border border-[#FF3B30]/30 bg-white px-3 py-1.5 text-xs text-[#1D1D1F] outline-none focus:border-[#FF3B30] dark:border-[#FF453A]/35 dark:bg-[#17171B] dark:text-[#F5F5F7]"
                  />
                )}
                {deleteError && (
                  <div className="rounded-[10px] bg-[#FF3B30]/12 px-2.5 py-1.5 text-[11px] text-[#C92A22] dark:bg-[#FF453A]/18 dark:text-[#FF8A80]">
                    {deleteError}
                  </div>
                )}
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={deletingAccount}
                    onClick={() => {
                      setShowDeleteForm(false)
                      setDeletePassword('')
                      setDeleteConfirmUser('')
                      setDeleteError('')
                    }}
                    className="rounded-full px-2.5 py-1 text-[11px] text-[#6E6E73] hover:bg-black/[0.05] dark:text-[#98989D] dark:hover:bg-white/[0.08]"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={deletingAccount}
                    className="inline-flex items-center gap-1 rounded-full bg-[#FF3B30] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#E02D24] disabled:opacity-60 dark:bg-[#FF453A]"
                  >
                    {deletingAccount && <Loader2 className="h-3 w-3 animate-spin" />}
                    <span>{bi('确认永久注销', 'Delete Forever')}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
