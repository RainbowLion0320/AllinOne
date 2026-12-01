import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { APP_META } from '@allinone/shared'
import { Check, Loader2, Sparkles, X } from 'lucide-react'
import { VendorBadge, formatEffortLabel, getEffortMeta } from './VendorIcon.jsx'
import { useI18n } from '../lib/i18n.jsx'

function ReasoningEffortSlider({ efforts = [], value = '', lang = 'zh', bi, onChange }) {
  const trackRef = useRef(null)
  const draggingRef = useRef(false)
  const lastStepIdxRef = useRef(-1)
  const [dragRatio, setDragRatio] = useState(null)

  const count = efforts.length
  const maxIdx = Math.max(0, count - 1)
  const rawIdx = efforts.indexOf(value)
  const activeIdx = rawIdx >= 0 ? rawIdx : 0
  const activeEffort = efforts[activeIdx] || ''
  const meta = getEffortMeta(activeEffort)
  const isMuted = meta.level === 0

  const snappedRatio = maxIdx > 0 ? activeIdx / maxIdx : 1
  const displayRatio = dragRatio !== null ? dragRatio : snappedRatio
  const pct = Math.max(0, Math.min(100, displayRatio * 100))

  const updateFromClientX = useCallback(
    (clientX, { snapOnly = false } = {}) => {
      const el = trackRef.current
      if (!el || count === 0) return
      const rect = el.getBoundingClientRect()
      const ratio = rect.width > 0 ? Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) : 0
      const nextIdx = maxIdx > 0 ? Math.round(ratio * maxIdx) : 0
      if (!snapOnly) {
        setDragRatio(ratio)
      }
      if (nextIdx !== lastStepIdxRef.current) {
        lastStepIdxRef.current = nextIdx
        try {
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(6)
          }
        } catch {}
      }
      const nextEffort = efforts[nextIdx]
      if (nextEffort && nextEffort !== value) {
        onChange?.(nextEffort)
      }
    },
    [count, maxIdx, efforts, value, onChange],
  )

  const handlePointerDown = (e) => {
    if (count === 0) return
    e.preventDefault()
    draggingRef.current = true
    lastStepIdxRef.current = activeIdx
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId)
    } catch {}
    updateFromClientX(e.clientX)
  }

  const handlePointerMove = (e) => {
    if (!draggingRef.current) return
    e.preventDefault()
    updateFromClientX(e.clientX)
  }

  const endDrag = (e) => {
    if (!draggingRef.current) return
    draggingRef.current = false
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId)
    } catch {}
    setDragRatio(null)
  }

  const handleKeyDown = (e) => {
    if (maxIdx <= 0) return
    let nextIdx = activeIdx
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      nextIdx = Math.min(maxIdx, activeIdx + 1)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      nextIdx = Math.max(0, activeIdx - 1)
    } else if (e.key === 'Home') {
      nextIdx = 0
    } else if (e.key === 'End') {
      nextIdx = maxIdx
    } else {
      return
    }
    e.preventDefault()
    if (nextIdx !== activeIdx && efforts[nextIdx]) {
      onChange?.(efforts[nextIdx])
    }
  }

  if (count === 0) return null

  const fillBackground = isMuted
    ? '#8E8E93'
    : `linear-gradient(90deg, #5AC8FA 0%, #007AFF 55%, ${meta.color} 100%)`

  return (
    <div className="apple-card mb-3 rounded-[18px] px-3.5 pt-2.5 pb-2">
      <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
        <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: meta.color }} />
        <span>{bi('推理强度', 'Reasoning Effort')}</span>
      </div>

      {/* Interactive Slider Track */}
      <div
        role="slider"
        tabIndex={0}
        aria-label={bi('推理强度', 'Reasoning Effort')}
        aria-valuemin={0}
        aria-valuemax={maxIdx}
        aria-valuenow={activeIdx}
        aria-valuetext={formatEffortLabel(activeEffort, lang)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={handleKeyDown}
        className="group relative mx-2.5 cursor-pointer py-3 touch-none select-none outline-none"
      >
        <div ref={trackRef} className="relative h-1.5 w-full rounded-full bg-black/[0.1] dark:bg-white/[0.12]">
          {/* Active gradient fill */}
          <div
            className={`absolute inset-y-0 left-0 rounded-full ${
              dragRatio !== null ? '' : 'transition-[width] duration-150 ease-out'
            }`}
            style={{
              width: `${pct}%`,
              background: fillBackground,
            }}
          />

          {/* Discrete detent dots */}
          {efforts.map((eff, idx) => {
            const stopPct = maxIdx > 0 ? (idx / maxIdx) * 100 : 100
            const passed = idx <= activeIdx
            const isCurrent = idx === activeIdx
            return (
              <span
                key={eff}
                className={`pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-150 ${
                  isCurrent
                    ? 'h-2.5 w-2.5 opacity-0'
                    : passed
                      ? 'h-2.5 w-2.5 border-2 border-white bg-white/90 shadow-2xs dark:border-[#17171B] dark:bg-white/95'
                      : 'h-2 w-2 border-[1.5px] border-black/20 bg-white dark:border-white/25 dark:bg-[#17171B]'
                }`}
                style={{ left: `${stopPct}%` }}
              />
            )
          })}

          {/* Tactile sliding thumb */}
          <span
            className={`pointer-events-none absolute top-1/2 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[2.5px] bg-white shadow-[0_2px_8px_rgba(0,0,0,0.22)] ${
              dragRatio !== null
                ? 'scale-115'
                : 'transition-[left,transform,border-color] duration-150 ease-out group-hover:scale-105 group-focus-visible:ring-4 group-focus-visible:ring-[#007AFF]/25'
            }`}
            style={{
              left: `${pct}%`,
              borderColor: meta.color,
              boxShadow:
                dragRatio !== null
                  ? `0 0 0 5px ${meta.color}26, 0 3px 10px rgba(0,0,0,0.28)`
                  : '0 2px 8px rgba(0,0,0,0.22)',
            }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full transition-colors"
              style={{ backgroundColor: meta.color }}
            />
          </span>
        </div>
      </div>

      {/* Edge-aligned clickable stop labels */}
      <div className="relative mx-2.5 mt-0.5 h-5">
        {efforts.map((eff, idx) => {
          const stopPct = maxIdx > 0 ? (idx / maxIdx) * 100 : 50
          const active = idx === activeIdx
          const alignStyle =
            maxIdx === 0
              ? { left: '50%', transform: 'translateX(-50%)' }
              : idx === 0
                ? { left: '0%', transform: 'translateX(0%)' }
                : idx === maxIdx
                  ? { left: '100%', transform: 'translateX(-100%)' }
                  : { left: `${stopPct}%`, transform: 'translateX(-50%)' }
          return (
            <button
              key={eff}
              type="button"
              onClick={() => onChange?.(eff)}
              style={{
                ...alignStyle,
                ...(active ? { color: meta.color } : {}),
              }}
              className={`absolute top-0 whitespace-nowrap rounded px-0.5 py-0.5 text-[11px] leading-none transition active:scale-95 ${
                active
                  ? 'font-bold'
                  : 'font-medium text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
              }`}
            >
              {formatEffortLabel(eff, lang)}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function ModelPickerSheet({
  open,
  app,
  catalog,
  loading = false,
  value = {},
  onClose,
  onApply,
}) {
  const { lang, bi, t } = useI18n()
  const appMeta = APP_META[app] || APP_META.dsh
  const models = catalog?.models || []
  const providers = catalog?.providers || []

  const [selectedProvider, setSelectedProvider] = useState('all')
  const [pickedModel, setPickedModel] = useState('')
  const [pickedProvider, setPickedProvider] = useState('')
  const [pickedEffort, setPickedEffort] = useState('')
  const userPickedRef = useRef(false)
  const initializedKeyRef = useRef('')

  useEffect(() => {
    if (!open) {
      userPickedRef.current = false
      initializedKeyRef.current = ''
      return
    }
    const initKey = `${app}|${value?.model || ''}|${value?.provider || ''}|${value?.reasoningEffort || ''}`
    const isFreshInit = initializedKeyRef.current !== initKey
    if (!isFreshInit && userPickedRef.current) return

    const initModel = value?.model || catalog?.defaultModel || models[0]?.id || ''
    const matched = models.find(
      (m) => m.id === initModel && (!value?.provider || !m.provider || m.provider === value.provider),
    ) || models.find((m) => m.id === initModel) || models[0]

    setPickedModel(matched?.id || initModel)
    setPickedProvider(value?.provider || matched?.provider || catalog?.defaultProvider || '')
    const allowed = matched?.efforts || []
    const initEffort = value?.reasoningEffort || matched?.defaultEffort || catalog?.defaultEffort || ''
    if (allowed.length === 0) {
      setPickedEffort('')
    } else if (allowed.includes(initEffort)) {
      setPickedEffort(initEffort)
    } else {
      setPickedEffort(matched?.defaultEffort || allowed[0] || '')
    }
    if (isFreshInit) {
      initializedKeyRef.current = initKey
      userPickedRef.current = false
      setSelectedProvider('all')
    }
  }, [open, app, catalog, value?.model, value?.provider, value?.reasoningEffort])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation()
        onClose?.()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, onClose])

  const activeModelObj = useMemo(() => {
    return (
      models.find(
        (m) => m.id === pickedModel && (!pickedProvider || !m.provider || m.provider === pickedProvider),
      ) || models.find((m) => m.id === pickedModel) || null
    )
  }, [models, pickedModel, pickedProvider])

  const filteredModels = useMemo(() => {
    if (selectedProvider === 'all') return models
    return models.filter((m) => m.provider === selectedProvider)
  }, [models, selectedProvider])

  if (!open) return null

  const handleSelectModel = (m) => {
    userPickedRef.current = true
    setPickedModel(m.id)
    setPickedProvider(m.provider || '')
    const allowed = m.efforts || []
    if (allowed.length === 0) {
      setPickedEffort('')
    } else if (!allowed.includes(pickedEffort)) {
      setPickedEffort(m.defaultEffort || allowed[0] || '')
    }
  }

  const handleConfirm = () => {
    onApply({
      model: pickedModel,
      provider: pickedProvider || undefined,
      reasoningEffort: activeModelObj?.efforts?.length ? pickedEffort : '',
    })
    onClose()
  }

  const activeEfforts = activeModelObj?.efforts || []

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-[60] flex items-end justify-center bg-black/50 backdrop-blur-[6px] sm:items-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="apple-sheet animate-sheet-in flex max-h-[84vh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/[0.06] px-5 pt-4 pb-3 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <VendorBadge app={app} size="sm" />
            <h3 className="text-[15.5px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
              {bi(`${appMeta.shortName} 模型`, `${appMeta.shortName} Models`)}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-black/[0.06] text-[#6E6E73] transition hover:bg-black/[0.1] hover:text-[#1D1D1F] dark:bg-white/[0.1] dark:text-[#AEAEB2] dark:hover:bg-white/[0.16] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Provider filter (when multiple providers exist) */}
        {providers.length > 1 && (
          <div className="border-b border-black/[0.06] px-4 py-2.5 dark:border-white/[0.07]">
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => setSelectedProvider('all')}
                className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-medium transition ${
                  selectedProvider === 'all'
                    ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
                    : 'bg-black/[0.05] text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#AEAEB2]'
                }`}
              >
                {t('common.all')} ({models.length})
              </button>
              {providers.map((p) => {
                const cnt = models.filter((m) => m.provider === p.id).length
                const active = selectedProvider === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedProvider(p.id)}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-medium transition ${
                      active
                        ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
                        : 'bg-black/[0.05] text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#AEAEB2]'
                    }`}
                  >
                    {p.name} ({cnt})
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Model list */}
        <div className="flex-1 overflow-y-auto px-3 py-2">
          {loading && models.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-[#8E8E93]">
              <Loader2 className="h-4 w-4 animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
              <span>{bi('加载模型中...', 'Loading models...')}</span>
            </div>
          ) : filteredModels.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs leading-relaxed text-[#8E8E93]">
              {models.length === 0 ? (catalog?.hint || bi('暂无可用模型', 'No models available')) : bi('没有匹配的模型', 'No matching models')}
            </div>
          ) : (
            <div className="space-y-1">
              {filteredModels.map((m) => {
                const key = `${m.provider || ''}:${m.id}`
                const isSelected =
                  m.id === pickedModel && (!m.provider || !pickedProvider || m.provider === pickedProvider)
                const isDefault =
                  m.id === catalog?.defaultModel &&
                  (!catalog?.defaultProvider || !m.provider || m.provider === catalog.defaultProvider)
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectModel(m)}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-[13px] border px-3 py-2.5 text-left transition ${
                      isSelected
                        ? 'border-[#007AFF]/45 bg-[#007AFF]/[0.08] dark:border-[#0A84FF]/50 dark:bg-[#0A84FF]/[0.15]'
                        : 'border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <span className="truncate text-[13.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {m.name || m.id}
                      </span>
                      {isDefault && (
                        <span className="shrink-0 rounded-full bg-[#007AFF]/12 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#409CFF]">
                          {t('common.default')}
                        </span>
                      )}
                      {providers.length > 1 && selectedProvider === 'all' && m.providerName && (
                        <span className="shrink-0 rounded-full bg-black/[0.05] px-2 py-0.5 text-[10px] text-[#6E6E73] dark:bg-white/[0.08] dark:text-[#98989D]">
                          {m.providerName}
                        </span>
                      )}
                    </div>

                    <div
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                        isSelected
                          ? 'border-[#007AFF] bg-[#007AFF] text-white dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                          : 'border-black/20 dark:border-white/25'
                      }`}
                    >
                      {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Sticky Reasoning Effort slider (only when supported) + Confirm */}
        <div className="pb-safe border-t border-black/[0.06] bg-[#F5F5F7]/85 px-4 pt-3 pb-4 dark:border-white/[0.08] dark:bg-[#111114]/90">
          {activeEfforts.length > 0 && (
            <ReasoningEffortSlider
              efforts={activeEfforts}
              value={pickedEffort}
              lang={lang}
              bi={bi}
              onChange={(eff) => {
                userPickedRef.current = true
                setPickedEffort(eff)
              }}
            />
          )}

          <button
            type="button"
            onClick={handleConfirm}
            disabled={!pickedModel && models.length > 0}
            className="apple-btn-primary flex w-full items-center justify-center rounded-full py-2.5 text-sm font-semibold active:scale-[0.98] disabled:opacity-50"
          >
            {t('common.confirm')}
          </button>
        </div>
      </div>
    </div>
  )
}
