import React from 'react'
import { HelpCircle } from 'lucide-react'
import { translate } from '../../lib/i18n.js'

export function formatRelativeSeen(ts, lang) {
  if (!ts) return ''
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (diffSec < 60) return translate(lang, 'time.justNow')
  if (diffSec < 3600) return translate(lang, 'time.minsAgo', { n: Math.floor(diffSec / 60) })
  if (diffSec < 86400) return translate(lang, 'time.hoursAgo', { n: Math.floor(diffSec / 3600) })
  return translate(lang, 'time.daysAgo', { n: Math.floor(diffSec / 86400) })
}

export function formatClientDeviceLabel(name, kind, lang) {
  const raw = String(name || '').trim()
  if (lang === 'en') {
    if (raw) return raw
    if (kind === 'desktop') return 'Desktop App'
    if (kind === 'mobile') return 'Mobile App'
    return 'Web Client'
  }
  if (/^Windows Desktop(?:\s*·\s*(.+))?$/i.test(raw)) {
    const host = raw.replace(/^Windows Desktop(?:\s*·\s*)?/i, '').trim()
    return host ? `Windows 桌面端 · ${host}` : 'Windows 桌面端'
  }
  if (/^macOS Desktop(?:\s*·\s*(.+))?$/i.test(raw)) {
    const host = raw.replace(/^macOS Desktop(?:\s*·\s*)?/i, '').trim()
    return host ? `macOS 桌面端 · ${host}` : 'macOS 桌面端'
  }
  if (/^Linux Desktop(?:\s*·\s*(.+))?$/i.test(raw)) {
    const host = raw.replace(/^Linux Desktop(?:\s*·\s*)?/i, '').trim()
    return host ? `Linux 桌面端 · ${host}` : 'Linux 桌面端'
  }
  if (/^Desktop App$/i.test(raw)) return '桌面端'
  if (/^Android App$/i.test(raw)) return 'Android 客户端'
  if (/^iOS App$/i.test(raw)) return 'iOS 客户端'
  if (/^Web Client$/i.test(raw)) return '网页浏览器'
  if (raw) return raw
  if (kind === 'desktop') return '桌面端'
  if (kind === 'mobile') return '手机端'
  return '网页浏览器'
}

export function ToggleSwitch({ checked, onChange, disabled = false, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-[24px] w-[42px] shrink-0 items-center rounded-full transition-colors duration-200 disabled:opacity-50 ${
        checked
          ? 'bg-[#34C759] dark:bg-[#30D158]'
          : 'bg-black/[0.16] dark:bg-white/[0.18]'
      }`}
    >
      <span
        className={`inline-block h-[20px] w-[20px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.22)] transition-transform duration-200 ${
          checked ? 'translate-x-[20px]' : 'translate-x-[2px]'
        }`}
      />
    </button>
  )
}

export function HelpButton({ active, onClick, label }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      aria-expanded={active}
      aria-label={label}
      className={`inline-flex shrink-0 items-center justify-center rounded-full p-0.5 transition ${
        active
          ? 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#409CFF]'
          : 'text-[#8E8E93] hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:hover:bg-white/[0.08] dark:hover:text-[#F5F5F7]'
      }`}
    >
      <HelpCircle className="h-3.5 w-3.5" />
    </button>
  )
}

export function HelpCallout({ show, children }) {
  if (!show) return null
  return (
    <div className="mt-2 rounded-[12px] border border-black/[0.06] bg-black/[0.03] px-3 py-2 text-[11px] leading-relaxed text-[#6E6E73] dark:border-white/[0.07] dark:bg-white/[0.04] dark:text-[#98989D]">
      {children}
    </div>
  )
}
