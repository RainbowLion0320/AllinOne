import React, { useEffect, useId, useMemo, useState } from 'react'
import { APP_LIST, APP_META } from '@allinone/shared'
import {
  Check,
  Clock,
  Coins,
  Folder,
  FolderPlus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Wallet,
} from 'lucide-react'
import { VendorBadge } from './VendorIcon.jsx'
import { buildHomeQuotaCards } from '../lib/quotaDashboard.js'
import { useI18n } from '../lib/i18n.jsx'
import deviceBridgeArt from '../assets/art/device-bridge.webp'

function healthColorClasses(health) {
  if (health === 'critical') {
    return {
      text: 'text-[#D70015] dark:text-[#FF453A]',
      bar: 'from-[#FF3B30] to-[#FF6961]',
      pill: 'bg-[#FF3B30]/10 text-[#D70015] dark:bg-[#FF453A]/16 dark:text-[#FF6961]',
    }
  }
  if (health === 'warning') {
    return {
      text: 'text-[#C97300] dark:text-[#FF9F0A]',
      bar: 'from-[#FF9500] to-[#FFCC00]',
      pill: 'bg-[#FF9500]/12 text-[#C97300] dark:bg-[#FF9F0A]/16 dark:text-[#FFD60A]',
    }
  }
  return {
    text: 'text-[#248A3D] dark:text-[#30D158]',
    bar: 'from-[#34C759] to-[#30D158]',
    pill: 'bg-[#34C759]/12 text-[#248A3D] dark:bg-[#30D158]/16 dark:text-[#30D158]',
  }
}

function getOtherVendorHint(card, bi) {
  if (card.app === 'dsh') {
    if (card.mode === 'cordis-live') return bi('Cordis 引擎实时直连 · 按所配模型计费', 'Cordis live engine · Model API billing')
    if (card.mode === 'dsh-local-ipc') return bi('本机 IPC 读写就绪 · 按所配模型计费', 'Local IPC ready · Model API billing')
    return bi('只读浏览历史 · 打开 DSH 后自动解锁发送', 'Read-only · Open DSH to unlock sending')
  }
  if (card.app === 'claude') {
    if (!card.writable) return bi('Claude Desktop 历史同步（只读）', 'Claude Desktop history mirror (read-only)')
    return bi('发起一次对话后自动同步 5h / 周额度', '5h & weekly limits sync after first chat')
  }
  if (card.app === 'workbuddy') {
    if (!card.writable) return bi('微信扫码登录后实时同步积分余额', 'Sign in via QR to view live credits')
    return bi('正在同步 WorkBuddy 积分余额...', 'Syncing WorkBuddy credits...')
  }
  if (card.app === 'antigravity') {
    if (!card.writable) return bi('仅历史只读 · 安装 agy CLI 后同步额度', 'Read-only · Install agy CLI for live quota')
    return bi('正在后台同步 Gemini 5h / 周额度...', 'Syncing Gemini 5h & weekly quota...')
  }
  if (card.app === 'codex') {
    return bi('正在同步 ChatGPT 5h / 周额度...', 'Syncing ChatGPT 5h & weekly quota...')
  }
  if (card.app === 'zcode') {
    if (!card.writable) return bi('已同步桌面端会话 · 浏览器授权一次即可远程发送', 'Desktop mirror · Sign in once via browser to send')
    return bi('智谱 ZCode 读写就绪 · 自动同步套餐额度', 'ZCode ready · Auto-syncing plan quota')
  }
  if (card.app === 'kimi') {
    if (!card.writable) return bi('已同步 Kimi 历史（只读）· 打开桌面端后自动解锁发送', 'Kimi history mirror · Open Kimi Desktop to send')
    return bi('Kimi 桌面端实时直连 · 自动同步订阅额度', 'Kimi Desktop live · Auto-syncing quota')
  }
  return card.writable ? bi('读写就绪', 'Ready') : bi('只读模式', 'Read-only')
}

