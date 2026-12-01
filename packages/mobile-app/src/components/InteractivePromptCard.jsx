import React, { useEffect, useState } from 'react'
import {
  Check,
  ExternalLink,
  HelpCircle,
  Loader2,
  Send,
  ShieldAlert,
} from 'lucide-react'
import { VendorBadge } from './VendorIcon.jsx'
import { useI18n } from '../lib/i18n.jsx'

function initDraftAnswers(questions = []) {
  const init = {}
  for (const q of questions) {
    const def = q?.defaultValue
    if (Array.isArray(def)) {
      init[q.id] = { selected: def.map(String), custom: '' }
    } else if (def !== undefined && def !== null && def !== '') {
      const hasOpt = Array.isArray(q.options) && q.options.some((o) => String(o.value) === String(def))
      init[q.id] = hasOpt
        ? { selected: [String(def)], custom: '' }
        : { selected: [], custom: String(def) }
    } else {
      init[q.id] = { selected: [], custom: '' }
    }
  }
  return init
}

export function InteractivePromptCard({ prompt, onResolve }) {
  const { bi } = useI18n()
  const isQuestion = prompt?.kind === 'question' && Array.isArray(prompt.questions) && prompt.questions.length > 0
  const isUrlMode = prompt?.kind === 'url_elicitation'
  const isDesktopLocked = prompt?.readOnlyHint === 'desktop-running'
  const questions = isQuestion ? prompt.questions : []

  const [answers, setAnswers] = useState(() => initDraftAnswers(questions))
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    setAnswers(initDraftAnswers(prompt?.questions || []))
    setSubmitting(false)
  }, [prompt?.id])

  if (!prompt) return null

  const runResolve = async (payload) => {
    if (submitting) return
    setSubmitting(true)
    try {
      await onResolve?.(prompt.id, payload)
    } finally {
      setSubmitting(false)
    }
  }

  if (isQuestion) {
    const toggleOption = (q, optValue) => {
      setAnswers((prev) => {
        const cur = prev[q.id] || { selected: [], custom: '' }
        if (q.multiSelect) {
          const exists = cur.selected.includes(optValue)
          const nextSel = exists
            ? cur.selected.filter((v) => v !== optValue)
            : [...cur.selected, optValue]
          return { ...prev, [q.id]: { ...cur, selected: nextSel } }
        }
        const already = cur.selected.length === 1 && cur.selected[0] === optValue
        return {
          ...prev,
          [q.id]: { selected: already ? [] : [optValue], custom: '' },
        }
      })
    }

    const updateCustom = (q, value) => {
      setAnswers((prev) => {
        const cur = prev[q.id] || { selected: [], custom: '' }
        return {
          ...prev,
          [q.id]: {
            selected: !q.multiSelect && value.trim().length > 0 ? [] : cur.selected,
            custom: value,
          },
        }
      })
    }

    const hasAnyAnswer = questions.some((q) => {
      const cur = answers[q.id]
      return (cur?.selected?.length || 0) > 0 || Boolean(cur?.custom?.trim())
    })

    const missingRequired = questions.some((q) => {
      if (!q.required) return false
      const cur = answers[q.id]
      return (cur?.selected?.length || 0) === 0 && !cur?.custom?.trim()
    })

    const canSubmit = !submitting && !isDesktopLocked && hasAnyAnswer && !missingRequired

    const handleSubmit = (e) => {
      e?.preventDefault?.()
      if (!canSubmit) return
      const payloadAnswers = {}
      for (const q of questions) {
        const cur = answers[q.id] || { selected: [], custom: '' }
        payloadAnswers[q.id] = {
          selected: cur.selected || [],
          ...(cur.custom?.trim() ? { custom: cur.custom.trim() } : {}),
        }
      }
      void runResolve({ decision: 'submit', answers: payloadAnswers })
    }

    return (
      <form
        onSubmit={handleSubmit}
        className="apple-card animate-msg-in rounded-[22px] p-4"
      >
        <div className="flex items-center gap-2">
          {prompt.app ? (
            <VendorBadge app={prompt.app} size="xs" />
          ) : (
            <HelpCircle className="h-4 w-4 shrink-0 text-[#007AFF] dark:text-[#0A84FF]" />
          )}
          <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            {prompt.title || bi('需要你的选择', 'Input Needed')}
          </span>
          {questions.length > 1 && (
            <span className="shrink-0 rounded-full bg-[#007AFF]/10 px-2 py-0.5 text-[10px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/18 dark:text-[#409CFF]">
              {bi(`${questions.length} 个问题`, `${questions.length} questions`)}
            </span>
          )}
        </div>

        {prompt.detail && (
          <div
            className={`mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed ${
              isDesktopLocked
                ? 'rounded-[12px] border border-[#FF9500]/28 bg-[#FF9500]/[0.08] px-2.5 py-1.5 text-[11.5px] font-medium text-[#9A5B00] dark:border-[#FF9F0A]/30 dark:bg-[#FF9F0A]/[0.12] dark:text-[#FFD170]'
                : 'text-[#6E6E73] dark:text-[#98989D]'
            }`}
          >
            {prompt.detail}
          </div>
        )}

        <div className="mt-3 space-y-3">
          {questions.map((q, idx) => {
            const cur = answers[q.id] || { selected: [], custom: '' }
            const opts = Array.isArray(q.options) ? q.options : []
            const showInput = q.allowOther !== false || opts.length === 0
            return (
              <div
                key={q.id}
                className="rounded-[16px] border border-black/[0.06] bg-[#F5F5F7]/70 p-3 dark:border-white/[0.07] dark:bg-white/[0.03]"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {questions.length > 1 && (
                    <span className="inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-md bg-[#007AFF]/12 px-1 text-[10px] font-bold text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#409CFF]">
                      {idx + 1}
                    </span>
                  )}
                  {q.header && (
                    <span className="rounded-md bg-black/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#98989D]">
                      {q.header}
                    </span>
                  )}
                  {q.multiSelect && (
                    <span className="rounded-md bg-[#007AFF]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#007AFF] dark:bg-[#0A84FF]/16 dark:text-[#409CFF]">
                      {bi('多选', 'Multi')}
                    </span>
                  )}
                </div>

                <div className="mt-1.5 text-[13px] font-semibold leading-snug text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {q.question}
                </div>
                {q.description && (
                  <div className="mt-1 whitespace-pre-wrap break-words text-[11.5px] leading-relaxed text-[#6E6E73] dark:text-[#98989D]">
                    {q.description}
                  </div>
                )}

                {opts.length > 0 && (
                  <div className="mt-2.5 space-y-1.5">
                    {opts.map((opt) => {
                      const selected = cur.selected.includes(opt.value)
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={submitting}
                          onClick={() => toggleOption(q, opt.value)}
                          className={`flex w-full items-start gap-2.5 rounded-[14px] border px-3 py-2 text-left transition active:scale-[0.99] disabled:opacity-60 ${
                            selected
                              ? 'border-[#007AFF] bg-[#007AFF]/[0.08] dark:border-[#0A84FF] dark:bg-[#0A84FF]/[0.14]'
                              : 'border-black/[0.07] bg-white hover:border-black/[0.15] dark:border-white/[0.08] dark:bg-[#17171B] dark:hover:border-white/[0.16]'
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border transition ${
                              q.multiSelect ? 'rounded-[5px]' : 'rounded-full'
                            } ${
                              selected
                                ? 'border-[#007AFF] bg-[#007AFF] text-white dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                                : 'border-black/20 bg-white dark:border-white/25 dark:bg-transparent'
                            }`}
                          >
                            {selected &&
                              (q.multiSelect ? (
                                <Check className="h-3 w-3 stroke-[3]" />
                              ) : (
                                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                              ))}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-xs font-semibold leading-snug ${
                                selected ? 'text-[#007AFF] dark:text-white' : 'text-[#1D1D1F] dark:text-[#F5F5F7]'
                              }`}
                            >
                              {opt.label}
                            </div>
                            {opt.description && (
                              <div className="mt-0.5 text-[11px] leading-snug text-[#6E6E73] dark:text-[#98989D]">
                                {opt.description}
                              </div>
                            )}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )}

                {showInput && (
                  <input
                    type={q.isSecret ? 'password' : q.inputType === 'number' ? 'number' : 'text'}
                    value={cur.custom}
                    disabled={submitting}
                    onChange={(e) => updateCustom(q, e.target.value)}
                    placeholder={
                      opts.length > 0
                        ? bi('或输入其他回答...', 'Or type another answer...')
                        : bi('输入回答...', 'Type your answer...')
                    }
                    className="mt-2 w-full rounded-[12px] border border-black/[0.08] bg-white px-3 py-2 text-xs text-[#1D1D1F] outline-none transition placeholder:text-[#8E8E93] focus:border-[#007AFF] dark:border-white/[0.1] dark:bg-[#17171B] dark:text-[#F5F5F7] dark:placeholder:text-[#636366] dark:focus:border-[#0A84FF]"
                  />
                )}
              </div>
            )
          })}
        </div>

        {!isDesktopLocked && (
        <div className="mt-3 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void runResolve({ decision: 'cancel', answers: {} })}
            className="rounded-full border border-black/[0.09] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6E6E73] transition hover:bg-black/[0.04] active:scale-95 disabled:opacity-50 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#AEAEB2] dark:hover:bg-white/[0.09]"
          >
            {prompt.cancelLabel || bi('跳过', 'Skip')}
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="apple-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition active:scale-95 disabled:opacity-45"
          >
            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            <span>{prompt.submitLabel || bi('提交', 'Submit')}</span>
          </button>
        </div>
        )}
      </form>
    )
  }

  // URL elicitation or standard command / file_change / permissions approval card
  return (
    <div className="animate-msg-in rounded-[22px] border border-[#FF9500]/30 bg-[#FF9500]/[0.06] p-4 dark:border-[#FF9F0A]/30 dark:bg-[#FF9F0A]/[0.1]">
      <div className="flex items-center gap-2 text-xs font-semibold text-[#8C5300] dark:text-[#FFD170]">
        {prompt.app ? (
          <VendorBadge app={prompt.app} size="xs" />
        ) : (
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#FF9500] dark:text-[#FF9F0A]" />
        )}
        <span className="min-w-0 flex-1 truncate">{prompt.title}</span>
      </div>

      {prompt.detail && (
        <pre className="mt-2 max-h-36 overflow-auto rounded-[14px] border border-black/[0.06] bg-white/85 p-2.5 font-mono text-[11px] whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[#1D1D1F] dark:border-white/[0.07] dark:bg-black/35 dark:text-[#E5E5EA]">
          {prompt.detail}
        </pre>
      )}

      {isUrlMode && prompt.url && /^https?:\/\//i.test(prompt.url) && (
        <a
          href={prompt.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-[12px] bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#007AFF] hover:underline dark:bg-black/35 dark:text-[#409CFF]"
        >
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{prompt.url}</span>
        </a>
      )}

      {prompt.cwd && (
        <div className="mt-1 break-all text-[10.5px] text-[#8C5300]/75 dark:text-[#FFD170]/75">
          {bi('目录：', 'Directory: ')}{prompt.cwd}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {(prompt.options || []).map((opt) => (
          <button
            key={opt.value}
            type="button"
            disabled={submitting}
            onClick={() => void runResolve(opt.value)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-95 disabled:opacity-55 ${
              opt.style === 'primary'
                ? 'apple-btn-primary'
                : opt.style === 'danger'
                  ? 'bg-[#FF3B30] text-white dark:bg-[#FF453A]'
                  : 'border border-black/[0.09] bg-white text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#1C1C20] dark:text-[#F5F5F7]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  )
}
