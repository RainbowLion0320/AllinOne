import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ChevronsUpDown,
  Clock,
  Folder,
  Monitor,
  QrCode,
  RefreshCw,
  ScanLine,
  Settings,
  User,
  X,
} from 'lucide-react'
import { VendorQuotaRings } from './VendorQuotaRings.jsx'
import {
  SidebarSessionList,
  groupByProject,
  groupByTime,
  normalizeProjectKey,
} from './SidebarSessionList.jsx'
import { computeSidebarVendorLayout } from '../lib/sidebarVendors.js'
import { useI18n } from '../lib/i18n.jsx'
import { translate } from '../lib/i18n.js'

function getFilterTabs(lang) {
  return [
    { id: 'all', label: translate(lang, 'common.all'), color: '#007AFF' },
    { id: 'dsh', label: 'DeepSeek', color: '#007AFF' },
    { id: 'codex', label: 'ChatGPT', color: '#10A37F' },
    { id: 'claude', label: 'Claude', color: '#D97757' },
    { id: 'antigravity', label: 'Antigravity', color: '#0A84FF' },
    { id: 'workbuddy', label: 'WorkBuddy', color: '#30D158' },
    { id: 'zcode', label: 'ZCode', color: '#8E8E93' },
    { id: 'kimi', label: 'Kimi', color: '#0A84FF' },
  ]
}

function useIsDesktopViewport() {
  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true
    return window.matchMedia('(min-width: 1024px)').matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = (ev) => setIsDesktop(ev.matches)
    setIsDesktop(mq.matches)
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    }
    mq.addListener?.(onChange)
    return () => mq.removeListener?.(onChange)
  }, [])

  return isDesktop
}

