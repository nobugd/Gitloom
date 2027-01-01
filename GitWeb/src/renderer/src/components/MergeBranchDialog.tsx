import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { collapseToProgress } from './GitProgress'
import { createPortal } from 'react-dom'
import { AlertTriangle, ArrowDown, ArrowRight, CheckCircle2, FastForward, GitBranch, GitMerge, Loader2, X } from 'lucide-react'
import type { CommitSummary } from '../../../shared/git'
import { useLocale, useT } from '../lib/i18n'
import { relativeTime } from '../lib/relativeTime'
import { useFocusTrap } from '../lib/useFocusTrap'
import { useRepoStore } from '../store/repoStore'

const COMMIT_PREVIEW_LIMIT = 5

interface MergeBranchDialogProps {
  /** Source branch to merge into the current branch; null keeps the dialog closed. */
  source: string | null
  currentBranch: string
  repoPath: string | null
  onConfirm: (source: string) => void
  onCancel: () => void
}

type PreviewState =
  | { status: 'loading' }
  | { status: 'ready'; incoming: CommitSummary[]; total: number; currentAhead: number }
  | { status: 'failed' }

export default function MergeBranchDialog({
  source,
  currentBranch,
  repoPath,
  onConfirm,
  onCancel
}: MergeBranchDialogProps): JSX.Element | null {
  const t = useT().topBar
  const common = useT().common
  const locale = useLocale()
  const dirtyCount = useRepoStore((s) => s.status?.entries.length ?? 0)
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const [preview, setPreview] = useState<PreviewState>({ status: 'loading' })
  const open = source !== null

  useEffect(() => {
    if (!source || !repoPath) return
    let alive = true
    // oxlint-disable-next-line react/set-state-in-effect -- resets to loading while inspecting incoming commits over IPC
    setPreview({ status: 'loading' })
    Promise.all([
      window.api.git.commitRange(repoPath, source, 'HEAD', COMMIT_PREVIEW_LIMIT),
      window.api.git.commitRange(repoPath, 'HEAD', source, 1)
    ])
      .then(([incomingRange, aheadRange]) => {
        if (!alive) return
        setPreview({
          status: 'ready',
          incoming: incomingRange.commits,
          total: incomingRange.total,
          currentAhead: aheadRange.total
        })
      })
      .catch(() => {
        if (alive) setPreview({ status: 'failed' })
      })
    return () => {
      alive = false
    }
  }, [source, repoPath])

  const upToDate = preview.status === 'ready' && preview.total === 0
  const fastForward = preview.status === 'ready' && preview.total > 0 && preview.currentAhead === 0
  const threeWay = preview.status === 'ready' && preview.total > 0 && preview.currentAhead > 0
  const merging = useRepoStore((s) => s.mergeActivity?.phase === 'merging')
  const canConfirm = !merging && preview.status !== 'loading' && !upToDate

  useFocusTrap(panelRef, open, { onEscape: onCancel, initialFocusRef: cancelRef })

  const hiddenCount = preview.status === 'ready' ? Math.max(0, preview.total - preview.incoming.length) : 0
  const footerNote = upToDate ? null : fastForward ? t.mergeFastForwardNote : t.mergeNote
  const confirmLabel =
    preview.status === 'ready' && preview.total > 0 ? t.mergeConfirmCount(preview.total) : t.mergeConfirm

  return createPortal(
    <div inert={!open}>
    <AnimatePresence custom={merging}>
    {source && (
    <m.div key="merge-dialog" exit={{ opacity: 0 }} transition={{ duration: 0.26 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-modal-scrim p-4 backdrop-blur-[2px]"
      role="presentation"
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <m.div
        exit="leave"
        variants={{ leave: (launch: boolean) => collapseToProgress(panelRef.current, launch) }}
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={preview.status === 'loading'}
        className="rise-in flex max-h-[min(85vh,620px)] w-full min-w-0 max-w-lg flex-col overflow-hidden rounded-[14px] border border-default-border bg-obsidian-panel shadow-floating ring-1 ring-inset ring-primary-text/[0.04] [animation-duration:200ms]"
      >
        {/* Header */}
        <div className="flex items-center gap-3 px-5 pt-5 pb-3.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-[8px] border border-command-blue/25 bg-command-blue-soft text-command-blue">
            <GitMerge size={16} aria-hidden />
          </span>
          <h2 id={titleId} className="min-w-0 flex-1 truncate text-title font-semibold tracking-[-0.01em] text-primary-text" title={t.mergeIntoTitle(currentBranch)}>
            {t.mergeIntoTitle(currentBranch)}
          </h2>
          <button
            type="button"
            aria-label={common.close}
            onClick={onCancel}
            className="-mr-1.5 grid size-7 shrink-0 place-items-center rounded-lg text-tertiary-text transition-colors hover:bg-hover-overlay hover:text-primary-text"
          >
            <X size={15} aria-hidden />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
          {/* Directional source → target flow */}
          <div className="grid grid-cols-1 items-center gap-2 rounded-[10px] border border-default-border bg-midnight-base/65 p-2.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            <div className="min-w-0 rounded-[8px] border border-default-border bg-coal-raised/65 px-2.5 py-2">
              <div className="text-label uppercase tracking-wide text-tertiary-text">{t.mergeSourceLabel}</div>
              <div className="mt-1 flex items-center gap-1.5">
                <GitBranch size={13} className="shrink-0 text-secondary-text" aria-hidden />
                <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] font-medium text-primary-text" title={source}>
                  {source}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-center" aria-hidden>
              <span
                className={`grid size-7 shrink-0 place-items-center rounded-full border ${
                  fastForward
                    ? 'border-success-green/30 bg-success-green-soft text-success-green'
                    : 'border-command-blue/25 bg-obsidian-panel text-command-blue'
                }`}
              >
                <ArrowRight size={14} className="hidden sm:block" />
                <ArrowDown size={14} className="sm:hidden" />
              </span>
            </div>

            <div className="min-w-0 rounded-[8px] border border-command-blue/35 bg-command-blue-soft/30 px-2.5 py-2">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-label uppercase tracking-wide text-command-blue">{t.mergeTargetLabel}</span>
                <span className="shrink-0 rounded-[4px] bg-command-blue-soft px-1.5 py-px text-[10px] font-semibold text-command-blue">
                  {t.commandPalette.currentBadge}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                <GitBranch size={13} className="shrink-0 text-command-blue" aria-hidden />
                <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] font-semibold text-primary-text" title={currentBranch}>
                  {currentBranch}
                </span>
              </div>
            </div>
          </div>

          {/* Live incoming commits & merge mode */}
          <div className="mt-3.5" aria-live="polite">
            {preview.status === 'loading' && (
              <div className="flex items-center gap-2 rounded-[10px] border border-default-border bg-midnight-base/40 px-3 py-2.5 text-caption text-secondary-text">
                <Loader2 size={14} className="shrink-0 animate-spin text-tertiary-text" aria-hidden />
                <span>{t.mergeChecking}</span>
              </div>
            )}

            {upToDate && (
              <div className="flex items-start gap-2.5 rounded-[10px] border border-success-green/25 bg-success-green-soft/60 px-3 py-2.5 text-body text-success-green">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0" aria-hidden />
                <span className="min-w-0 [overflow-wrap:anywhere]">{t.mergeUpToDate(source)}</span>
              </div>
            )}

            {preview.status === 'ready' && preview.total > 0 && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-caption font-medium tabular-nums text-secondary-text">
                    {t.mergeIncomingCount(preview.total)}
                  </span>
                  {fastForward && (
                    <span className="inline-flex items-center gap-1 rounded-pill border border-success-green/25 bg-success-green-soft px-2 py-0.5 text-meta font-medium text-success-green">
                      <FastForward size={11} aria-hidden />
                      {t.mergeFastForward}
                    </span>
                  )}
                  {threeWay && (
                    <span className="inline-flex items-center gap-1 rounded-pill border border-default-border bg-coal-raised px-2 py-0.5 text-meta font-medium tabular-nums text-secondary-text">
                      <GitMerge size={11} aria-hidden />
                      {t.mergeThreeWay(preview.currentAhead)}
                    </span>
                  )}
                </div>

                <ul className="mt-2 max-h-44 divide-y divide-default-border overflow-y-auto rounded-[10px] border border-default-border bg-midnight-base/55">
                  {preview.incoming.map((commit) => (
                    <li key={commit.hash} className="flex items-baseline gap-2.5 px-3 py-2">
                      <span className="shrink-0 font-mono text-meta text-command-blue">{commit.shortHash}</span>
                      <span className="min-w-0 flex-1 truncate text-caption text-primary-text" title={commit.summary}>
                        {commit.summary}
                      </span>
                      <span className="shrink-0 text-meta tabular-nums text-tertiary-text">
                        {relativeTime(locale, commit.date)}
                      </span>
                    </li>
                  ))}
                  {hiddenCount > 0 && (
                    <li className="px-3 py-1.5 text-meta tabular-nums text-tertiary-text">
                      {t.deleteMoreCommits(hiddenCount)}
                    </li>
                  )}
                </ul>
              </div>
            )}
          </div>

          {/* Uncommitted working tree warning */}
          {dirtyCount > 0 && !upToDate && (
            <div className="mt-3 flex items-start gap-2 rounded-[10px] border border-warning-amber/30 bg-warning-amber-soft px-3 py-2 text-caption text-warning-amber">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden />
              <span className="min-w-0 [overflow-wrap:anywhere]">{t.mergeDirtyWarning(dirtyCount)}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-default-border bg-midnight-base/35 px-5 py-3.5">
          <p className="min-w-0 flex-1 text-caption text-tertiary-text">
            {footerNote}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button ref={cancelRef} type="button" onClick={onCancel} className="btn-secondary min-w-[5rem]">
              {upToDate ? common.close : common.cancel}
            </button>
            {!upToDate && (
              <button
                type="button"
                disabled={!canConfirm}
                onClick={() => onConfirm(source)}
                className="btn-primary min-w-[5.25rem]"
              >
                {confirmLabel}
              </button>
            )}
          </div>
        </div>
      </m.div>
    </m.div>
    )}
    </AnimatePresence>
    </div>,
    document.body
  )
}
