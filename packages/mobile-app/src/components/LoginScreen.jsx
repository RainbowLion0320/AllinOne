import React, { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Moon,
  Server,
  ShieldCheck,
  Sparkles,
  Sun,
  Terminal,
  User,
  UserPlus,
} from 'lucide-react'
import {
  detectDefaultServerUrl,
  fetchBootstrapStatus,
  loginAccount,
  normalizeBaseUrl,
  pollGithubOAuth,
  registerAccount,
  resetAccountPassword,
  sendEmailVerificationCode,
} from '../lib/wsClient.js'
import {
  clearPendingGithubOAuth,
  launchGithubOAuthFlow,
  loadPendingGithubOAuth,
  startGithubOAuthPolling,
  stripOAuthQueryParamFromUrl,
} from '../lib/githubOAuthClient.js'
import { useI18n } from '../lib/i18n.jsx'
import { copyTextToClipboard, formatSafeSetupCmd } from '../lib/clientHelpers.js'
import heroOrbitArt from '../assets/art/hero-orbit.webp'

function GithubMark({ className = 'h-4 w-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.64 3.01 8.57 7.18 9.96.53.1.72-.23.72-.5 0-.25-.01-1.08-.01-1.96-2.92.63-3.54-1.24-3.54-1.24-.48-1.21-1.17-1.53-1.17-1.53-.96-.65.07-.64.07-.64 1.06.07 1.62 1.09 1.62 1.09.94 1.61 2.47 1.15 3.07.88.1-.68.37-1.15.67-1.41-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.26-.47-1.33.1-2.78 0 0 .88-.28 2.89 1.08a10.02 10.02 0 0 1 5.26 0c2.01-1.36 2.89-1.08 2.89-1.08.57 1.45.21 2.52.1 2.78.68.73 1.08 1.67 1.08 2.82 0 4.03-2.46 4.92-4.8 5.18.38.32.71.97.71 1.95 0 1.41-.01 2.55-.01 2.9 0 .28.19.61.73.5A10.5 10.5 0 0 0 22.5 12C22.5 6.2 17.8 1.5 12 1.5Z" />
    </svg>
  )
}

const DEFAULT_BOOTSTRAP_STATUS = {
  hasUsers: true,
  hasAdmin: true,
  needsBootstrapToken: false,
  emailEnabled: false,
  githubEnabled: false,
  dailyRegistrationLimit: 0,
  dailyRegistrationsUsed: 0,
  dailyRegistrationRemaining: null,
}

const LOGIN_INPUT_CLS =
  'w-full rounded-[14px] border border-black/[0.09] bg-[#F5F5F7]/80 px-3.5 py-2.5 text-[14px] text-[#1D1D1F] placeholder:text-[#86868B] outline-none transition focus:border-[#007AFF] focus:bg-white focus:ring-[3px] focus:ring-[#007AFF]/14 dark:border-white/[0.1] dark:bg-[#111114] dark:text-[#F5F5F7] dark:placeholder:text-[#6E6E73] dark:focus:border-[#0A84FF] dark:focus:bg-[#17171B] dark:focus:ring-[#0A84FF]/20'