export const SidebarDrawer = React.memo(function SidebarDrawer({
  open,
  onClose,
  sessions,
  appsStatus = [],
  activeSessionId,
  pendingApprovalSessionIds = null,
  onSelectSession,
  onGoHome,
  onNewChat,
  filterApp: controlledFilterApp,
  onFilterAppChange,
  onRefresh,
  refreshing,
  connState,
  bridgeOnline,
  activeDeviceName,
  username = '',
  isAdmin = false,
  isDesktopApp = false,
  isMacDesktop = false,
  hasUpdate = false,
  e2eeLocked = false,
  canShowMyQr = false,
  onShowMyQr = null,
  onQuickScan,
  onOpenSettings,
  onOpenDeviceSwitcher,
}) {
  const { lang, bi, t } = useI18n()
  const isDesktopViewport = useIsDesktopViewport()
  const [keepMountedAfterClose, setKeepMountedAfterClose] = useState(false)
  const [uncontrolledFilterApp, setUncontrolledFilterApp] = useState('all')
  const filterApp = controlledFilterApp ?? uncontrolledFilterApp
  const setFilterApp = useCallback(
    (next) => {
      if (typeof onFilterAppChange === 'function') onFilterAppChange(next)
      else setUncontrolledFilterApp(next)
    },
    [onFilterAppChange],
  )
  const [groupMode, setGroupMode] = useState(() => localStorage.getItem('allinone_group_mode') || 'project')
  const [expandedMap, setExpandedMap] = useState({})

  // Unmount heavy hidden mobile drawer body after slide-out animation completes so mobile background ticks cost 0ms
  useEffect(() => {
    if (isDesktopViewport || open) {
      setKeepMountedAfterClose(open)
      return undefined
    }
    const timer = setTimeout(() => setKeepMountedAfterClose(false), 260)
    return () => clearTimeout(timer)
  }, [open, isDesktopViewport])

  const shouldRenderContent = isDesktopViewport || open || keepMountedAfterClose

  useEffect(() => {
    try { localStorage.setItem('allinone_group_mode', groupMode) } catch {}
  }, [groupMode])

  const filtered = useMemo(() => {
    if (!shouldRenderContent) return []
    if (filterApp === 'all') return sessions
    return sessions.filter((s) => s.app === filterApp)
  }, [shouldRenderContent, sessions, filterApp])

  const { showFilterBar, allTab, visibleVendors, overflowVendors, soleQuotaTab } = useMemo(() => {
    const allTabs = getFilterTabs(lang)
    if (!shouldRenderContent) {
      return {
        showFilterBar: false,
        allTab: allTabs[0],
        visibleVendors: [],
        overflowVendors: [],
        soleQuotaTab: null,
      }
    }
    const layout = computeSidebarVendorLayout({
      vendorTabs: allTabs.slice(1),
      sessions,
      appsStatus,
    })
    return {
      showFilterBar: layout.showBar,
      allTab: allTabs[0],
      visibleVendors: layout.visibleVendors,
      overflowVendors: layout.overflowVendors,
      soleQuotaTab: layout.soleQuotaTab,
    }
  }, [shouldRenderContent, lang, sessions, appsStatus])

  const projectGroups = useMemo(
    () => (shouldRenderContent ? groupByProject(filtered, lang) : []),
    [shouldRenderContent, filtered, lang],
  )
  const timeGroups = useMemo(
    () => (shouldRenderContent ? groupByTime(filtered, lang) : []),
    [shouldRenderContent, filtered, lang],
  )

  const activeProjectKey = useMemo(() => {
    if (!shouldRenderContent) return ''
    const active = sessions.find((s) => s.id === activeSessionId)
    return active ? normalizeProjectKey(active).toLowerCase() : ''
  }, [shouldRenderContent, sessions, activeSessionId])

  const isProjectExpanded = useCallback(
    (group, index) => {
      if (group.key in expandedMap) return expandedMap[group.key]
      if (group.key === activeProjectKey) return true
      return index < 3
    },
    [expandedMap, activeProjectKey],
  )

  const toggleProject = useCallback((key, current) => {
    setExpandedMap((prev) => ({ ...prev, [key]: !current }))
  }, [])

  const allExpanded = projectGroups.length > 0 && projectGroups.every((g, idx) => isProjectExpanded(g, idx))

  const toggleAllProjects = () => {
    const target = !allExpanded
    const next = {}
    for (const g of projectGroups) next[g.key] = target
    setExpandedMap(next)
  }

  return (
    <>
      {/* Mobile Backdrop (hidden on desktop docked layout) */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/40 backdrop-blur-[6px] transition-opacity duration-200 lg:hidden ${
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Drawer Panel (slide-over on mobile, native translucent Apple sidebar on macOS desktop lg:) */}
      <aside
        aria-hidden={!shouldRenderContent}
        className={`fixed inset-y-0 left-0 z-50 flex w-[84%] max-w-[324px] flex-col shadow-2xl transition-[transform,visibility] duration-250 ease-out lg:static lg:inset-auto lg:z-auto lg:visible lg:pointer-events-auto lg:w-[288px] lg:max-w-none lg:shrink-0 lg:translate-x-0 lg:border-r lg:border-black/[0.07] lg:shadow-none lg:transition-none lg:dark:border-white/[0.08] ${
          isMacDesktop
            ? 'apple-sidebar-mac'
            : 'bg-[#F5F5F7] dark:bg-[#111114]'
        } ${
          open ? 'visible pointer-events-auto translate-x-0' : 'invisible pointer-events-none -translate-x-full'
        }`}
      >
        {shouldRenderContent && (
          <>
            {/* Top header (includes macOS traffic-light clearance & drag bar when running in Electron) */}
            <div
              className={`app-drag flex items-center justify-between px-4 pb-2.5 ${
                isMacDesktop ? 'pt-10' : 'pt-safe'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  onGoHome?.()
                  onClose()
                }}
                title={bi('回到主界面', 'Back to home')}
                className="app-no-drag flex min-w-0 items-center gap-2.5 rounded-xl py-0.5 pr-2 text-left transition hover:opacity-80 active:scale-[0.98]"
              >
                <img
                  src="./icon-192.png"
                  alt="All in One"
                  className="h-7 w-7 rounded-[9px] bg-[#0A0A0C] shadow-xs ring-1 ring-black/10 dark:ring-white/14"
                />
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold leading-tight tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                    All in One
                  </div>
                </div>
              </button>

              <div className="app-no-drag flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={onRefresh}
                  title={bi('刷新会话列表', 'Refresh conversations')}
                  aria-label={bi('刷新会话列表', 'Refresh conversations')}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#6E6E73] transition hover:bg-black/[0.05] hover:text-[#1D1D1F] active:scale-95 dark:text-[#A1A1A6] dark:hover:bg-white/[0.08] dark:hover:text-[#F5F5F7]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-[#007AFF] dark:text-[#0A84FF]' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={bi('关闭侧边栏', 'Close sidebar')}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#6E6E73] transition hover:bg-black/[0.05] hover:text-[#1D1D1F] lg:hidden dark:text-[#A1A1A6] dark:hover:bg-white/[0.08] dark:hover:text-[#F5F5F7]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Active Computer Switcher Card */}
            <div className="px-3.5 pb-2.5">
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onOpenDeviceSwitcher?.()
                }}
                className="apple-card flex w-full items-center gap-2.5 rounded-[14px] px-3 py-2 text-left transition hover:border-black/[0.14] active:scale-[0.985] dark:hover:border-white/[0.16]"
              >
                <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-black/[0.05] text-[#1D1D1F] dark:bg-white/[0.08] dark:text-[#F5F5F7]">
                  <Monitor className="h-3.5 w-3.5 stroke-[1.9]" />
                  <span
                    className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-[#17171B] ${
                      connState === 'unauthorized'
                        ? 'bg-[#FF3B30] dark:bg-[#FF453A]'
                        : connState === 'connected' && bridgeOnline
                          ? 'bg-[#34C759] dark:bg-[#30D158]'
                          : connState === 'connecting'
                            ? 'bg-[#FF9500] dark:bg-[#FF9F0A]'
                            : 'bg-[#86868B]'
                    }`}
                  />
                </div>

                <span className="min-w-0 flex-1 truncate text-[13px] font-semibold tracking-[-0.01em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {activeDeviceName || bi('我的电脑', 'My Computer')}
                </span>

                {connState === 'unauthorized' ? (
                  <span className="shrink-0 rounded-full bg-[#FF3B30]/10 px-2 py-0.5 text-[10px] font-semibold text-[#FF3B30] dark:bg-[#FF453A]/16 dark:text-[#FF453A]">
                    {t('common.expired')}
                  </span>
                ) : connState === 'connecting' ? (
                  <span className="shrink-0 text-[10.5px] font-medium text-[#FF9500] dark:text-[#FF9F0A]">{t('common.connecting')}</span>
                ) : !(connState === 'connected' && bridgeOnline) ? (
                  <span className="shrink-0 rounded-full bg-black/[0.05] px-2 py-0.5 text-[10px] font-medium text-[#6E6E73] dark:bg-white/[0.07] dark:text-[#A1A1A6]">
                    {t('common.offline')}
                  </span>
                ) : null}

                <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#86868B]" />
              </button>
            </div>

            {/* Dynamic Vendor Filter & Subscription Quota Bar */}
            <VendorQuotaRings
              drawerOpen={open}
              showFilterBar={showFilterBar}
              allTab={allTab}
              visibleVendors={visibleVendors}
              overflowVendors={overflowVendors}
              soleQuotaTab={soleQuotaTab}
              filterApp={filterApp}
              onSelectFilterApp={setFilterApp}
            />

            {/* Apple Segmented Control: Projects vs Recent */}
            <div className="flex items-center justify-between px-3.5 pb-2.5 text-[11px]">
              <div className="inline-flex rounded-[10px] bg-black/[0.055] p-[2.5px] dark:bg-white/[0.07]">
                <button
                  type="button"
                  onClick={() => setGroupMode('project')}
                  className={`inline-flex items-center gap-1 rounded-[7.5px] px-2.5 py-1 font-medium transition ${
                    groupMode === 'project'
                      ? 'bg-white text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#2C2C32] dark:text-[#F5F5F7]'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#A1A1A6] dark:hover:text-[#F5F5F7]'
                  }`}
                >
                  <Folder className="h-3 w-3" />
                  <span>{bi('按项目', 'Projects')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGroupMode('time')}
                  className={`inline-flex items-center gap-1 rounded-[7.5px] px-2.5 py-1 font-medium transition ${
                    groupMode === 'time'
                      ? 'bg-white text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#2C2C32] dark:text-[#F5F5F7]'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#A1A1A6] dark:hover:text-[#F5F5F7]'
                  }`}
                >
                  <Clock className="h-3 w-3" />
                  <span>{bi('按时间', 'Recent')}</span>
                </button>
              </div>

              {groupMode === 'project' && projectGroups.length > 0 && (
                <button
                  type="button"
                  onClick={toggleAllProjects}
                  className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#86868B] transition hover:text-[#007AFF] dark:hover:text-[#0A84FF]"
                >
                  {allExpanded ? bi('折叠', 'Collapse') : bi('展开', 'Expand')}
                </button>
              )}
            </div>

            {/* Grouped conversation list */}
            <div className="flex-1 overflow-y-auto px-3 pb-4">
              <SidebarSessionList
                filteredCount={filtered.length}
                groupMode={groupMode}
                projectGroups={projectGroups}
                timeGroups={timeGroups}
                activeSessionId={activeSessionId}
                pendingApprovalSessionIds={pendingApprovalSessionIds}
                e2eeLocked={e2eeLocked}
                bridgeOnline={bridgeOnline}
                filterApp={filterApp}
                isProjectExpanded={isProjectExpanded}
                onToggleProject={toggleProject}
                onSelectSession={onSelectSession}
                onNewChat={onNewChat}
                onClose={onClose}
              />
            </div>

            {/* Quiet Apple Footer Bar: User Profile, Phone QR & Settings */}
            <div className="pb-safe border-t border-black/[0.06] px-3 pt-2 pb-2 dark:border-white/[0.07]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onOpenSettings?.()
                  }}
                  aria-label={bi('打开设置', 'Open Settings')}
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[14px] px-2 py-1.5 text-left transition hover:bg-black/[0.045] active:scale-[0.985] dark:hover:bg-white/[0.06]"
                >
                  <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1D1D1F] text-[11.5px] font-semibold text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F]">
                    {username ? username.slice(0, 1).toUpperCase() : <User className="h-3.5 w-3.5" />}
                    {hasUpdate && (
                      <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#34C759] ring-2 ring-[#F5F5F7] dark:bg-[#30D158] dark:ring-[#111114]" />
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span className="truncate text-[13px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {username ? `@${username}` : activeDeviceName || t('common.settings')}
                    </span>
                    {hasUpdate ? (
                      <span className="shrink-0 rounded-full bg-[#34C759]/14 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#248A3D] dark:bg-[#30D158]/18 dark:text-[#30D158]">
                        {bi('有更新', 'Update')}
                      </span>
                    ) : isAdmin ? (
                      <span className="shrink-0 rounded-full bg-black/[0.06] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#6E6E73] dark:bg-white/[0.09] dark:text-[#A1A1A6]">
                        {t('common.admin')}
                      </span>
                    ) : null}
                  </div>
                </button>

                {isDesktopApp && canShowMyQr && onShowMyQr ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onShowMyQr()
                    }}
                    title={bi('显示本机二维码，供手机扫码同步', 'Show QR code for phone sync')}
                    aria-label={bi('连手机', 'Connect Phone')}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-2.5 text-[11.5px] font-semibold text-[#1D1D1F] shadow-2xs transition hover:border-[#007AFF]/40 hover:text-[#007AFF] active:scale-95 dark:border-white/[0.1] dark:bg-white/[0.07] dark:text-[#F5F5F7] dark:hover:border-[#0A84FF]/50 dark:hover:text-[#409CFF]"
                  >
                    <QrCode className="h-3.5 w-3.5 shrink-0" />
                    <span>{bi('连手机', 'Phone')}</span>
                  </button>
                ) : onQuickScan ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onQuickScan()
                    }}
                    title={bi('扫一扫（同步密钥 / 授权新设备）', 'Scan QR (Sync Key / Authorize Device)')}
                    aria-label={bi('扫一扫', 'Scan QR')}
                    className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition active:scale-95 ${
                      e2eeLocked
                        ? 'border-[#FF9500]/35 bg-[#FF9500]/14 text-[#C97300] hover:bg-[#FF9500]/22 dark:border-[#FF9F0A]/40 dark:bg-[#FF9F0A]/18 dark:text-[#FF9F0A]'
                        : 'border-black/[0.08] bg-white text-[#1D1D1F] hover:border-[#007AFF]/40 hover:text-[#007AFF] dark:border-white/[0.1] dark:bg-white/[0.07] dark:text-[#F5F5F7] dark:hover:text-[#409CFF]'
                    }`}
                  >
                    <ScanLine className="h-4 w-4" />
                    {e2eeLocked && (
                      <span className="absolute top-0.5 right-0.5 h-2 w-2 rounded-full bg-[#FF9500] ring-2 ring-[#F5F5F7] animate-pulse-dot dark:bg-[#FF9F0A] dark:ring-[#111114]" />
                    )}
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onOpenSettings?.()
                  }}
                  title={bi('设置', 'Settings')}
                  aria-label={bi('打开设置', 'Open Settings')}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#6E6E73] transition hover:bg-black/[0.05] hover:text-[#1D1D1F] active:scale-95 dark:text-[#A1A1A6] dark:hover:bg-white/[0.08] dark:hover:text-[#F5F5F7]"
                >
                  <Settings className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </aside>
    </>
  )
})
