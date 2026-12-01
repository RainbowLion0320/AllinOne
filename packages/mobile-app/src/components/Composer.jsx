import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { APP_META } from '@allinone/shared'
import {
  ArrowUp,
  BookOpen,
  ChevronDown,
  Clock,
  Eraser,
  FileCode,
  FileDiff,
  FileSearch,
  FoldVertical,
  Globe,
  ListTodo,
  Loader2,
  MessageSquarePlus,
  MessageSquareText,
  Paperclip,
  SlidersHorizontal,
  Sparkles,
  Square,
  Timer,
  Users,
  X,
} from 'lucide-react'
import { formatEffortLabel, formatModelShort, getEffortMeta } from './VendorIcon.jsx'
import { useI18n } from '../lib/i18n.jsx'
import { clearDraft, loadDraft, saveDraft } from '../lib/draftStore.js'

// Native slash commands inherited from each AI tool (forwarded directly on send)
const NATIVE_SLASH_COMMANDS = {
  antigravity: [
    { cmd: '/plan', needsArgs: true, icon: ListTodo, zh: '计划模式 · 先规划步骤再执行', en: 'Plan step-by-step before executing' },
    { cmd: '/goal', needsArgs: true, icon: Timer, zh: '目标模式 · 持续推进直到完成', en: 'Run until the goal is completely finished' },
    { cmd: '/compact', icon: FoldVertical, zh: '压缩总结当前对话上下文', en: 'Compact & summarize conversation context' },
    { cmd: '/schedule', needsArgs: true, icon: Clock, zh: '设置定时或周期执行任务', en: 'Schedule recurring job or one-shot timer' },
    { cmd: '/browser', needsArgs: true, icon: Globe, zh: '调用浏览器 Agent 处理网页任务', en: 'Invoke browser agent for web tasks' },
    { cmd: '/btw', needsArgs: true, icon: MessageSquarePlus, zh: '附带一个独立的快速提问', en: 'Ask a quick side question' },
    { cmd: '/grill-me', icon: MessageSquareText, zh: '交互式访谈对齐方案细节', en: 'Interactive interview to align on a plan' },
    { cmd: '/teamwork', needsArgs: true, icon: Users, zh: '多 Agent 协同处理复杂任务', en: 'Multi-agent teamwork for large projects' },
    { cmd: '/boost', needsArgs: true, icon: Sparkles, zh: '深度思考与多视角严格验证', en: 'Deep thinking & rigorous verification' },
    { cmd: '/learn', icon: BookOpen, zh: '固化经验偏好供后续复用', en: 'Persist learnings for future tasks' },
  ],
  codex: [
    { cmd: '/plan', needsArgs: true, icon: ListTodo, zh: '计划模式 · 先制定实施计划', en: 'Plan mode before executing changes' },
    { cmd: '/goal', needsArgs: true, icon: Timer, zh: '设定当前线程持续目标', en: 'Set an active goal for this thread' },
    { cmd: '/compact', icon: FoldVertical, zh: '压缩当前对话上下文', en: 'Compact conversation context' },
    { cmd: '/review', icon: FileSearch, zh: '审查当前代码改动', en: 'Review workspace changes' },
    { cmd: '/diff', icon: FileDiff, zh: '查看当前工作区改动', en: 'Inspect current workspace diff' },
  ],
  claude: [
    { cmd: '/plan', needsArgs: true, icon: ListTodo, zh: '计划模式 · 只读分析并制定方案', en: 'Enter read-only plan mode' },
    { cmd: '/compact', icon: FoldVertical, zh: '压缩当前对话上下文', en: 'Compact conversation context' },
    { cmd: '/review', icon: FileSearch, zh: '代码审查与风险检查', en: 'Review code changes' },
    { cmd: '/clear', icon: Eraser, zh: '清空当前上下文重新开始', en: 'Clear conversation history' },
    { cmd: '/init', icon: FileCode, zh: '初始化项目 CLAUDE.md 指引', en: 'Initialize project CLAUDE.md guide' },
  ],
  dsh: [
    { cmd: '/plan', needsArgs: true, icon: ListTodo, zh: '计划模式', en: 'Plan mode' },
    { cmd: '/compact', icon: FoldVertical, zh: '压缩对话上下文', en: 'Compact conversation context' },
  ],
  workbuddy: [
    { cmd: '/plan', needsArgs: true, icon: ListTodo, zh: '计划模式 · 只读分析并制定方案', en: 'Enter read-only plan mode' },
    { cmd: '/compact', icon: FoldVertical, zh: '压缩当前对话上下文', en: 'Compact conversation context' },
    { cmd: '/review', icon: FileSearch, zh: '审查当前代码改动', en: 'Review code changes' },
    { cmd: '/clear', icon: Eraser, zh: '清空当前上下文重新开始', en: 'Clear conversation history' },
    { cmd: '/init', icon: FileCode, zh: '初始化项目指引文件', en: 'Initialize project guide' },
  ],
  zcode: [
    { cmd: '/plan', needsArgs: true, icon: ListTodo, zh: '计划模式 · 只读分析并规划方案', en: 'Plan mode before applying edits' },
    { cmd: '/goal', needsArgs: true, icon: Timer, zh: '设定当前会话持续目标', en: 'Set or manage session goal' },
    { cmd: '/compact', icon: FoldVertical, zh: '压缩当前对话上下文', en: 'Compact conversation context' },
    { cmd: '/init', icon: FileCode, zh: '初始化项目 AGENTS.md 指引', en: 'Initialize workspace AGENTS.md guide' },
    { cmd: '/skill', needsArgs: true, icon: Sparkles, zh: '调用本地技能处理任务', en: 'Invoke a local ZCode skill' },
  ],
  kimi: [
    { cmd: '/plan', needsArgs: true, icon: ListTodo, zh: '计划模式 · 先规划步骤再执行', en: 'Plan mode before executing' },
    { cmd: '/goal', needsArgs: true, icon: Timer, zh: '目标模式 · 持续推进直到完成', en: 'Run in continuous goal mode' },
    { cmd: '/compact', icon: FoldVertical, zh: '压缩当前对话上下文', en: 'Compact conversation context' },
    { cmd: '/skill', needsArgs: true, icon: Sparkles, zh: '调用 Kimi 本地技能处理任务', en: 'Invoke a local Kimi skill' },
  ],
}