export function LoginScreen({
  onSuccess,
  isAddingDevice = false,
  initialServerUrl = '',
  darkMode = false,
  onToggleDark = null,
  onCancel = null,
}) {
  const { lang, setLang, bi, t } = useI18n()
  // 'login' | 'register' | 'reset'
  const [mode, setMode] = useState('login')
  const [serverUrl, setServerUrl] = useState(() => initialServerUrl || detectDefaultServerUrl())
  const [showAdvancedServer, setShowAdvancedServer] = useState(() => {
    const init = String(initialServerUrl || detectDefaultServerUrl() || '')
    return !init || /your-relay\.example\.com/i.test(init)
  })
  const [showSetupGuide, setShowSetupGuide] = useState(false)
  const [osTab, setOsTab] = useState('unix') // 'win' | 'unix'
  const [copiedCmd, setCopiedCmd] = useState(false)
  const [bootstrapStatus, setBootstrapStatus] = useState(DEFAULT_BOOTSTRAP_STATUS)

  // Account fields
  const [username, setUsername] = useState('')
  const [accountPassword, setAccountPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [bootstrapToken, setBootstrapToken] = useState('')
  const [showBootstrapToken, setShowBootstrapToken] = useState(false)
  const [email, setEmail] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [login2fa, setLogin2fa] = useState({ required: false, maskedEmail: '' })
  const [codeSending, setCodeSending] = useState(false)
  const [codeCooldown, setCodeCooldown] = useState(0)

  const [loading, setLoading] = useState(false)
  const [githubAuth, setGithubAuth] = useState({ starting: false, pending: false, authorizeUrl: '' })
  const [error, setError] = useState('')
  const [infoMsg, setInfoMsg] = useState('')
  const mountedRef = useRef(true)
  const githubPollStopRef = useRef(null)
  const onSuccessRef = useRef(onSuccess)
  onSuccessRef.current = onSuccess

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      try { githubPollStopRef.current?.() } catch {}
      githubPollStopRef.current = null
    }
  }, [])

  // Resume same-tab GitHub OAuth callback (mobile browser / iOS PWA fallback)
  useEffect(() => {
    const pending = loadPendingGithubOAuth('login')
    if (!pending) return undefined
    stripOAuthQueryParamFromUrl()
    clearPendingGithubOAuth()
    let cancelled = false
    setLoading(true)
    setError('')
    setInfoMsg('')
    pollGithubOAuth(pending.serverUrl, { pollToken: pending.pollToken })
      .then((res) => {
        if (cancelled || !mountedRef.current) return
        if (res.status === 'completed' && res.token) {
          onSuccessRef.current?.(res)
        } else if (res.error) {
          setError(res.error)
        }
      })
      .catch((err) => {
        if (!cancelled && mountedRef.current) {
          setError(String(err?.message || err))
        }
      })
      .finally(() => {
        if (!cancelled && mountedRef.current) {
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (initialServerUrl) setServerUrl(initialServerUrl)
  }, [initialServerUrl])

  const effectiveServer = normalizeBaseUrl(serverUrl)
  const emailEnabled = Boolean(bootstrapStatus.emailEnabled)
  const githubEnabled = Boolean(bootstrapStatus.githubEnabled)
  const needsBootstrapToken = !bootstrapStatus.hasAdmin && Boolean(bootstrapStatus.needsBootstrapToken)
  const showFirstAdminNotice = !bootstrapStatus.hasAdmin && !bootstrapStatus.needsBootstrapToken
  const dailyCapReached = Boolean(
    bootstrapStatus.hasAdmin &&
    bootstrapStatus.dailyRegistrationLimit > 0 &&
    bootstrapStatus.dailyRegistrationRemaining === 0,
  )

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      fetchBootstrapStatus(effectiveServer).then((st) => {
        if (!cancelled) {
          setBootstrapStatus(st)
        }
      })
    }, 350)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [effectiveServer, mode])

  useEffect(() => {
    if (codeCooldown <= 0) return undefined
    const timer = setTimeout(() => {
      setCodeCooldown((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => clearTimeout(timer)
  }, [codeCooldown])

  const handleSendEmailCode = async (purpose) => {
    setError('')
    setInfoMsg('')
    const cleanEmail = email.trim()
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError(bi('请先输入有效的邮箱地址', 'Please enter a valid email address'))
      return
    }
    if (purpose === 'register' && dailyCapReached) {
      setError(
        bi(
          `今日新用户注册名额已满（每日上限 ${bootstrapStatus.dailyRegistrationLimit} 人），请明天再试`,
          `Today's sign-up limit reached (${bootstrapStatus.dailyRegistrationLimit}/day). Please try again tomorrow.`,
        ),
      )
      return
    }
    if (purpose === 'register' && needsBootstrapToken && !bootstrapToken.trim()) {
      setError(
        bi(
          '请先填写管理员初始化密钥 (ADMIN_BOOTSTRAP_TOKEN)，再获取邮箱验证码',
          'Enter the Admin Bootstrap Token before requesting a verification code',
        ),
      )
      return
    }
    setCodeSending(true)
    try {
      const res = await sendEmailVerificationCode(serverUrl, {
        purpose,
        email: cleanEmail,
        ...(purpose === 'register' && needsBootstrapToken && bootstrapToken.trim()
          ? { bootstrapToken: bootstrapToken.trim() }
          : {}),
      })
      setCodeCooldown(res.cooldownSec || 60)
      setInfoMsg(res.message || bi('验证码已发送，请查收邮件', 'Verification code sent. Please check your inbox.'))
    } catch (err) {
      if (err?.retryAfterSec) setCodeCooldown(err.retryAfterSec)
      setError(String(err?.message || err))
    } finally {
      setCodeSending(false)
    }
  }

  const winSetupCmd = formatSafeSetupCmd(effectiveServer, 'win')
  const unixSetupCmd = formatSafeSetupCmd(effectiveServer, 'unix')
  const activeSetupCmd = osTab === 'win' ? winSetupCmd : unixSetupCmd

  const handleCopySetupCmd = async () => {
    if (!activeSetupCmd) return
    await copyTextToClipboard(activeSetupCmd)
    setCopiedCmd(true)
    setTimeout(() => setCopiedCmd(false), 1800)
  }

  const cancelGithubOAuth = () => {
    try { githubPollStopRef.current?.() } catch {}
    githubPollStopRef.current = null
    setGithubAuth({ starting: false, pending: false, authorizeUrl: '' })
  }

  const handleStartGithubLogin = async () => {
    setError('')
    setInfoMsg('')
    if (needsBootstrapToken && !bootstrapToken.trim()) {
      if (mode !== 'register') setMode('register')
      setError(
        bi(
          '首次部署需先填写管理员初始化密钥 (ADMIN_BOOTSTRAP_TOKEN)，再使用 GitHub 登录',
          'Enter the Admin Bootstrap Token first before signing in with GitHub',
        ),
      )
      return
    }
    cancelGithubOAuth()
    setGithubAuth({ starting: true, pending: false, authorizeUrl: '' })
    try {
      const flow = await launchGithubOAuthFlow({
        serverUrl: effectiveServer,
        mode: 'login',
        bootstrapToken: needsBootstrapToken ? bootstrapToken.trim() : '',
      })
      if (!mountedRef.current || flow.redirected) return
      setGithubAuth({ starting: false, pending: true, authorizeUrl: flow.authorizeUrl })
      githubPollStopRef.current = startGithubOAuthPolling({
        serverUrl: flow.baseUrl,
        pollToken: flow.pollToken,
        popup: flow.popup,
        onComplete: (res) => {
          githubPollStopRef.current = null
          if (!mountedRef.current) return
          setGithubAuth({ starting: false, pending: false, authorizeUrl: '' })
          onSuccessRef.current?.(res)
        },
        onError: (msg) => {
          githubPollStopRef.current = null
          if (!mountedRef.current) return
          setGithubAuth({ starting: false, pending: false, authorizeUrl: '' })
          setError(msg)
        },
      })
    } catch (err) {
      if (!mountedRef.current) return
      setGithubAuth({ starting: false, pending: false, authorizeUrl: '' })
      setError(String(err?.message || err))
    }
  }

  const switchAuthMode = (nextMode) => {
    cancelGithubOAuth()
    setMode(nextMode)
    setError('')
    setInfoMsg('')
    setAccountPassword('')
    setConfirmPassword('')
    setBootstrapToken('')
    setShowBootstrapToken(false)
    setEmailCode('')
    setLogin2fa({ required: false, maskedEmail: '' })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setInfoMsg('')

    if (mode === 'login') {
      if (!username.trim() || !accountPassword) {
        setError(emailEnabled ? bi('请输入用户名/邮箱和密码', 'Please enter username/email and password') : bi('请输入用户名和密码', 'Please enter username and password'))
        return
      }
      setLoading(true)
      try {
        const result = await loginAccount(serverUrl, {
          username: username.trim(),
          password: accountPassword,
          ...(login2fa.required ? { emailCode: emailCode.trim() } : {}),
        })
        if (result.requires2fa) {
          setLogin2fa({ required: true, maskedEmail: result.maskedEmail || '' })
          if (result.cooldownSec > 0) setCodeCooldown(result.cooldownSec)
          if (result.error) setError(result.error)
          else if (result.message) setInfoMsg(result.message)
          return
        }
        setLogin2fa({ required: false, maskedEmail: '' })
        setEmailCode('')
        onSuccess({
          baseUrl: result.baseUrl,
          token: result.token,
          roomId: result.roomId,
          username: result.username,
          email: result.email,
          loginEmail2fa: Boolean(result.loginEmail2fa),
          githubLinked: Boolean(result.githubLinked),
          githubLogin: result.githubLogin || '',
          hasPassword: result.hasPassword !== false,
          role: result.role,
          tier: result.tier,
          label: result.label,
          devices: result.devices,
          bridges: result.bridges,
        })
      } catch (err) {
        setError(String(err?.message || err))
      } finally {
        setLoading(false)
      }
      return
    }

    if (mode === 'register') {
      if (dailyCapReached) {
        setError(
          bi(
            `今日新用户注册名额已满（每日上限 ${bootstrapStatus.dailyRegistrationLimit} 人），请明天再试`,
            `Today's sign-up limit reached (${bootstrapStatus.dailyRegistrationLimit}/day). Please try again tomorrow.`,
          ),
        )
        return
      }
      if (needsBootstrapToken && !bootstrapToken.trim()) {
        setError(
          bi(
            '请输入管理员初始化密钥 (ADMIN_BOOTSTRAP_TOKEN)',
            'Please enter the Admin Bootstrap Token',
          ),
        )
        return
      }
      if (!username.trim()) {
        setError(bi('请输入用户名（3~32 位字母/数字/下划线）', 'Please enter a username (3-32 letters, numbers, or underscores)'))
        return
      }
      if (accountPassword.length < 8) {
        setError(bi('密码长度至少需要 8 位', 'Password must be at least 8 characters'))
        return
      }
      if (accountPassword !== confirmPassword) {
        setError(bi('两次输入的密码不一致', 'Passwords do not match'))
        return
      }
      const cleanEmail = emailEnabled ? email.trim() : ''
      if (cleanEmail) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
          setError(bi('请输入有效的邮箱地址，或留空直接注册', 'Enter a valid email address, or leave blank to skip'))
          return
        }
        if (!/^\d{6}$/.test(emailCode.trim())) {
          setError(bi('请输入邮箱收到的 6 位验证码，或清空邮箱直接注册', 'Enter the 6-digit email code, or clear email to skip'))
          return
        }
      }
      setLoading(true)
      try {
        const result = await registerAccount(serverUrl, {
          username: username.trim(),
          password: accountPassword,
          ...(needsBootstrapToken && bootstrapToken.trim() ? { bootstrapToken: bootstrapToken.trim() } : {}),
          ...(cleanEmail ? { email: cleanEmail, emailCode: emailCode.trim() } : {}),
        })
        onSuccess({
          baseUrl: result.baseUrl,
          token: result.token,
          roomId: result.roomId,
          username: result.username,
          email: result.email,
          role: result.role,
          tier: result.tier,
          label: result.label,
          devices: result.devices,
          bridges: result.bridges,
        })
      } catch (err) {
        setError(String(err?.message || err))
        fetchBootstrapStatus(effectiveServer)
          .then((st) => {
            if (mountedRef.current) setBootstrapStatus(st)
          })
          .catch(() => {})
      } finally {
        setLoading(false)
      }
      return
    }

    if (mode === 'reset') {
      const cleanEmail = email.trim()
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
        setError(bi('请输入账号绑定的邮箱地址', 'Please enter your linked email address'))
        return
      }
      if (!/^\d{6}$/.test(emailCode.trim())) {
        setError(bi('请输入 6 位邮箱验证码', 'Please enter the 6-digit email code'))
        return
      }
      if (accountPassword.length < 8) {
        setError(bi('新密码长度至少需要 8 位', 'New password must be at least 8 characters'))
        return
      }
      if (accountPassword !== confirmPassword) {
        setError(bi('两次输入的新密码不一致', 'New passwords do not match'))
        return
      }
      setLoading(true)
      try {
        const res = await resetAccountPassword(serverUrl, {
          email: cleanEmail,
          code: emailCode.trim(),
          newPassword: accountPassword,
        })
        setMode('login')
        setUsername(res.username || cleanEmail)
        setAccountPassword('')
        setConfirmPassword('')
        setEmailCode('')
        setInfoMsg(bi('密码已重置，请使用新密码登录', 'Password reset successful. Sign in with your new password.'))
      } catch (err) {
        setError(String(err?.message || err))
      } finally {
        setLoading(false)
      }
      return
    }
  }

  const isAccountTab = mode === 'login' || mode === 'register'
  const isDesktopApp = typeof window !== 'undefined' && Boolean(window.allinoneDesktop)

  return (
    <div className="relative flex h-full w-full flex-col items-center overflow-y-auto bg-[#F5F5F7] px-5 py-8 dark:bg-[#0A0A0C]">
      {isDesktopApp && <div className="app-drag fixed inset-x-0 top-0 z-10 h-9" />}
      {/* Floating Apple Liquid Glass theme + language pills */}
      <div className="app-no-drag pt-safe fixed top-3 right-4 z-20 flex items-center gap-2">
        {onToggleDark && (
          <button
            type="button"
            onClick={onToggleDark}
            aria-label={darkMode ? bi('切换浅色主题', 'Switch to light mode') : bi('切换深色主题', 'Switch to dark mode')}
            title={darkMode ? bi('切换浅色主题', 'Switch to light mode') : bi('切换深色主题', 'Switch to dark mode')}
            className="apple-glass inline-flex h-8 w-8 items-center justify-center rounded-full text-[#1D1D1F] transition hover:scale-105 active:scale-95 dark:text-[#F5F5F7]"
          >
            {darkMode ? <Sun className="h-3.5 w-3.5 text-[#FF9F0A]" /> : <Moon className="h-3.5 w-3.5 text-[#6E6E73]" />}
          </button>
        )}
        <button
          type="button"
          onClick={() => setLang(lang === 'en' ? 'zh' : 'en')}
          aria-label={bi('切换语言', 'Switch language')}
          className="apple-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold text-[#1D1D1F] transition hover:opacity-85 active:scale-95 dark:text-[#F5F5F7]"
        >
          <Globe className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" />
          <span>{lang === 'en' ? '中文' : 'EN'}</span>
        </button>
      </div>
      <div className="my-auto w-full max-w-[392px]">
        {isAddingDevice && onCancel && (
          <div className="pt-safe mb-3 flex items-center">
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#6E6E73] transition hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:text-[#A1A1A6] dark:hover:bg-white/[0.08] dark:hover:text-[#F5F5F7]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{t('common.back')}</span>
            </button>
          </div>
        )}

        {/* Unified Apple Editorial Login Card with Bespoke Studio Hero Artwork */}
        <form
          onSubmit={handleSubmit}
          className="apple-card overflow-hidden rounded-[28px]"
        >
          {/* Bespoke Apple Optical Glass Hero Banner */}
          <div className="apple-hero-frame relative h-[152px] w-full">
            <img
              src={heroOrbitArt}
              alt=""
              aria-hidden="true"
              className="h-full w-full object-cover object-[center_32%] opacity-95"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/60 to-transparent" />
            <div className="absolute inset-x-0 bottom-3.5 flex items-center gap-3 px-5">
              <div className="h-11 w-11 shrink-0 overflow-hidden rounded-[13px] bg-[#08090C] shadow-[0_6px_18px_rgba(0,0,0,0.45)] ring-1 ring-white/20">
                <img src="./icon-192.png" alt="All in One" className="h-full w-full object-cover" />
              </div>
              <div className="min-w-0 text-left">
                <h1 className="text-[19px] font-semibold leading-tight tracking-[-0.025em] text-[#F5F5F7]">
                  {isAddingDevice ? bi('添加账号', 'Add Account') : 'All in One'}
                </h1>
                <p className="mt-0.5 truncate text-[11.5px] font-medium text-white/65">
                  {bi('跨设备端到端加密 AI 总控', 'End-to-End Encrypted AI Control')}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3.5 p-5 sm:p-6">
          {/* Apple Segmented Control */}
          {isAccountTab && (
            <div className="grid grid-cols-2 gap-1 rounded-[12px] bg-black/[0.05] p-[3px] dark:bg-white/[0.065]">
              <button
                type="button"
                onClick={() => switchAuthMode('login')}
                className={`flex items-center justify-center gap-1.5 rounded-[9.5px] py-2 text-[12.5px] font-semibold transition ${
                  mode === 'login'
                    ? 'bg-white text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.09)] dark:bg-[#2C2C32] dark:text-[#F5F5F7]'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#A1A1A6] dark:hover:text-[#F5F5F7]'
                }`}
              >
                <span>{bi('登录', 'Sign In')}</span>
              </button>
              <button
                type="button"
                onClick={() => switchAuthMode('register')}
                className={`flex items-center justify-center gap-1.5 rounded-[9.5px] py-2 text-[12.5px] font-semibold transition ${
                  mode === 'register'
                    ? 'bg-white text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.09)] dark:bg-[#2C2C32] dark:text-[#F5F5F7]'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#A1A1A6] dark:hover:text-[#F5F5F7]'
                }`}
              >
                <span>{bi('注册', 'Sign Up')}</span>
              </button>
            </div>
          )}

          {/* Account Login Form */}
          {mode === 'login' && (
            <>
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A6]">
                  {emailEnabled ? bi('用户名 / 邮箱', 'Username / Email') : bi('用户名', 'Username')}
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={emailEnabled ? bi('输入用户名或已绑定邮箱', 'Enter username or linked email') : bi('输入你的用户名', 'Enter your username')}
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className={LOGIN_INPUT_CLS}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A6]">
                    {bi('密码', 'Password')}
                  </label>
                  {emailEnabled && (
                    <button
                      type="button"
                      onClick={() => {
                        switchAuthMode('reset')
                        if (username.includes('@') && !email) setEmail(username.trim())
                      }}
                      className="text-[11.5px] font-medium text-[#007AFF] hover:underline dark:text-[#0A84FF]"
                    >
                      {bi('忘记密码？', 'Forgot password?')}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={accountPassword}
                    onChange={(e) => {
                      setAccountPassword(e.target.value)
                      if (login2fa.required) {
                        setLogin2fa({ required: false, maskedEmail: '' })
                        setEmailCode('')
                      }
                    }}
                    placeholder={bi('输入账号密码', 'Enter password')}
                    autoComplete="current-password"
                    className={`${LOGIN_INPUT_CLS} pr-10`}
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? bi('隐藏密码', 'Hide password') : bi('显示密码', 'Show password')}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1.5 text-[#86868B] transition hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {login2fa.required && (
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A6]">
                    {login2fa.maskedEmail
                      ? bi(`邮箱验证码（${login2fa.maskedEmail}）`, `Email Code (${login2fa.maskedEmail})`)
                      : bi('邮箱二次验证码', 'Email 2FA Code')}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      autoFocus
                      value={emailCode}
                      onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder={bi('6 位登录验证码', '6-digit login code')}
                      autoComplete="one-time-code"
                      className={`${LOGIN_INPUT_CLS} min-w-0 flex-1 border-[#007AFF] font-mono tracking-widest placeholder:font-sans placeholder:tracking-normal dark:border-[#0A84FF]`}
                    />
                    <button
                      type="button"
                      disabled={loading || codeCooldown > 0}
                      onClick={async () => {
                        setError('')
                        setInfoMsg('')
                        setLoading(true)
                        try {
                          const res = await loginAccount(serverUrl, {
                            username: username.trim(),
                            password: accountPassword,
                          })
                          if (res.cooldownSec > 0) setCodeCooldown(res.cooldownSec)
                          if (res.error) setError(res.error)
                          else if (res.message) setInfoMsg(res.message)
                        } catch (err) {
                          setError(String(err?.message || err))
                        } finally {
                          setLoading(false)
                        }
                      }}
                      className="shrink-0 rounded-[14px] border border-[#007AFF]/30 bg-[#007AFF]/10 px-3 py-2.5 text-xs font-semibold text-[#007AFF] disabled:opacity-55 dark:border-[#0A84FF]/35 dark:bg-[#0A84FF]/16 dark:text-[#409CFF]"
                    >
                      {codeCooldown > 0 ? `${codeCooldown}s` : bi('重发', 'Resend')}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Account Open Registration Form */}
          {mode === 'register' && (
            <>
              {showFirstAdminNotice && (
                <div className="flex items-start gap-2 rounded-[14px] border border-[#007AFF]/25 bg-[#007AFF]/[0.07] px-3 py-2 text-[11.5px] leading-relaxed text-[#0055B3] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/[0.12] dark:text-[#70B8FF]">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    {bi(
                      '首次部署：注册的第一个账号将自动成为管理员',
                      'First-time setup: the first account created becomes the admin',
                    )}
                  </span>
                </div>
              )}

              {needsBootstrapToken && (
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">
                    <KeyRound className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" />
                    <span>{bi('管理员初始化密钥 (ADMIN_BOOTSTRAP_TOKEN)', 'Admin Bootstrap Token')}</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showBootstrapToken ? 'text' : 'password'}
                      value={bootstrapToken}
                      onChange={(e) => setBootstrapToken(e.target.value)}
                      placeholder={bi('输入服务器配置的初始化密钥', 'Enter server bootstrap token')}
                      autoComplete="off"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      className={`${LOGIN_INPUT_CLS} pr-10 font-mono placeholder:font-sans`}
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setShowBootstrapToken((v) => !v)}
                      aria-label={showBootstrapToken ? bi('隐藏初始化密钥', 'Hide bootstrap token') : bi('显示初始化密钥', 'Show bootstrap token')}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-[#8E8E93] transition hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]"
                    >
                      {showBootstrapToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              {dailyCapReached && (
                <div className="flex items-start gap-2 rounded-[14px] border border-[#FF9500]/30 bg-[#FF9500]/[0.09] px-3 py-2 text-[11.5px] leading-relaxed text-[#9A5B00] dark:border-[#FF9F0A]/35 dark:bg-[#FF9F0A]/[0.14] dark:text-[#FFD170]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF9500] dark:text-[#FF9F0A]" />
                  <span>
                    {bi(
                      `今日新用户注册名额已满（每日上限 ${bootstrapStatus.dailyRegistrationLimit} 人），请明天再试`,
                      `Today's sign-up limit reached (${bootstrapStatus.dailyRegistrationLimit}/day). Please try again tomorrow.`,
                    )}
                  </span>
                </div>
              )}

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">
                  <User className="h-3.5 w-3.5 text-[#8E8E93]" />
                  <span>{bi('用户名', 'Username')}</span>
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={bi('3~32 位字母、数字或下划线', '3-32 letters, numbers, or _')}
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className={LOGIN_INPUT_CLS}
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center gap-1 text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">
                    <Lock className="h-3.5 w-3.5 text-[#8E8E93]" />
                    <span>{bi('密码', 'Password')}</span>
                  </label>
                  <input
                    type="password"
                    value={accountPassword}
                    onChange={(e) => setAccountPassword(e.target.value)}
                    placeholder={bi('至少 8 位', 'At least 8 chars')}
                    autoComplete="new-password"
                    className={`${LOGIN_INPUT_CLS} px-3`}
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1 text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">
                    <span>{bi('确认密码', 'Confirm Password')}</span>
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={bi('再次输入', 'Re-enter password')}
                    autoComplete="new-password"
                    className={`${LOGIN_INPUT_CLS} px-3`}
                  />
                </div>
              </div>

              {emailEnabled && (
                <div className="space-y-2">
                  <div>
                    <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5 text-[#8E8E93]" />
                        <span>{bi('绑定邮箱', 'Email')}</span>
                      </span>
                      <span className="text-[11px] font-normal text-[#8E8E93]">{bi('选填', 'Optional')}</span>
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={bi('输入邮箱地址', 'Email address')}
                      autoComplete="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      className={LOGIN_INPUT_CLS}
                    />
                  </div>

                  {email.trim().length > 0 && (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={emailCode}
                        onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder={bi('6 位邮箱验证码', '6-digit email code')}
                        autoComplete="one-time-code"
                        className={`${LOGIN_INPUT_CLS} min-w-0 flex-1 font-mono tracking-widest placeholder:font-sans placeholder:tracking-normal`}
                      />
                      <button
                        type="button"
                        disabled={codeSending || codeCooldown > 0 || dailyCapReached}
                        onClick={() => handleSendEmailCode('register')}
                        className="shrink-0 rounded-[14px] border border-[#007AFF]/30 bg-[#007AFF]/10 px-3 py-2.5 text-xs font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/15 disabled:opacity-55 dark:border-[#0A84FF]/35 dark:bg-[#0A84FF]/16 dark:text-[#409CFF]"
                      >
                        {codeSending
                          ? bi('发送中...', 'Sending...')
                          : codeCooldown > 0
                            ? `${codeCooldown}s`
                            : bi('获取验证码', 'Send Code')}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Forgot Password / Email OTP Reset Form */}
          {mode === 'reset' && (
            <>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" />
                  <span>{bi('通过邮箱重置密码', 'Reset Password via Email')}</span>
                </span>
                <button
                  type="button"
                  onClick={() => switchAuthMode('login')}
                  className="text-xs font-medium text-[#007AFF] hover:underline dark:text-[#409CFF]"
                >
                  {bi('返回登录', 'Back to Sign In')}
                </button>
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">
                  <Mail className="h-3.5 w-3.5 text-[#8E8E93]" />
                  <span>{bi('已绑定邮箱', 'Linked Email')}</span>
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={bi('输入账号绑定的邮箱地址', 'Enter your linked email address')}
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className={LOGIN_INPUT_CLS}
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={emailCode}
                  onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder={bi('6 位邮箱验证码', '6-digit email code')}
                  autoComplete="one-time-code"
                  className={`${LOGIN_INPUT_CLS} min-w-0 flex-1 font-mono tracking-widest placeholder:font-sans placeholder:tracking-normal`}
                />
                <button
                  type="button"
                  disabled={codeSending || codeCooldown > 0}
                  onClick={() => handleSendEmailCode('reset')}
                  className="shrink-0 rounded-[14px] border border-[#007AFF]/30 bg-[#007AFF]/10 px-3 py-2.5 text-xs font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/15 disabled:opacity-55 dark:border-[#0A84FF]/35 dark:bg-[#0A84FF]/16 dark:text-[#409CFF]"
                >
                  {codeSending
                    ? bi('发送中...', 'Sending...')
                    : codeCooldown > 0
                      ? `${codeCooldown}s`
                      : bi('获取验证码', 'Send Code')}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center gap-1 text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">
                    <Lock className="h-3.5 w-3.5 text-[#8E8E93]" />
                    <span>{bi('新密码', 'New Password')}</span>
                  </label>
                  <input
                    type="password"
                    value={accountPassword}
                    onChange={(e) => setAccountPassword(e.target.value)}
                    placeholder={bi('至少 8 位', 'At least 8 chars')}
                    autoComplete="new-password"
                    className={`${LOGIN_INPUT_CLS} px-3`}
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1 text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">
                    <span>{bi('确认新密码', 'Confirm Password')}</span>
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={bi('再次输入', 'Re-enter password')}
                    autoComplete="new-password"
                    className={`${LOGIN_INPUT_CLS} px-3`}
                  />
                </div>
              </div>
            </>
          )}

          {/* Collapsible 1-line PC setup tip (hidden inside Desktop App since bridge is built in) */}
          {!isDesktopApp && (
          <div className="rounded-[16px] border border-black/[0.06] bg-black/[0.025] dark:border-white/[0.08] dark:bg-white/[0.03]">
            <button
              type="button"
              onClick={() => setShowSetupGuide((v) => !v)}
              className="flex w-full items-center justify-between px-3 py-2 text-left text-[11.5px] font-medium text-[#6E6E73] dark:text-[#98989D]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" />
                <span>{bi('电脑端绑定命令', 'PC Bridge Setup Command')}</span>
              </span>
              {showSetupGuide ? <ChevronUp className="h-3.5 w-3.5 text-[#8E8E93]" /> : <ChevronDown className="h-3.5 w-3.5 text-[#8E8E93]" />}
            </button>
            {showSetupGuide && (
              <div className="border-t border-black/[0.06] px-3 pt-2 pb-2.5 text-[11px] leading-relaxed text-[#6E6E73] dark:border-white/[0.08] dark:text-[#98989D]">
                <div className="mb-1.5 flex items-center justify-end">
                  <div className="inline-flex shrink-0 rounded-[9px] bg-black/[0.06] p-0.5 text-[10px] dark:bg-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setOsTab('win')}
                      className={`rounded-[7px] px-2 py-0.5 font-medium ${
                        osTab === 'win'
                          ? 'bg-white text-[#1D1D1F] shadow-2xs dark:bg-[#2C2C2E] dark:text-white'
                          : 'text-[#6E6E73] dark:text-[#98989D]'
                      }`}
                    >
                      Win
                    </button>
                    <button
                      type="button"
                      onClick={() => setOsTab('unix')}
                      className={`rounded-[7px] px-2 py-0.5 font-medium ${
                        osTab === 'unix'
                          ? 'bg-white text-[#1D1D1F] shadow-2xs dark:bg-[#2C2C2E] dark:text-white'
                          : 'text-[#6E6E73] dark:text-[#98989D]'
                      }`}
                    >
                      Mac/Linux
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 rounded-[12px] bg-[#141417] px-2.5 py-2 font-mono text-[10.5px] text-[#F5F5F7] ring-1 ring-white/[0.08]">
                  <span className="flex-1 select-all break-all">
                    {activeSetupCmd || bi('服务器地址格式无效，无法生成绑定命令', 'Invalid server URL')}
                  </span>
                  <button
                    type="button"
                    disabled={!activeSetupCmd}
                    onClick={handleCopySetupCmd}
                    className="shrink-0 rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20 disabled:opacity-40"
                    title={bi('复制命令', 'Copy command')}
                  >
                    {copiedCmd ? <Check className="h-3.5 w-3.5 text-[#30D158]" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            )}
          </div>
          )}

          {/* Server URL switcher */}
          <div>
            <button
              type="button"
              onClick={() => setShowAdvancedServer((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]"
            >
              <Server className="h-3 w-3" />
              <span>
                {bi('服务器：', 'Server: ')}
                {/^http:\/\//i.test(effectiveServer)
                  ? effectiveServer
                  : effectiveServer.replace(/^https:\/\//i, '')}
              </span>
              {showAdvancedServer ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
            {showAdvancedServer && (
              <div className="mt-1.5 flex items-center gap-1.5">
                <input
                  type="url"
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder={detectDefaultServerUrl()}
                  className="min-w-0 flex-1 rounded-[12px] border border-black/[0.08] bg-black/[0.03] px-3 py-2 text-xs text-[#1D1D1F] placeholder:text-[#8E8E93] outline-none transition focus:border-[#007AFF] focus:bg-white dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#F5F5F7] dark:placeholder:text-[#636366] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C20]"
                />
                <button
                  type="button"
                  onClick={() => setServerUrl(detectDefaultServerUrl())}
                  className="shrink-0 rounded-[12px] px-2.5 py-2 text-[11px] font-medium text-[#007AFF] hover:bg-[#007AFF]/10 dark:text-[#409CFF] dark:hover:bg-[#0A84FF]/15"
                >
                  {t('common.default')}
                </button>
              </div>
            )}
          </div>

          {infoMsg && (
            <div className="rounded-[14px] bg-[#34C759]/[0.1] px-3 py-2 text-xs text-[#1B7A34] dark:bg-[#30D158]/[0.14] dark:text-[#6EE78F]">
              {infoMsg}
            </div>
          )}

          {error && (
            <div className="rounded-[14px] bg-[#FF3B30]/[0.1] px-3 py-2 text-xs text-[#C92A22] dark:bg-[#FF453A]/[0.14] dark:text-[#FF8A80]">
              {error}
            </div>
          )}

          {/* Submit & OAuth Actions */}
          <button
            type="submit"
            disabled={loading || githubAuth.starting || (mode === 'register' && dailyCapReached)}
            className="apple-btn-primary flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-[14px] font-semibold disabled:opacity-55"
          >
            <span>
              {loading
                ? bi('验证中...', 'Verifying...')
                : mode === 'login'
                  ? bi('登录', 'Sign In')
                  : mode === 'register'
                    ? bi('注册', 'Sign Up')
                    : bi('重置密码', 'Reset Password')}
            </span>
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>

          {isAccountTab && githubEnabled && (
            <div className="space-y-2.5 pt-0.5">
              <div className="flex items-center gap-3 text-[11px] text-[#86868B]">
                <span className="h-px flex-1 bg-black/[0.07] dark:bg-white/[0.08]" />
                <span>{bi('或', 'or')}</span>
                <span className="h-px flex-1 bg-black/[0.07] dark:bg-white/[0.08]" />
              </div>

              {githubAuth.pending ? (
                <div className="space-y-2 rounded-[16px] border border-[#007AFF]/25 bg-[#007AFF]/[0.07] p-3 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/[0.12]">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#007AFF] dark:text-[#64D2FF]">
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                    <span>{bi('请在浏览器中完成 GitHub 授权…', 'Finish GitHub authorization in your browser…')}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <a
                      href={githubAuth.authorizeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#007AFF] hover:underline dark:text-[#409CFF]"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>{bi('重新打开授权页', 'Reopen auth page')}</span>
                    </a>
                    <button
                      type="button"
                      onClick={cancelGithubOAuth}
                      className="rounded-full px-2.5 py-0.5 text-[11.5px] font-medium text-[#6E6E73] hover:bg-black/[0.05] dark:text-[#A1A1A6] dark:hover:bg-white/[0.08]"
                    >
                      {t('common.cancel')}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={loading || githubAuth.starting}
                  onClick={() => void handleStartGithubLogin()}
                  className="flex w-full items-center justify-center gap-2 rounded-full border border-black/[0.09] bg-[#1D1D1F] py-2.5 text-[13.5px] font-semibold text-white transition hover:opacity-90 active:scale-[0.985] disabled:opacity-55 dark:border-white/[0.12] dark:bg-[#F5F5F7] dark:text-[#1D1D1F]"
                >
                  {githubAuth.starting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <GithubMark className="h-4 w-4" />
                  )}
                  <span>
                    {githubAuth.starting
                      ? bi('正在连接 GitHub...', 'Connecting to GitHub...')
                      : mode === 'register'
                        ? bi('使用 GitHub 一键注册 / 登录', 'Continue with GitHub')
                        : bi('使用 GitHub 一键登录', 'Continue with GitHub')}
                  </span>
                </button>
              )}
            </div>
          )}
          </div>
        </form>
      </div>
    </div>
  )
}
