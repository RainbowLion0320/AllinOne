import React from 'react'
import { APP_META } from '@allinone/shared'
import { bi, getCurrentLang, translate } from '../lib/i18n.js'
import deepseekSvg from '../assets/vendors/deepseek.svg'
import codexSvg from '../assets/vendors/codex.svg'
import claudeSvg from '../assets/vendors/claude.svg'
import antigravitySvg from '../assets/vendors/antigravity.svg'
import workbuddySvg from '../assets/vendors/workbuddy.svg'
import zcodeSvg from '../assets/vendors/zcode.svg'
import kimiSvg from '../assets/vendors/kimi.svg'

const OFFICIAL_VENDOR_SVG = {
  dsh: deepseekSvg,
  codex: codexSvg,
  claude: claudeSvg,
  antigravity: antigravitySvg,
  workbuddy: workbuddySvg,
  zcode: zcodeSvg,
  kimi: kimiSvg,
}

export function formatEffortLabel(effort, lang = getCurrentLang()) {
  if (!effort) return ''
  const key = String(effort).toLowerCase()
  const dictKey = `effort.${key}`
  const val = translate(lang, dictKey)
  return val === dictKey ? effort : val
}

export function getEffortMeta(effort) {
  const key = String(effort || '').trim().toLowerCase()
  if (key === 'off' || key === 'none' || key === 'disabled') {
    return {
      level: 0,
      color: '#8E8E93',
      pillClass: 'bg-black/[0.05] text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#A1A1A6]',
    }
  }
  if (key === 'minimal' || key === 'low') {
    return {
      level: 1,
      color: '#30B0C7',
      pillClass: 'bg-[#30B0C7]/12 text-[#1D7F94] dark:bg-[#40C8E0]/18 dark:text-[#64D2FF]',
    }
  }
  if (key === 'medium' || key === 'enabled') {
    return {
      level: 2,
      color: '#007AFF',
      pillClass: 'bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/18 dark:text-[#5AC8FA]',
    }
  }
  if (key === 'high') {
    return {
      level: 3,
      color: '#5856D6',
      pillClass: 'bg-[#5856D6]/12 text-[#5856D6] dark:bg-[#5E5CE6]/20 dark:text-[#9E9BFF]',
    }
  }
  if (key === 'xhigh') {
    return {
      level: 4,
      color: '#AF52DE',
      pillClass: 'bg-[#AF52DE]/12 text-[#9B3FC7] dark:bg-[#BF5AF2]/20 dark:text-[#DA8FFF]',
    }
  }
  return {
    level: 4,
    color: '#AF52DE',
    pillClass: 'bg-[#AF52DE]/14 text-[#9B3FC7] dark:bg-[#BF5AF2]/22 dark:text-[#DA8FFF]',
  }
}

export function formatModelShort(modelId, modelName, lang = getCurrentLang()) {
  const raw = String(modelName || modelId || '').trim()
  if (!raw) return bi(lang, '默认模型', 'Default')
  if (raw === 'default' || raw.startsWith('默认模型')) return bi(lang, '默认', 'Default')
  return raw
    .replace(/\s*\(Alias\)\s*/gi, '')
    .replace(/^Claude\s+/i, '')
    .replace(/^DeepSeek\s+/i, 'DS ')
    .replace(/^deepseek-/i, 'DS-')
    .slice(0, 22)
}

/**
 * Official brand vector icons for DeepSeek (DSH), OpenAI ChatGPT, Anthropic Claude,
 * Google Antigravity, Tencent WorkBuddy, Zhipu ZCode, and Moonshot Kimi.
 */
export function VendorIcon({ app, size = 18, className = '', mono = false, active = false }) {
  const color = mono ? 'currentColor' : APP_META[app]?.color || '#007AFF'

  if (app === 'all') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <rect x="3.5" y="3.5" width="7" height="7" rx="2" fill="currentColor" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="2" fill="currentColor" opacity="0.72" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="2" fill="currentColor" opacity="0.72" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="2" fill="currentColor" opacity="0.45" />
      </svg>
    )
  }

  const src = OFFICIAL_VENDOR_SVG[app]
  if (src) {
    return (
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        draggable={false}
        decoding="async"
        aria-hidden="true"
        style={{
          width: size,
          height: size,
          ...(active ? { '--vendor-glow': APP_META[app]?.color || '#007AFF' } : {}),
        }}
        className={`inline-block shrink-0 select-none object-contain ${
          app === 'codex' || app === 'workbuddy' || app === 'zcode' || app === 'kimi' ? 'rounded-[22%]' : ''
        } ${active ? 'vendor-icon-live' : ''} ${className}`}
      />
    )
  }

  return (
    <span
      className="inline-block rounded-full"
      style={{ width: size * 0.6, height: size * 0.6, backgroundColor: color }}
    />
  )
}

const BADGE_SIZES = {
  xs: { box: 'h-5.5 w-5.5 rounded-lg', icon: 14 },
  sm: { box: 'h-6 w-6 rounded-lg', icon: 15 },
  md: { box: 'h-7 w-7 rounded-xl', icon: 17 },
  lg: { box: 'h-8.5 w-8.5 rounded-xl', icon: 20 },
}

const VENDOR_TINTS = {
  dsh: 'bg-[#007AFF]/10 ring-[#007AFF]/20 dark:bg-[#0A84FF]/16 dark:ring-[#0A84FF]/28',
  codex: 'bg-[#10A37F]/10 ring-[#10A37F]/20 dark:bg-[#10A37F]/16 dark:ring-[#10A37F]/28',
  claude: 'bg-[#D97757]/10 ring-[#D97757]/20 dark:bg-[#D97757]/16 dark:ring-[#D97757]/28',
  antigravity: 'bg-[#0A84FF]/10 ring-[#0A84FF]/20 dark:bg-[#0A84FF]/16 dark:ring-[#0A84FF]/28',
  workbuddy: 'bg-[#34C759]/10 ring-[#34C759]/20 dark:bg-[#30D158]/16 dark:ring-[#30D158]/28',
  zcode: 'bg-black/[0.06] ring-black/[0.12] dark:bg-white/[0.08] dark:ring-white/[0.16]',
  kimi: 'bg-[#0A84FF]/10 ring-[#0A84FF]/20 dark:bg-[#0A84FF]/16 dark:ring-[#0A84FF]/28',
}

/**
 * Sleek tinted icon tile replacing old text badges ("DSH", "GPT", "CLD", "AGY", "WKB", "ZCD", "KMI").
 * Pass `active={true}` for in-progress conversations to render a soft brand-colored breathing aura.
 */
export function VendorBadge({ app, size = 'sm', active = false, className = '' }) {
  const cfg = BADGE_SIZES[size] || BADGE_SIZES.sm
  const tint = VENDOR_TINTS[app] || VENDOR_TINTS.dsh
  const glowColor = APP_META[app]?.color || '#0A84FF'
  return (
    <span
      style={active ? { '--vendor-glow': glowColor } : undefined}
      className={`inline-flex shrink-0 items-center justify-center ring-1 ring-inset ${cfg.box} ${tint} ${
        active ? 'vendor-badge-live' : ''
      } ${className}`}
      title={APP_META[app]?.name || app}
    >
      <VendorIcon app={app} size={cfg.icon} />
    </span>
  )
}