function getRingPalette(win) {
  if (win?.health === 'critical') {
    return {
      from: '#FF3B30',
      to: '#FF6961',
      valueText: 'text-[#D70015] dark:text-[#FF453A]',
    }
  }
  if (win?.health === 'warning') {
    return {
      from: '#FF9500',
      to: '#FFD60A',
      valueText: 'text-[#C97300] dark:text-[#FF9F0A]',
    }
  }
  if (win?.kind === 'short') {
    return {
      from: '#007AFF',
      to: '#5AC8FA',
      valueText: 'text-[#1D1D1F] dark:text-[#F5F5F7]',
    }
  }
  return {
    from: '#34C759',
    to: '#30D158',
    valueText: 'text-[#1D1D1F] dark:text-[#F5F5F7]',
  }
}

/**
 * Independent circular progress gauge for a single quota window (e.g. 5h or 7d),
 * with the remaining percentage centered cleanly inside the ring.
 */
function QuotaRing({ win, size = 60, compact = false }) {
  const rawUid = useId()
  const gradId = `aio-ring-${rawUid.replace(/[^a-zA-Z0-9_-]/g, '')}`

  const viewBoxSize = compact ? 56 : 72
  const center = viewBoxSize / 2
  const strokeWidth = compact ? 4.4 : 5.4
  const radius = compact ? 22.8 : 29.5
  const circumference = 2 * Math.PI * radius

  const pct = Math.max(0, Math.min(100, Number(win?.remainingPercent) || 0))
  const visualPct = pct > 0 && pct < 3 ? 3 : pct
  const dashOffset = circumference * (1 - visualPct / 100)
  const palette = getRingPalette(win)

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${win.label} ${pct}%`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
        className="-rotate-90 overflow-visible"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.from} />
            <stop offset="100%" stopColor={palette.to} />
          </linearGradient>
        </defs>
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="var(--quota-track)"
          strokeWidth={strokeWidth}
        />
        {visualPct > 0 && (
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-500 ease-out"
          />
        )}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span
          className={`inline-flex items-baseline leading-none font-semibold tracking-tight tabular-nums ${palette.valueText}`}
        >
          <span className={compact ? 'text-[12.5px]' : 'text-[15.5px]'}>{pct}</span>
          <span className={`ml-[0.5px] font-medium opacity-55 ${compact ? 'text-[8.5px]' : 'text-[10px]'}`}>%</span>
        </span>
      </div>
    </div>
  )
}

function QuotaRingItem({ win, compact = false, single = false }) {
  const fullTooltip = win.resetText
    ? `${win.label} ${win.remainingPercent}% · ${win.resetText}`
    : `${win.label} ${win.remainingPercent}%`

  if (single) {
    return (
      <div
        title={fullTooltip}
        className="flex items-center gap-3.5 rounded-[14px] border border-black/[0.045] bg-black/[0.02] px-3 py-2.5 dark:border-white/[0.06] dark:bg-white/[0.03]"
      >
        <QuotaRing win={win} size={60} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            {win.label}
          </div>
          {win.resetText && (
            <div className="mt-1 flex items-center gap-1 text-[10.5px] text-[#86868B] tabular-nums">
              <Clock className="h-3 w-3 shrink-0 opacity-70" />
              <span className="truncate">{win.resetText}</span>
            </div>
          )}
        </div>
      </div>
    )
  }

  if (compact) {
    return (
      <div title={fullTooltip} className="flex min-w-0 flex-col items-center text-center">
        <QuotaRing win={win} size={48} compact />
        <div className="mt-1.5 max-w-full truncate text-[10.5px] leading-tight font-medium text-[#6E6E73] dark:text-[#A1A1A6]">
          {win.shortLabel || win.label}
        </div>
        {win.compactResetText && (
          <div className="mt-0.5 max-w-full truncate text-[9.5px] leading-tight text-[#86868B] tabular-nums">
            {win.compactResetText}
          </div>
        )}
      </div>
    )
  }

  const resetDisplay = win.shortResetText || win.resetText
  return (
    <div
      title={fullTooltip}
      className="flex min-w-0 flex-col items-center rounded-[14px] border border-black/[0.045] bg-black/[0.02] px-2 py-2.5 text-center dark:border-white/[0.06] dark:bg-white/[0.03]"
    >
      <QuotaRing win={win} size={60} />
      <div className="mt-1.5 max-w-full truncate text-[11.5px] leading-tight font-medium text-[#1D1D1F] dark:text-[#E5E5EA]">
        {win.label}
      </div>
      {resetDisplay && (
        <div className="mt-0.5 max-w-full truncate text-[10px] leading-tight text-[#86868B] tabular-nums">
          {resetDisplay}
        </div>
      )}
    </div>
  )
}

function CreditsMeterBody({ details, bi }) {
  const colors = healthColorClasses(details.health)
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex min-w-0 items-baseline gap-1.5">
            <span className={`text-[22px] leading-none font-extrabold tracking-tight tabular-nums ${colors.text}`}>
              {details.remainingText}
            </span>
            {details.unlimited ? (
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                {bi('不限积分', 'Unlimited')}
              </span>
            ) : (
              <span className="truncate text-[11.5px] font-medium text-slate-400 tabular-nums dark:text-slate-500">
                {details.totalText
                  ? `/ ${details.totalText} ${bi('积分', 'cr')}`
                  : bi('剩余积分', 'credits left')}
              </span>
            )}
          </div>
          {!details.unlimited && (
            <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${colors.pill}`}>
              {details.remainingPercent}%
            </span>
          )}
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.09]">
          <div
            className={`h-full rounded-full bg-gradient-to-r transition-all duration-500 ease-out ${
              details.health === 'healthy' ? 'from-[#34C759] to-[#30D158]' : colors.bar
            }`}
            style={{
              width: `${Math.max(details.remainingPercent > 0 ? 4 : 0, Math.min(100, details.remainingPercent))}%`,
            }}
          />
        </div>
      </div>

      {details.groups.length > 0 && (
        <div className="space-y-2 border-t border-black/[0.06] pt-2.5 dark:border-white/[0.07]">
          {details.groups.map((g, i) => {
            const gColors = healthColorClasses(g.health)
            return (
              <div key={`${g.kind || g.name}-${i}`} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="flex min-w-0 items-center gap-1.5 font-medium text-[#6E6E73] dark:text-[#98989D]">
                    <Coins className="h-3 w-3 shrink-0 text-[#34C759] dark:text-[#30D158]" />
                    <span className="truncate">{g.name}</span>
                  </span>
                  <span className="shrink-0 font-semibold text-[#1D1D1F] tabular-nums dark:text-[#F5F5F7]">
                    {g.totalText ? `${g.remainingText} / ${g.totalText}` : g.remainingText}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.09]">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r transition-all duration-500 ease-out ${
                      g.health === 'healthy' ? 'from-[#34C759] to-[#30D158]' : gColors.bar
                    }`}
                    style={{ width: `${Math.max(g.percent > 0 ? 4 : 0, Math.min(100, g.percent))}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}

      {details.resetText && (
        <div className="flex items-center gap-1 text-[10.5px] font-medium text-[#8E8E93] tabular-nums">
          <Clock className="h-3 w-3 shrink-0 opacity-75" />
          <span>{details.resetText}</span>
        </div>
      )}
    </div>
  )
}

function BalanceMeterBody({ details, card, bi }) {
  const colors = healthColorClasses(details.health)
  const statusLabel = !details.isAvailable
    ? bi('余额不足', 'Depleted')
    : details.health === 'warning'
      ? bi('余额偏低', 'Low')
      : bi('余额可用', 'Available')
  const modeHint =
    card.mode === 'cordis-live'
      ? bi('Cordis 引擎实时直连', 'Cordis live engine')
      : card.mode === 'dsh-local-ipc'
        ? bi('本机 IPC 读写就绪', 'Local IPC ready')
        : bi('历史只读（打开 DSH 后解锁发送）', 'Read-only (open DSH to send)')

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-1.5">
          <span className={`text-[24px] leading-none font-bold tracking-tight tabular-nums ${colors.text}`}>
            {details.totalText}
          </span>
          <span className="truncate text-[11px] font-medium text-[#8E8E93]">
            {bi('账户余额', 'Balance')}
          </span>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${colors.pill}`}>
          {statusLabel}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-black/[0.06] pt-2.5 dark:border-white/[0.07]">
        <span className="inline-flex items-center gap-1 rounded-full bg-black/[0.045] px-2.5 py-1 text-[10.5px] font-semibold text-[#1D1D1F] tabular-nums dark:bg-white/[0.07] dark:text-[#F5F5F7]">
          <Wallet className="h-3 w-3 shrink-0 text-[#007AFF] dark:text-[#0A84FF]" />
          <span>{bi('充值余额', 'Top-up')}</span>
          <span>{details.toppedUpText}</span>
        </span>
        {details.granted > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/12 px-2.5 py-1 text-[10.5px] font-semibold text-[#1B7A34] tabular-nums dark:bg-[#30D158]/16 dark:text-[#6EE78F]">
            <Coins className="h-3 w-3 shrink-0" />
            <span>{bi('赠送余额', 'Granted')}</span>
            <span>{details.grantedText}</span>
          </span>
        )}
        {details.extraBalances.map((eb) => (
          <span
            key={eb.currency}
            className="inline-flex items-center gap-1 rounded-full bg-black/[0.045] px-2.5 py-1 text-[10.5px] font-semibold text-[#6E6E73] tabular-nums dark:bg-white/[0.07] dark:text-[#98989D]"
          >
            <span>{eb.currency}</span>
            <span>{eb.totalText}</span>
          </span>
        ))}
      </div>

      <div className="text-[10.5px] text-[#8E8E93]">{modeHint}</div>
    </div>
  )
}

function WindowsQuotaBody({ details, bi }) {
  const hasPools = Array.isArray(details?.pools) && details.pools.length > 1
  const hasExtras = Boolean(details?.extraCredits || details?.resetCredits)
  const flatWindows = Array.isArray(details?.windows) ? details.windows : []

  return (
    <div className="space-y-2.5">
      {hasPools ? (
        <div className="grid grid-cols-2 gap-2">
          {details.pools.map((pool) => (
            <div
              key={pool.id}
              className="rounded-[14px] border border-black/[0.05] bg-black/[0.025] px-2 py-2.5 dark:border-white/[0.06] dark:bg-white/[0.03]"
            >
              <div className="mb-2 flex items-center gap-1 px-0.5">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    pool.id === '3p' ? 'bg-[#AF52DE] dark:bg-[#BF5AF2]' : 'bg-[#007AFF] dark:bg-[#0A84FF]'
                  }`}
                />
                <span title={pool.label} className="truncate text-[10.5px] font-semibold text-[#6E6E73] dark:text-[#98989D]">
                  {pool.label}
                </span>
                {pool.badge && (
                  <span className="shrink-0 rounded-full bg-[#AF52DE]/12 px-1.5 py-0.5 text-[9px] leading-none font-semibold text-[#8944AB] dark:bg-[#BF5AF2]/18 dark:text-[#DA8FFF]">
                    {pool.badge}
                  </span>
                )}
              </div>
              <div className={`grid gap-1.5 ${pool.windows.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {pool.windows.map((win) => (
                  <QuotaRingItem key={`${pool.id}-${win.id}`} win={win} compact />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : flatWindows.length === 1 ? (
        <QuotaRingItem win={flatWindows[0]} single />
      ) : (
        <div className={`grid gap-2 ${flatWindows.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {flatWindows.map((win) => (
            <QuotaRingItem key={win.id} win={win} />
          ))}
        </div>
      )}

      {hasExtras && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-black/[0.06] pt-2 dark:border-white/[0.07]">
          {details.extraCredits && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#007AFF]/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#007AFF] tabular-nums dark:bg-[#0A84FF]/16 dark:text-[#409CFF]">
              <Coins className="h-3 w-3 shrink-0" />
              <span>{bi('附加积分', 'Credits')}</span>
              <span>{details.extraCredits.balanceText}</span>
            </span>
          )}
          {details.resetCredits && (
            <span
              title={details.resetCredits.expiryText || bi('免费重置当前限额', 'Free rate-limit reset voucher')}
              className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#1B7A34] tabular-nums dark:bg-[#30D158]/16 dark:text-[#6EE78F]"
            >
              <RotateCcw className="h-3 w-3 shrink-0" />
              <span>
                {bi(
                  `免费重置券 ×${details.resetCredits.availableCount}`,
                  `Free reset ×${details.resetCredits.availableCount}`,
                )}
              </span>
            </span>
          )}
        </div>
      )}
    </div>
  )
}

