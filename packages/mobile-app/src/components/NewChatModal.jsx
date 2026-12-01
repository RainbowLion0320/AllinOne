import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { APP_LIST, APP_META } from '@allinone/shared'
import { ChevronRight, ExternalLink, FolderOpen, Loader2, QrCode, SlidersHorizontal, Sparkles, X } from 'lucide-react'
import { VendorIcon, formatEffortLabel } from './VendorIcon.jsx'
import { useI18n } from '../lib/i18n.jsx'

const ModelPickerSheet = React.lazy(() =>
  import('./ModelPickerSheet.jsx').then((m) => ({ default: m.ModelPickerSheet })),
)

export function NewChatModal({
  open,
  scopeKey = '',
  initialCwd = '',
  initialApp = '',
  onClose,
  workspaces,
  appsStatus,
  modelsCatalog = {},
  workbuddySetup = null,
  onSetupWorkbuddy = null,
  zcodeSetup = null,
  onSetupZcode = null,
  onCreate,
}) {
  const { lang, bi, t } = useI18n()
  const [app, setApp] = useState('dsh')
  const [cwd, setCwd] = useState(initialCwd || '')
  const [title, setTitle] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')

  const [model, setModel] = useState('')
  const [provider, setProvider] = useState('')
  const [reasoningEffort, setReasoningEffort] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const prevOpenRef = useRef(false)
  const prevScopeKeyRef = useRef(scopeKey)
  const userClearedCwdRef = useRef(false)
  const userPickedModelRef = useRef(false)
  const syncedModelAppRef = useRef('')
  const cwdRef = useRef(cwd)
  cwdRef.current = cwd
  const appRef = useRef(app)
  appRef.current = app

  const detectedApps = useMemo(() => {
    return APP_LIST.filter((id) => {
      const st = appsStatus.find((a) => a.app === id)
      return Boolean(st?.available || st?.writable)
    })
  }, [appsStatus])

  const visibleApps = detectedApps.length > 0 ? detectedApps : APP_LIST

  const appCatalog = modelsCatalog?.[app] || null
  const appModels = appCatalog?.models || []

  useEffect(() => {
    if (prevScopeKeyRef.current !== scopeKey) {
      prevScopeKeyRef.current = scopeKey
      userClearedCwdRef.current = false
      setCwd('')
      setPickerOpen(false)
    }
  }, [scopeKey])

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current
    prevOpenRef.current = open
    if (!open) {
      userClearedCwdRef.current = false
      userPickedModelRef.current = false
      syncedModelAppRef.current = ''
      setCwd('')
      setTitle('')
      setCreateError('')
      setPickerOpen(false)
      return
    }

    if (justOpened) {
      userClearedCwdRef.current = false
      userPickedModelRef.current = false
      syncedModelAppRef.current = ''
      setCreateError('')
      setPickerOpen(false)
      if (initialCwd) {
        setCwd(initialCwd)
      } else if (workspaces?.[0]?.path) {
        setCwd(workspaces[0].path)
      } else {
        setCwd('')
      }
      if (initialApp && visibleApps.includes(initialApp)) {
        setApp(initialApp)
      } else {
        const curReady =
          visibleApps.includes(appRef.current) &&
          appsStatus.find((a) => a.app === appRef.current && a.writable)
        if (!curReady) {
          const firstWritable = visibleApps.find((id) =>
            appsStatus.find((a) => a.app === id && a.writable),
          )
          setApp(firstWritable || visibleApps[0] || 'dsh')
        }
      }
      return
    }

    if (detectedApps.length > 0 && !detectedApps.includes(appRef.current)) {
      const firstWritable = detectedApps.find((id) =>
        appsStatus.find((a) => a.app === id && a.writable),
      )
      setApp(firstWritable || detectedApps[0])
    }

    if (!userClearedCwdRef.current && !cwdRef.current && workspaces?.[0]?.path) {
      setCwd(workspaces[0].path)
    }
  }, [open, initialApp, initialCwd, workspaces, appsStatus, detectedApps, visibleApps])

  // Sync default model/provider/effort whenever app switches or catalog arrives (never clobber user's manual pick)
  useEffect(() => {
    if (!open) return
    const appChanged = syncedModelAppRef.current !== app
    if (!appChanged && userPickedModelRef.current) return
    syncedModelAppRef.current = app
    if (appChanged) {
      userPickedModelRef.current = false
    }
    const defModel = appCatalog?.defaultModel || appModels[0]?.id || ''
    const defProvider = appCatalog?.defaultProvider || ''
    const matched =
      appModels.find((m) => m.id === defModel && (!defProvider || !m.provider || m.provider === defProvider)) ||
      appModels.find((m) => m.id === defModel) ||
      appModels[0]
    setModel(matched?.id || defModel)
    setProvider(matched?.provider || defProvider)
    const allowed = matched?.efforts || []
    const defEffort = appCatalog?.defaultEffort || matched?.defaultEffort || ''
    setReasoningEffort(allowed.length === 0 ? '' : allowed.includes(defEffort) ? defEffort : allowed[0] || '')
  }, [open, app, appCatalog])

  const activeModelObj = useMemo(() => {
    return (
      appModels.find((m) => m.id === model && (!provider || !m.provider || m.provider === provider)) ||
      appModels.find((m) => m.id === model) ||
      null
    )
  }, [appModels, model, provider])

  if (!open) return null

  const activeEfforts = activeModelObj?.efforts || []
  const selectedAppMeta = APP_META[app] || APP_META.dsh
  const selectedAppStatus = appsStatus.find((a) => a.app === app)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setCreating(true)
    setCreateError('')
    try {
      await onCreate({
        app,
        cwd: cwd.trim(),
        title: title.trim(),
        model: model || undefined,
        provider: provider || undefined,
        reasoningEffort: activeEfforts.length > 0 ? reasoningEffort || undefined : undefined,
      })
      setTitle('')
      onClose()
    } catch (err) {
      setCreateError(String(err?.message || err))
    } finally {
      setCreating(false)
    }
  }

  return (
    <>
      <div
        className="animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[6px] sm:items-center"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="apple-sheet animate-sheet-in pb-safe max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[28px] p-5 sm:rounded-[28px]"
        >
          <div className="mb-3.5 flex items-center justify-between">
            <h3 className="text-[16px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">{t('common.newChat')}</h3>
            <button
              type="button"
              onClick={onClose}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-black/[0.06] text-[#6E6E73] transition hover:bg-black/[0.1] hover:text-[#1D1D1F] dark:bg-white/[0.1] dark:text-[#AEAEB2] dark:hover:bg-white/[0.16] dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Dynamic app selector (only shows detected tools; falls back to all 4 if none detected) */}
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-[#6E6E73] dark:text-[#98989D]">
                  {bi('应用', 'Tool')}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#1D1D1F] dark:text-[#E5E5EA]">
                  <span>{selectedAppMeta.shortName}</span>
                  {!selectedAppStatus?.writable && (
                    <>
                      <span className="text-black/20 dark:text-white/20">·</span>
                      <span className={selectedAppStatus?.available ? 'text-[#FF9500] dark:text-[#FF9F0A]' : 'text-[#8E8E93]'}>
                        {selectedAppStatus?.available ? bi('只读', 'Read-only') : bi('未就绪', 'Unavailable')}
                      </span>
                    </>
                  )}
                </span>
              </div>
              {visibleApps.length === 1 ? (
                <div
                  className="flex items-center justify-between rounded-[16px] border px-3.5 py-2.5"
                  style={{
                    backgroundColor: `${selectedAppMeta.color}14`,
                    borderColor: `${selectedAppMeta.color}55`,
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <VendorIcon app={visibleApps[0]} size={20} />
                    <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {selectedAppMeta.name}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D]">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        selectedAppStatus?.writable
                          ? 'bg-[#34C759] dark:bg-[#30D158]'
                          : selectedAppStatus?.available
                            ? 'bg-[#FF9500] dark:bg-[#FF9F0A]'
                            : 'bg-[#8E8E93]/50'
                      }`}
                    />
                    <span>
                      {selectedAppStatus?.writable
                        ? bi('就绪', 'Ready')
                        : selectedAppStatus?.available
                          ? bi('只读', 'Read-only')
                          : bi('未就绪', 'Unavailable')}
                    </span>
                  </span>
                </div>
              ) : (
                <div
                  className="grid gap-2"
                  style={{ gridTemplateColumns: `repeat(${visibleApps.length}, minmax(0, 1fr))` }}
                >
                  {visibleApps.map((appId) => {
                    const meta = APP_META[appId]
                    const status = appsStatus.find((a) => a.app === appId)
                    const selected = app === appId
                    return (
                      <button
                        key={appId}
                        type="button"
                        title={`${meta.name} (${status?.writable ? bi('可读写', 'Read/Write') : status?.available ? bi('仅只读', 'Read-only') : bi('未就绪', 'Unavailable')})`}
                        aria-label={meta.name}
                        onClick={() => setApp(appId)}
                        className={`relative flex h-12 items-center justify-center rounded-[15px] border transition active:scale-95 ${
                          selected
                            ? 'shadow-xs'
                            : 'border-black/[0.07] bg-black/[0.025] hover:bg-black/[0.05] dark:border-white/[0.08] dark:bg-white/[0.04] dark:hover:bg-white/[0.08]'
                        }`}
                        style={
                          selected
                            ? {
                                backgroundColor: `${meta.color}1C`,
                                borderColor: `${meta.color}88`,
                              }
                            : undefined
                        }
                      >
                        <VendorIcon app={appId} size={22} />
                        <span
                          className={`absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full ${
                            status?.writable
                              ? 'bg-[#34C759] dark:bg-[#30D158]'
                              : status?.available
                                ? 'bg-[#FF9500] dark:bg-[#FF9F0A]'
                                : 'bg-[#8E8E93]/50'
                          }`}
                        />
                      </button>
                    )
                  })}
                </div>
              )}
              {appsStatus.length > 0 && detectedApps.length === 0 && (
                <p className="mt-1.5 text-[11px] text-[#FF9500] dark:text-[#FF9F0A]">
                  {bi(
                    '当前电脑未检测到已安装的 AI 工具，安装后会自动出现。',
                    'No installed AI tools detected on this computer yet.',
                  )}
                </p>
              )}
            </div>

            {/* Model & Reasoning Effort Selector (per-app native rules) */}
            <div className="rounded-[18px] border border-black/[0.06] bg-black/[0.025] p-3 dark:border-white/[0.08] dark:bg-white/[0.03]">
              <div className="mb-2 flex items-center">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" />
                  {bi('模型', 'Model')}
                </span>
              </div>

              <button
                type="button"
                disabled={appModels.length === 0}
                onClick={() => setPickerOpen(true)}
                className="flex w-full items-center justify-between gap-2 rounded-[13px] border border-black/[0.07] bg-white px-3 py-2 text-left transition hover:border-[#007AFF]/45 disabled:opacity-60 dark:border-white/[0.09] dark:bg-[#1C1C20] dark:hover:border-[#0A84FF]/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {activeModelObj?.name || model || bi('默认模型', 'Default Model')}
                  </div>
                  {activeModelObj?.providerName && (
                    <div className="text-[10.5px] text-[#8E8E93]">
                      {activeModelObj.providerName}
                    </div>
                  )}
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#8E8E93]" />
              </button>

              {activeEfforts.length > 0 && (
                <div className="mt-2.5">
                  <div className="mb-1.5 flex items-center gap-1 text-[11px] text-[#8E8E93]">
                    <Sparkles className="h-3 w-3 text-[#007AFF] dark:text-[#0A84FF]" />
                    <span>{bi('推理强度', 'Reasoning Effort')}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeEfforts.map((eff) => {
                      const active = reasoningEffort === eff
                      return (
                        <button
                          key={eff}
                          type="button"
                          onClick={() => {
                            userPickedModelRef.current = true
                            setReasoningEffort(eff)
                          }}
                          className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition active:scale-95 ${
                            active
                              ? 'bg-[#007AFF] text-white shadow-2xs dark:bg-[#0A84FF]'
                              : 'border border-black/[0.08] bg-white text-[#6E6E73] dark:border-white/[0.1] dark:bg-[#1C1C20] dark:text-[#AEAEB2]'
                          }`}
                        >
                          {formatEffortLabel(eff, lang)}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Workspace picker */}
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">
                <FolderOpen className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" />
                {bi('工作目录', 'Working Directory')}
              </label>
              <input
                type="text"
                value={cwd}
                onChange={(e) => {
                  const val = e.target.value
                  userClearedCwdRef.current = val === ''
                  setCwd(val)
                }}
                placeholder={bi('默认目录', 'Default directory')}
                className="w-full rounded-[13px] border border-black/[0.08] bg-black/[0.025] px-3 py-2 font-mono text-xs text-[#1D1D1F] outline-none transition focus:border-[#007AFF] focus:bg-white dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#F5F5F7] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C20]"
              />
              {workspaces?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {workspaces.slice(0, 6).map((w) => (
                    <button
                      key={w.id || w.path}
                      type="button"
                      onClick={() => {
                        userClearedCwdRef.current = false
                        setCwd(w.path)
                      }}
                      className="rounded-full bg-black/[0.05] px-2.5 py-1 text-[11px] text-[#6E6E73] transition hover:bg-black/[0.09] hover:text-[#1D1D1F] dark:bg-white/[0.07] dark:text-[#AEAEB2] dark:hover:bg-white/[0.12] dark:hover:text-white"
                    >
                      {w.title || w.name || w.path}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Optional title */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">
                {bi('标题（可选）', 'Title (optional)')}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={bi('自动命名', 'Auto-generated')}
                className="w-full rounded-[13px] border border-black/[0.08] bg-black/[0.025] px-3 py-2 text-xs text-[#1D1D1F] outline-none transition focus:border-[#007AFF] focus:bg-white dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#F5F5F7] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C20]"
              />
            </div>

            {app === 'workbuddy' && !selectedAppStatus?.writable && onSetupWorkbuddy && (
              <div className="rounded-[16px] border border-[#34C759]/30 bg-[#34C759]/[0.07] p-3 text-xs dark:border-[#30D158]/30 dark:bg-[#30D158]/[0.1]">
                <div className="mb-2 text-[11.5px] leading-relaxed text-[#1D1D1F] dark:text-[#E5E5EA]">
                  {workbuddySetup?.status === 'working'
                    ? bi('正在后台自动安装官方原生引擎并拉起登录页，全程无需命令行…', 'Installing official WorkBuddy CLI & launching sign-in…')
                    : workbuddySetup?.status === 'awaiting_login'
                      ? bi('请在弹出的腾讯官方页面完成微信扫码确认，授权成功后自动解锁。', 'Finish QR sign-in on the official page to unlock automatically.')
                      : bi('WorkBuddy 当前处于只读同步模式。点击下方按钮自动补装官方引擎并微信扫码一次，即可解锁远程新建与发消息（与桌面端共用额度）。', 'WorkBuddy is currently read-only. Click below to auto-install and sign in once with the same account & shared quota.')}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {workbuddySetup?.status === 'awaiting_login' && workbuddySetup?.authUrl ? (
                    <a
                      href={workbuddySetup.authUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#34C759] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2DB84E] dark:bg-[#30D158] dark:text-[#0A0A0C]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>{bi('打开官方授权页', 'Open Sign-In Page')}</span>
                    </a>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={workbuddySetup?.status === 'working'}
                        onClick={() => onSetupWorkbuddy('internal')}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#34C759] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2DB84E] disabled:opacity-60 dark:bg-[#30D158] dark:text-[#0A0A0C]"
                      >
                        {workbuddySetup?.status === 'working' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <QrCode className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {workbuddySetup?.status === 'working'
                            ? bi('正在配置…', 'Setting up…')
                            : selectedAppStatus?.cliInstalled
                              ? bi('一键微信扫码登录', '1-Click QR Sign-In')
                              : bi('一键启用 WorkBuddy', '1-Click Enable WorkBuddy')}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={workbuddySetup?.status === 'working'}
                        onClick={() => onSetupWorkbuddy('external')}
                        className="rounded-full border border-black/[0.1] px-2.5 py-1.5 text-[11px] font-medium text-[#6E6E73] hover:bg-black/[0.04] dark:border-white/[0.12] dark:text-[#98989D] dark:hover:bg-white/[0.06]"
                      >
                        {bi('国际版登录', 'Global Sign-In')}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {app === 'zcode' && !selectedAppStatus?.writable && onSetupZcode && (
              <div className="rounded-[16px] border border-black/[0.08] bg-black/[0.025] p-3 text-xs dark:border-white/[0.09] dark:bg-white/[0.04]">
                <div className="mb-2 text-[11.5px] leading-relaxed text-[#1D1D1F] dark:text-[#E5E5EA]">
                  {zcodeSetup?.status === 'working'
                    ? bi('正在生成智谱官方登录授权链接，请稍候…', 'Launching official ZCode browser sign-in…')
                    : zcodeSetup?.status === 'awaiting_login'
                      ? bi('请在弹出的智谱官方页面完成登录确认，授权成功后自动解锁。', 'Finish browser sign-in on the official page to unlock automatically.')
                      : bi('智谱 ZCode 当前处于只读同步模式。点击下方按钮通过官方浏览器完成一次登录授权，即可解锁远程新建与发消息（与桌面端共享本地会话）。', 'ZCode is currently in read-only sync mode. Complete one-time browser authorization below to unlock remote chat.')}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {zcodeSetup?.status === 'awaiting_login' && zcodeSetup?.authUrl ? (
                    <a
                      href={zcodeSetup.authUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#333336] dark:bg-[#F5F5F7] dark:text-[#1D1D1F]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>{bi('打开智谱授权页', 'Open Sign-In Page')}</span>
                    </a>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={zcodeSetup?.status === 'working'}
                        onClick={() => onSetupZcode('internal')}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#333336] disabled:opacity-60 dark:bg-[#F5F5F7] dark:text-[#1D1D1F]"
                      >
                        {zcodeSetup?.status === 'working' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ExternalLink className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {zcodeSetup?.status === 'working'
                            ? bi('正在授权…', 'Authorizing…')
                            : bi('一键智谱 BigModel 登录', 'Sign in BigModel')}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={zcodeSetup?.status === 'working'}
                        onClick={() => onSetupZcode('external')}
                        className="rounded-full border border-black/[0.1] px-2.5 py-1.5 text-[11px] font-medium text-[#6E6E73] hover:bg-black/[0.04] dark:border-white/[0.12] dark:text-[#98989D] dark:hover:bg-white/[0.06]"
                      >
                        {bi('Z.AI 国际版', 'Z.AI Global')}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {app === 'kimi' && !selectedAppStatus?.writable && (
              <div className="rounded-[16px] border border-[#007AFF]/25 bg-[#007AFF]/[0.06] p-3 text-xs text-[#1D1D1F] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/[0.12] dark:text-[#E5E5EA]">
                {bi(
                  'Kimi 桌面端当前未运行（历史只读）。请先在电脑上打开 Kimi 桌面端，All in One 会自动通过官方本地控制协议直连并解锁实时对话。',
                  'Kimi Desktop is currently closed (read-only history). Open Kimi Desktop on your computer to automatically unlock live chat.',
                )}
              </div>
            )}

            {createError && (
              <div className="rounded-[12px] bg-[#FF3B30]/[0.1] px-3 py-2 text-xs text-[#C92A22] dark:bg-[#FF453A]/[0.14] dark:text-[#FF8A80]">
                {createError}
              </div>
            )}

            <button
              type="submit"
              disabled={creating || ((app === 'workbuddy' || app === 'zcode' || app === 'kimi') && !selectedAppStatus?.writable)}
              className="apple-btn-primary flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-sm font-semibold active:scale-[0.98] disabled:opacity-55"
            >
              {creating && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{creating ? bi('创建中...', 'Creating...') : bi('开始对话', 'Start Chat')}</span>
            </button>
          </form>
        </div>
      </div>

      <Suspense fallback={null}>
        {pickerOpen && (
          <ModelPickerSheet
            open={pickerOpen}
            app={app}
            catalog={appCatalog}
            value={{ model, provider, reasoningEffort }}
            onClose={() => setPickerOpen(false)}
            onApply={(next) => {
              userPickedModelRef.current = true
              setModel(next.model || '')
              setProvider(next.provider || '')
              setReasoningEffort(next.reasoningEffort || '')
            }}
          />
        )}
      </Suspense>
    </>
  )
}
