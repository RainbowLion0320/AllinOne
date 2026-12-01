import React, { useEffect, useMemo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import hljs from 'highlight.js/lib/core'
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  Download,
  Eye,
  Image as ImageIcon,
  Info,
  Lightbulb,
  Loader2,
  ShieldAlert,
  WrapText,
} from 'lucide-react'
import { useI18n } from './i18n.jsx'
import {
  getImageLabel,
  isExternalHttpImageUrl,
  isImageTarget,
  isPrivateOrLoopbackUrl,
  resolveImageSrc,
} from './imageUrls.js'
import { needsE2eeMediaLoad } from './e2eeMedia.js'
import {
  getDeliverableMeta,
  getDeliverableName,
  isDeliverableTarget,
} from './deliverableFiles.js'
import { fetchE2eeDeliverableFile, triggerDeliverableDownload } from './e2eeFiles.js'
import { copyTextToClipboard } from './clientHelpers.js'
import {
  StreamingFlagProvider,
  useImageActions,
  useStreamingFlag,
} from '../state/ImageContext.jsx'

const HLJS_ALIASES = {
  bash: 'bash',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  cpp: 'cpp',
  c: 'cpp',
  'c++': 'cpp',
  cc: 'cpp',
  h: 'cpp',
  hpp: 'cpp',
  css: 'css',
  diff: 'diff',
  patch: 'diff',
  dockerfile: 'dockerfile',
  docker: 'dockerfile',
  go: 'go',
  golang: 'go',
  ini: 'ini',
  toml: 'ini',
  java: 'java',
  javascript: 'javascript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  json: 'json',
  markdown: 'markdown',
  md: 'markdown',
  powershell: 'powershell',
  ps1: 'powershell',
  pwsh: 'powershell',
  python: 'python',
  py: 'python',
  rust: 'rust',
  rs: 'rust',
  sql: 'sql',
  typescript: 'typescript',
  ts: 'typescript',
  tsx: 'typescript',
  xml: 'xml',
  html: 'xml',
  svg: 'xml',
  yaml: 'yaml',
  yml: 'yaml',
}

const HLJS_LOADERS = {
  bash: () => import('highlight.js/lib/languages/bash'),
  cpp: () => import('highlight.js/lib/languages/cpp'),
  css: () => import('highlight.js/lib/languages/css'),
  diff: () => import('highlight.js/lib/languages/diff'),
  dockerfile: () => import('highlight.js/lib/languages/dockerfile'),
  go: () => import('highlight.js/lib/languages/go'),
  ini: () => import('highlight.js/lib/languages/ini'),
  java: () => import('highlight.js/lib/languages/java'),
  javascript: () => import('highlight.js/lib/languages/javascript'),
  json: () => import('highlight.js/lib/languages/json'),
  markdown: () => import('highlight.js/lib/languages/markdown'),
  powershell: () => import('highlight.js/lib/languages/powershell'),
  python: () => import('highlight.js/lib/languages/python'),
  rust: () => import('highlight.js/lib/languages/rust'),
  sql: () => import('highlight.js/lib/languages/sql'),
  typescript: () => import('highlight.js/lib/languages/typescript'),
  xml: () => import('highlight.js/lib/languages/xml'),
  yaml: () => import('highlight.js/lib/languages/yaml'),
}

const loadedHljsLangs = new Set()
const loadingHljsLangs = new Map()

function resolveCanonicalHljsLang(raw) {
  const clean = String(raw || '').trim().toLowerCase()
  return HLJS_ALIASES[clean] || ''
}

