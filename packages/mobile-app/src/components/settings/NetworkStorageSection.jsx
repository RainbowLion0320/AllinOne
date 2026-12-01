import React, { useEffect, useState } from 'react'
import { Check, HardDrive, Trash2, Wifi, Zap } from 'lucide-react'
import { clearSessionCache, formatBytesCompact, getSessionCacheStats } from '../../lib/sessionCache.js'
import { clearE2eeMediaCache, getPersistedMediaCacheStats } from '../../lib/e2eeMedia.js'
import { useI18n } from '../../lib/i18n.jsx'
import { HelpButton, HelpCallout, ToggleSwitch } from './SettingsPrimitives.jsx'

export function NetworkStorageSection({
  open,
  activeDevice,
  cacheScope,
  turnQuota,
  dataSaver,
  onToggleDataSaver,
  openHelpKey,
  toggleHelp,
}) {
  const { bi } = useI18n()
  const [cacheStats, setCacheStats] = useState({ sessionCount: 0, messageCount: 0, imageCount: 0, totalBytes: 0 })
  const [cacheClearedHint, setCacheClearedHint] = useState(false)

  useEffect(() => {
    if (!open) return
    Promise.all([
      getSessionCacheStats(cacheScope).catch(() => ({ sessionCount: 0, messageCount: 0, totalBytes: 0 })),
      getPersistedMediaCacheStats({ roomId: activeDevice?.roomId || '' }).catch(() => ({ imageCount: 0, totalBytes: 0 })),
    ])
      .then(([sess, media]) => {
        setCacheStats({
          sessionCount: Number(sess.sessionCount || 0),
          messageCount: Number(sess.messageCount || 0),
          imageCount: Number(media.imageCount || 0),
          totalBytes: Number(sess.totalBytes || 0) + Number(media.totalBytes || 0),
        })
      })
      .catch(() => {})
  }, [open, cacheScope, activeDevice?.roomId])

  const handleClearCache = async () => {
    await Promise.all([
      clearSessionCache(cacheScope),
      clearE2eeMediaCache({ persistent: true, roomId: activeDevice?.roomId || '' }),
    ])
    setCacheStats({ sessionCount: 0, messageCount: 0, imageCount: 0, totalBytes: 0 })
    setCacheClearedHint(true)
    setTimeout(() => setCacheClearedHint(false), 1800)
  }

  return (
    <section>
      <div className="mb-1.5 px-3 text-[11px] font-medium tracking-wide text-[#8E8E93]">
        {bi('网络与存储', 'Network & Storage')}
      </div>
      <div className="apple-inset-group divide-y divide-black/[0.06] overflow-hidden rounded-[18px] dark:divide-white/[0.07]">
        {activeDevice && turnQuota && (
          <div className="px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <div className="flex min-w-0 items-center gap-1.5 font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                <Wifi
                  className={`h-3.5 w-3.5 shrink-0 ${
                    turnQuota.provider === 'cloudflare'
                      ? 'text-[#007AFF] dark:text-[#0A84FF]'
                      : turnQuota.exceeded
                        ? 'text-[#FF3B30] dark:text-[#FF453A]'
                        : turnQuota.pct >= 85
                          ? 'text-[#FF9500] dark:text-[#FF9F0A]'
                          : 'text-[#007AFF] dark:text-[#0A84FF]'
                  }`}
                />
                <span className="truncate">{bi('本月加密中继', 'Monthly Relay')}</span>
                {turnQuota.provider === 'cloudflare' && (
                  <span className="shrink-0 rounded-full bg-[#007AFF]/11 px-2 py-0.5 text-[9.5px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/18 dark:text-[#409CFF]">
                    CF Free
                  </span>
                )}
                {turnQuota.exceeded && turnQuota.provider !== 'cloudflare' && (
                  <span className="shrink-0 rounded-full bg-[#FF3B30]/12 px-2 py-0.5 text-[9.5px] font-semibold text-[#C92A22] dark:bg-[#FF453A]/16 dark:text-[#FF8A80]">
                    {bi('已达上限', 'Limit')}
                  </span>
                )}
                <HelpButton
                  active={openHelpKey === 'relayQuota'}
                  onClick={() => toggleHelp('relayQuota')}
                  label={bi('查看本月加密中继说明', 'About monthly relay quota')}
                />
              </div>
              <span
                className={`shrink-0 font-mono text-[11px] font-semibold ${
                  turnQuota.provider === 'cloudflare'
                    ? 'text-[#007AFF] dark:text-[#409CFF]'
                    : turnQuota.exceeded
                      ? 'text-[#FF3B30] dark:text-[#FF453A]'
                      : turnQuota.pct >= 85
                        ? 'text-[#FF9500] dark:text-[#FF9F0A]'
                        : 'text-[#6E6E73] dark:text-[#98989D]'
                }`}
              >
                {turnQuota.provider === 'cloudflare'
                  ? bi('CF 1TB 公益池', 'CF 1TB Pool')
                  : turnQuota.unlimited
                    ? `${formatBytesCompact(turnQuota.usedBytes)} / ${bi('不限', 'Unlimited')}`
                    : `${formatBytesCompact(turnQuota.usedBytes)} / ${formatBytesCompact(turnQuota.quotaBytes)}`}
              </span>
            </div>
            {!turnQuota.unlimited && turnQuota.provider !== 'cloudflare' && (
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
                <div
                  className={`h-full rounded-full transition-all ${
                    turnQuota.exceeded ? 'bg-[#FF3B30] dark:bg-[#FF453A]' : turnQuota.pct >= 85 ? 'bg-[#FF9500] dark:bg-[#FF9F0A]' : 'bg-[#007AFF] dark:bg-[#0A84FF]'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, Number(turnQuota.pct) || 0))}%` }}
                />
              </div>
            )}
            <HelpCallout show={openHelpKey === 'relayQuota'}>
              <div>
                {turnQuota.provider === 'cloudflare'
                  ? bi(
                      '当前免费档优先 P2P 直连；遇到复杂防火墙无法直连时，自动走 Cloudflare 免费公益加密中继池，不消耗服务器流量。',
                      'Direct P2P is always preferred; when symmetric NAT blocks direct connections, traffic falls back to Cloudflare free encrypted relay.',
                    )
                  : turnQuota.exceeded
                    ? bi(
                        '本月加密中继额度已用完，当前仅支持 P2P 直连（次月 1 日自动重置，或联系管理员调整档位）。',
                        'Monthly encrypted relay limit reached — direct P2P still works without limits. Resets on the 1st of next month.',
                      )
                    : bi(
                        'P2P 点对点直连流量永久无限且免费；仅在双对称 NAT 等极端网络回落加密中继时才会计入本月额度。',
                        'Direct P2P traffic is always unlimited and free. Only fallback encrypted relay traffic on double-symmetric NAT counts toward this quota.',
                      )}
              </div>
              {turnQuota.month && (
                <div className="mt-1 font-mono text-[10px] text-[#8E8E93]">
                  {bi(`统计周期：${turnQuota.month}`, `Billing cycle: ${turnQuota.month}`)}
                </div>
              )}
            </HelpCallout>
          </div>
        )}

        {activeDevice && onToggleDataSaver && (
          <div className="px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                <Zap className="h-3.5 w-3.5 shrink-0 text-[#FF9500] dark:text-[#FF9F0A]" />
                <span className="truncate">{bi('智能省流模式', 'Smart Data Saver')}</span>
                <HelpButton
                  active={openHelpKey === 'dataSaver'}
                  onClick={() => toggleHelp('dataSaver')}
                  label={bi('查看智能省流模式说明', 'About smart data saver')}
                />
              </div>
              <ToggleSwitch
                checked={Boolean(dataSaver)}
                onChange={onToggleDataSaver}
                label={bi('切换智能省流模式', 'Toggle smart data saver')}
              />
            </div>
            <HelpCallout show={openHelpKey === 'dataSaver'}>
              {bi(
                '开启后统一启用两项省流优化：发送大于 200 KB 的图片自动缩放至 2048px 并转 WebP 压缩（通常可省 80%-90% 流量，跳过动图 GIF）；连接回落至加密中继时远程图片需点击再加载（P2P 直连时始终自动加载高清原图）。关闭则发送原图并自动加载全部图片。',
                'Enables two bandwidth optimizations: resizes uploaded photos/screenshots >200 KB to max 2048px WebP (saves 80%-90% traffic, skips GIFs), and loads remote images on tap when on fallback relay (direct P2P always auto-loads). Turn off for raw originals and auto-loading everywhere.',
              )}
            </HelpCallout>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
            <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#8E8E93]" />
            <span className="shrink-0">{bi('本地缓存', 'Cache')}</span>
            <span className="truncate text-[11px] font-normal tabular-nums text-[#8E8E93]">
              {cacheClearedHint ? bi('已清理', 'Cleared') : formatBytesCompact(cacheStats.totalBytes)}
            </span>
          </div>
          <button
            type="button"
            disabled={cacheStats.sessionCount === 0 && cacheStats.imageCount === 0}
            onClick={handleClearCache}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-black/[0.08] px-2.5 py-1 text-[11px] font-medium text-[#6E6E73] transition hover:border-[#FF3B30]/35 hover:bg-[#FF3B30]/8 hover:text-[#FF3B30] disabled:opacity-40 dark:border-white/[0.1] dark:text-[#98989D] dark:hover:border-[#FF453A]/35 dark:hover:bg-[#FF453A]/14 dark:hover:text-[#FF8A80]"
          >
            {cacheClearedHint ? <Check className="h-3 w-3 text-[#34C759] dark:text-[#30D158]" /> : <Trash2 className="h-3 w-3" />}
            <span>{cacheClearedHint ? bi('已清理', 'Done') : bi('清理', 'Clear')}</span>
          </button>
        </div>
      </div>
    </section>
  )
}
