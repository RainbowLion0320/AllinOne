import React from 'react'
import {
  Activity,
  ChevronRight,
  ExternalLink,
  FileText,
  Globe,
  Laptop,
  Moon,
  Power,
  Sun,
} from 'lucide-react'
import { useI18n } from '../../lib/i18n.jsx'
import { ToggleSwitch } from './SettingsPrimitives.jsx'

export function AppearanceDesktopSection({
  darkMode,
  onToggleDark,
  desktopApi,
  desktopBridge,
  onToggleDesktopBridge,
  onToggleDesktopAutoLaunch,
  onOpenDesktopLog,
  isAdmin,
  activeDevice,
  onClose,
}) {
  const { lang, setLang, bi } = useI18n()

  const bridgeBadge = (() => {
    if (!desktopBridge) return null
    if (desktopBridge.state === 'connected') {
      return { text: bi('已连接', 'Online'), cls: 'bg-[#34C759]/12 text-[#1B7A34] dark:bg-[#30D158]/16 dark:text-[#6EE78F]' }
    }
    if (desktopBridge.state === 'starting' || desktopBridge.state === 'binding') {
      return { text: bi('连接中', 'Connecting'), cls: 'bg-[#FF9500]/14 text-[#9A5B00] dark:bg-[#FF9F0A]/18 dark:text-[#FFD170]' }
    }
    if (desktopBridge.state === 'paused') {
      return { text: bi('已暂停', 'Paused'), cls: 'bg-black/[0.06] text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#98989D]' }
    }
    if (desktopBridge.state === 'error') {
      return { text: bi('异常', 'Error'), cls: 'bg-[#FF3B30]/12 text-[#C92A22] dark:bg-[#FF453A]/16 dark:text-[#FF8A80]' }
    }
    return null
  })()

  const hasAdminTools = Boolean(isAdmin && activeDevice?.baseUrl)

  return (
    <>
      {/* Appearance & Language */}
      <section>
        <div className="mb-1.5 px-3 text-[11px] font-medium tracking-wide text-[#8E8E93]">
          {bi('外观与语言', 'Appearance & Language')}
        </div>
        <div className="apple-inset-group divide-y divide-black/[0.06] overflow-hidden rounded-[18px] dark:divide-white/[0.07]">
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-[13px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
              {darkMode ? <Moon className="h-3.5 w-3.5 text-[#0A84FF]" /> : <Sun className="h-3.5 w-3.5 text-[#FF9500]" />}
              <span>{bi('主题', 'Theme')}</span>
            </div>
            <div className="inline-flex rounded-[10px] bg-black/[0.06] p-0.5 text-xs dark:bg-white/[0.08]">
              <button
                type="button"
                onClick={() => darkMode && onToggleDark?.()}
                className={`inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 font-medium transition ${
                  !darkMode
                    ? 'bg-white text-[#1D1D1F] shadow-2xs dark:bg-[#2C2C2E] dark:text-white'
                    : 'text-[#6E6E73] dark:text-[#98989D]'
                }`}
              >
                <Sun className="h-3 w-3" />
                <span>{bi('浅色', 'Light')}</span>
              </button>
              <button
                type="button"
                onClick={() => !darkMode && onToggleDark?.()}
                className={`inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 font-medium transition ${
                  darkMode
                    ? 'bg-white text-[#1D1D1F] shadow-2xs dark:bg-[#2C2C2E] dark:text-white'
                    : 'text-[#6E6E73] dark:text-[#98989D]'
                }`}
              >
                <Moon className="h-3 w-3" />
                <span>{bi('深色', 'Dark')}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-[13px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
              <Globe className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" />
              <span>{bi('语言', 'Language')}</span>
            </div>
            <div className="inline-flex rounded-[10px] bg-black/[0.06] p-0.5 text-xs dark:bg-white/[0.08]">
              <button
                type="button"
                onClick={() => setLang('zh')}
                className={`rounded-[8px] px-2.5 py-1 font-medium transition ${
                  lang === 'zh'
                    ? 'bg-white text-[#1D1D1F] shadow-2xs dark:bg-[#2C2C2E] dark:text-white'
                    : 'text-[#6E6E73] dark:text-[#98989D]'
                }`}
              >
                中文
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded-[8px] px-2.5 py-1 font-medium transition ${
                  lang === 'en'
                    ? 'bg-white text-[#1D1D1F] shadow-2xs dark:bg-[#2C2C2E] dark:text-white'
                    : 'text-[#6E6E73] dark:text-[#98989D]'
                }`}
              >
                English
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Desktop Controls (Electron only) */}
      {desktopApi && (
        <section>
          <div className="mb-1.5 px-3 text-[11px] font-medium tracking-wide text-[#8E8E93]">
            {bi('桌面端', 'Desktop')}
          </div>
          <div className="apple-inset-group divide-y divide-black/[0.06] overflow-hidden rounded-[18px] dark:divide-white/[0.07]">
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                <Laptop className="h-3.5 w-3.5 shrink-0 text-[#007AFF] dark:text-[#0A84FF]" />
                <span className="truncate">{bi('本机后台桥接', 'Local Bridge')}</span>
                {bridgeBadge && (
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${bridgeBadge.cls}`}>
                    {bridgeBadge.text}
                  </span>
                )}
              </div>
              <ToggleSwitch
                checked={Boolean(desktopBridge?.enabled)}
                onChange={() => onToggleDesktopBridge?.()}
                label={bi('切换本机后台桥接', 'Toggle local bridge')}
              />
            </div>

            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-[13px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                <Power className="h-3.5 w-3.5 shrink-0 text-[#8E8E93]" />
                <span>{bi('开机自启', 'Launch at Login')}</span>
              </div>
              <ToggleSwitch
                checked={Boolean(desktopBridge?.autoLaunch)}
                onChange={() => onToggleDesktopAutoLaunch?.()}
                label={bi('切换开机自启', 'Toggle launch at login')}
              />
            </div>

            {onOpenDesktopLog && (
              <button
                type="button"
                onClick={() => onOpenDesktopLog()}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-[13px] font-medium text-[#1D1D1F] transition hover:bg-black/[0.025] dark:text-[#F5F5F7] dark:hover:bg-white/[0.04]"
              >
                <span className="inline-flex items-center gap-2">
                  <FileText className="h-3.5 w-3.5 text-[#8E8E93]" />
                  <span>{bi('桥接日志', 'Bridge Logs')}</span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-[#8E8E93]" />
              </button>
            )}
          </div>
        </section>
      )}

      {/* Admin Tools */}
      {hasAdminTools && (
        <section>
          <div className="mb-1.5 px-3 text-[11px] font-medium tracking-wide text-[#8E8E93]">
            {bi('管理', 'Admin')}
          </div>
          <div className="apple-inset-group divide-y divide-black/[0.06] overflow-hidden rounded-[18px] dark:divide-white/[0.07]">
            {activeDevice?.baseUrl && (
              <a
                href={`${String(activeDevice.baseUrl).replace(/\/+$/, '')}/admin`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setTimeout(() => onClose?.(), 0)}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-[13px] font-medium text-[#1D1D1F] transition hover:bg-black/[0.025] dark:text-[#F5F5F7] dark:hover:bg-white/[0.04]"
              >
                <span className="inline-flex items-center gap-2">
                  <Activity className="h-3.5 w-3.5 text-[#34C759] dark:text-[#30D158]" />
                  <span>{bi('服务器监控看板', 'Server Monitor')}</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-[#8E8E93]" />
              </a>
            )}
          </div>
        </section>
      )}
    </>
  )
}
