import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import DiffViewer from './DiffViewer'
import { useT } from '../lib/i18n'

interface RevisionDiffModalProps {
  repoPath: string | null
  /** Git revision (commit hash or branch name) to diff against the working tree; null closes the modal. */
  revision: string | null
  /** Short subtitle shown beside the title (e.g. "b27d4e1 · fix ..." or branch name). */
  subtitle?: string
  onClose: () => void
}

/**
 * Unified "Show Diff with Working Tree" modal shared by HistoryView commit
 * comparisons and BranchCard branch comparisons.
 */
function RevisionDiffModal({ repoPath, revision, subtitle, onClose }: RevisionDiffModalProps): JSX.Element | null {
  const t = useT().history
  const closeLabel = useT().common.close
  const [diffText, setDiffText] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [shownRevision, setShownRevision] = useState<string | null>(revision)

  if (shownRevision !== revision) {
    setShownRevision(revision)
    setDiffText('')
    setError(null)
    setLoading(Boolean(revision && repoPath))
  }

  useEffect(() => {
    if (!revision || !repoPath) return
    let active = true
    window.api.git
      .revisionDiff(repoPath, revision)
      .then((diff) => {
        if (!active) return
        setDiffText(diff)
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(err instanceof Error ? err.message : String(err))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [repoPath, revision])

  useEffect(() => {
    if (!revision) return
    function onKeyDown(e: KeyboardEvent): void {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [revision, onClose])

  if (!revision) return null

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-modal-scrim p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.compareWithLocal}
        className="flex h-[74vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-default-border bg-obsidian-panel shadow-floating"
      >
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-default-border px-4 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="text-caption font-semibold text-primary-text">{t.compareWithLocal}</h2>
            <span className="truncate font-mono text-meta text-tertiary-text" title={subtitle ?? revision}>
              {subtitle ?? revision}
            </span>
          </div>
          <button type="button" className="btn-ghost size-6 px-0" aria-label={closeLabel} onClick={onClose}>
            <X size={14} aria-hidden />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-auto">
          {loading ? (
            <p className="p-4 text-caption text-tertiary-text">{t.comparing}</p>
          ) : error ? (
            <p className="p-4 text-caption text-danger-red">{error}</p>
          ) : (
            <DiffViewer diffText={diffText} />
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}

export default RevisionDiffModal
