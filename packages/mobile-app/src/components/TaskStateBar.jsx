import React, { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  FileText,
  ListChecks,
  Loader2,
  MinusCircle,
  Target,
  X,
  XCircle,
} from 'lucide-react'
import { useI18n } from '../lib/i18n.jsx'
import { fetchE2eeDeliverableFile } from '../lib/e2eeFiles.js'
import { useImageActions } from '../state/ImageContext.jsx'
import { BACK_LAYER_PRIORITY, useRegisterBackLayer } from '../hooks/useModalBackLayer.js'
import { SectionErrorBoundary } from './SectionErrorBoundary.jsx'

const LazyMarkdownView = lazy(() =>
  import('../lib/markdown.jsx').then((mod) => ({ default: mod.MarkdownView })),
)

function PlanDocModal({ planDoc, onClose }) {
  const { bi } = useI18n()
  const imageContext = useImageActions()
  const [content, setContent] = useState(() => (typeof planDoc?.content === 'string' ? planDoc.content : ''))
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const imageContextRef = useRef(imageContext)
  imageContextRef.current = imageContext
  const isMacDesktop =
    typeof window !== 'undefined' &&
    Boolean(window.allinoneDesktop?.isDesktop) &&
    window.allinoneDesktop?.platform === 'darwin'

  useRegisterBackLayer(true, () => onClose?.(), BACK_LAYER_PRIORITY.PLAN_DOC)

  useEffect(() => {
    if (typeof planDoc?.content === 'string' && planDoc.content.trim()) {
      setContent(planDoc.content)
      setLoading(false)
      setErrorMsg('')
      return
    }
    if (!planDoc?.path) return
    let cancelled = false
    setLoading(true)
    setErrorMsg('')
    fetchE2eeDeliverableFile(planDoc.path, imageContextRef.current, { forceRefresh: true })
      .then((entry) => entry.blob.text())
      .then((txt) => {
        if (!cancelled) setContent(txt)
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(String(err?.message || err || bi('读取计划文档失败', 'Failed to load plan document')))
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [
    planDoc?.path,
    planDoc?.content,
    imageContext?.roomId,
    imageContext?.bridgeId,
    imageContext?.cwd,
    imageContext?.e2eeKeyId,
    bi,
  ])

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={planDoc?.title || 'Plan'}
      className="animate-fullscreen-in fixed inset-0 z-[92] flex flex-col bg-white dark:bg-[#0A0A0C]"
    >
      <div
        className={`${
          isMacDesktop ? 'pt-9' : 'pt-safe'
        } apple-glass-header shrink-0 px-4 pb-2.5`}
      >
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 pt-1.5 lg:max-w-3xl">
          <div className="flex min-w-0 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-[#007AFF] dark:text-[#0A84FF]" />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                {planDoc?.title || bi('执行计划', 'Plan')}
              </div>
              {planDoc?.path && (
                <div className="truncate font-mono text-[10.5px] text-[#8E8E93]">
                  {planDoc.path}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose?.()}
            aria-label={bi('关闭计划预览', 'Close plan preview')}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#6E6E73] transition hover:bg-black/[0.06] hover:text-[#1D1D1F] active:scale-95 dark:text-[#98989D] dark:hover:bg-white/[0.09] dark:hover:text-[#F5F5F7]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
        <div className="mx-auto w-full max-w-2xl lg:max-w-3xl">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-xs text-[#8E8E93]">
              <Loader2 className="h-4 w-4 animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
              <span>{bi('正在通过端到端加密通道加载计划文档...', 'Loading plan document via E2EE...')}</span>
            </div>
          ) : errorMsg ? (
            <div className="flex items-start gap-2 rounded-[16px] border border-[#FF3B30]/25 bg-[#FF3B30]/[0.08] px-3.5 py-2.5 text-xs text-[#C92A22] dark:border-[#FF453A]/30 dark:bg-[#FF453A]/[0.14] dark:text-[#FF8A80]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">{errorMsg}</span>
            </div>
          ) : (
            <SectionErrorBoundary name="plan-doc" compact resetKey={planDoc?.path || planDoc?.title}>
              <Suspense
                fallback={
                  <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#8E8E93]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
                  </div>
                }
              >
                <LazyMarkdownView text={content} />
              </Suspense>
            </SectionErrorBoundary>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

function StepStatusIcon({ status, running }) {
  switch (status) {
    case 'done':
      return <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#34C759] dark:text-[#30D158]" />
    case 'in_progress':
      return running ? (
        <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
      ) : (
        <span className="mt-1.5 flex h-2.5 w-2.5 shrink-0 items-center justify-center">
          <span className="h-2 w-2 rounded-full bg-[#007AFF] dark:bg-[#0A84FF]" />
        </span>
      )
    case 'failed':
      return <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF3B30] dark:text-[#FF453A]" />
    case 'skipped':
      return <MinusCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8E8E93]" />
    default:
      return <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-black/20 dark:text-white/20" />
  }
}

function formatGoalStatusBadge(status, bi) {
  switch (status) {
    case 'complete':
      return {
        label: bi('已完成', 'Done'),
        cls: 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
      }
    case 'paused':
      return {
        label: bi('已暂停', 'Paused'),
        cls: 'bg-slate-200/80 text-slate-600 dark:bg-slate-700/70 dark:text-slate-300',
      }
    case 'blocked':
      return {
        label: bi('需介入', 'Blocked'),
        cls: 'bg-rose-500/12 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300',
      }
    case 'limited':
      return {
        label: bi('已达上限', 'Limited'),
        cls: 'bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
      }
    default:
      return {
        label: bi('进行中', 'Active'),
        cls: 'bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
      }
  }
}

/**
 * Minimal, collapsible sticky Plan / Goal / Steps status bar pinned cleanly above the chat stream.
 * Renders ONLY while a plan/goal/checklist is active or actionable, and auto-hides cleanly once finished.
 */
export const TaskStateBar = React.memo(function TaskStateBar({ sessionId = '', taskState = null, running = false }) {
  const { bi } = useI18n()
  const [expanded, setExpanded] = useState(false)
  const [planOpen, setPlanOpen] = useState(false)
  const [justCompleted, setJustCompleted] = useState(false)
  const wasActionableRef = useRef(false)
  const hideTimerRef = useRef(null)

  const mode = taskState?.mode === 'plan' || taskState?.mode === 'goal' ? taskState.mode : ''
  const focus = String(taskState?.focus || '').trim()
  const goal = taskState?.goal?.objective ? taskState.goal : null
  const steps = Array.isArray(taskState?.steps) ? taskState.steps : []
  const planDoc =
    taskState?.planDoc && (taskState.planDoc.path || taskState.planDoc.content) ? taskState.planDoc : null

  const totalSteps = steps.length
  const doneSteps = steps.filter((s) => s.status === 'done').length
  const failedSteps = steps.filter((s) => s.status === 'failed').length
  const pendingOrRunningSteps = steps.filter((s) => s.status === 'pending' || s.status === 'in_progress').length
  const activeStep = steps.find((s) => s.status === 'in_progress') || null
  const allDone = totalSteps > 0 && steps.every((s) => s.status === 'done' || s.status === 'skipped')
  const hasActiveGoal = Boolean(goal && goal.status !== 'complete')
  const hasActivePlanMode = mode === 'plan' && !allDone
  const hasActiveGoalMode = mode === 'goal' && (!goal || goal.status !== 'complete')
  const isActionable =
    pendingOrRunningSteps > 0 ||
    failedSteps > 0 ||
    hasActivePlanMode ||
    hasActiveGoal ||
    hasActiveGoalMode
  const hasLiveFocusOnly = Boolean(running && totalSteps === 0 && focus)

  // Always auto-collapse and reset completion flash when switching conversations
  useEffect(() => {
    setExpanded(false)
    setPlanOpen(false)
    setJustCompleted(false)
    wasActionableRef.current = false
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
  }, [sessionId])

  // Show a brief completion confirmation when transitioning live from active -> allDone, then auto-hide
  useEffect(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
    if (isActionable) {
      wasActionableRef.current = true
      setJustCompleted(false)
      return
    }
    if (allDone && wasActionableRef.current) {
      setJustCompleted(true)
      if (!running && !expanded && !planOpen) {
        hideTimerRef.current = setTimeout(() => {
          hideTimerRef.current = null
          wasActionableRef.current = false
          setJustCompleted(false)
        }, 2500)
      }
      return
    }
    wasActionableRef.current = false
    setJustCompleted(false)
  }, [sessionId, isActionable, allDone, running, expanded, planOpen])

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current)
    }
  }, [])

  const shouldShow =
    isActionable ||
    hasLiveFocusOnly ||
    justCompleted ||
    ((expanded || planOpen) && Boolean(mode || focus || goal || totalSteps > 0 || planDoc))

  if (!shouldShow) {
    return null
  }

  const progressPct = totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : 0

  const summaryText = (() => {
    if (activeStep) return activeStep.title
    if (focus && !allDone) return focus
    if (allDone) return bi(`已完成 ${doneSteps}/${totalSteps} 步`, `Completed ${doneSteps}/${totalSteps} steps`)
    if (goal?.objective) return goal.objective
    if (steps[0]) return steps[0].title
    if (planDoc) return planDoc.title
    if (mode === 'plan') return bi('Plan 规划模式', 'Plan Mode')
    return bi('Goal 目标模式', 'Goal Mode')
  })()

  const canExpand =
    totalSteps > 0 ||
    Boolean(goal) ||
    Boolean(planDoc) ||
    Boolean(focus && activeStep && focus !== activeStep.title)

  const goalBadge = goal ? formatGoalStatusBadge(goal.status, bi) : null

  return (
    <div className="shrink-0 border-b border-black/[0.06] bg-[#F5F5F7]/85 backdrop-blur-xl dark:border-white/[0.07] dark:bg-[#111114]/90">
      <div className="mx-auto w-full max-w-2xl lg:max-w-3xl">
        {/* Collapsed slim single-line header */}
        <div className="flex items-center gap-1.5 px-3.5 py-1.5">
          <button
            type="button"
            disabled={!canExpand}
            onClick={() => canExpand && setExpanded((v) => !v)}
            className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:cursor-default"
          >
            {running && !allDone ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
            ) : failedSteps > 0 ? (
              <XCircle className="h-3.5 w-3.5 shrink-0 text-[#FF3B30] dark:text-[#FF453A]" />
            ) : allDone ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#34C759] dark:text-[#30D158]" />
            ) : mode === 'goal' || goal ? (
              <Target className="h-3.5 w-3.5 shrink-0 text-[#FF9500] dark:text-[#FF9F0A]" />
            ) : (
              <ListChecks className="h-3.5 w-3.5 shrink-0 text-[#007AFF] dark:text-[#0A84FF]" />
            )}

            {mode === 'plan' && (
              <span className="shrink-0 rounded-full bg-[#007AFF]/11 px-1.5 py-0.5 text-[10px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/18 dark:text-[#409CFF]">
                Plan
              </span>
            )}
            {mode === 'goal' && (
              <span className="shrink-0 rounded-full bg-[#FF9500]/14 px-1.5 py-0.5 text-[10px] font-semibold text-[#9A5B00] dark:bg-[#FF9F0A]/18 dark:text-[#FFD170]">
                Goal
              </span>
            )}

            <span
              className={`min-w-0 flex-1 truncate text-xs font-medium ${
                allDone
                  ? 'text-[#8E8E93]'
                  : 'text-[#1D1D1F] dark:text-[#F5F5F7]'
              }`}
            >
              {summaryText}
            </span>

            {totalSteps > 0 && (
              <span
                className={`shrink-0 font-mono text-[11px] font-semibold ${
                  allDone
                    ? 'text-[#34C759] dark:text-[#30D158]'
                    : 'text-[#6E6E73] dark:text-[#98989D]'
                }`}
              >
                {doneSteps}/{totalSteps}
              </span>
            )}

            {canExpand && (
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-[#8E8E93] transition-transform duration-200 ${
                  expanded ? 'rotate-180' : ''
                }`}
              />
            )}
          </button>

          {planDoc && !expanded && (
            <button
              type="button"
              onClick={() => setPlanOpen(true)}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 py-0.5 text-[10.5px] font-medium text-[#1D1D1F] transition hover:border-[#007AFF]/45 hover:text-[#007AFF] active:scale-95 dark:border-white/[0.1] dark:bg-[#1C1C20] dark:text-[#F5F5F7] dark:hover:border-[#0A84FF]/50 dark:hover:text-[#409CFF]"
              title={planDoc.title}
            >
              <FileText className="h-3 w-3 text-[#007AFF] dark:text-[#0A84FF]" />
              <span>{bi('计划', 'Plan')}</span>
            </button>
          )}
        </div>

        {/* Expanded detail drawer */}
        {expanded && canExpand && (
          <div className="animate-reveal-down space-y-2 border-t border-black/[0.06] px-3.5 pt-2 pb-2.5 dark:border-white/[0.07]">
            {goal && (
              <div className="flex items-start gap-2 text-xs">
                <span className={`mt-0.5 shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${goalBadge.cls}`}>
                  {goalBadge.label}
                </span>
                <span className="min-w-0 flex-1 leading-relaxed text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {goal.objective}
                </span>
              </div>
            )}

            {focus && (!activeStep || focus !== activeStep.title) && (!goal || focus !== goal.objective) && (
              <div className="text-[11.5px] leading-snug text-[#6E6E73] dark:text-[#98989D]">
                {focus}
              </div>
            )}

            {totalSteps > 0 && (
              <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
                {steps.map((step, idx) => (
                  <div key={step.id || `step-${idx}`} className="flex items-start gap-2 text-xs">
                    <StepStatusIcon status={step.status} running={running} />
                    <span
                      className={`min-w-0 flex-1 leading-snug ${
                        step.status === 'done' || step.status === 'skipped'
                          ? 'text-[#8E8E93] line-through decoration-black/20 dark:decoration-white/20'
                          : step.status === 'in_progress'
                            ? 'font-semibold text-[#1D1D1F] dark:text-white'
                            : step.status === 'failed'
                              ? 'text-[#FF3B30] dark:text-[#FF453A]'
                              : 'text-[#6E6E73] dark:text-[#AEAEB2]'
                      }`}
                    >
                      {step.title}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {planDoc && (
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={() => setPlanOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 py-1 text-[11.5px] font-medium text-[#1D1D1F] transition hover:border-[#007AFF]/45 hover:text-[#007AFF] active:scale-95 dark:border-white/[0.1] dark:bg-[#1C1C20] dark:text-[#F5F5F7]"
                >
                  <FileText className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" />
                  <span className="max-w-[240px] truncate">{bi(`查看计划：${planDoc.title}`, `View Plan: ${planDoc.title}`)}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Subtle 2px progress track along bottom edge when steps exist */}
      {totalSteps > 0 && (
        <div className="h-[2px] w-full bg-black/[0.06] dark:bg-white/[0.07]">
          <div
            className={`h-full transition-all duration-300 ${
              failedSteps > 0
                ? 'bg-[#FF3B30] dark:bg-[#FF453A]'
                : allDone
                  ? 'bg-[#34C759] dark:bg-[#30D158]'
                  : 'bg-[#007AFF] dark:bg-[#0A84FF]'
            }`}
            style={{ width: `${Math.max(allDone ? 100 : 4, progressPct)}%` }}
          />
        </div>
      )}

      {planOpen && planDoc && (
        <PlanDocModal
          planDoc={planDoc}
          onClose={() => setPlanOpen(false)}
        />
      )}
    </div>
  )
})