function ensureHljsLanguage(canonical) {
  if (!canonical) return Promise.resolve(false)
  if (loadedHljsLangs.has(canonical) || hljs.getLanguage(canonical)) {
    loadedHljsLangs.add(canonical)
    return Promise.resolve(true)
  }
  const existing = loadingHljsLangs.get(canonical)
  if (existing) return existing
  const loader = HLJS_LOADERS[canonical]
  if (!loader) return Promise.resolve(false)
  const job = loader()
    .then((mod) => {
      const def = mod?.default || mod
      if (typeof def === 'function') {
        hljs.registerLanguage(canonical, def)
        loadedHljsLangs.add(canonical)
        return true
      }
      return false
    })
    .catch(() => false)
    .finally(() => {
      loadingHljsLangs.delete(canonical)
    })
  loadingHljsLangs.set(canonical, job)
  return job
}

const REMARK_PLUGINS = [remarkGfm]

const ALERT_STYLES = {
  NOTE: {
    Icon: Info,
    labelZh: '说明',
    labelEn: 'Note',
    box: 'border-sky-200/90 bg-sky-50/80 text-sky-900 dark:border-sky-800/70 dark:bg-sky-950/35 dark:text-sky-100',
    title: 'text-sky-700 dark:text-sky-300',
  },
  TIP: {
    Icon: Lightbulb,
    labelZh: '提示',
    labelEn: 'Tip',
    box: 'border-emerald-200/90 bg-emerald-50/80 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/35 dark:text-emerald-100',
    title: 'text-emerald-700 dark:text-emerald-300',
  },
  IMPORTANT: {
    Icon: AlertCircle,
    labelZh: '重要',
    labelEn: 'Important',
    box: 'border-violet-200/90 bg-violet-50/80 text-violet-900 dark:border-violet-800/70 dark:bg-violet-950/35 dark:text-violet-100',
    title: 'text-violet-700 dark:text-violet-300',
  },
  WARNING: {
    Icon: AlertTriangle,
    labelZh: '注意',
    labelEn: 'Warning',
    box: 'border-amber-200/90 bg-amber-50/85 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-100',
    title: 'text-amber-700 dark:text-amber-300',
  },
  CAUTION: {
    Icon: ShieldAlert,
    labelZh: '警告',
    labelEn: 'Caution',
    box: 'border-rose-200/90 bg-rose-50/85 text-rose-950 dark:border-rose-800/70 dark:bg-rose-950/35 dark:text-rose-100',
    title: 'text-rose-700 dark:text-rose-300',
  },
}

function safeUrlTransform(url) {
  const cleaned = String(url || '').replace(/[\u0000-\u001f\u007f]+/g, '').trim()
  if (!cleaned) return ''
  // Strip ASCII whitespace when inspecting scheme to defeat `java\tscript:` / obfuscated schemes
  const compact = cleaned.replace(/\s+/g, '')
  const schemeMatch = compact.match(/^([a-z][a-z0-9+.-]*):/i)
  if (!schemeMatch) {
    // Disallow protocol-relative URLs (`//evil.com`)
    if (compact.startsWith('//')) return ''
    return cleaned
  }
  const scheme = schemeMatch[1].toLowerCase()
  if (scheme === 'https' || scheme === 'http') {
    return /^https?:\/\//i.test(cleaned) ? cleaned : ''
  }
  if (scheme === 'mailto' || scheme === 'tel') {
    return /^(?:mailto|tel):/i.test(cleaned) ? cleaned : ''
  }
  // Local PC file paths (never rendered as real <a href>; converted to DeliverableChip/ImageChip/<code>)
  if (scheme === 'file') {
    return /^file:\/\/\//i.test(cleaned) ? cleaned : ''
  }
  if (/^[a-z]$/i.test(scheme) && /^[A-Za-z]:[\\/]/.test(cleaned)) {
    return cleaned
  }
  return ''
}

/**
 * Normalize line endings and safely angle-bracket local `file:///` links containing spaces
 * so CommonMark parses them reliably without breaking code fences.
 */
function preprocessMarkdown(raw) {
  const normalized = String(raw || '').replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  let inFence = false
  const out = lines.map((line) => {
    if (/^\s*```/.test(line)) {
      inFence = !inFence
      return line
    }
    if (inFence) return line
    // Wrap `file:///...` links containing spaces in angle brackets so react-markdown parses them as links
    return line.replace(/(\[[^\]]+\])\((file:\/\/\/[^)\n]*\s[^)\n]*)\)/g, '$1(<$2>)')
  })
  return out.join('\n')
}