function revokeAttachmentPreview(att) {
  const url = att?.localPreviewUrl
  if (typeof url === 'string' && url.startsWith('blob:')) {
    try { URL.revokeObjectURL(url) } catch {}
  }
}

const MIME_EXT_MAP = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/svg+xml': 'svg',
}

function normalizePastedFile(file, idx = 0) {
  if (!file) return null
  const rawName = String(file.name || '').trim()
  const mime = String(file.type || '').toLowerCase()
  const isGenericClipboardImg = !rawName || /^image\.(png|jpe?g|webp|gif|bmp)$/i.test(rawName)
  if (!isGenericClipboardImg) return file
  const ext = MIME_EXT_MAP[mime] || (rawName.includes('.') ? rawName.split('.').pop() : 'png') || 'png'
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  const suffix = idx > 0 ? `-${idx + 1}` : ''
  const nextName = `pasted-${stamp}${suffix}.${ext}`
  try {
    return new File([file], nextName, { type: file.type || `image/${ext}`, lastModified: file.lastModified || Date.now() })
  } catch {
    return file
  }
}

function ComposerAttachmentChip({ att, onRemove }) {
  const isImg = String(att?.mimeType || '').startsWith('image/')
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    setLoadError(false)
  }, [att?.id, att?.localPreviewUrl])

  const thumbSrc = isImg && !loadError ? String(att?.localPreviewUrl || '') : ''

  if (isImg && thumbSrc) {
    return (
      <div className="animate-chip-in relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-[14px] border border-black/[0.08] bg-black/[0.04] shadow-2xs dark:border-white/[0.1] dark:bg-white/[0.06]">
        <img
          src={thumbSrc}
          alt={att.filename}
          onError={() => setLoadError(true)}
          className="h-full w-full object-cover"
        />
        <button
          type="button"
          onClick={onRemove}
          className="absolute top-0.5 right-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-black/70 text-white hover:bg-[#FF3B30]"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    )
  }

  return (
    <span className="animate-chip-in inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-black/[0.035] px-2.5 py-1 text-xs text-[#1D1D1F] dark:border-white/[0.1] dark:bg-white/[0.07] dark:text-[#F5F5F7]">
      <span className="max-w-[140px] truncate">{att.filename}</span>
      <button
        type="button"
        onClick={onRemove}
        className="text-[#8E8E93] hover:text-[#FF3B30] dark:hover:text-[#FF453A]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </span>
  )
}

