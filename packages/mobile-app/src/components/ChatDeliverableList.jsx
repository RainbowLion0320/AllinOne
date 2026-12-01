import React, { useMemo, useState } from 'react'
import {
  AlertCircle,
  Download,
  ExternalLink,
  Eye,
  File,
  FileArchive,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Loader2,
  Presentation,
  Share2,
} from 'lucide-react'
import { useI18n } from '../lib/i18n.jsx'
import {
  canNativeShareFiles,
  fetchE2eeDeliverableFile,
  getCachedDeliverableFile,
  getSavedDeliverableHandle,
  openSavedDeliverableFile,
  shareDeliverableFile,
  streamExportDeliverableDirect,
  triggerDeliverableDownload,
} from '../lib/e2eeFiles.js'
import { formatBytesCompact } from '../lib/sessionCache.js'
import { useImageActions } from '../state/ImageContext.jsx'

const TONE_STYLES = {
  amber: {
    iconBox: 'bg-amber-50 text-amber-600 border-amber-200/80 dark:bg-amber-950/45 dark:text-amber-300 dark:border-amber-800/60',
    badge: 'bg-amber-100/90 text-amber-700 dark:bg-amber-900/50 dark:text-amber-200',
  },
  rose: {
    iconBox: 'bg-rose-50 text-rose-600 border-rose-200/80 dark:bg-rose-950/45 dark:text-rose-300 dark:border-rose-800/60',
    badge: 'bg-rose-100/90 text-rose-700 dark:bg-rose-900/50 dark:text-rose-200',
  },
  blue: {
    iconBox: 'bg-blue-50 text-blue-600 border-blue-200/80 dark:bg-blue-950/45 dark:text-blue-300 dark:border-blue-800/60',
    badge: 'bg-blue-100/90 text-blue-700 dark:bg-blue-900/50 dark:text-blue-200',
  },
  emerald: {
    iconBox: 'bg-emerald-50 text-emerald-600 border-emerald-200/80 dark:bg-emerald-950/45 dark:text-emerald-300 dark:border-emerald-800/60',
    badge: 'bg-emerald-100/90 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-200',
  },
  orange: {
    iconBox: 'bg-orange-50 text-orange-600 border-orange-200/80 dark:bg-orange-950/45 dark:text-orange-300 dark:border-orange-800/60',
    badge: 'bg-orange-100/90 text-orange-700 dark:bg-orange-900/50 dark:text-orange-200',
  },
  indigo: {
    iconBox: 'bg-indigo-50 text-indigo-600 border-indigo-200/80 dark:bg-indigo-950/45 dark:text-indigo-300 dark:border-indigo-800/60',
    badge: 'bg-indigo-100/90 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-200',
  },
  violet: {
    iconBox: 'bg-violet-50 text-violet-600 border-violet-200/80 dark:bg-violet-950/45 dark:text-violet-300 dark:border-violet-800/60',
    badge: 'bg-violet-100/90 text-violet-700 dark:bg-violet-900/50 dark:text-violet-200',
  },
  slate: {
    iconBox: 'bg-slate-100 text-slate-600 border-slate-200/80 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700/70',
    badge: 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
}

function DeliverableIcon({ kind }) {
  switch (kind) {
    case 'html':
      return <FileCode2 className="h-4.5 w-4.5" />
    case 'excel':
      return <FileSpreadsheet className="h-4.5 w-4.5" />
    case 'ppt':
      return <Presentation className="h-4.5 w-4.5" />
    case 'archive':
      return <FileArchive className="h-4.5 w-4.5" />
    case 'pdf':
    case 'word':
    case 'text':
      return <FileText className="h-4.5 w-4.5" />
    default:
      return <File className="h-4.5 w-4.5" />
  }
}

function DeliverableCard({ file }) {
  const { bi } = useI18n()
  const imageContext = useImageActions()
  const cached = getCachedDeliverableFile(file.path, imageContext)
  const savedHandle = getSavedDeliverableHandle(file.path, imageContext)
  const [busyAction, setBusyAction] = useState('') // '' | 'download' | 'preview' | 'share' | 'open'
  const [downloaded, setDownloaded] = useState(() => Boolean(savedHandle))
  const [sizeBytes, setSizeBytes] = useState(cached?.size || savedHandle?.size || 0)
  const [errorMsg, setErrorMsg] = useState('')

  const tone = TONE_STYLES[file.tone] || TONE_STYLES.slate
  const canShare = useMemo(() => canNativeShareFiles(), [])
  const canLocalDesktopOpen = Boolean(
    imageContext?.isLocalDesktopBridge &&
    typeof imageContext?.desktopApi?.openDeliverable === 'function',
  )

  const handleFetchAndRun = async (action) => {
    if (busyAction) return
    setBusyAction(action)
    setErrorMsg('')
    try {
      if (action === 'open-saved') {
        await openSavedDeliverableFile(file.path, imageContext, {
          previewable: Boolean(file.previewable),
          fallbackFilename: file.filename || file.name,
        })
        return
      }
      // On mobile with native streaming export, stream uncached download/share directly to native storage (zero JS heap OOM!)
      if (action !== 'preview' && !getCachedDeliverableFile(file.path, imageContext)) {
        const streamed = await streamExportDeliverableDirect(file.path, imageContext, {
          mode: action === 'share' ? 'share' : 'save',
        })
        if (streamed) {
          if (streamed.size) setSizeBytes(streamed.size)
          if (action === 'download') setDownloaded(true)
          return
        }
      }
      const entry = await fetchE2eeDeliverableFile(file.path, imageContext)
      if (entry.size) setSizeBytes(entry.size)
      if (action === 'preview') {
        const htmlText = await entry.blob.text()
        imageContext?.onOpenHtmlPreview?.({
          html: htmlText,
          filename: entry.filename || file.filename,
          size: entry.size,
          entry,
        })
      } else if (action === 'share') {
        const shared = await shareDeliverableFile(entry)
        if (!shared) {
          await triggerDeliverableDownload(entry, file.path, imageContext)
        }
      } else {
        await triggerDeliverableDownload(entry, file.path, imageContext)
        setDownloaded(true)
      }
    } catch (err) {
      setErrorMsg(String(err?.message || err || bi('读取文件失败', 'Failed to fetch file')))
    } finally {
      setBusyAction('')
    }
  }

  const handleDesktopOpen = async (reveal = false) => {
    if (busyAction || !canLocalDesktopOpen) return
    setBusyAction('open')
    setErrorMsg('')
    try {
      const fn = reveal ? imageContext.desktopApi.revealDeliverable : imageContext.desktopApi.openDeliverable
      const res = await fn(file.path, imageContext?.cwd || '')
      if (res && res.ok === false) {
        setErrorMsg(res.error || bi('本机打开失败', 'Failed to open locally'))
      }
    } catch (err) {
      setErrorMsg(String(err?.message || err || bi('本机打开失败', 'Failed to open locally')))
    } finally {
      setBusyAction('')
    }
  }

  const sizeLabel = sizeBytes > 0 ? formatBytesCompact(sizeBytes) : ''

  return (
    <div className="apple-card rounded-[18px] p-2.5 transition">
      <div className="flex items-center gap-2.5">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border ${tone.iconBox}`}
        >
          <DeliverableIcon kind={file.kind} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className="truncate text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
              title={file.path}
            >
              {file.name}
            </span>
            <span
              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-wide ${tone.badge}`}
            >
              {file.badge}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#8E8E93]">
            <span className="truncate font-mono" title={file.path}>
              {file.shortPath}
            </span>
            {sizeLabel && (
              <span className="shrink-0 font-medium text-[#6E6E73] dark:text-[#98989D]">
                · {sizeLabel}
              </span>
            )}
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex shrink-0 items-center gap-1.5">
          {file.previewable && imageContext?.onOpenHtmlPreview && (
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => void handleFetchAndRun('preview')}
              className="inline-flex items-center gap-1 rounded-full border border-[#FF9500]/28 bg-[#FF9500]/10 px-2.5 py-1.5 text-xs font-semibold text-[#9A5B00] transition hover:bg-[#FF9500]/16 active:scale-95 disabled:opacity-55 dark:border-[#FF9F0A]/30 dark:bg-[#FF9F0A]/16 dark:text-[#FFD170]"
              title={bi('安全沙盒内预览网页', 'Preview in sandbox')}
            >
              {busyAction === 'preview' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              <span>{bi('预览', 'Preview')}</span>
            </button>
          )}

          {canLocalDesktopOpen ? (
            <>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => void handleDesktopOpen(false)}
                className="apple-btn-primary inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold active:scale-95 disabled:opacity-55"
                title={bi('用本机默认应用打开', 'Open with default app')}
              >
                {busyAction === 'open' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ExternalLink className="h-3.5 w-3.5" />
                )}
                <span>{bi('打开', 'Open')}</span>
              </button>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => void handleDesktopOpen(true)}
                className="flex h-7.5 w-7.5 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#6E6E73] transition hover:bg-black/[0.04] active:scale-95 disabled:opacity-55 dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-[#AEAEB2] dark:hover:bg-white/[0.1]"
                title={bi('在文件夹中显示', 'Show in folder')}
                aria-label={bi('在文件夹中显示', 'Show in folder')}
              >
                <FolderOpen className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <>
              {canShare && (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleFetchAndRun('share')}
                  className="flex h-7.5 w-7.5 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#6E6E73] transition hover:bg-black/[0.04] active:scale-95 disabled:opacity-55 dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-[#AEAEB2] dark:hover:bg-white/[0.1]"
                  title={bi('转发 / 用其他应用打开', 'Share / Open with...')}
                  aria-label={bi('转发 / 用其他应用打开', 'Share / Open with...')}
                >
                  {busyAction === 'share' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
                  ) : (
                    <Share2 className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => void handleFetchAndRun(downloaded ? 'open-saved' : 'download')}
                className="apple-btn-primary inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold active:scale-95 disabled:opacity-55"
                title={
                  downloaded
                    ? bi('打开已下载的文件', 'Open downloaded file')
                    : bi('P2P 端到端加密直连下载（0 服务器中转）', 'Direct P2P encrypted download (0 server relay)')
                }
              >
                {busyAction === 'download' || busyAction === 'open-saved' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : downloaded ? (
                  <ExternalLink className="h-3.5 w-3.5" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>
                  {busyAction === 'download'
                    ? bi('拉取中', 'Fetching')
                    : busyAction === 'open-saved'
                      ? bi('打开中', 'Opening')
                      : downloaded
                        ? bi('打开', 'Open')
                        : bi('下载', 'Download')}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="mt-2 flex items-start gap-1.5 rounded-[12px] border border-[#FF3B30]/25 bg-[#FF3B30]/[0.08] px-2.5 py-1.5 text-[11.5px] leading-snug text-[#C92A22] dark:border-[#FF453A]/30 dark:bg-[#FF453A]/[0.14] dark:text-[#FF8A80]">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">{errorMsg}</span>
        </div>
      )}
    </div>
  )
}

/**
 * Renders lightweight on-demand E2EE deliverable file cards below assistant messages.
 * Zero automatic file transfer on render — bytes are only fetched when the user taps Download/Preview.
 */
export const ChatDeliverableList = React.memo(function ChatDeliverableList({ files = [] }) {
  if (!Array.isArray(files) || files.length === 0) return null
  return (
    <div className="mt-2.5 space-y-2">
      {files.map((file) => (
        <DeliverableCard key={file.key} file={file} />
      ))}
    </div>
  )
})
