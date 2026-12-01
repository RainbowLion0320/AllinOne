import React, { useEffect, useState } from 'react'
import {
  Check,
  Download,
  ExternalLink,
  Loader2,
  LogOut,
  RefreshCw,
  RotateCw,
} from 'lucide-react'
import { formatBytesCompact } from '../../lib/sessionCache.js'
import { IOS_APP_STORE_URL, RELEASES_URL, REPO_URL } from '../../lib/clientHelpers.js'
import { useI18n } from '../../lib/i18n.jsx'

function resolveLegalPageUrl(page, baseUrl = '') {
  const cleanBase = String(baseUrl || '').trim().replace(/\/+$/, '')
  if (/^https?:\/\//i.test(cleanBase)) {
    return `${cleanBase}/${page}`
  }
  const bakedRelay = String(import.meta.env?.VITE_RELAY_URL || '').trim().replace(/\/+$/, '')
  if (/^https?:\/\//i.test(bakedRelay)) {
    return `${bakedRelay}/${page}`
  }
  const isNative = typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.())
  if (isNative) {
    return page === 'support.html' ? `${REPO_URL}/issues` : REPO_URL
  }
  return `./${page}`
}

export function AboutUpdatesSection({
  open,
  appVersion,
  otaInfo,
  updateState,
  onResetOtaBundle,
  onCheckUpdate,
  onDownloadUpdate,
  onCancelUpdate,
  onInstallUpdate,
  activeDevice,
  displayUser,
  onRemoveDevice,
  onClose,
}) {
  const { bi, t } = useI18n()
  const [confirmLogout, setConfirmLogout] = useState(false)

  useEffect(() => {
    if (!open) setConfirmLogout(false)
  }, [open])

  const isAppStoreUpdate = updateState?.mode === 'app-store'
  const privacyUrl = resolveLegalPageUrl('privacy.html', activeDevice?.baseUrl)
  const supportUrl = resolveLegalPageUrl('support.html', activeDevice?.baseUrl)

  const hasActionableUpdate =
    Boolean(onCheckUpdate) &&
    updateState &&
    (updateState.status === 'available' ||
      updateState.status === 'downloading' ||
      updateState.status === 'downloaded' ||
      updateState.status === 'installing' ||
      updateState.status === 'error')

  return (
    <>
      <section>
        <div className="mb-1.5 px-3 text-[11px] font-medium tracking-wide text-[#8E8E93]">
          {bi('关于', 'About')}
        </div>
        <div className="apple-inset-group divide-y divide-black/[0.06] overflow-hidden rounded-[18px] dark:divide-white/[0.07]">
          <div className="flex items-center justify-between gap-2.5 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src="./icon-192.png"
                alt="All in One"
                className="h-8 w-8 shrink-0 rounded-[9px] bg-[#09090B] ring-1 ring-black/10 dark:ring-white/12"
              />
              <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                <span>All in One</span>
                <span className="rounded-full bg-black/[0.05] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#98989D]">
                  {appVersion ? `v${appVersion}` : 'dev'}
                </span>
                {otaInfo?.isOtaActive && otaInfo?.nativeVersion && (
                  <span className="rounded-full bg-[#007AFF]/11 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/18 dark:text-[#409CFF]">
                    {bi(`内置 v${otaInfo.nativeVersion}`, `APK v${otaInfo.nativeVersion}`)}
                  </span>
                )}
                {onCheckUpdate && updateState?.status === 'up-to-date' && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-[#34C759]/12 px-2 py-0.5 text-[10px] font-semibold text-[#1B7A34] dark:bg-[#30D158]/16 dark:text-[#6EE78F]">
                    <Check className="h-2.5 w-2.5" />
                    <span>{bi('已最新', 'Latest')}</span>
                  </span>
                )}
              </div>
            </div>
            {onCheckUpdate ? (
              <button
                type="button"
                disabled={
                  updateState?.status === 'checking' ||
                  updateState?.status === 'downloading' ||
                  updateState?.status === 'installing'
                }
                onClick={() => onCheckUpdate()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-black/[0.09] px-3 py-1.5 text-[11.5px] font-medium text-[#1D1D1F] transition hover:border-[#007AFF]/45 hover:text-[#007AFF] disabled:opacity-50 dark:border-white/[0.12] dark:text-[#F5F5F7] dark:hover:border-[#0A84FF]/50 dark:hover:text-[#409CFF]"
              >
                <RefreshCw
                  className={`h-3 w-3 ${updateState?.status === 'checking' ? 'animate-spin text-[#007AFF] dark:text-[#0A84FF]' : ''}`}
                />
                <span>{updateState?.status === 'checking' ? bi('检查中', 'Checking') : bi('检查更新', 'Check')}</span>
              </button>
            ) : (
              <span className="rounded-full bg-[#34C759]/12 px-2.5 py-0.5 text-[10.5px] font-medium text-[#1B7A34] dark:bg-[#30D158]/16 dark:text-[#6EE78F]">
                {bi('自动热更新', 'Auto')}
              </span>
            )}
          </div>

          {hasActionableUpdate && (
            <div className="px-3.5 py-2.5 text-xs">
              {updateState.status === 'available' && (
                <div className="flex items-center justify-between gap-2 rounded-[14px] border border-[#007AFF]/25 bg-[#007AFF]/[0.06] px-3 py-2.5 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/[0.12]">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#1D1D1F] dark:text-white">
                      {!isAppStoreUpdate && updateState.nativeUpgradeRequired && !(updateState.downloadUrl && onDownloadUpdate)
                        ? bi(`需安装新包 v${updateState.latestVersion}`, `Installer update v${updateState.latestVersion}`)
                        : bi(`新版本 v${updateState.latestVersion}`, `Update v${updateState.latestVersion}`)}
                    </div>
                    {(updateState.assetSize > 0 || updateState.hotUpdate || isAppStoreUpdate) && (
                      <div className="text-[10.5px] text-[#6E6E73] dark:text-[#98989D]">
                        {[
                          updateState.assetSize > 0 ? formatBytesCompact(updateState.assetSize) : '',
                          updateState.hotUpdate ? bi('热更新', 'Hot update') : '',
                          isAppStoreUpdate ? 'App Store' : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                  </div>
                  {updateState.downloadUrl && onDownloadUpdate ? (
                    <button
                      type="button"
                      onClick={() => onDownloadUpdate()}
                      className="apple-btn-primary inline-flex shrink-0 items-center gap-1 rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold active:scale-95"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{updateState.hotUpdate ? bi('立即更新', 'Update') : bi('下载', 'Download')}</span>
                    </button>
                  ) : (
                    <a
                      href={isAppStoreUpdate ? (updateState.releaseUrl || IOS_APP_STORE_URL) : (updateState.releaseUrl || RELEASES_URL)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="apple-btn-primary inline-flex shrink-0 items-center gap-1 rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold"
                    >
                      <span>{isAppStoreUpdate ? bi('前往 App Store', 'App Store') : bi('下载安装包', 'Get Installer')}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}

              {updateState.status === 'downloading' && (
                <div className="space-y-1.5 rounded-[14px] border border-black/[0.06] bg-black/[0.03] px-3 py-2 dark:border-white/[0.08] dark:bg-white/[0.04]">
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {bi(
                        `${updateState.hotUpdate ? '热更下载中' : '下载中'} v${updateState.latestVersion} · ${updateState.percent}%`,
                        `Downloading v${updateState.latestVersion} · ${updateState.percent}%`,
                      )}
                    </span>
                    {onCancelUpdate && (
                      <button
                        type="button"
                        onClick={() => onCancelUpdate?.()}
                        className="text-[11px] text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]"
                      >
                        {t('common.cancel')}
                      </button>
                    )}
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.1]">
                    <div
                      className="h-full rounded-full bg-[#007AFF] transition-all duration-200 dark:bg-[#0A84FF]"
                      style={{ width: `${Math.max(4, Math.min(100, updateState.percent || 0))}%` }}
                    />
                  </div>
                </div>
              )}

              {updateState.status === 'downloaded' && (
                <div className="flex items-center justify-between gap-2 rounded-[14px] border border-[#34C759]/28 bg-[#34C759]/[0.08] px-3 py-2 dark:border-[#30D158]/30 dark:bg-[#30D158]/[0.12]">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#1B7A34] dark:text-[#6EE78F]">
                      {bi(`v${updateState.latestVersion} 已就绪`, `v${updateState.latestVersion} ready`)}
                    </div>
                    {updateState.hotUpdate && (
                      <div className="text-[10.5px] text-[#1B7A34]/80 dark:text-[#6EE78F]/80">
                        {bi('应用内热更新，无需重装', 'In-app hot update, no reinstall needed')}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onInstallUpdate?.()}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#34C759] px-3.5 py-1.5 text-[11.5px] font-semibold text-white transition hover:bg-[#2DB84E] active:scale-95 dark:bg-[#30D158] dark:text-[#0A0A0C]"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>{bi('重启更新', 'Restart & Update')}</span>
                  </button>
                </div>
              )}

              {updateState.status === 'installing' && (
                <div className="flex items-center gap-2 text-[#007AFF] dark:text-[#409CFF]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>
                    {updateState.hotUpdate
                      ? bi('正在热更并重启...', 'Hot-updating & restarting...')
                      : bi('正在更新并重启...', 'Updating & restarting...')}
                  </span>
                </div>
              )}

              {updateState.status === 'error' && (
                <div className="flex items-center justify-between gap-2 rounded-[12px] bg-[#FF3B30]/[0.09] px-3 py-2 text-[11px] text-[#C92A22] dark:bg-[#FF453A]/[0.14] dark:text-[#FF8A80]">
                  <span className="truncate">{updateState.error || bi('更新失败', 'Update failed')}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onCheckUpdate?.()}
                      className="font-semibold text-[#007AFF] hover:underline dark:text-[#409CFF]"
                    >
                      {t('common.retry')}
                    </button>
                    <a
                      href={updateState.releaseUrl || RELEASES_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#6E6E73] hover:underline dark:text-[#98989D]"
                    >
                      GitHub
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}

          {otaInfo?.isOtaActive && onResetOtaBundle && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2 text-[11px] text-[#6E6E73] dark:text-[#98989D]">
              <span>{bi('当前正在运行热更新版本', 'Running OTA web bundle')}</span>
              <button
                type="button"
                onClick={() => void onResetOtaBundle()}
                className="shrink-0 font-semibold text-[#FF9500] hover:underline dark:text-[#FF9F0A]"
              >
                {bi('恢复内置版本', 'Reset to bundled')}
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-around gap-y-1 px-3 py-2.5 text-[11.5px] font-medium text-[#6E6E73] dark:text-[#98989D]">
            <a
              href={privacyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 transition hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]"
            >
              <span>{bi('隐私政策', 'Privacy')}</span>
              <ExternalLink className="h-3 w-3 opacity-65" />
            </a>
            <span className="h-3 w-px bg-black/[0.08] dark:bg-white/[0.1]" />
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 transition hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]"
            >
              <span>{bi('技术支持', 'Support')}</span>
              <ExternalLink className="h-3 w-3 opacity-65" />
            </a>
            <span className="h-3 w-px bg-black/[0.08] dark:bg-white/[0.1]" />
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 transition hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]"
            >
              <span>GitHub</span>
              <ExternalLink className="h-3 w-3 opacity-65" />
            </a>
          </div>
        </div>
      </section>

      {/* Standalone Sign Out */}
      {activeDevice?.id && onRemoveDevice && (
        <section>
          <div className="apple-inset-group overflow-hidden rounded-[18px]">
            {!confirmLogout ? (
              <button
                type="button"
                onClick={() => setConfirmLogout(true)}
                className="flex w-full items-center justify-center gap-1.5 px-3.5 py-3 text-[13px] font-semibold text-[#FF3B30] transition hover:bg-[#FF3B30]/[0.06] dark:text-[#FF453A] dark:hover:bg-[#FF453A]/[0.1]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{bi('退出登录', 'Sign Out')}</span>
              </button>
            ) : (
              <div className="space-y-2.5 bg-[#FF3B30]/[0.07] px-3.5 py-3 text-xs text-[#C92A22] dark:bg-[#FF453A]/[0.12] dark:text-[#FF8A80]">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{bi(`确认退出 ${displayUser}？`, `Sign out ${displayUser}?`)}</span>
                  <button
                    type="button"
                    onClick={() => setConfirmLogout(false)}
                    className="rounded-full bg-white px-2.5 py-0.5 text-[11px] text-[#6E6E73] dark:bg-white/[0.1] dark:text-[#F5F5F7]"
                  >
                    {t('common.cancel')}
                  </button>
                </div>
                <div className="flex flex-wrap justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmLogout(false)
                      onClose()
                      onRemoveDevice(activeDevice.id, { revokeAll: false })
                    }}
                    className="rounded-full border border-[#FF3B30]/35 bg-white px-3 py-1 text-[11px] font-semibold text-[#C92A22] dark:border-[#FF453A]/35 dark:bg-white/[0.08] dark:text-[#FF8A80]"
                  >
                    {bi('仅退出本设备', 'This Device')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmLogout(false)
                      onClose()
                      onRemoveDevice(activeDevice.id, { revokeAll: true })
                    }}
                    className="rounded-full bg-[#FF3B30] px-3 py-1 text-[11px] font-semibold text-white dark:bg-[#FF453A]"
                  >
                    {bi('退出全部设备', 'All Devices')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </>
  )
}