export const Composer = React.memo(function Composer({
  draftKey = '',
  activeApp,
  streaming,
  disabled,
  needsWorkspace = false,
  targetWorkspaceName = '',
  modelPref,
  modelDisplayName,
  onOpenModelPicker,
  onUploadFile,
  onSend,
  onInterrupt,
  onError = null,
}) {
  const { lang, bi } = useI18n()
  const [text, setText] = useState(() => loadDraft(draftKey).text)
  const [attachments, setAttachments] = useState(() => loadDraft(draftKey).attachments)
  const [uploading, setUploading] = useState(false)
  const [draggingFiles, setDraggingFiles] = useState(false)
  const [sending, setSending] = useState(false)
  const [inlineError, setInlineError] = useState('')
  const [slashDismissed, setSlashDismissed] = useState(false)
  const [slashIdx, setSlashIdx] = useState(0)
  const fileRef = useRef(null)
  const textareaRef = useRef(null)
  const slashListRef = useRef(null)
  const draftKeyRef = useRef(draftKey)
  const textRef = useRef(text)
  const attachmentsRef = useRef(attachments)
  const sendingRef = useRef(false)
  const uploadingCountRef = useRef(0)
  const dragDepthRef = useRef(0)
  const composingRef = useRef(false)
  const mountedRef = useRef(true)
  textRef.current = text
  attachmentsRef.current = attachments

  const meta = APP_META[activeApp] || APP_META.dsh

  // Match leading single slash token (e.g. "/", "/p", "/plan") before any space
  const slashMatch = !slashDismissed && !disabled && !needsWorkspace ? /^\/([^\s]*)$/.exec(text) : null
  const slashQuery = slashMatch ? slashMatch[1].toLowerCase() : null
  const slashOptions = useMemo(() => {
    if (slashQuery === null) return []
    const list = NATIVE_SLASH_COMMANDS[activeApp] || NATIVE_SLASH_COMMANDS.dsh
    if (!slashQuery) return list
    return list.filter((item) => item.cmd.slice(1).toLowerCase().includes(slashQuery))
  }, [activeApp, slashQuery])
  const showSlashMenu = slashQuery !== null && slashOptions.length > 0

  useEffect(() => {
    setSlashIdx(0)
  }, [slashQuery, activeApp])

  useEffect(() => {
    if (!showSlashMenu || !slashListRef.current) return
    const activeEl = slashListRef.current.children?.[slashIdx]
    activeEl?.scrollIntoView?.({ block: 'nearest' })
  }, [showSlashMenu, slashIdx])

  const autoResize = (el) => {
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }

  // Revoke any unsent blob preview URLs on unmount (sent attachments are already cleared from ref)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      for (const att of attachmentsRef.current) {
        revokeAttachmentPreview(att)
      }
    }
  }, [])

  // Save outgoing conversation's draft and restore incoming conversation's draft whenever draftKey changes
  useEffect(() => {
    const prevKey = draftKeyRef.current
    if (prevKey === draftKey) return
    if (!sendingRef.current) {
      saveDraft(prevKey, { text: textRef.current, attachments: attachmentsRef.current })
      for (const att of attachmentsRef.current) {
        revokeAttachmentPreview(att)
      }
    } else if (prevKey.includes('::__new__::')) {
      clearDraft(prevKey)
    }
    draftKeyRef.current = draftKey
    const nextDraft = loadDraft(draftKey)
    textRef.current = nextDraft.text
    attachmentsRef.current = nextDraft.attachments
    setText(nextDraft.text)
    setAttachments(nextDraft.attachments)
    setInlineError('')
    setSlashDismissed(false)
  }, [draftKey])

  // Keep textarea height synced cleanly after switching to a restored draft (or empty box)
  useLayoutEffect(() => {
    autoResize(textareaRef.current)
  }, [draftKey, text])

  const updateText = (nextText) => {
    textRef.current = nextText
    setText(nextText)
    setSlashDismissed(false)
    saveDraft(draftKeyRef.current, { text: nextText, attachments: attachmentsRef.current })
  }

  const applySlashCommand = (cmdStr) => {
    const next = `${cmdStr} `
    textRef.current = next
    setText(next)
    setSlashDismissed(true)
    saveDraft(draftKeyRef.current, { text: next, attachments: attachmentsRef.current })
    // Focus synchronously inside the user tap/click gesture so iOS Safari keeps the virtual keyboard open
    const elSync = textareaRef.current
    if (elSync) {
      try { elSync.focus() } catch {}
    }
    requestAnimationFrame(() => {
      const el = textareaRef.current
      if (!el) return
      el.focus()
      el.setSelectionRange(next.length, next.length)
      autoResize(el)
    })
  }

  const updateAttachments = (updater) => {
    setAttachments((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      attachmentsRef.current = next
      saveDraft(draftKeyRef.current, { text: textRef.current, attachments: next })
      return next
    })
  }

  const handleRemoveAttachment = (attId) => {
    updateAttachments((prev) => {
      const removed = prev.find((x) => x.id === attId)
      if (removed) revokeAttachmentPreview(removed)
      return prev.filter((x) => x.id !== attId)
    })
  }

  const uploadFiles = async (rawFiles) => {
    const list = Array.from(rawFiles || []).filter(Boolean)
    if (list.length === 0 || !onUploadFile || disabled || sendingRef.current) return
    const targetKey = draftKeyRef.current
    uploadingCountRef.current += 1
    if (mountedRef.current) {
      setUploading(true)
      setInlineError('')
    }
    try {
      for (const file of list) {
        const uploaded = await onUploadFile(file)
        if (!uploaded || typeof uploaded !== 'object') continue
        if (!mountedRef.current) {
          revokeAttachmentPreview(uploaded)
          const existing = loadDraft(targetKey)
          saveDraft(targetKey, {
            text: existing.text,
            attachments: [...existing.attachments, uploaded],
          })
          continue
        }
        if (draftKeyRef.current === targetKey) {
          updateAttachments((prev) => [...prev, uploaded])
        } else {
          // User switched conversations mid-upload: revoke ephemeral blob URL and persist scoped metadata
          revokeAttachmentPreview(uploaded)
          const existing = loadDraft(targetKey)
          saveDraft(targetKey, {
            text: existing.text,
            attachments: [...existing.attachments, uploaded],
          })
        }
      }
    } catch (err) {
      const msg = bi(`上传失败：${err?.message || err}`, `Upload failed: ${err?.message || err}`)
      if (onError) onError(msg)
      else if (mountedRef.current) setInlineError(msg)
    } finally {
      uploadingCountRef.current = Math.max(0, uploadingCountRef.current - 1)
      if (mountedRef.current && uploadingCountRef.current === 0) {
        setUploading(false)
      }
    }
  }

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return
    void uploadFiles(files)
  }

  const handlePaste = (e) => {
    if (disabled || sendingRef.current || !onUploadFile) return
    const dt = e.clipboardData
    if (!dt) return
    const extracted = []
    if (dt.items && dt.items.length > 0) {
      for (const item of dt.items) {
        if (item.kind === 'file') {
          const f = item.getAsFile?.()
          if (f) extracted.push(f)
        }
      }
    }
    if (extracted.length === 0 && dt.files && dt.files.length > 0) {
      for (const f of dt.files) {
        if (f) extracted.push(f)
      }
    }
    if (extracted.length === 0) return

    // Avoid hijacking rich-text pastes (e.g. Excel/Word tables) that bundle both plain text + HTML + synthetic image.png
    const plainText = String(dt.getData?.('text/plain') || '').trim()
    const hasHtml = Boolean(dt.getData?.('text/html'))
    const allGenericImgs = extracted.every((f) => !f.name || /^image\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name))
    if (plainText && hasHtml && allGenericImgs) return

    e.preventDefault()
    const normalized = extracted.map((f, idx) => normalizePastedFile(f, idx)).filter(Boolean)
    if (normalized.length > 0) {
      void uploadFiles(normalized)
    }
  }

  const hasDraggedFiles = (dt) => {
    if (!dt) return false
    const types = Array.from(dt.types || [])
    return types.includes('Files') || (dt.files && dt.files.length > 0)
  }

  const handleDragEnter = (e) => {
    if (disabled || sendingRef.current || !onUploadFile || !hasDraggedFiles(e.dataTransfer)) return
    e.preventDefault()
    dragDepthRef.current += 1
    setDraggingFiles(true)
  }

  const handleDragOver = (e) => {
    if (disabled || sendingRef.current || !onUploadFile || !hasDraggedFiles(e.dataTransfer)) return
    e.preventDefault()
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
  }

  const handleDragLeave = (e) => {
    if (!draggingFiles) return
    e.preventDefault()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) setDraggingFiles(false)
  }

  const handleDrop = (e) => {
    dragDepthRef.current = 0
    if (draggingFiles) setDraggingFiles(false)
    if (disabled || sendingRef.current || !onUploadFile || !hasDraggedFiles(e.dataTransfer)) return
    e.preventDefault()
    const files = Array.from(e.dataTransfer?.files || []).filter(Boolean)
    if (files.length > 0) {
      void uploadFiles(files)
    }
  }

  const handleSubmit = async () => {
    const rawText = textRef.current
    const trimmed = rawText.trim()
    const curAttachments = attachmentsRef.current
    if (!trimmed && curAttachments.length === 0) return
    if (disabled || streaming || uploading || sendingRef.current || needsWorkspace) return
    const originDraftKey = draftKeyRef.current
    sendingRef.current = true
    setSending(true)
    setInlineError('')

    const restoreOnFailure = () => {
      const currentKey = draftKeyRef.current
      const originScopePrefix = originDraftKey.includes('::__new__::')
        ? `${originDraftKey.split('::__new__::')[0]}::`
        : ''
      const transitionedToCreatedSession = Boolean(
        originScopePrefix &&
          currentKey !== originDraftKey &&
          currentKey.startsWith(originScopePrefix) &&
          !currentKey.includes('::__new__::'),
      )

      if (mountedRef.current && (currentKey === originDraftKey || transitionedToCreatedSession)) {
        if (transitionedToCreatedSession) {
          clearDraft(originDraftKey)
        }
        if (textRef.current === '' && attachmentsRef.current.length === 0) {
          textRef.current = rawText
          attachmentsRef.current = curAttachments
          setText(rawText)
          setAttachments(curAttachments)
        } else {
          for (const att of curAttachments) {
            revokeAttachmentPreview(att)
          }
        }
        saveDraft(currentKey, { text: textRef.current, attachments: attachmentsRef.current })
      } else {
        for (const att of curAttachments) {
          revokeAttachmentPreview(att)
        }
        if (transitionedToCreatedSession) {
          clearDraft(originDraftKey)
          saveDraft(currentKey, { text: rawText, attachments: curAttachments })
        } else {
          saveDraft(originDraftKey, { text: rawText, attachments: curAttachments })
        }
      }
    }

    try {
      const result = await onSend({ text: trimmed, attachments: curAttachments })
      if (result === false) {
        restoreOnFailure()
        return
      }
      clearDraft(originDraftKey)
      if (mountedRef.current && draftKeyRef.current === originDraftKey) {
        textRef.current = ''
        attachmentsRef.current = []
        setText('')
        setAttachments([])
        setSlashDismissed(false)
        if (textareaRef.current) textareaRef.current.style.height = 'auto'
      }
    } catch {
      restoreOnFailure()
    } finally {
      sendingRef.current = false
      if (mountedRef.current) {
        setSending(false)
      }
    }
  }

  const handleKeyDown = (e) => {
    const isImeComposing = Boolean(
      composingRef.current || e.nativeEvent?.isComposing || e.keyCode === 229,
    )
    if (showSlashMenu && !isImeComposing) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSlashIdx((i) => (i + 1) % slashOptions.length)
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSlashIdx((i) => (i - 1 + slashOptions.length) % slashOptions.length)
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        setSlashDismissed(true)
        return
      }
      if (e.key === 'Tab') {
        e.preventDefault()
        const picked = slashOptions[slashIdx] || slashOptions[0]
        if (picked) applySlashCommand(picked.cmd)
        return
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        const picked = slashOptions[slashIdx] || slashOptions[0]
        // Complete partial commands or argument-requiring commands (e.g. /plan, /goal, /browser) with a trailing space
        if (picked && (picked.needsArgs || text.trim().toLowerCase() !== picked.cmd.toLowerCase())) {
          e.preventDefault()
          applySlashCommand(picked.cmd)
          return
        }
      }
    }

    if (e.key === 'Enter' && !e.shiftKey && !isImeComposing) {
      e.preventDefault()
      if (!uploading && !sendingRef.current) {
        void handleSubmit()
      }
    }
  }

  const canSend =
    (text.trim().length > 0 || attachments.length > 0) &&
    !disabled &&
    !uploading &&
    !sending &&
    !needsWorkspace
  const placeholderText = needsWorkspace
    ? bi('请先在上方选择目标项目目录...', 'Select a project directory above first...')
    : targetWorkspaceName
      ? bi(`在 ${targetWorkspaceName} 给 ${meta.shortName} 发送消息...`, `Message ${meta.shortName} in ${targetWorkspaceName}...`)
      : bi(`给 ${meta.shortName} 发送消息...`, `Message ${meta.shortName}...`)

  return (
    <div className="pb-safe shrink-0 bg-gradient-to-t from-white via-white/96 to-transparent px-3.5 pt-2 dark:from-[#0A0A0C] dark:via-[#0A0A0C]/96 dark:to-transparent">
      <div className="relative mx-auto w-full max-w-2xl lg:max-w-3xl">
        {/* Native Slash Command Apple Liquid Glass Popover */}
        {showSlashMenu && (
          <div
            ref={slashListRef}
            role="listbox"
            aria-label={bi('斜杠命令', 'Slash commands')}
            className="animate-pop-up apple-glass-popover absolute right-0 bottom-full left-0 z-30 mb-2 max-h-72 overflow-y-auto rounded-[20px] p-1.5"
          >
            {slashOptions.map((item, idx) => {
              const active = idx === slashIdx
              const CmdIcon = item.icon
              return (
                <button
                  key={item.cmd}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setSlashIdx(idx)}
                  onClick={() => applySlashCommand(item.cmd)}
                  className={`flex w-full items-center gap-2.5 rounded-[12px] px-2.5 py-2 text-left transition ${
                    active
                      ? 'bg-[#007AFF]/11 dark:bg-[#0A84FF]/20'
                      : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  {CmdIcon && (
                    <CmdIcon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        active ? 'text-[#007AFF] dark:text-[#409CFF]' : 'text-[#86868B]'
                      }`}
                    />
                  )}
                  <span
                    className={`shrink-0 font-mono text-xs font-semibold ${
                      active ? 'text-[#007AFF] dark:text-[#409CFF]' : 'text-[#1D1D1F] dark:text-[#F5F5F7]'
                    }`}
                  >
                    {item.cmd}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[11.5px] text-[#6E6E73] dark:text-[#A1A1A6]">
                    {bi(item.zh, item.en)}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {inlineError && (
          <div className="animate-reveal-down mb-2 flex items-center justify-between gap-2 rounded-[14px] bg-[#FF3B30]/10 px-3 py-1.5 text-xs text-[#D70015] dark:bg-[#FF453A]/16 dark:text-[#FF6961]">
            <span className="min-w-0 flex-1 truncate">{inlineError}</span>
            <button type="button" onClick={() => setInlineError('')} className="shrink-0 p-0.5 hover:opacity-75">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {/* Pending attachment chips */}
        {attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2 px-1">
            {attachments.map((att, idx) => (
              <ComposerAttachmentChip
                key={att?.id || att?.url || `att-${idx}`}
                att={att}
                onRemove={() => handleRemoveAttachment(att?.id)}
              />
            ))}
          </div>
        )}

        {/* Floating Apple Liquid Glass Capsule Composer */}
        <div
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`apple-glass-dock rounded-[28px] px-4 pt-3 pb-2.5 transition-all duration-200 ${
            draggingFiles
              ? 'ring-2 ring-[#007AFF]/45 dark:ring-[#0A84FF]/55'
              : 'focus-within:border-[#007AFF]/45 focus-within:ring-[3px] focus-within:ring-[#007AFF]/12 dark:focus-within:border-[#0A84FF]/55 dark:focus-within:ring-[#0A84FF]/18'
          }`}
        >
          <textarea
            ref={textareaRef}
            rows={1}
            readOnly={sending}
            value={text}
            onCompositionStart={() => { composingRef.current = true }}
            onCompositionEnd={() => {
              // WebKit/Safari fires keydown Enter right after compositionend in the same frame
              setTimeout(() => { composingRef.current = false }, 0)
            }}
            onChange={(e) => {
              if (sendingRef.current) return
              updateText(e.target.value)
            }}
            onPaste={handlePaste}
            onKeyDown={handleKeyDown}
            placeholder={draggingFiles ? bi('松开即可上传图片或文件...', 'Drop images or files to attach...') : placeholderText}
            className="max-h-[140px] w-full resize-none bg-transparent px-0.5 text-[15px] leading-relaxed text-[#1D1D1F] placeholder-[#86868B] outline-none dark:text-[#F5F5F7] dark:placeholder-[#6E6E73]"
          />

          <div className="mt-2 flex items-center justify-between gap-2">
            {/* Left model picker glass pill */}
            <div className="flex min-w-0 items-center">
              {onOpenModelPicker && (
                <button
                  type="button"
                  onClick={onOpenModelPicker}
                  title={bi('切换模型与推理强度', 'Switch model & reasoning effort')}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-black/[0.075] bg-black/[0.03] px-2.5 py-1 text-[12px] font-medium text-[#1D1D1F] transition hover:bg-black/[0.06] active:scale-95 dark:border-white/[0.09] dark:bg-white/[0.06] dark:text-[#E5E5EA] dark:hover:bg-white/[0.1]"
                >
                  <SlidersHorizontal className="h-3 w-3 shrink-0 text-[#6E6E73] dark:text-[#A1A1A6]" />
                  <span className="max-w-[200px] truncate sm:max-w-[260px]">
                    {formatModelShort(modelPref?.model, modelDisplayName, lang)}
                  </span>
                  {modelPref?.reasoningEffort && (
                    <span
                      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        getEffortMeta(modelPref.reasoningEffort).pillClass
                      }`}
                    >
                      {formatEffortLabel(modelPref.reasoningEffort, lang)}
                    </span>
                  )}
                  <ChevronDown className="h-3 w-3 shrink-0 opacity-55" />
                </button>
              )}
            </div>

            {/* Right actions: Upload + Send / Stop */}
            <div className="flex shrink-0 items-center gap-1.5">
              <input
                ref={fileRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleFileChange}
              />
              <button
                type="button"
                disabled={uploading || disabled || sending}
                onClick={() => fileRef.current?.click()}
                aria-label={bi('上传图片或文件', 'Upload image or file')}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#6E6E73] transition hover:bg-black/[0.05] hover:text-[#1D1D1F] disabled:opacity-40 dark:text-[#A1A1A6] dark:hover:bg-white/[0.08] dark:hover:text-[#F5F5F7]"
              >
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
                ) : (
                  <Paperclip className="h-4 w-4" />
                )}
              </button>

              {streaming ? (
                <button
                  type="button"
                  onClick={onInterrupt}
                  aria-label={bi('停止生成', 'Stop generating')}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FF3B30] text-white shadow-xs transition-all duration-150 hover:scale-105 hover:bg-[#D70015] active:scale-95 dark:bg-[#FF453A]"
                >
                  <Square className="h-3 w-3 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canSend}
                  onClick={handleSubmit}
                  aria-label={bi('发送', 'Send')}
                  className="apple-btn-primary flex h-8 w-8 items-center justify-center rounded-full disabled:scale-100 disabled:bg-black/[0.1] disabled:text-[#86868B] disabled:shadow-none dark:disabled:bg-white/[0.1] dark:disabled:text-[#6E6E73]"
                >
                  <ArrowUp className="h-4 w-4 stroke-[2.4]" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
})