function QuotaVendorCard({ card, selected, onSelect, bi, index, spanFullOnDesktop = false }) {
  const meta = APP_META[card.app] || APP_META.dsh
  const details = card.quotaDetails
  const tierTags = [details?.planLabel, details?.bucketLabel].filter(Boolean)

  return (
    <button
      type="button"
      onClick={() => onSelect?.(card.app)}
      style={{ animationDelay: `${Math.min(index, 5) * 45}ms` }}
      className={`animate-home-rise-1 group relative flex w-full flex-col rounded-[22px] p-3.5 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.985] ${
        spanFullOnDesktop ? 'sm:col-span-2' : ''
      } ${selected ? 'apple-card-active' : 'apple-card'}`}
    >
      {/* Card Header */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <VendorBadge app={card.app} size="md" active={card.runningCount > 0} className="shrink-0" />
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-[14.5px] font-semibold tracking-[-0.015em] text-[#1D1D1F] dark:text-[#F5F5F7]">
              {meta.shortName}
            </span>
            {tierTags.map((tag) => (
              <span
                key={tag}
                className="shrink-0 rounded-full bg-black/[0.05] px-2 py-0.5 text-[10px] leading-none font-medium text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#A1A1A6]"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {selected ? (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-[#007AFF]/12 px-2 py-0.5 text-[10px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#5AC8FA]">
              <Check className="h-2.5 w-2.5" />
              <span>{bi('当前', 'Active')}</span>
            </span>
          ) : (
            <span
              className={`h-2 w-2 rounded-full ${
                card.available ? (card.writable ? 'bg-[#34C759] dark:bg-[#30D158]' : 'bg-[#FF9500] dark:bg-[#FF9F0A]') : 'bg-[#86868B]/40'
              }`}
              title={card.writable ? bi('读写就绪', 'Read/Write') : bi('只读模式', 'Read-only')}
            />
          )}
        </div>
      </div>

      {/* Quota Body */}
      <div className="flex-1">
        {details?.kind === 'balance' ? (
          <BalanceMeterBody details={details} card={card} bi={bi} />
        ) : details?.kind === 'credits' ? (
          <CreditsMeterBody details={details} bi={bi} />
        ) : (
          <WindowsQuotaBody details={details} bi={bi} />
        )}
      </div>
    </button>
  )
}

function OtherVendorCard({ card, selected, onSelect, bi }) {
  const meta = APP_META[card.app] || APP_META.dsh
  const hint = getOtherVendorHint(card, bi)
  return (
    <button
      type="button"
      onClick={() => onSelect?.(card.app)}
      className={`group flex w-full items-center gap-2.5 rounded-[18px] px-3.5 py-2.5 text-left transition-all duration-150 active:scale-[0.985] ${
        selected ? 'apple-card-active' : 'apple-card'
      }`}
    >
      <VendorBadge app={card.app} size="sm" active={card.runningCount > 0} className="shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[13.5px] font-semibold tracking-[-0.01em] text-[#1D1D1F] dark:text-[#F5F5F7]">
            {meta.shortName}
          </span>
        </div>
        <div className="truncate text-[11px] text-[#86868B]">{hint}</div>
      </div>
      {selected ? (
        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#007AFF]/12 px-2 py-0.5 text-[10px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#5AC8FA]">
          <Check className="h-2.5 w-2.5" />
          <span>{bi('当前', 'Active')}</span>
        </span>
      ) : (
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${
            card.available ? (card.writable ? 'bg-[#34C759] dark:bg-[#30D158]' : 'bg-[#FF9500] dark:bg-[#FF9F0A]') : 'bg-[#86868B]/40'
          }`}
        />
      )}
    </button>
  )
}

export const HomeQuotaDashboard = React.memo(function HomeQuotaDashboard({
  appsStatus = [],
  sessions = [],
  activeApp = 'dsh',
  onSelectApp,
  workspaces = [],
  selectedWorkspace = '',
  onSelectWorkspace,
  onOpenNewChatModal,
  bridgeOnline = false,
  refreshingQuotas = false,
  onRefreshQuotas,
}) {
  const { lang, bi } = useI18n()
  const [nowTick, setNowTick] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])

  const { quotaCards, otherCards, allCards } = useMemo(
    () =>
      buildHomeQuotaCards({
        appsStatus,
        sessions,
        appList: APP_LIST,
        lang,
        now: nowTick,
      }),
    [appsStatus, sessions, lang, nowTick],
  )

  const latestQuotaUpdatedAt = useMemo(() => {
    let latest = 0
    for (const c of quotaCards) {
      if (c.quotaDetails?.updatedAt > latest) latest = c.quotaDetails.updatedAt
    }
    return latest
  }, [quotaCards])

  const updatedLabel = useMemo(() => {
    if (!latestQuotaUpdatedAt) return ''
    const diffSec = Math.max(0, Math.floor((nowTick - latestQuotaUpdatedAt) / 1000))
    if (diffSec < 60) return bi('刚刚更新', 'Updated just now')
    const mins = Math.floor(diffSec / 60)
    if (mins < 60) return bi(`${mins} 分钟前更新`, `Updated ${mins}m ago`)
    const hrs = Math.floor(mins / 60)
    return bi(`${hrs} 小时前更新`, `Updated ${hrs}h ago`)
  }, [latestQuotaUpdatedAt, nowTick, bi])

  const isLoadingInitial = appsStatus.length === 0 && bridgeOnline

  return (
    <div className="mx-auto w-full max-w-2xl pt-3 pb-8 sm:pt-5 lg:max-w-3xl">
      {/* Apple Editorial Dashboard Header */}
      <div className="animate-home-rise mb-4 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <h2 className="shrink-0 text-[20px] font-semibold tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
            {bi('额度总览', 'Quota Overview')}
          </h2>
          {updatedLabel && (
            <span className="truncate text-[11.5px] font-medium text-[#86868B]">
              {updatedLabel}
            </span>
          )}
        </div>

        {onRefreshQuotas && (
          <button
            type="button"
            disabled={refreshingQuotas || !bridgeOnline}
            onClick={() => onRefreshQuotas()}
            title={bi('刷新各厂商实时额度', 'Refresh live vendor quotas')}
            aria-label={bi('刷新额度', 'Refresh quotas')}
            className="apple-card inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium text-[#1D1D1F] transition hover:text-[#007AFF] active:scale-95 disabled:opacity-40 dark:text-[#F5F5F7] dark:hover:text-[#409CFF]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshingQuotas ? 'animate-spin text-[#007AFF] dark:text-[#0A84FF]' : 'text-[#86868B]'}`} />
            <span>{refreshingQuotas ? bi('刷新中', 'Syncing') : bi('刷新', 'Refresh')}</span>
          </button>
        )}
      </div>

      {/* Loading skeleton while initial APPS_STATUS arrives */}
      {isLoadingInitial ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-[22px] border border-black/[0.05] bg-black/[0.03] p-4 dark:border-white/[0.06] dark:bg-white/[0.03]"
            />
          ))}
        </div>
      ) : allCards.length === 0 ? (
        <div className="animate-home-rise-1 apple-card overflow-hidden rounded-[26px] text-center">
          <div className="apple-hero-frame relative h-44 w-full">
            <img
              src={deviceBridgeArt}
              alt=""
              aria-hidden="true"
              className="h-full w-full object-cover object-center opacity-95"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#09090B] to-transparent" />
          </div>
          <div className="px-6 py-5">
            <div className="text-[14.5px] font-semibold tracking-[-0.015em] text-[#1D1D1F] dark:text-[#F5F5F7]">
              {bridgeOnline
                ? bi('本机暂未检测到已安装的 AI 工具', 'No supported AI tools detected on this computer')
                : bi('等待电脑桥接上线', 'Waiting for Your Computer')}
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[#6E6E73] dark:text-[#A1A1A6]">
              {bridgeOnline
                ? bi(
                    '支持 ChatGPT · Antigravity · Claude Code · WorkBuddy · ZCode · Kimi · DeepSeek',
                    'Supports ChatGPT · Antigravity · Claude Code · WorkBuddy · ZCode · Kimi · DeepSeek',
                  )
                : bi(
                    '在电脑上运行 All in One 桌面端后，各厂商实时额度与会话将自动同步至此。',
                    'Launch All in One Desktop on your computer to automatically mirror live quotas and conversations.',
                  )}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Primary Quota Cards Grid (Vendors with live 5h / weekly / credits data) */}
          {quotaCards.length > 0 && (
            <div
              className={`grid grid-cols-1 gap-3.5 ${
                quotaCards.length === 1 ? 'sm:grid-cols-1' : 'sm:grid-cols-2'
              }`}
            >
              {quotaCards.map((card, idx) => (
                <QuotaVendorCard
                  key={card.app}
                  card={card}
                  index={idx}
                  spanFullOnDesktop={quotaCards.length > 1 && quotaCards.length % 2 === 1 && idx === quotaCards.length - 1}
                  selected={activeApp === card.app}
                  onSelect={onSelectApp}
                  bi={bi}
                />
              ))}
            </div>
          )}

          {/* Detected Vendors Without Active Quota Metrics */}
          {otherCards.length > 0 && (
            <div className="animate-home-rise-2 space-y-2.5">
              {quotaCards.length > 0 && (
                <div className="px-1 text-[11.5px] font-semibold tracking-[-0.01em] text-[#86868B]">
                  {bi('其他已就绪工具', 'Other Ready Tools')}
                </div>
              )}
              <div
                className={`grid grid-cols-1 gap-2.5 ${
                  otherCards.length > 1 ? 'sm:grid-cols-2' : 'sm:grid-cols-1'
                }`}
              >
                {otherCards.map((card) => (
                  <OtherVendorCard
                    key={card.app}
                    card={card}
                    selected={activeApp === card.app}
                    onSelect={onSelectApp}
                    bi={bi}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Clean Apple Grouped Project Strip */}
      <div className="animate-home-rise-2 apple-inset-group mt-5 px-4 py-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="text-[12px] font-semibold tracking-[-0.01em] text-[#6E6E73] dark:text-[#A1A1A6]">
            {selectedWorkspace ? bi('目标项目', 'Target Project') : bi('选择项目目录开始新对话', 'Select a project to start chatting')}
          </span>
          {selectedWorkspace && (
            <span
              title={selectedWorkspace}
              className="max-w-[58%] truncate font-mono text-[10.5px] text-[#86868B]"
            >
              {selectedWorkspace}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {workspaces.slice(0, 6).map((w) => {
            const isSel = selectedWorkspace && w.path.toLowerCase() === selectedWorkspace.toLowerCase()
            return (
              <button
                key={w.path}
                type="button"
                title={w.path}
                onClick={() => onSelectWorkspace?.(w.path)}
                className={`inline-flex max-w-[180px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition active:scale-95 ${
                  isSel
                    ? 'border-[#007AFF]/45 bg-[#007AFF]/10 text-[#007AFF] dark:border-[#0A84FF]/55 dark:bg-[#0A84FF]/18 dark:text-[#5AC8FA]'
                    : 'border-black/[0.07] bg-[#F5F5F7]/80 text-[#1D1D1F] hover:border-black/[0.15] dark:border-white/[0.08] dark:bg-white/[0.045] dark:text-[#E5E5EA] dark:hover:border-white/[0.16]'
                }`}
              >
                <Folder className={`h-3 w-3 shrink-0 ${isSel ? 'text-[#007AFF] dark:text-[#5AC8FA]' : 'text-[#86868B]'}`} />
                <span className="truncate">{w.name || w.path}</span>
              </button>
            )
          })}
          <button
            type="button"
            onClick={() => onOpenNewChatModal?.()}
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-black/[0.16] px-3 py-1.5 text-[12px] font-medium text-[#6E6E73] transition hover:border-[#007AFF] hover:text-[#007AFF] active:scale-95 dark:border-white/[0.16] dark:text-[#A1A1A6] dark:hover:border-[#0A84FF] dark:hover:text-[#409CFF]"
          >
            <FolderPlus className="h-3 w-3" />
            <span>{bi('选择目录', 'Choose Folder')}</span>
          </button>
        </div>
      </div>
    </div>
  )
})