function extractPlainText(node) {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(extractPlainText).join('')
  if (React.isValidElement(node)) return extractPlainText(node.props?.children)
  return ''
}

const CodeBlock = React.memo(function CodeBlock({ language, code }) {
  const { t, bi } = useI18n()
  const isStreaming = useStreamingFlag()
  const [copied, setCopied] = useState(false)
  const [wrap, setWrap] = useState(false)
  const canonicalLang = resolveCanonicalHljsLang(language)
  const [langReady, setLangReady] = useState(() => Boolean(canonicalLang && hljs.getLanguage(canonicalLang)))

  useEffect(() => {
    if (!canonicalLang) {
      setLangReady(false)
      return
    }
    if (hljs.getLanguage(canonicalLang)) {
      setLangReady(true)
      return
    }
    let cancelled = false
    ensureHljsLanguage(canonicalLang).then((ok) => {
      if (!cancelled && ok) setLangReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [canonicalLang])

  // Avoid O(N^2) synchronous syntax highlighting on every streamed token delta;
  // highlight once streaming completes or for static/historical messages.
  const highlightedHtml = useMemo(() => {
    if (isStreaming || !code || !canonicalLang || !langReady) return ''
    try {
      if (hljs.getLanguage(canonicalLang)) {
        return hljs.highlight(code, { language: canonicalLang, ignoreIllegals: true }).value
      }
    } catch {}
    return ''
  }, [canonicalLang, code, isStreaming, langReady])

  const handleCopy = () => {
    void copyTextToClipboard(code).then((ok) => {
      if (!ok) return
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    })
  }

  return (
    <div className="my-3 max-w-full overflow-hidden rounded-[16px] border border-black/[0.08] bg-[#F5F5F7] dark:border-white/[0.09] dark:bg-[#131317]">
      <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] bg-black/[0.025] px-3.5 py-2 text-[11px] font-medium text-[#6E6E73] dark:border-white/[0.07] dark:bg-white/[0.03] dark:text-[#98989D]">
        <span className="truncate font-mono uppercase tracking-[0.06em] text-[10.5px]">
          {language || 'code'}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setWrap((v) => !v)}
            title={wrap ? bi('取消自动换行', 'Disable wrap') : bi('自动换行', 'Wrap lines')}
            className={`inline-flex items-center gap-1 rounded-[8px] px-1.5 py-0.5 transition ${
              wrap
                ? 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#409CFF]'
                : 'hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
            }`}
          >
            <WrapText className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-[8px] px-1.5 py-0.5 transition hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#34C759] dark:text-[#30D158]" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? t('common.copied') : t('common.copy')}</span>
          </button>
        </div>
      </div>
      <pre
        className={`max-w-full p-3.5 font-mono text-[12.5px] leading-[1.65] text-[#1D1D1F] dark:text-[#E5E5EA] ${
          wrap ? 'overflow-x-hidden whitespace-pre-wrap break-words [overflow-wrap:anywhere]' : 'overflow-x-auto'
        }`}
      >
        {highlightedHtml ? (
          <code className="hljs" dangerouslySetInnerHTML={{ __html: highlightedHtml }} />
        ) : (
          <code>{code}</code>
        )}
      </pre>
    </div>
  )
})

function ImageChip({ target, label, imageContext }) {
  const { bi } = useI18n()
  const displayLabel = label || getImageLabel(target)
  const isUrlRef = /^(?:https?:\/\/|data:|blob:)/i.test(target)
  const item = {
    ...(isUrlRef ? { url: target } : { path: target }),
    raw: target,
    name: displayLabel,
  }
  const useE2ee = needsE2eeMediaLoad(item)
  const src = useE2ee ? '' : resolveImageSrc(item)
  const blockedExternal = !useE2ee && isExternalHttpImageUrl(target) && isPrivateOrLoopbackUrl(target)
  if (blockedExternal || (!useE2ee && !src)) {
    return (
      <span
        title={bi('已拦截不安全/内网图片地址', 'Blocked unsafe / private image URL')}
        className="mx-0.5 inline-flex max-w-full items-center gap-1 rounded-lg bg-[#FF3B30]/10 px-2 py-0.5 align-baseline text-[12px] font-medium text-[#C92A22] dark:bg-[#FF453A]/16 dark:text-[#FF8A80]"
      >
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{bi('已拦截图片', 'Blocked image')}</span>
      </span>
    )
  }
  return (
    <button
      type="button"
      onClick={() =>
        (src || useE2ee) &&
        imageContext?.onOpenImage?.({
          images: [{ item, src, label: displayLabel, rawPath: target }],
          index: 0,
        })
      }
      className="mx-0.5 inline-flex max-w-full items-center gap-1 rounded-[8px] bg-[#007AFF]/10 px-2 py-0.5 align-baseline text-[13px] font-medium text-[#007AFF] transition hover:bg-[#007AFF]/16 active:scale-95 dark:bg-[#0A84FF]/16 dark:text-[#409CFF] dark:hover:bg-[#0A84FF]/24"
    >
      <ImageIcon className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{displayLabel}</span>
    </button>
  )
}

function DeliverableChip({ target, label, imageContext }) {
  const { bi } = useI18n()
  const [busy, setBusy] = useState(false)
  const displayLabel = label || getDeliverableName(target)
  const meta = getDeliverableMeta(target)

  const handleClick = async () => {
    if (busy || !imageContext) return
    setBusy(true)
    try {
      if (
        !meta.previewable &&
        imageContext.isLocalDesktopBridge &&
        typeof imageContext.desktopApi?.openDeliverable === 'function'
      ) {
        const res = await imageContext.desktopApi.openDeliverable(target, imageContext.cwd || '')
        if (res?.ok !== false) return
      }
      const entry = await fetchE2eeDeliverableFile(target, imageContext)
      if (meta.previewable && imageContext.onOpenHtmlPreview) {
        const htmlText = await entry.blob.text()
        imageContext.onOpenHtmlPreview({
          html: htmlText,
          filename: entry.filename || displayLabel,
          size: entry.size,
          entry,
        })
      } else {
        await triggerDeliverableDownload(entry)
      }
    } catch (err) {
      imageContext?.onNotify?.(String(err?.message || err || bi('读取文件失败', 'Failed to fetch file')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void handleClick()}
      title={
        meta.previewable
          ? bi(`点击在安全沙盒中预览 ${displayLabel}`, `Preview ${displayLabel} in sandbox`)
          : bi(`点击下载 ${displayLabel}`, `Download ${displayLabel}`)
      }
      className="mx-0.5 inline-flex max-w-full items-center gap-1 rounded-[8px] bg-[#007AFF]/10 px-2 py-0.5 align-baseline text-[13px] font-medium text-[#007AFF] transition hover:bg-[#007AFF]/16 active:scale-95 disabled:opacity-60 dark:bg-[#0A84FF]/16 dark:text-[#409CFF] dark:hover:bg-[#0A84FF]/24"
    >
      {busy ? (
        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
      ) : meta.previewable ? (
        <Eye className="h-3.5 w-3.5 shrink-0" />
      ) : (
        <Download className="h-3.5 w-3.5 shrink-0" />
      )}
      <span className="truncate">{displayLabel}</span>
    </button>
  )
}

function RichBlockquote({ children }) {
  const { lang } = useI18n()
  const childArr = React.Children.toArray(children).filter(
    (child) => !(typeof child === 'string' && child.trim() === ''),
  )
  const firstText = extractPlainText(childArr[0]).trim()
  const alertMatch = firstText.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/s)

  if (alertMatch) {
    const kind = alertMatch[1]
    const spec = ALERT_STYLES[kind] || ALERT_STYLES.NOTE
    const Icon = spec.Icon
    const firstRest = alertMatch[2]
    const remainingChildren = childArr.slice(1)
    return (
      <div className={`my-2.5 rounded-[16px] border px-3.5 py-2.5 text-[14px] leading-relaxed break-words [overflow-wrap:anywhere] ${spec.box}`}>
        <div className={`mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${spec.title}`}>
          <Icon className="h-3.5 w-3.5 shrink-0" />
          <span>{lang === 'en' ? spec.labelEn : spec.labelZh}</span>
        </div>
        {firstRest && <p className="my-0.5 whitespace-pre-wrap">{firstRest}</p>}
        {remainingChildren}
      </div>
    )
  }

  return (
    <blockquote className="my-2.5 rounded-r-[12px] border-l-[3px] border-[#007AFF]/50 bg-black/[0.025] py-1.5 pr-3 pl-3.5 text-[14px] leading-relaxed break-words [overflow-wrap:anywhere] text-[#6E6E73] dark:border-[#0A84FF]/55 dark:bg-white/[0.03] dark:text-[#AEAEB2]">
      {children}
    </blockquote>
  )
}

function MarkdownCode({ className, children }) {
  const imageActions = useImageActions()
  const textVal = extractPlainText(children)
  if (className && /language-/i.test(className)) {
    return <code className={className}>{children}</code>
  }
  if (imageActions && isImageTarget(textVal)) {
    return <ImageChip target={textVal} label={getImageLabel(textVal)} imageContext={imageActions} />
  }
  return (
    <code className="rounded-[6px] bg-black/[0.055] px-1.5 py-0.5 font-mono text-[0.86em] break-words [overflow-wrap:anywhere] text-[#1D1D1F] dark:bg-white/[0.09] dark:text-[#F5F5F7]">
      {children}
    </code>
  )
}

function MarkdownLink({ href, children }) {
  const imageActions = useImageActions()
  const dest = String(href || '').trim()
  const label = extractPlainText(children).trim()
  if (imageActions && isImageTarget(dest)) {
    return <ImageChip target={dest} label={label || getImageLabel(dest)} imageContext={imageActions} />
  }
  if (imageActions && isDeliverableTarget(dest)) {
    return <DeliverableChip target={dest} label={label || getDeliverableName(dest)} imageContext={imageActions} />
  }
  if (/^(?:https?:\/\/|mailto:|tel:)/i.test(dest)) {
    return (
      <a
        href={dest}
        target="_blank"
        rel="noreferrer"
        className="break-all font-medium text-[#007AFF] underline decoration-[#007AFF]/35 underline-offset-2 transition hover:decoration-[#007AFF] dark:text-[#409CFF] dark:decoration-[#409CFF]/40"
      >
        {children}
      </a>
    )
  }
  // Local file links (e.g. [app.js](file:///...)) -> clean inline code badge
  return (
    <code className="rounded-[6px] bg-[#007AFF]/10 px-1.5 py-0.5 font-mono text-[0.86em] break-words [overflow-wrap:anywhere] text-[#007AFF] dark:bg-[#0A84FF]/16 dark:text-[#409CFF]">
      {label || dest}
    </code>
  )
}

function MarkdownImg({ src, alt }) {
  const imageActions = useImageActions()
  const target = String(src || '').trim()
  if (!target) return null
  if (imageActions) {
    return <ImageChip target={target} label={alt || getImageLabel(target)} imageContext={imageActions} />
  }
  const safeSrc = resolveImageSrc(target)
  if (!safeSrc) return null
  if (isExternalHttpImageUrl(safeSrc)) {
    if (isPrivateOrLoopbackUrl(safeSrc)) return null
    return (
      <a
        href={safeSrc}
        target="_blank"
        rel="noreferrer"
        className="mx-0.5 inline-flex max-w-full items-center gap-1 rounded-[8px] bg-[#007AFF]/10 px-2 py-0.5 align-baseline text-[13px] font-medium text-[#007AFF] dark:bg-[#0A84FF]/16 dark:text-[#409CFF]"
      >
        <ImageIcon className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{alt || getImageLabel(safeSrc)}</span>
      </a>
    )
  }
  return (
    <img
      src={safeSrc}
      alt={alt || ''}
      loading="lazy"
      referrerPolicy="no-referrer"
      className="my-2 max-h-80 max-w-full rounded-[14px] border border-black/[0.08] object-contain dark:border-white/[0.1]"
    />
  )
}

/**
 * 100% static component table shared across every MarkdownView instance so React
 * never unmounts/remounts DOM subtrees when connection/transport context updates.
 */
const STATIC_MARKDOWN_COMPONENTS = {
  h1: ({ children }) => (
    <h1 className="mt-4 mb-2 border-b border-black/[0.07] pb-1.5 text-[18px] font-semibold tracking-tight break-words [overflow-wrap:anywhere] text-[#1D1D1F] first:mt-0 dark:border-white/[0.08] dark:text-[#F5F5F7]">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-3.5 mb-2 border-b border-black/[0.05] pb-1 text-[16.5px] font-semibold tracking-tight break-words [overflow-wrap:anywhere] text-[#1D1D1F] first:mt-0 dark:border-white/[0.07] dark:text-[#F5F5F7]">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-3 mb-1.5 text-[15.5px] font-semibold break-words [overflow-wrap:anywhere] text-[#1D1D1F] first:mt-0 dark:text-[#F5F5F7]">
      {children}
    </h3>
  ),
  h4: ({ children }) => (
    <h4 className="mt-2.5 mb-1 text-[14.5px] font-semibold break-words [overflow-wrap:anywhere] text-[#1D1D1F] first:mt-0 dark:text-[#F5F5F7]">
      {children}
    </h4>
  ),
  h5: ({ children }) => (
    <h5 className="mt-2 mb-1 text-sm font-semibold break-words [overflow-wrap:anywhere] text-[#3A3A3C] dark:text-[#D1D1D6]">
      {children}
    </h5>
  ),
  h6: ({ children }) => (
    <h6 className="mt-2 mb-1 text-xs font-semibold uppercase tracking-wide break-words [overflow-wrap:anywhere] text-[#8E8E93]">
      {children}
    </h6>
  ),
  p: ({ children }) => (
    <p className="my-2 text-[15px] leading-[1.72] break-words [overflow-wrap:anywhere] text-[#1D1D1F] first:mt-0 last:mb-0 dark:text-[#F5F5F7]">
      {children}
    </p>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-[#000000] dark:text-white">{children}</strong>
  ),
  em: ({ children }) => (
    <em className="italic text-[#3A3A3C] dark:text-[#E5E5EA]">{children}</em>
  ),
  del: ({ children }) => (
    <del className="text-[#8E8E93] line-through">{children}</del>
  ),
  hr: () => <hr className="my-3.5 border-black/[0.08] dark:border-white/[0.09]" />,
  ul: ({ className, children }) => (
    <ul
      className={`my-2 space-y-1.5 text-[15px] leading-[1.68] break-words [overflow-wrap:anywhere] text-[#1D1D1F] dark:text-[#F5F5F7] ${
        String(className || '').includes('contains-task-list')
          ? 'list-none pl-1'
          : 'list-disc pl-5 marker:text-[#8E8E93]'
      }`}
    >
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="my-2 list-decimal space-y-1.5 pl-5 text-[15px] leading-[1.68] break-words [overflow-wrap:anywhere] text-[#1D1D1F] marker:font-medium marker:text-[#8E8E93] dark:text-[#F5F5F7]">
      {children}
    </ol>
  ),
  li: ({ className, children }) => (
    <li
      className={
        String(className || '').includes('task-list-item')
          ? 'flex items-start gap-2'
          : 'pl-0.5 [&>ul]:my-1 [&>ol]:my-1 [&>p]:my-0.5'
      }
    >
      {children}
    </li>
  ),
  input: ({ type, checked }) => {
    if (type === 'checkbox') {
      return (
        <span
          aria-checked={Boolean(checked)}
          role="checkbox"
          className={`mt-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border text-[10px] ${
            checked
              ? 'border-[#007AFF] bg-[#007AFF] text-white dark:border-[#0A84FF] dark:bg-[#0A84FF]'
              : 'border-black/20 bg-white dark:border-white/25 dark:bg-[#17171B]'
          }`}
        >
          {checked ? <Check className="h-3 w-3 stroke-[3]" /> : null}
        </span>
      )
    }
    return null
  },
  blockquote: ({ children }) => <RichBlockquote>{children}</RichBlockquote>,
  table: ({ children }) => (
    <div className="my-3 max-w-full overflow-x-auto rounded-[16px] border border-black/[0.08] bg-white dark:border-white/[0.09] dark:bg-[#141418]">
      <table className="w-full min-w-full border-collapse text-[13px] leading-snug">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="bg-[#F5F5F7] text-[#6E6E73] dark:bg-white/[0.04] dark:text-[#98989D]">
      {children}
    </thead>
  ),
  tbody: ({ children }) => (
    <tbody className="divide-y divide-black/[0.06] text-[#1D1D1F] dark:divide-white/[0.06] dark:text-[#E5E5EA]">
      {children}
    </tbody>
  ),
  tr: ({ children }) => (
    <tr className="even:bg-black/[0.015] hover:bg-[#007AFF]/[0.04] dark:even:bg-white/[0.015] dark:hover:bg-white/[0.03]">
      {children}
    </tr>
  ),
  th: ({ style, children }) => (
    <th
      style={style}
      className="border-b border-black/[0.07] px-3 py-2.5 text-left font-semibold whitespace-nowrap dark:border-white/[0.08]"
    >
      {children}
    </th>
  ),
  td: ({ style, children }) => (
    <td
      style={style}
      className="max-w-[260px] px-3 py-2 align-top break-words [overflow-wrap:anywhere]"
    >
      {children}
    </td>
  ),
  pre: ({ children }) => {
    const codeEl = React.Children.toArray(children).find((c) => React.isValidElement(c))
    const className = String(codeEl?.props?.className || '')
    const langMatch = className.match(/language-([\w+-]+)/i)
    const rawCode = extractPlainText(codeEl?.props?.children ?? children).replace(/\n$/, '')
    return <CodeBlock language={langMatch ? langMatch[1] : ''} code={rawCode} />
  },
  code: MarkdownCode,
  a: MarkdownLink,
  img: MarkdownImg,
}

/**
 * Full GFM-compliant, XSS-safe Markdown renderer styled for both Mobile & Desktop:
 * - GFM tables (locally scrollable rounded cards with alignment & inline formatting)
 * - Syntax-highlighted code blocks (highlight.js) with copy & wrap toggle
 * - Nested lists, GFM task checklists, GitHub Alert callouts, strikethrough, italic, bold+code
 * - E2EE local image lightbox chips & safe local file path pills
 */
export const MarkdownView = React.memo(function MarkdownView({ text, streaming = false }) {
  const prepared = useMemo(() => preprocessMarkdown(text), [text])

  if (!text) return null

  return (
    <StreamingFlagProvider streaming={streaming}>
      <div className={`min-w-0 max-w-full break-words [overflow-wrap:anywhere] ${streaming ? 'stream-caret' : ''}`}>
        <ReactMarkdown
          remarkPlugins={REMARK_PLUGINS}
          urlTransform={safeUrlTransform}
          components={STATIC_MARKDOWN_COMPONENTS}
        >
          {prepared}
        </ReactMarkdown>
      </div>
    </StreamingFlagProvider>
  )
})
