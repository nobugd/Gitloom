import { readWorkingDiff } from '../lib/workingDiff'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useVirtualizer } from '@tanstack/react-virtual'
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  CaseSensitive,
  Check,
  ChevronRight,
  X,
  FileDiff,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  Lock,
  LockOpen,
  Minus,
  Plus,
  Loader2,
  StepForward,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Undo2,
  WandSparkles
} from 'lucide-react'
import { splitStatus, useRepoStore } from '../store/repoStore'
import SectionHint from '../components/SectionHint'
import { useAppSettingsStore } from '../store/appSettingsStore'
import { aiNotConfiguredMessage } from '../../../shared/aiPrompts'
import { isAiConfigured, useAiStore } from '../store/aiStore'
import { getCommitAiConfig, useCommitAiAvailable } from '../lib/commitAi'
import { useProjectCommitPreferences } from '../lib/projectCommitPreferences'
import { useAiUi } from '../lib/useAiUi'
import { generateCommitMessage } from '../lib/ai/commitMessage'
import { collectLocalCommitContext } from '../lib/ai/commitContextStore'
import { effectiveCommitTemplate, renderCommitTemplate } from '../../../shared/commitTemplate'
import { captureDust, prefersReducedMotion, type Dust } from '../lib/disintegrate'
import { NARROW_LAYOUT_QUERY, useMediaQuery } from '../lib/useMediaQuery'
import { useClickOutside } from '../lib/useClickOutside'
import { useMenuKeyboard } from '../lib/useMenuKeyboard'
import DiffViewer, { FilePreviewer } from '../components/DiffViewer'
import FileTypeIcon from '../components/FileTypeIcon'
import { isOverlayActive } from '../lib/useFocusTrap'
import ConflictResolver from '../components/ConflictResolver'
import ConfirmDialog from '../components/ConfirmDialog'
import ProtectedBranchDialog from '../components/ProtectedBranchDialog'
import SensitiveFilesDialog from '../components/SensitiveFilesDialog'
import CaseCollisionDialog from '../components/CaseCollisionDialog'
import { openSettings } from '../lib/openAiSettings'
import type { SensitiveFinding } from '../../../shared/sensitiveFiles'
import { DEFAULT_APP_SETTINGS } from '../../../shared/settings'
import { directPushBlock } from '../lib/branchProtection'
import type { BranchRules } from '../../../shared/github'
import FileContextMenu, { type FileContextMenuTarget } from '../components/FileContextMenu'
import { basename } from '../lib/path'
import { ignoreSensitive, unstageSensitive } from '../lib/sensitive'
import { isConflicted, type CaseCollision, type FileLineStat, type StatusEntry } from '../../../shared/git'
import { useLocale, useT } from '../lib/i18n'
import { useWorkbenchLayoutStore, WORKBENCH_BOUNDS } from '../store/workbenchLayoutStore'
import CommitIdentityNotice from '../components/CommitIdentityNotice'
import EmptyState from '../components/EmptyState'
import PreviewLoading, { DiffLoading } from '../components/preview/PreviewLoading'

type FlatEntry =
  | { kind: 'conflict'; entry: StatusEntry }
  | { kind: 'staged'; entry: StatusEntry }
  | { kind: 'unstaged'; entry: StatusEntry }
  | { kind: 'locked'; entry: StatusEntry }

type VirtualRow =
  | { key: string; type: 'staged-header'; count: number }
  | { key: string; type: 'unstaged-header'; count: number }
  | { key: string; type: 'locked-header'; count: number }
  | { key: string; type: 'file'; kind: 'staged' | 'unstaged' | 'locked'; entry: StatusEntry; flatIdx: number }
  | { key: string; type: 'empty-unstaged' }

const FILE_ROW_ESTIMATE = 28
const SECTION_HEADER_ESTIMATE = 30
const EMPTY_ROW_ESTIMATE = 26

/** Above this many filtered files, eager DOM rows start to jank on scroll. */
const VIRTUALIZE_FILE_THRESHOLD = 60

const MIN_SIDEBAR_WIDTH = 230
const MAX_SIDEBAR_WIDTH = 620
const DEFAULT_SIDEBAR_WIDTH = 316
const MIN_COMMIT_PANEL_HEIGHT = 136
const MAX_COMMIT_PANEL_HEIGHT = 480
const DEFAULT_COMMIT_PANEL_HEIGHT = 228
const WB_HEIGHT_KEY = 'workbench.commitPanelHeight'
const WB_MIN_COMMIT_HEIGHT = 200
const WB_DEFAULT_COMMIT_HEIGHT = 220
/** Git's own convention: a summary that fits 72 columns stays whole in `log --oneline` and on GitHub. */
const SUMMARY_SOFT_LIMIT = 72
// The shortcuts accept Ctrl or Cmd (ctrlKey || metaKey); the help shows the one this keyboard has.
const MOD_KEY = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform) ? '⌘' : 'Ctrl'

function rowId(kind: FlatEntry['kind'], path: string): string {
  return `file-row-${kind}-${encodeURIComponent(path)}`
}

const LAST_COMMIT_MENU =
  'fixed z-30 w-[15.5rem] rounded-md border border-default-border bg-coal-raised p-1 shadow-floating'
const LAST_COMMIT_ITEM =
  'flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-caption text-primary-text transition-colors duration-100 hover:bg-hover-overlay focus-visible:bg-hover-overlay focus-visible:outline-none active:bg-primary-text/15'

function LastCommitMenu({
  disabled,
  muted,
  onUndo,
  onAmend
}: {
  disabled: boolean
  /** The attached commit button is disabled: match its dimmed look at rest so the pair reads as one object. */
  muted: boolean
  onUndo: () => void
  onAmend: () => void
}): JSX.Element {
  const t = useT().changes
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const openRef = useRef(false)
  useLayoutEffect(() => {
    openRef.current = open
  })
  const close = useCallback(() => {
    if (!openRef.current) return
    setOpen(false)
    triggerRef.current?.focus()
  }, [])
  useClickOutside([wrapRef, menuRef], close)
  useMenuKeyboard(menuRef, open, close)

  function toggle(): void {
    if (disabled) return
    if (!open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      const width = 248
      setPos({
        top: rect.top - 6,
        left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8))
      })
    }
    setOpen((v) => !v)
  }

  return (
    <div className="relative shrink-0" ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t.lastCommitActions}
        title={t.lastCommitActions}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault()
            toggle()
          }
        }}
        // Right half of the split commit button: square where it meets the
        // commit button, rounded on the outside. No press scale, so the two
        // halves never pull apart. While the commit half is disabled this one
        // stays usable but dims to match it, lighting up on hover/focus.
        className={`btn-primary rounded-l-none px-2.5 active:scale-100 ${muted && !open ? 'is-muted' : ''}`}
      >
        <MoreHorizontal size={16} aria-hidden />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={t.lastCommitActions}
            style={{ top: pos.top, left: pos.left, transform: 'translateY(-100%)' }}
            className={LAST_COMMIT_MENU}
          >
            <button
              type="button"
              role="menuitem"
              className={LAST_COMMIT_ITEM}
              onClick={() => {
                setOpen(false)
                onUndo()
              }}
            >
              <Undo2 size={14} className="shrink-0 text-tertiary-text" aria-hidden />
              {t.undoLastCommit}
            </button>
            <button
              type="button"
              role="menuitem"
              className={LAST_COMMIT_ITEM}
              onClick={() => {
                setOpen(false)
                onAmend()
              }}
            >
              <Pencil size={14} className="shrink-0 text-tertiary-text" aria-hidden />
              {t.amendLast}
            </button>
          </div>,
          document.body
        )}
    </div>
  )
}

function labelIdFor(kind: 'staged' | 'unstaged' | 'locked', path: string): string {
  return `${kind}-label-${encodeURIComponent(path)}`
}

function UnstagedSectionHeader({
  count,
  bulkAction,
  onStageAll,
  onDiscardAll
}: {
  count: number
  bulkAction: 'stage' | 'unstage' | 'discard' | null
  onStageAll: () => void
  onDiscardAll: () => void
}): JSX.Element {
  const busy = bulkAction !== null
  const t = useT().changes
  return (
    <div role="row" aria-label={t.unstagedRow(count)} className="mt-1 px-2.5 py-1.5">
      <div role="gridcell" className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="files-section-title is-unstaged">
          {t.unstaged} <span className="count-badge">{count}</span>
          <SectionHint text={t.unstagedHint} />
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onDiscardAll}
            disabled={count === 0 || busy}
            title={t.discardGroupTitle}
            aria-label={t.discardAllAria}
            className="section-action is-danger"
          >
            {bulkAction === 'discard' && <Loader2 size={11} className="animate-spin" aria-hidden />}
            {bulkAction === 'discard' ? t.discarding : t.discardAll}
          </button>
          <button
            type="button"
            onClick={onStageAll}
            disabled={count === 0 || busy}
            title={t.stageAll}
            aria-label={t.stageAll}
            className="wb-group-icon is-stage"
          >
            {bulkAction === 'stage' ? <Loader2 size={11} className="animate-spin" aria-hidden /> : <Plus size={13} aria-hidden />}
          </button>
        </span>
      </div>
    </div>
  )
}

/** The letter git itself uses for the side of the change this row shows; untracked reads "U". */
function statusCode(entry: StatusEntry, staged: boolean): string {
  if (entry.index === '?' && entry.worktree === '?') return 'U'
  const code = staged ? entry.index : entry.worktree !== ' ' ? entry.worktree : entry.index
  return code === ' ' || code === '?' ? 'M' : code
}

function StatusBadge({ code }: { code: string }): JSX.Element {
  const t = useT().changes
  const label = t.statusLabel[code] ?? code
  return (
    <span className={`file-status is-${code}`} title={label} aria-label={label}>
      {code}
    </span>
  )
}

function LineStat({ stat }: { stat: FileLineStat }): JSX.Element {
  const t = useT().changes
  if (stat.binary) return <span className="shrink-0 text-caption text-tertiary-text">{t.binary}</span>
  return (
    <span className="shrink-0 text-caption tabular-nums" aria-label={t.linesAria(stat.additions, stat.deletions)}>
      {stat.additions > 0 && <span className="text-diff-add-ink">+{stat.additions}</span>}
      {stat.additions > 0 && stat.deletions > 0 && ' '}
      {stat.deletions > 0 && <span className="text-danger-red">−{stat.deletions}</span>}
    </span>
  )
}

function splitPath(path: string): { name: string; dir: string } {
  const slash = path.lastIndexOf('/')
  return slash < 0 ? { name: path, dir: '' } : { name: path.slice(slash + 1), dir: path.slice(0, slash) }
}

const EMPTY_CHECKED_KEYS: ReadonlySet<string> = new Set()

/** One changed file — the same row in the staged and unstaged lists, virtualized or not. */
function FileRow({
  entry,
  kind,
  rowChecked,
  locked = false,
  selected,
  focused,
  stat,
  onToggle,
  onSelect,
  onStageAction,
  onUnlock,
  onDiscard,
  onContextMenu,
  dense = false
}: {
  entry: StatusEntry
  kind: 'staged' | 'unstaged' | 'locked'
  rowChecked?: boolean
  locked?: boolean
  selected: boolean
  focused: boolean
  stat?: FileLineStat
  onToggle: (shiftKey?: boolean) => void
  onSelect: (shiftKey?: boolean) => void
  onStageAction?: () => void
  onUnlock?: () => void
  onDiscard?: () => void
  onContextMenu: (e: React.MouseEvent) => void
  dense?: boolean
}): JSX.Element {
  const t = useT().changes
  const staged = kind === 'staged'
  const isLockedRow = kind === 'locked'
  const isChecked = rowChecked ?? staged
  const labelId = labelIdFor(kind, entry.path)
  const { name, dir } = splitPath(entry.path)
  const shiftClickRef = useRef(false)
  return (
    <li
      id={rowId(kind, entry.path)}
      role="row"
      aria-label={staged ? t.fileRowStaged(entry.path) : t.fileRowUnstaged(entry.path)}
      aria-selected={selected}
      onContextMenu={onContextMenu}
      className={`list-row file-row group py-1 pr-2 ${dense ? 'wb-file-row' : ''} ${selected ? 'is-selected' : ''} ${focused ? 'ring-1 ring-command-blue/50' : ''}`}
    >
      <div role="gridcell" className="flex min-w-0 flex-1 items-center gap-2">
        {isLockedRow ? (
          <span className="flex size-3.5 shrink-0 items-center justify-center text-warning-amber" title={t.locked}>
            <Lock size={11} aria-hidden />
          </span>
        ) : (
          <input
            type="checkbox"
            checked={isChecked}
            aria-labelledby={labelId}
            onClick={(e) => {
              e.stopPropagation()
              shiftClickRef.current = e.shiftKey
            }}
            onChange={() => {
              const shift = shiftClickRef.current
              shiftClickRef.current = false
              onToggle(shift)
            }}
            className="file-check"
          />
        )}
        <button type="button" onClick={(e) => onSelect(e.shiftKey)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          {dense ? <FileTypeIcon path={entry.path} size={13} /> : <StatusBadge code={statusCode(entry, staged)} />}
          <span id={labelId} className="sr-only">
            {entry.path}
          </span>
          <span className="flex min-w-0 flex-1 items-baseline gap-1.5" title={entry.path} aria-hidden>
            <span className={`max-w-full shrink-0 truncate text-body ${isLockedRow ? 'text-secondary-text' : 'text-primary-text'}`}>{name}</span>
            {locked && !isLockedRow && (
              <Lock size={11} className="shrink-0 self-center text-warning-amber" aria-hidden />
            )}
            {dir && <span className="min-w-0 truncate text-meta text-tertiary-text">{dir}</span>}
          </span>
        </button>
        {stat && <LineStat stat={stat} />}
        {onUnlock && (
          <button
            type="button"
            title={t.unlockFile}
            aria-label={t.unlockFile}
            onClick={(e) => { e.stopPropagation(); onUnlock() }}
            className="shrink-0 rounded-sm p-1 text-warning-amber opacity-0 transition-[opacity,color,background-color,scale] group-hover:opacity-100 hover:bg-hover-overlay hover:text-primary-text focus-visible:opacity-100 active:scale-[0.96]"
          >
            <LockOpen size={12} aria-hidden />
          </button>
        )}
        {onStageAction && (
          <button
            type="button"
            title={staged ? t.unstageFile : t.stageFile}
            aria-label={staged ? t.unstageFile : t.stageFile}
            onClick={(e) => { e.stopPropagation(); onStageAction() }}
            className="shrink-0 rounded-sm p-1 text-tertiary-text opacity-0 transition-[opacity,color,background-color,scale] group-hover:opacity-100 hover:bg-hover-overlay hover:text-primary-text focus-visible:opacity-100 active:scale-[0.96]"
          >
            {staged ? <Minus size={12} aria-hidden /> : <Plus size={12} aria-hidden />}
          </button>
        )}
        {onDiscard && (
          <button
            type="button"
            title={t.discard}
            aria-label={t.discardFileAria(entry.path)}
            onClick={(e) => { e.stopPropagation(); onDiscard() }}
            className="shrink-0 rounded-sm p-1 text-tertiary-text opacity-0 transition-[opacity,color,background-color,scale] group-hover:opacity-100 hover:bg-hover-overlay hover:text-danger-red focus-visible:opacity-100 active:scale-[0.96]"
          >
            <RotateCcw size={12} aria-hidden />
          </button>
        )}
      </div>
    </li>
  )
}

/**
 * The working tree in one line: how many files, how many lines, and a bar
 * split by kind of change in the same colors as the file badges.
 */
function ChangeMeter({
  entries,
  stagedCount,
  lines
}: {
  entries: { code: string }[]
  stagedCount: number
  lines: { additions: number; deletions: number } | null
}): JSX.Element {
  const t = useT().changes
  const groups = [
    { key: 'A', count: entries.filter((e) => e.code === 'A').length },
    { key: 'U', count: entries.filter((e) => e.code === 'U').length },
    { key: 'M', count: entries.filter((e) => !['A', 'U', 'D', '!'].includes(e.code)).length },
    { key: 'D', count: entries.filter((e) => e.code === 'D').length },
    { key: '!', count: entries.filter((e) => e.code === '!').length }
  ].filter((g) => g.count > 0)
  const total = Math.max(1, entries.length)
  return (
    <div className="change-meter shrink-0 border-b border-default-border px-2.5 py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="flex items-baseline gap-2 truncate">
          <span className="text-metric font-semibold tabular-nums text-primary-text">{entries.length}</span>
          <span className="truncate text-caption text-secondary-text">{t.filesChanged(entries.length)}</span>
        </span>
        {lines && (lines.additions > 0 || lines.deletions > 0) && (
          <span className="shrink-0 font-mono text-meta font-medium tabular-nums" aria-label={t.linesAria(lines.additions, lines.deletions)}>
            <span className="text-diff-add-ink">+{lines.additions}</span> <span className="text-danger-red">−{lines.deletions}</span>
          </span>
        )}
      </div>
      <div className="mt-1.5 flex h-1 gap-[2px] overflow-hidden rounded-full bg-hover-overlay" aria-hidden>
        {groups.map((g) => (
          <span key={g.key} className={`change-meter-seg is-${g.key === '!' ? 'X' : g.key}`} style={{ flexGrow: g.count / total }} title={`${g.key === '!' ? t.conflicts : (t.statusLabel[g.key] ?? g.key)}: ${g.count}`} />
        ))}
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-meta text-tertiary-text">
        <span>{t.stagedShort(stagedCount)}</span>
        <span className="flex items-center gap-1.5 font-mono tabular-nums">
          {groups.map((g) => (
            <span key={g.key} title={g.key === '!' ? t.conflicts : (t.statusLabel[g.key] ?? g.key)}>
              {g.key}:{g.count}
            </span>
          ))}
        </span>
      </div>
    </div>
  )
}

export interface ChangesWorkbenchProps {
  width: number
  onWidthChange: (width: number) => void
  collapsed: boolean
  leftHeader?: (actions?: ReactNode) => ReactNode
  leftOverride?: ReactNode
  rightTopBar?: ReactNode
  overrideDiff?: ReactNode
  onSelectFile?: () => void
}

function ChangesView({ workbench }: { workbench?: ChangesWorkbenchProps } = {}): JSX.Element {
  const status = useRepoStore((s) => s.status)
  const selectedFile = useRepoStore((s) => s.selectedFile)
  const snapshot = useRepoStore((s) => s.workingDiff)
  const diffText = useRepoStore((s) => s.diffText)
  const diffLoading = useRepoStore((s) => s.diffLoading)
  const conflictContent = useRepoStore((s) => s.conflictContent)
  const isBusy = useRepoStore((s) => s.isBusy)
  const branches = useRepoStore((s) => s.branches)
  const selectFile = useRepoStore((s) => s.selectFile)
  const clearSelectedFile = useRepoStore((s) => s.clearSelectedFile)
  const refreshStatus = useRepoStore((s) => s.refreshStatus)
  const refreshSelectedFile = useRepoStore((s) => s.refreshSelectedFile)
  const stagePaths = useRepoStore((s) => s.stagePaths)
  const unstagePaths = useRepoStore((s) => s.unstagePaths)
  const lockedFiles = useRepoStore((s) => s.lockedFiles)
  const lockFiles = useRepoStore((s) => s.lockFiles)
  const unlockFiles = useRepoStore((s) => s.unlockFiles)
  const discardPaths = useRepoStore((s) => s.discardPaths)
  const pushStash = useRepoStore((s) => s.pushStash)
  const ignorePatterns = useRepoStore((s) => s.ignorePatterns)
  const resolveCaseCollision = useRepoStore((s) => s.resolveCaseCollision)
  const [caseDialog, setCaseDialog] = useState<CaseCollision | null>(null)
  const commitChanges = useRepoStore((s) => s.commitChanges)
  const openPushPreview = useRepoStore((s) => s.openPushPreview)
  const createBranch = useRepoStore((s) => s.createBranch)
  const [protectedBlock, setProtectedBlock] = useState<{ branch: string; rules: BranchRules } | null>(null)
  const undoLastCommit = useRepoStore((s) => s.undoLastCommit)
  const amendCommit = useRepoStore((s) => s.amendCommit)
  const applyHunk = useRepoStore((s) => s.applyHunk)
  // store 已向错误栏报告失败，事件回调只负责消费拒绝。
  function applySelectedHunk(index: number, action: 'stage' | 'unstage' | 'discard'): void {
    if (selectedFile && snapshot && snapshot === useRepoStore.getState().workingDiff) {
      void applyHunk(selectedFile.path, index, action).catch(() => undefined)
    }
  }
  const isHunkBusy = useRepoStore((s) => s.isHunkBusy)
  const log = useRepoStore((s) => s.log)
  const abortMerge = useRepoStore((s) => s.abortMerge)
  const continueOperation = useRepoStore((s) => s.continueOperation)
  const setError = useRepoStore((s) => s.setError)
  const currentRepoPath = useRepoStore((s) => s.currentRepoPath)
  const clearError = useRepoStore((s) => s.clearError)
  const commitAndPush = useAppSettingsStore((s) => s.settings?.commitAndPush ?? false)
  const sensitiveCheck = useAppSettingsStore((s) => s.settings?.sensitiveCheck ?? DEFAULT_APP_SETTINGS.sensitiveCheck)
  const sensitiveCheckMode = useAppSettingsStore((s) => s.settings?.sensitiveCheckMode ?? DEFAULT_APP_SETTINGS.sensitiveCheckMode)
  const [sensitiveFindings, setSensitiveFindings] = useState<SensitiveFinding[] | null>(null)
  const aiSettings = useAiStore((s) => s.settings)
  const aiApiKey = useAiStore((s) => s.apiKey)
  const aiLanguage = useLocale()
  const aiNotConfigured = aiNotConfiguredMessage(aiLanguage)
  const { changes: t, topBar } = useT()
  const ui = useAiUi()
  const aiBusy = useAiStore((s) => s.isBusy)
  const explainDiff = useAiStore((s) => s.explainDiff)
  const aiConfigured = isAiConfigured(aiSettings, aiApiKey)
  const commitAiAvailable = useCommitAiAvailable()

  // For an untracked file `diffText` holds the file's raw content, so a checked-in
  // .patch/.diff would look like a real diff and offer hunk actions that would then
  // apply unrelated content. Decide from the status entry, not from the text.
  const lockedSet = useMemo(() => new Set(lockedFiles), [lockedFiles])
  const selectedEntry = selectedFile ? status?.entries.find((item) => item.path === selectedFile.path) : undefined
  const selectedIsUntracked = selectedEntry?.index === '?' && selectedEntry.worktree === '?'
  const contents = selectedFile ? snapshot?.contents : null
  const hunkMode = useMemo<'stage' | 'unstage' | 'none'>(() => {
    if (!selectedFile || selectedFile.conflicted || !snapshot) return 'none'
    if (!selectedEntry || selectedIsUntracked) return 'none'
    if (!diffText.startsWith('diff ')) return 'none'
    if (!selectedFile.staged && lockedSet.has(selectedFile.path)) return 'none'
    return selectedFile.staged ? 'unstage' : 'stage'
  }, [selectedFile, selectedEntry, selectedIsUntracked, snapshot, diffText, lockedSet])

  const summary = useRepoStore((s) => s.commitSummary)
  const description = useRepoStore((s) => s.commitDescription)
  const setCommitDraft = useRepoStore((s) => s.setCommitDraft)
  const setSummary = (value: string): void => setCommitDraft({ summary: value })
  const setDescription = (value: string): void => setCommitDraft({ description: value })
  const [savedChanges] = useState(() => {
    const { currentRepoPath: path, repoViewContext } = useRepoStore.getState()
    return path ? repoViewContext[path]?.changes : undefined
  })
  const [filter, setFilter] = useState(savedChanges?.filter ?? '')
  const [filterOpen, setFilterOpen] = useState(savedChanges?.filterOpen ?? false)
  const [currentOnly, setCurrentOnly] = useState(savedChanges?.currentOnly ?? false)
  const filterButtonRef = useRef<HTMLButtonElement>(null)
  const [stagedOpen, setStagedOpen] = useState(savedChanges?.stagedOpen ?? true)
  const [unstagedOpen, setUnstagedOpen] = useState(savedChanges?.unstagedOpen ?? true)
  const [lockedOpen, setLockedOpen] = useState(savedChanges?.lockedOpen ?? true)
  const [generating, setGenerating] = useState(false)
  const projectPreferences = useProjectCommitPreferences(currentRepoPath)
  const { commitTemplate, commitLanguage, commitMaxLength } = useAppSettingsStore(
    (s) => projectPreferences ?? s.settings ?? DEFAULT_APP_SETTINGS
  )
  const activeTemplate = effectiveCommitTemplate(commitTemplate)
  const generationRef = useRef({ revision: 0 })
  useLayoutEffect(() => {
    const generation = generationRef.current
    // Invalidate even if the user edits then reverts, or switches away and back.
    const unsubscribe = useRepoStore.subscribe((next, prev) => {
      const switched = next.currentRepoPath !== prev.currentRepoPath
      if (switched || next.commitSummary !== prev.commitSummary || next.commitDescription !== prev.commitDescription) {
        generation.revision++
        setGenerating(false)
      }
    })
    return () => {
      generation.revision++
      unsubscribe()
    }
  }, [])
  const [committing, setCommitting] = useState(false)
  const [pushRequested, setPushRequested] = useState(false)
  const commitDustRef = useRef<{ dust: Dust; paths: Set<string>; left: boolean } | null>(null)
  // Synchronous twin of `committing`: two quick Ctrl+Enter presses both land
  // before the re-render that would disable the shortcut.
  const committingRef = useRef(false)
  const commitPanelRef = useRef<HTMLDivElement>(null)
  const [justCommitted, setJustCommitted] = useState(false)
  const [bulkAction, setBulkAction] = useState<'stage' | 'unstage' | 'discard' | null>(null)
  const [focusIndex, setFocusIndex] = useState(0)
  const [confirm, setConfirm] = useState<
    | { type: 'abort' }
    | { type: 'discard'; paths: string[] }
    | { type: 'undo' }
    | { type: 'amend' }
    | null
  >(null)
  const [aiError, setAiError] = useState<string | null>(null)
  const [liveMessage, setLiveMessage] = useState('')
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_SIDEBAR_WIDTH)
  const expandedSidebarWidthRef = useRef<number | null>(null)
  const lastSidebarDownRef = useRef<{ time: number; x: number } | null>(null)
  const effectiveSidebarWidth = workbench ? workbench.width : sidebarWidth
  const updateSidebarWidth = useCallback(
    (next: number) => {
      const clamped = Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, next))
      if (workbench) workbench.onWidthChange(clamped)
      else setSidebarWidth(clamped)
    },
    [workbench]
  )
  const inWorkbench = Boolean(workbench)
  const toggleSidebarWidth = useCallback(() => {
    const expandedWidth = inWorkbench ? WORKBENCH_BOUNDS.commitWidth.max : MAX_SIDEBAR_WIDTH
    if (expandedSidebarWidthRef.current !== null && effectiveSidebarWidth === expandedWidth) {
      updateSidebarWidth(expandedSidebarWidthRef.current)
      expandedSidebarWidthRef.current = null
      return
    }
    expandedSidebarWidthRef.current = effectiveSidebarWidth
    updateSidebarWidth(expandedWidth)
  }, [effectiveSidebarWidth, inWorkbench, updateSidebarWidth])
  const [commitPanelHeight, setCommitPanelHeight] = useState(() => {
    if (savedChanges?.commitPanelHeight !== undefined) return savedChanges.commitPanelHeight
    if (!workbench) return DEFAULT_COMMIT_PANEL_HEIGHT
    try {
      const saved = Number(localStorage.getItem(WB_HEIGHT_KEY))
      if (saved >= WB_MIN_COMMIT_HEIGHT && saved <= MAX_COMMIT_PANEL_HEIGHT) return saved
    } catch { /* Storage may be unavailable. */ }
    return WB_DEFAULT_COMMIT_HEIGHT
  })
  const [panelMax, setPanelMax] = useState(MAX_COMMIT_PANEL_HEIGHT)
  const panelMin = inWorkbench ? WB_MIN_COMMIT_HEIGHT : MIN_COMMIT_PANEL_HEIGHT
  const displayHeight = Math.max(panelMin, Math.min(commitPanelHeight, panelMax))
  const showEditor = !workbench?.collapsed && !workbench?.leftOverride
  useLayoutEffect(() => {
    const body = commitPanelRef.current?.parentElement
    if (!inWorkbench || !body) return
    const observer = new ResizeObserver(([entry]) => {
      // Keep the filter and six tree rows reachable when the window shrinks.
      setPanelMax(Math.max(WB_MIN_COMMIT_HEIGHT, Math.min(MAX_COMMIT_PANEL_HEIGHT, Math.floor(entry.contentRect.height) - 182)))
    })
    observer.observe(body)
    return () => observer.disconnect()
  }, [inWorkbench, showEditor])
  useEffect(() => {
    if (!inWorkbench) return
    try { localStorage.setItem(WB_HEIGHT_KEY, String(commitPanelHeight)) } catch { /* Session only. */ }
  }, [commitPanelHeight, inWorkbench])
  const resizePanel = useCallback((height: number) => {
    setCommitPanelHeight(Math.max(panelMin, Math.min(panelMax, Math.round(height))))
  }, [panelMin, panelMax])
  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    target: FileContextMenuTarget
    discardPaths?: string[]
    fullPath: string | null
    fileExists: boolean
  } | null>(null)
  const checkAnchorRef = useRef<{ kind: 'staged' | 'unstaged'; path: string } | null>(null)
  const draggingRef = useRef(false)
  const commitPanelDraggingRef = useRef(false)

  const listRef = useRef<HTMLDivElement>(null)
  const listContentRef = useRef<HTMLDivElement>(null)
  // Floating scrollbar thumb for the file list: overlays the rows instead of
  // reserving native scrollbar width, and fades out when idle.
  const [listThumb, setListThumb] = useState({ height: 0, top: 0, visible: false })
  const listThumbHideRef = useRef<number | undefined>(undefined)
  const updateListThumb = useCallback((show: boolean) => {
    const el = listRef.current
    if (!el) return
    const { scrollTop, scrollHeight, clientHeight } = el
    if (scrollHeight <= clientHeight + 1) {
      setListThumb((prev) => (prev.height === 0 && !prev.visible ? prev : { height: 0, top: 0, visible: false }))
      return
    }
    const thumbHeight = Math.max(24, (clientHeight * clientHeight) / scrollHeight)
    const travel = Math.max(0, clientHeight - thumbHeight)
    const thumbTop = travel > 0 ? (scrollTop / (scrollHeight - clientHeight)) * travel : 0
    setListThumb((prev) => ({ height: thumbHeight, top: thumbTop, visible: show ? true : prev.visible }))
  }, [])
  const scheduleListThumbHide = useCallback(() => {
    window.clearTimeout(listThumbHideRef.current)
    listThumbHideRef.current = window.setTimeout(() => setListThumb((prev) => ({ ...prev, visible: false })), 1200)
  }, [])
  const pokeListThumb = useCallback(() => {
    updateListThumb(true)
    scheduleListThumbHide()
  }, [scheduleListThumbHide, updateListThumb])
  useEffect(() => {
    const list = listRef.current
    const content = listContentRef.current
    updateListThumb(false)
    if (!list || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => updateListThumb(false))
    observer.observe(list)
    if (content) observer.observe(content)
    return () => {
      observer.disconnect()
      window.clearTimeout(listThumbHideRef.current)
    }
  }, [updateListThumb])

  function handleListThumbPointerDown(e: React.PointerEvent<HTMLDivElement>): void {
    const el = listRef.current
    if (!el) return
    e.preventDefault()
    pokeListThumb()
    const startY = e.clientY
    const startScrollTop = el.scrollTop
    const travel = Math.max(1, el.clientHeight - listThumb.height)
    const range = el.scrollHeight - el.clientHeight
    function onMove(event: PointerEvent): void {
      el!.scrollTop = startScrollTop + ((event.clientY - startY) / travel) * range
    }
    function onUp(): void {
      window.removeEventListener('pointermove', onMove)
      scheduleListThumbHide()
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp, { once: true })
  }
  const summaryId = useId()
  const statusRegionId = useId()
  const narrow = useMediaQuery(NARROW_LAYOUT_QUERY)
  const showFileDetail = narrow && selectedFile !== null

  const handleResizeStart = useCallback(
    (e: React.MouseEvent) => {
      const now = performance.now()
      const lastDown = lastSidebarDownRef.current
      lastSidebarDownRef.current = { time: now, x: e.clientX }
      if (lastDown && now - lastDown.time < 400 && Math.abs(e.clientX - lastDown.x) < 5) {
        lastSidebarDownRef.current = null
        e.preventDefault()
        toggleSidebarWidth()
        return
      }
      e.preventDefault()
      draggingRef.current = true
      const startX = e.clientX
      const startWidth = effectiveSidebarWidth
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'

      function onMouseMove(moveEvent: MouseEvent): void {
        if (!draggingRef.current) return
        const next = startWidth + (moveEvent.clientX - startX)
        updateSidebarWidth(next)
      }
      function onMouseUp(): void {
        draggingRef.current = false
        document.body.style.cursor = ''
        document.body.style.userSelect = ''
        document.removeEventListener('pointermove', onMouseMove)
        document.removeEventListener('pointerup', onMouseUp)
        document.removeEventListener('pointercancel', onMouseUp)
      }
      document.addEventListener('pointermove', onMouseMove)
      document.addEventListener('pointerup', onMouseUp)
      document.addEventListener('pointercancel', onMouseUp)
    },
    [effectiveSidebarWidth, toggleSidebarWidth, updateSidebarWidth]
  )

  const handleCommitPanelResizeStart = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault()
      commitPanelDraggingRef.current = true
      const startY = e.clientY
      const startHeight = commitPanelRef.current?.offsetHeight ?? displayHeight
      document.body.style.cursor = 'row-resize'
      document.body.style.userSelect = 'none'

      function onMouseMove(moveEvent: MouseEvent): void {
        if (!commitPanelDraggingRef.current) return
        resizePanel(startHeight - (moveEvent.clientY - startY))
      }
      function onMouseUp(): void {
        commitPanelDraggingRef.current = false
        document.body.style.cursor = ''
        document.body.style.userSelect = ''
        document.removeEventListener('pointermove', onMouseMove)
        document.removeEventListener('pointerup', onMouseUp)
        document.removeEventListener('pointercancel', onMouseUp)
      }
      document.addEventListener('pointermove', onMouseMove)
      document.addEventListener('pointerup', onMouseUp)
      document.addEventListener('pointercancel', onMouseUp)
    },
    [displayHeight, resizePanel]
  )

  const { staged, unstaged, conflicted } = useMemo(() => splitStatus(status), [status])
  const caseCollisions = status?.caseCollisions ?? []

  const [refreshing, setRefreshing] = useState(false)
  // Bumped by the manual refresh so the +/- stats reload even when the fresh
  // status snapshot is identical to the previous one (content-only edit).
  const [refreshNonce, setRefreshNonce] = useState(0)

  // +/- per file. Refetched whenever status changes: a cheap `diff --numstat`
  // pair that never blocks the list, which renders without it.
  const [lineStats, setLineStats] = useState<{ staged: Map<string, FileLineStat>; unstaged: Map<string, FileLineStat> } | null>(null)
  useEffect(() => {
    if (!currentRepoPath || !status) return
    let alive = true
    window.api.git
      .workingTreeStats(currentRepoPath)
      .then((stats) => {
        if (!alive) return
        setLineStats({
          staged: new Map(stats.staged.map((row) => [row.path, row])),
          unstaged: new Map(stats.unstaged.map((row) => [row.path, row]))
        })
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [currentRepoPath, status, refreshNonce])

  const meterEntries = useMemo(() => {
    const byPath = new Map<string, { code: string }>()
    for (const entry of conflicted) byPath.set(entry.path, { code: '!' })
    for (const entry of unstaged) if (!byPath.has(entry.path)) byPath.set(entry.path, { code: statusCode(entry, false) })
    for (const entry of staged) if (!byPath.has(entry.path)) byPath.set(entry.path, { code: statusCode(entry, true) })
    return [...byPath.values()]
  }, [staged, unstaged, conflicted])
  const meterLines = useMemo(() => {
    if (!lineStats) return null
    let additions = 0
    let deletions = 0
    for (const row of [...lineStats.staged.values(), ...lineStats.unstaged.values()]) {
      additions += row.additions
      deletions += row.deletions
    }
    return { additions, deletions }
  }, [lineStats])
  const selectedStat = selectedFile ? (selectedFile.staged ? lineStats?.staged : lineStats?.unstaged)?.get(selectedFile.path) : undefined
  const currentBranch = branches.find((b) => b.isCurrent)?.name ?? status?.branch ?? 'main'

  const filteredStaged = useMemo(
    () => staged.filter((e) => e.path.toLowerCase().includes(filter.toLowerCase())),
    [staged, filter]
  )
  const lockedStaged = useMemo(
    () => staged.filter((e) => lockedSet.has(e.path)),
    [staged, lockedSet]
  )
  const filteredUnstaged = useMemo(
    () =>
      unstaged.filter(
        (e) =>
          !lockedSet.has(e.path) &&
          (currentOnly ? selectedFile?.path === e.path : e.path.toLowerCase().includes(filter.toLowerCase()))
      ),
    [unstaged, lockedSet, filter, currentOnly, selectedFile]
  )
  const filteredLocked = useMemo(
    () =>
      unstaged.filter(
        (e) =>
          lockedSet.has(e.path) &&
          (currentOnly ? selectedFile?.path === e.path : e.path.toLowerCase().includes(filter.toLowerCase()))
      ),
    [unstaged, lockedSet, filter, currentOnly, selectedFile]
  )
  useEffect(() => {
    if (currentOnly && (!selectedFile || (filteredUnstaged.length === 0 && filteredLocked.length === 0))) setCurrentOnly(false)
  }, [currentOnly, selectedFile, filteredUnstaged.length, filteredLocked.length])
  const [checkedState, setCheckedState] = useState<{ repo: string | null; keys: ReadonlySet<string> }>(() => ({
    repo: currentRepoPath,
    keys: new Set(savedChanges?.checked ?? [])
  }))
  const activeCheckedKeys = checkedState.repo === currentRepoPath ? checkedState.keys : EMPTY_CHECKED_KEYS
  // Each repository keeps its own commit-area state, swapped in place on a
  // workspace tab switch (no remount, so the page is not refreshed).
  const stateRepoRef = useRef(currentRepoPath)
  const localChangesRef = useRef({
    stagedOpen,
    unstagedOpen,
    lockedOpen,
    filter,
    filterOpen,
    currentOnly,
    commitPanelHeight,
    checked: EMPTY_CHECKED_KEYS as ReadonlySet<string>
  })
  localChangesRef.current = {
    stagedOpen,
    unstagedOpen,
    lockedOpen,
    filter,
    filterOpen,
    currentOnly,
    commitPanelHeight,
    checked: checkedState.repo === stateRepoRef.current ? checkedState.keys : EMPTY_CHECKED_KEYS
  }
  useLayoutEffect(() => {
    const previousPath = stateRepoRef.current
    if (previousPath === currentRepoPath) return
    if (previousPath) {
      const previous = localChangesRef.current
      useRepoStore.getState().saveViewContext(previousPath, {
        changes: { ...previous, checked: [...previous.checked] }
      })
    }
    const saved = currentRepoPath ? useRepoStore.getState().repoViewContext[currentRepoPath]?.changes : undefined
    setFilter(saved?.filter ?? '')
    setFilterOpen(saved?.filterOpen ?? false)
    setCurrentOnly(saved?.currentOnly ?? false)
    setStagedOpen(saved?.stagedOpen ?? true)
    setUnstagedOpen(saved?.unstagedOpen ?? true)
    setLockedOpen(saved?.lockedOpen ?? true)
    setCommitPanelHeight(saved?.commitPanelHeight ?? (inWorkbench ? WB_DEFAULT_COMMIT_HEIGHT : DEFAULT_COMMIT_PANEL_HEIGHT))
    setCheckedState({ repo: currentRepoPath, keys: new Set(saved?.checked ?? []) })
    stateRepoRef.current = currentRepoPath
  }, [currentRepoPath, inWorkbench])
  useEffect(
    () => () => {
      const path = stateRepoRef.current
      if (!path) return
      const state = localChangesRef.current
      useRepoStore.getState().saveViewContext(path, { changes: { ...state, checked: [...state.checked] } })
    },
    []
  )
  const stagedPaths = useMemo(() => new Set(staged.map((e) => e.path)), [staged])
  const checkedStagedPaths = useMemo(
    () => filteredStaged.filter((e) => activeCheckedKeys.has(`staged:${e.path}`)).map((e) => e.path),
    [filteredStaged, activeCheckedKeys]
  )
  const checkedUnstagedPaths = useMemo(
    () => filteredUnstaged.filter((e) => activeCheckedKeys.has(`unstaged:${e.path}`)).map((e) => e.path),
    [filteredUnstaged, activeCheckedKeys]
  )
  const checkedAllPaths = useMemo(
    () => [...new Set([...checkedStagedPaths, ...checkedUnstagedPaths])],
    [checkedStagedPaths, checkedUnstagedPaths]
  )
  const totalCount = staged.length + unstaged.length + conflicted.length
  const canConcludeMerge = Boolean(status?.mergeInProgress) && conflicted.length === 0
  const finalMessage = useMemo(
    () =>
      renderCommitTemplate(activeTemplate, {
        summary, description, branch: currentBranch, files: staged.map((entry) => entry.path)
      }),
    [activeTemplate, summary, description, currentBranch, staged]
  )
  // A rebase, cherry-pick or revert ends with --continue, not with a commit of its own.
  const sequenceOperation = status?.operation && status.operation !== 'merge' ? status.operation : null

  const flatEntries = useMemo<FlatEntry[]>(() => {
    return [
      ...conflicted.map((entry) => ({ kind: 'conflict' as const, entry })),
      ...(stagedOpen ? filteredStaged : []).map((entry) => ({ kind: 'staged' as const, entry })),
      ...(unstagedOpen ? filteredUnstaged : []).map((entry) => ({ kind: 'unstaged' as const, entry })),
      ...(lockedOpen ? filteredLocked : []).map((entry) => ({ kind: 'locked' as const, entry }))
    ]
  }, [conflicted, filteredStaged, filteredUnstaged, filteredLocked, stagedOpen, unstagedOpen, lockedOpen])

  const pointerTimer = useRef<number | undefined>(undefined)
  const lastIndex = useRef(-1)
  const direction = useRef(1)
  const overridden = Boolean(workbench?.overrideDiff)
  const preload = useCallback((item: FlatEntry | undefined) => {
    if (overridden || !currentRepoPath || !item || item.kind === 'conflict' || item.entry.index === '?' || item.entry.path.endsWith('/')) return
    if (/\.(?:png|jpe?g|gif|pdf|webp|zip|exe|dll|mp4|woff2?)$/i.test(item.entry.path)) return
    void readWorkingDiff(currentRepoPath, item.entry.path, item.kind === 'staged', true).catch(() => undefined)
  }, [currentRepoPath, overridden])
  useEffect(() => {
    window.clearTimeout(pointerTimer.current)
    if (overridden || !selectedFile) return
    const index = flatEntries.findIndex((item) => item.entry.path === selectedFile.path && (item.kind === 'staged') === selectedFile.staged)
    if (index >= 0 && index !== lastIndex.current) {
      direction.current = lastIndex.current >= 0 && index < lastIndex.current ? -1 : 1
      lastIndex.current = index
    }
    if (index < 0 || diffLoading) return
    const timer = window.setTimeout(() => preload(flatEntries[index + direction.current]), 120)
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(pointerTimer.current)
    }
  }, [selectedFile, flatEntries, diffLoading, preload, overridden])

  const virtualRows = useMemo<VirtualRow[]>(() => {
    const indexByKey = new Map<string, number>()
    flatEntries.forEach((f, i) => indexByKey.set(`${f.kind}:${f.entry.path}`, i))

    const rows: VirtualRow[] = [{ key: 'staged-header', type: 'staged-header', count: filteredStaged.length }]
    for (const entry of stagedOpen ? filteredStaged : []) {
      rows.push({
        key: `staged:${entry.path}`,
        type: 'file',
        kind: 'staged',
        entry,
        flatIdx: indexByKey.get(`staged:${entry.path}`) ?? -1
      })
    }
    rows.push({ key: 'unstaged-header', type: 'unstaged-header', count: filteredUnstaged.length })
    if (filteredUnstaged.length === 0) {
      rows.push({ key: 'empty-unstaged', type: 'empty-unstaged' })
    } else {
      for (const entry of unstagedOpen ? filteredUnstaged : []) {
        rows.push({
          key: `unstaged:${entry.path}`,
          type: 'file',
          kind: 'unstaged',
          entry,
          flatIdx: indexByKey.get(`unstaged:${entry.path}`) ?? -1
        })
      }
    }
    if (filteredLocked.length > 0) {
      rows.push({ key: 'locked-header', type: 'locked-header', count: filteredLocked.length })
      for (const entry of lockedOpen ? filteredLocked : []) {
        rows.push({
          key: `locked:${entry.path}`,
          type: 'file',
          kind: 'locked',
          entry,
          flatIdx: indexByKey.get(`locked:${entry.path}`) ?? -1
        })
      }
    }
    if (!inWorkbench) return rows
    return rows.filter((row) => row.type === 'file' || (row.type !== 'empty-unstaged' && row.count > 0))
  }, [filteredStaged, filteredUnstaged, filteredLocked, flatEntries, inWorkbench, stagedOpen, unstagedOpen, lockedOpen])

  const shouldVirtualize = filteredStaged.length + filteredUnstaged.length + filteredLocked.length >= VIRTUALIZE_FILE_THRESHOLD

  const fileVirtualizer = useVirtualizer({
    count: shouldVirtualize ? virtualRows.length : 0,
    getScrollElement: () => listRef.current,
    estimateSize: (index) => {
      const row = virtualRows[index]
      if (inWorkbench) {
        if (row && (row.type === 'staged-header' || row.type === 'unstaged-header' || row.type === 'locked-header')) return 34
        return 29
      }
      if (!row) return FILE_ROW_ESTIMATE
      if (row.type === 'staged-header' || row.type === 'unstaged-header' || row.type === 'locked-header') return SECTION_HEADER_ESTIMATE
      if (row.type === 'empty-unstaged') return EMPTY_ROW_ESTIMATE
      return FILE_ROW_ESTIMATE
    },
    // Keyed like the rows themselves: staging moves a file between sections,
    // and index-keyed measurements would then belong to a different row.
    getItemKey: (index) => virtualRows[index]?.key ?? index,
    overscan: 16
  })

  useEffect(() => {
    if (focusIndex >= flatEntries.length) setFocusIndex(Math.max(0, flatEntries.length - 1))
  }, [flatEntries.length, focusIndex])

  useEffect(() => {
    if (narrow) return
    if (totalCount === 0) {
      // Nothing left to show: drop a selection that points at a file which is
      // no longer changed (e.g. a conflict resolved to the current version).
      if (selectedFile) clearSelectedFile()
      return
    }
    const current = selectedFile
    if (current) {
      const isConflictedNow = conflicted.some((e) => e.path === current.path)
      const isStagedNow = staged.some((e) => e.path === current.path)
      const isUnstagedNow = unstaged.some((e) => e.path === current.path)
      // Still changed somewhere: keep it open, following a side move in place.
      if (isConflictedNow || isStagedNow || isUnstagedNow) {
        const sameSlot = current.conflicted
          ? isConflictedNow
          : current.staged
            ? isStagedNow
            : isUnstagedNow
        if (!sameSlot) void refreshSelectedFile()
        return
      }
    }
    const first = conflicted[0] ?? staged[0] ?? unstaged[0]
    if (!first) return
    const isStaged = staged.some((e) => e.path === first.path) && !conflicted.some((e) => e.path === first.path)
    void selectFile(first.path, isStaged)
  }, [narrow, totalCount, selectedFile, conflicted, staged, unstaged, selectFile, refreshSelectedFile, clearSelectedFile])

  useEffect(() => {
    if (!shouldVirtualize) return
    const item = flatEntries[focusIndex]
    if (!item || item.kind === 'conflict') return
    const rowIndex = virtualRows.findIndex(
      (r) => r.type === 'file' && r.kind === item.kind && r.entry.path === item.entry.path
    )
    if (rowIndex >= 0) fileVirtualizer.scrollToIndex(rowIndex, { align: 'auto' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to focus changes
  }, [focusIndex, shouldVirtualize])

  /** The on-screen band of the staged rows, clipped to the list's viewport. */
  function stagedRowsRect(): DOMRect | null {
    const list = listRef.current
    if (!list) return null
    const rows = list.querySelectorAll<HTMLElement>('[id^="file-row-staged-"]')
    if (rows.length === 0) return null
    const bounds = list.getBoundingClientRect()
    let top = Infinity
    let bottom = -Infinity
    rows.forEach((row) => {
      const r = row.getBoundingClientRect()
      top = Math.min(top, r.top)
      bottom = Math.max(bottom, r.bottom)
    })
    top = Math.max(top, bounds.top)
    bottom = Math.min(bottom, bounds.bottom)
    return bottom > top ? new DOMRect(bounds.left, top, bounds.width, bottom - top) : null
  }

  // `skipSensitiveCheck`: the user already saw the warning and chose to commit anyway.
  async function handleCommit(options?: { skipSensitiveCheck?: boolean; push?: boolean }): Promise<void> {
    // Ctrl+Enter reaches here too, so the in-flight generation guard lives
    // here and not only on the button.
    if (committingRef.current || generating) return
    if (sequenceOperation || lockedStaged.length > 0) return
    if (!canConcludeMerge && (!summary.trim() || staged.length === 0)) return
    const push = options?.push ?? commitAndPush
    setPushRequested(push)
    committingRef.current = true
    setCommitting(true)
    setAiError(null)
    try {
      // The checks and the snapshot of the staged rows don't depend on each
      // other, so they run side by side: one after another they added up to a
      // visible pause between the click and the commit.
      // - Branch protection is asked here as well as in the store so the answer
      //   is a dialog that offers the way out, not just an error banner.
      // - A merge being concluded only records what both histories already
      //   hold. If the scan itself fails the commit goes on: in block mode the
      //   main process scans again and refuses, so nothing slips through.
      // - The snapshot is the dust the rows turn into once they leave the list
      //   (layout effect below); a check that stops the commit drops it unseen.
      const scan = sensitiveCheck && !canConcludeMerge && currentRepoPath && options?.skipSensitiveCheck !== true
      const rect = prefersReducedMotion() ? null : stagedRowsRect()
      const [block, findings, dust] = await Promise.all([
        directPushBlock(status),
        scan ? window.api.git.scanSensitive(currentRepoPath, 'staged').then((r) => r.findings, () => []) : [],
        rect ? captureDust(rect, { mount: false }).catch(() => null) : null
      ])
      // Another repository opened during the checks: this message is not for it.
      const left = (): boolean => useRepoStore.getState().currentRepoPath !== currentRepoPath
      if (left()) return
      commitDustRef.current = dust && { dust, paths: new Set(staged.map((e) => e.path)), left: false }
      if (block) {
        setProtectedBlock(block)
        return
      }
      if (findings.length > 0) {
        setSensitiveFindings(findings)
        return
      }
      const deferPushToReview = inWorkbench && options?.push === true
      if (options?.push === undefined) await commitChanges(finalMessage.summary, finalMessage.description)
      else await commitChanges(finalMessage.summary, finalMessage.description, undefined, undefined, deferPushToReview ? false : push)
      const after = useRepoStore.getState()
      if (left() || after.error) return
      // Only what was committed: the next message may already be typed.
      if (after.commitSummary === summary) setSummary('')
      if (after.commitDescription === description) setDescription('')
      setJustCommitted(true)
      const success = push && !deferPushToReview ? t.committedAndPushed(currentBranch) : t.committed(currentBranch)
      setLiveMessage(success)
      setTimeout(() => setJustCommitted(false), 1800)
      const nextStatus = after.status
      if (deferPushToReview && nextStatus?.branch) {
        openPushPreview(nextStatus.branch, !nextStatus.upstream ? 'publish' : nextStatus.behind > 0 ? 'sync' : 'push')
      }
    } finally {
      committingRef.current = false
      setCommitting(false)
      // Rows that never left mean the commit didn't land: no dust.
      const pending = commitDustRef.current
      commitDustRef.current = null
      if (!pending?.left) pending?.dust.discard()
    }
  }

  // The rows crumble the moment they leave the list, that is, as soon as the
  // commit lands. A push after it (commit-and-push) runs on under the button's
  // own progress instead of holding the rows frozen for the whole network trip.
  // Before paint, so the rows never blink out ahead of their snapshot. Only
  // once none of the snapshotted files is staged any more — a status refresh
  // from elsewhere mid-commit mustn't set it off early.
  useLayoutEffect(() => {
    const pending = commitDustRef.current
    if (!pending || pending.left || staged.some((e) => pending.paths.has(e.path))) return
    pending.left = true
    void pending.dust.play()
  }, [staged])

  async function handleGenerateWithAi(): Promise<void> {
    if (!currentRepoPath || staged.length === 0) return
    const generation = generationRef.current
    const request = ++generation.revision
    setGenerating(true)
    setAiError(null)
    try {
      const { settings, apiKey } = await getCommitAiConfig(currentRepoPath)
      if (request !== generation.revision) return
      const diff = await window.api.git.diffStagedAll(currentRepoPath)
      if (request !== generation.revision) return
      const context = await collectLocalCommitContext(currentRepoPath, diff)
      if (request !== generation.revision) return
      const generated = await generateCommitMessage(settings, apiKey, context, commitLanguage, commitMaxLength)
      if (request !== generation.revision) return
      setCommitDraft(generated)
      setLiveMessage(t.aiSummaryGenerated)
    } catch (err) {
      if (request === generation.revision) setAiError(err instanceof Error ? err.message : String(err))
    } finally {
      if (request === generation.revision) setGenerating(false)
    }
  }

  function applyCheckedRange(kind: 'staged' | 'unstaged', targetPath: string, nextChecked: boolean): void {
    const list = kind === 'staged' ? filteredStaged : filteredUnstaged
    const targetIdx = list.findIndex((e) => e.path === targetPath)
    const anchor = checkAnchorRef.current
    const anchorIdx = anchor?.kind === kind ? list.findIndex((e) => e.path === anchor.path) : -1
    setCheckedState((prev) => {
      const next = new Set(prev.repo === currentRepoPath ? prev.keys : EMPTY_CHECKED_KEYS)
      if (anchorIdx !== -1 && targetIdx !== -1) {
        const start = Math.min(anchorIdx, targetIdx)
        const end = Math.max(anchorIdx, targetIdx)
        for (let i = start; i <= end; i++) {
          const key = `${kind}:${list[i].path}`
          if (nextChecked) next.add(key)
          else next.delete(key)
        }
      } else {
        const key = `${kind}:${targetPath}`
        if (nextChecked) next.add(key)
        else next.delete(key)
      }
      return { repo: currentRepoPath, keys: next }
    })
    if (anchorIdx === -1) checkAnchorRef.current = { kind, path: targetPath }
  }

  function toggleChecked(kind: 'staged' | 'unstaged', path: string, shiftKey = false): void {
    const key = `${kind}:${path}`
    const nextChecked = !activeCheckedKeys.has(key)
    if (shiftKey && checkAnchorRef.current?.kind === kind) {
      applyCheckedRange(kind, path, nextChecked)
      return
    }
    checkAnchorRef.current = { kind, path }
    setCheckedState((prev) => {
      const next = new Set(prev.repo === currentRepoPath ? prev.keys : EMPTY_CHECKED_KEYS)
      if (nextChecked) next.add(key)
      else next.delete(key)
      return { repo: currentRepoPath, keys: next }
    })
  }

  function toggleGroupChecked(kind: 'staged' | 'unstaged'): void {
    const list = kind === 'staged' ? filteredStaged : filteredUnstaged
    const selectedCount = kind === 'staged' ? checkedStagedPaths.length : checkedUnstagedPaths.length
    setCheckedState((prev) => {
      const next = new Set(prev.repo === currentRepoPath ? prev.keys : EMPTY_CHECKED_KEYS)
      if (selectedCount === list.length && list.length > 0) {
        for (const entry of list) next.delete(`${kind}:${entry.path}`)
      } else {
        for (const entry of list) next.add(`${kind}:${entry.path}`)
      }
      return { repo: currentRepoPath, keys: next }
    })
  }

  function clearChecked(kind: 'staged' | 'unstaged', paths: string[]): void {
    if (paths.length === 0) return
    setCheckedState((prev) => {
      if (prev.repo !== currentRepoPath || prev.keys.size === 0) return prev
      const next = new Set(prev.keys)
      for (const path of paths) next.delete(`${kind}:${path}`)
      return { repo: currentRepoPath, keys: next }
    })
  }

  async function handleStageSubset(paths: string[]): Promise<void> {
    if (paths.length === 0) return
    setBulkAction('stage')
    try {
      await stagePaths(paths)
      clearChecked('unstaged', paths)
      setLiveMessage(t.stagedCount(paths.length))
    } finally {
      setBulkAction(null)
    }
  }

  async function handleStageAll(): Promise<void> {
    await handleStageSubset(filteredUnstaged.map((e) => e.path))
  }

  async function handleRefreshList(): Promise<void> {
    if (refreshing || isBusy) return
    setRefreshing(true)
    try {
      await refreshStatus()
      setRefreshNonce((n) => n + 1)
      // Updates the open diff in place only when the content changed, so the
      // pane never flashes through its loading state.
      await refreshSelectedFile()
    } finally {
      setRefreshing(false)
    }
  }

  const refreshListButton = (className: string): JSX.Element => (
    <button
      type="button"
      onClick={() => void handleRefreshList()}
      disabled={refreshing || isBusy}
      className={className}
      aria-label={t.refreshChanges}
      title={t.refreshChanges}
    >
      <RefreshCw size={14} className={refreshing ? 'animate-spin' : undefined} aria-hidden />
    </button>
  )

  async function handleQuickStash(paths?: string[]): Promise<void> {
    if (isBusy || !!bulkAction) return
    let targetPaths = paths && paths.length > 0 ? paths : undefined
    // When stashing "all" while local files are locked, keep locked files out of the stash.
    if (!targetPaths && lockedSet.size > 0) {
      const unlocked = [...new Set([...staged, ...unstaged].map((e) => e.path).filter((p) => !lockedSet.has(p)))]
      if (unlocked.length === 0) return
      targetPaths = unlocked
    }
    const count = targetPaths ? targetPaths.length : totalCount
    if (count === 0) return
    const ok = await pushStash(summary.trim(), targetPaths)
    if (ok) {
      if (targetPaths) {
        clearChecked('staged', targetPaths)
        clearChecked('unstaged', targetPaths)
      } else {
        setCheckedState({ repo: currentRepoPath, keys: EMPTY_CHECKED_KEYS })
      }
      setLiveMessage(t.stashedCount(count))
    }
  }

  function requestDiscard(paths: string | string[]): void {
    const list = Array.isArray(paths) ? paths : [paths]
    if (list.length === 0) return
    setConfirm({ type: 'discard', paths: list })
  }

  function requestDiscardAll(): void {
    requestDiscard(filteredUnstaged.map((e) => e.path))
  }

  async function openFileContextMenu(
    e: React.MouseEvent,
    entry: StatusEntry,
    kind?: 'staged' | 'unstaged' | 'locked'
  ): Promise<void> {
    e.preventDefault()
    e.stopPropagation()
    const untracked = entry.index === '?' && entry.worktree === '?'
    const conflicted = isConflicted(entry)
    let discardPaths: string[] | undefined
    if (inWorkbench && (kind === 'staged' || kind === 'unstaged') && activeCheckedKeys.has(`${kind}:${entry.path}`)) {
      const groupChecked = kind === 'unstaged' ? checkedUnstagedPaths : checkedStagedPaths
      if (groupChecked.length > 1) discardPaths = groupChecked
    }
    let fullPath: string | null = null
    let fileExists = false
    if (currentRepoPath) {
      try {
        fullPath = await window.api.fs.resolveRepoPath(currentRepoPath, entry.path)
        fileExists = await window.api.fs.pathExists(fullPath)
      } catch {
        fullPath = null
        fileExists = false
      }
    }
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      target: { path: entry.path, conflicted, untracked },
      discardPaths,
      fullPath,
      fileExists
    })
  }

  async function handleCopyPath(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text)
      setLiveMessage(t.pathCopied)
    } catch {
      setLiveMessage(t.pathCopyFailed)
    }
  }

  async function handleShowInExplorer(path: string): Promise<void> {
    if (!currentRepoPath) return
    try {
      await window.api.shell.showItemInFolder(currentRepoPath, path)
    } catch (err) {
      setLiveMessage(err instanceof Error ? err.message : String(err))
    }
  }

  async function handleOpenDefault(path: string): Promise<void> {
    if (!currentRepoPath) return
    try {
      await window.api.shell.openPath(currentRepoPath, path)
    } catch (err) {
      setLiveMessage(err instanceof Error ? err.message : String(err))
    }
  }

  async function handleToggleLock(paths: string[], lock: boolean): Promise<void> {
    if (paths.length === 0) return
    if (lock) {
      await lockFiles(paths)
      clearChecked('staged', paths)
      clearChecked('unstaged', paths)
      setLiveMessage(t.lockedCountMsg(paths.length))
    } else {
      await unlockFiles(paths)
      setLiveMessage(t.unlockedCountMsg(paths.length))
    }
  }

  function toggleStage(entry: StatusEntry): void {
    if (stagedPaths.has(entry.path)) unstagePaths([entry.path])
    else if (!lockedSet.has(entry.path)) stagePaths([entry.path])
  }



  async function handleUnstageSubset(paths: string[]): Promise<void> {
    if (paths.length === 0) return
    setBulkAction('unstage')
    try {
      await unstagePaths(paths)
      clearChecked('staged', paths)
      setLiveMessage(t.unstagedCount(paths.length))
    } finally {
      setBulkAction(null)
    }
  }

  async function handleUnstageAll(): Promise<void> {
    await handleUnstageSubset(filteredStaged.map((e) => e.path))
  }

  function selectFlat(index: number, shiftKey = false): void {
    const item = flatEntries[index]
    if (!item) return
    setFocusIndex(index)
    workbench?.onSelectFile?.()
    if (item.kind === 'conflict' || item.kind === 'locked') {
      selectFile(item.entry.path, false)
      return
    }
    if (inWorkbench) {
      if (shiftKey) applyCheckedRange(item.kind, item.entry.path, true)
      else checkAnchorRef.current = { kind: item.kind, path: item.entry.path }
    }
    if (item.kind === 'staged') selectFile(item.entry.path, true)
    else selectFile(item.entry.path, false)
  }

  function handleListKeyDown(e: React.KeyboardEvent): void {
    if (e.target !== e.currentTarget || flatEntries.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      selectFlat(Math.min(focusIndex + 1, flatEntries.length - 1), e.shiftKey)
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      selectFlat(Math.max(focusIndex - 1, 0), e.shiftKey)
      return
    }
    if (e.key === ' ' || e.key === 'Enter') {
      const item = flatEntries[focusIndex]
      if (!item || item.kind === 'conflict' || item.kind === 'locked') return
      e.preventDefault()
      if (inWorkbench) toggleChecked(item.kind, item.entry.path)
      else toggleStage(item.entry)
    }
  }

  const shortcutsBlocked = Boolean(workbench?.collapsed || workbench?.leftOverride)

  useEffect(function bindChangeShortcuts() {
    if (shortcutsBlocked) return
    function onGlobalKey(e: KeyboardEvent): void {
      if (confirm || e.defaultPrevented || e.isComposing || isOverlayActive()) return
      const key = e.key.toLowerCase()
      const target = e.target as HTMLElement | null
      const typing =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable
      if (key === 'enter' && (e.ctrlKey || e.metaKey)) {
        // Typing elsewhere (the docked AI chat, a dialog) must not commit:
        // Ctrl+Enter there means "send", and the summary may already be filled.
        if (typing && !(target && commitPanelRef.current?.contains(target))) return
        e.preventDefault()
        void handleCommit()
        return
      }
      if (typing) return
      if (key === 's' && (e.ctrlKey || e.metaKey) && e.shiftKey) {
        e.preventDefault()
        void handleStageAll()
        return
      }
      if (key === 'u' && (e.ctrlKey || e.metaKey) && e.shiftKey) {
        e.preventDefault()
        void handleUnstageAll()
      }
    }
    window.addEventListener('keydown', onGlobalKey)
    return () => window.removeEventListener('keydown', onGlobalKey)
    // Intentional: handlers close over latest state via this effect's deps of the values they read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shortcutsBlocked, confirm, summary, description, finalMessage, generating, staged.length, filteredUnstaged, filteredStaged, commitAndPush, currentBranch, currentRepoPath, canConcludeMerge, sequenceOperation, sensitiveCheck, sensitiveCheckMode])

  async function handleContinue(skip: boolean): Promise<void> {
    if (!sequenceOperation) return
    const operation = sequenceOperation
    const result = await continueOperation(skip)
    if (!result) return
    const stoppedAgain = (useRepoStore.getState().status?.entries ?? []).some(isConflicted)
    // git's own words (an empty commit says to skip it); new conflicts show in the list instead.
    if (result.exitCode !== 0 && !stoppedAgain) setError(result.stderr.trim() || result.stdout.trim())
    else if (result.exitCode === 0) setLiveMessage(t.operationContinued(operation))
  }

  async function runConfirmed(): Promise<void> {
    if (!confirm) return
    const action = confirm
    setConfirm(null)
    if (action.type === 'abort') {
      clearError()
      await abortMerge()
      setLiveMessage(sequenceOperation ? t.operationAborted(sequenceOperation) : t.mergeAborted)
      return
    }
    if (action.type === 'undo') {
      await undoLastCommit()
      setLiveMessage(t.lastCommitUndone)
      return
    }
    if (action.type === 'amend') {
      await amendCommit(summary.trim() || undefined, description.trim() || undefined)
      setLiveMessage(t.lastCommitAmended)
      return
    }
    if (action.paths.length > 1) setBulkAction('discard')
    try {
      await discardPaths(action.paths)
      clearChecked('unstaged', action.paths)
      setLiveMessage(
        action.paths.length === 1 ? t.discardedOne(action.paths[0]) : t.discardedMany(action.paths.length)
      )
    } finally {
      setBulkAction(null)
    }
  }

  function isRowFocused(kind: FlatEntry['kind'], path: string): boolean {
    const item = flatEntries[focusIndex]
    return item?.kind === kind && item.entry.path === path
  }

  // New (untracked) files go to the OS trash on discard; changes to tracked
  // files are restored from git and really are gone — say which applies.
  function discardMessage(paths: string[]): string {
    const untrackedPaths = new Set(
      (status?.entries ?? []).filter((e) => e.index === '?' && e.worktree === '?').map((e) => e.path)
    )
    const newCount = paths.filter((p) => untrackedPaths.has(p)).length
    const subject =
      paths.length === 1 ? t.discardSubjectOne(basename(paths[0])) : t.discardSubjectMany(paths.length)
    if (newCount === paths.length) {
      return paths.length === 1 ? t.discardNewOne(basename(paths[0])) : t.discardNewMany(paths.length)
    }
    const trashNote = newCount > 0 ? t.discardTrashNote(newCount) : ''
    return t.discardLost(subject, trashNote)
  }

  // Once the staged rows are gone the commit has landed: what's left of the
  // wait is the push, so the button says so while the rows crumble.
  const commitLabel = committing
    ? pushRequested && !canConcludeMerge && staged.length === 0
      ? t.pushingAfterCommit
      : t.committing
    : justCommitted
      ? t.commitCreated
      : canConcludeMerge
        ? commitAndPush
          ? t.concludeMergeAndPush
          : t.concludeMerge
        : commitAndPush
          ? t.commitAndPushTo(currentBranch)
          : t.commitTo(currentBranch)

  const commitButtonDisabled =
    isBusy ||
    committing ||
    generating ||
    sequenceOperation !== null ||
    lockedStaged.length > 0 ||
    (!canConcludeMerge && (!summary.trim() || staged.length === 0))

  const commitDisabledReason = sequenceOperation
    ? t.commitBlockedByOperation(sequenceOperation)
    : lockedStaged.length > 0
      ? t.commitBlockedByLocked(lockedStaged.length)
      : canConcludeMerge
      ? null
      : totalCount === 0
        ? null
        : generating
          ? t.waitForAgent
          : staged.length === 0
          ? t.stageAtLeastOne
          : !summary.trim()
            ? t.writeSummary
            : null

  function renderChangeRow(row: VirtualRow): JSX.Element {
    if (row.type === 'file') {
      const { entry, kind, flatIdx } = row
      const stagedRow = kind === 'staged'
      const lockedRow = kind === 'locked'
      const statBucket = stagedRow ? 'staged' : 'unstaged'
      return (
        <ul role="presentation" className={`px-1.5 ${bulkAction ? 'pointer-events-none opacity-40' : ''}`}
          onPointerEnter={() => {
            window.clearTimeout(pointerTimer.current)
            pointerTimer.current = window.setTimeout(() => preload(flatEntries[flatIdx]), 80)
          }}
          onPointerLeave={() => window.clearTimeout(pointerTimer.current)}>
          <FileRow entry={entry} kind={kind} dense={inWorkbench}
            locked={lockedSet.has(entry.path)}
            rowChecked={inWorkbench && !lockedRow ? activeCheckedKeys.has(`${kind}:${entry.path}`) : undefined}
            selected={selectedFile?.path === entry.path && selectedFile.staged === stagedRow}
            focused={isRowFocused(kind, entry.path)} stat={lineStats?.[statBucket].get(entry.path)}
            onToggle={(shiftKey) => {
              if (lockedRow) return
              if (inWorkbench) toggleChecked(kind, entry.path, shiftKey)
              else toggleStage(entry)
            }}
            onStageAction={inWorkbench && !lockedRow ? () => toggleStage(entry) : undefined}
            onUnlock={lockedRow ? () => void handleToggleLock([entry.path], false) : undefined}
            onSelect={(shiftKey) => selectFlat(flatIdx, shiftKey)}
            onDiscard={inWorkbench || lockedRow ? undefined : () => requestDiscard(entry.path)}
            onContextMenu={(e) => void openFileContextMenu(e, entry, kind)} />
        </ul>
      )
    }
    if (row.type === 'empty-unstaged') return <div role="row"><div role="gridcell" className="px-3 py-2 text-caption text-tertiary-text">{t.noUnstaged}</div></div>
    if (row.type === 'locked-header') {
      return (
        <div role="row" aria-label={t.lockedRow(row.count)} className={inWorkbench ? 'wb-group' : 'mt-1 px-2.5 py-1.5'}>
          <div role="gridcell" className={inWorkbench ? 'wb-group-row' : 'flex items-center justify-between gap-1'}>
            <button
              type="button"
              aria-expanded={lockedOpen}
              aria-label={t.locked}
              onClick={() => setLockedOpen((v) => !v)}
              className={inWorkbench ? 'wb-group-chevron' : 'mr-1 flex size-4 items-center justify-center text-tertiary-text'}
            >
              <ChevronRight size={13} className={`transition-transform duration-150 ${lockedOpen ? 'rotate-90' : ''}`} aria-hidden />
            </button>
            <button
              type="button"
              aria-expanded={lockedOpen}
              className={inWorkbench ? 'wb-group-toggle' : 'flex min-w-0 flex-1 items-center gap-1.5 text-left'}
              title={t.lockedHint}
              onClick={() => setLockedOpen((v) => !v)}
            >
              <Lock size={12} className="shrink-0 text-warning-amber" aria-hidden />
              <span className="truncate text-caption font-medium text-warning-amber">{t.locked}</span>
              <span className={inWorkbench ? 'count tabular-nums' : 'count-badge'}>{row.count}</span>
            </button>
            <button
              type="button"
              className="wb-group-icon ml-auto shrink-0"
              aria-label={t.unlockAll}
              title={t.unlockAll}
              disabled={row.count === 0 || isBusy}
              onClick={() => void handleToggleLock(filteredLocked.map((e) => e.path), false)}
            >
              <LockOpen size={12} aria-hidden />
            </button>
          </div>
        </div>
      )
    }
    const checked = row.type === 'staged-header'
    if (!inWorkbench && !checked) return <UnstagedSectionHeader count={row.count} bulkAction={bulkAction} onStageAll={handleStageAll} onDiscardAll={requestDiscardAll} />
    const groupKind = checked ? 'staged' : 'unstaged'
    const selectedPaths = checked ? checkedStagedPaths : checkedUnstagedPaths
    const hasSelection = selectedPaths.length > 0
    const allSelected = row.count > 0 && selectedPaths.length === row.count
    const someSelected = hasSelection && !allSelected
    const open = checked ? stagedOpen : unstagedOpen
    const toggle = checked ? setStagedOpen : setUnstagedOpen
    const groupLabel = checked
      ? (status && status.entries.every((e) => e.index !== ' ' && e.worktree === ' ') ? t.filesChanged(staged.length) : t.staged)
      : t.unstaged
    const stageActionLabel = checked
      ? (hasSelection ? t.unstageSelected(selectedPaths.length) : t.unstageAll)
      : (hasSelection ? t.stageSelected(selectedPaths.length) : t.stageAll)
    return (
      <div role="row" aria-label={checked ? t.stagedRow(row.count) : t.unstagedRow(row.count)} className={inWorkbench ? 'wb-group' : 'px-2.5 py-1.5'}>
        <div role="gridcell" className={inWorkbench ? 'wb-group-row' : 'flex items-center justify-between gap-1'}>
          {inWorkbench ? (
            <>
              <button
                type="button"
                aria-expanded={open}
                aria-label={groupLabel}
                onClick={() => toggle(!open)}
                className="wb-group-chevron"
              >
                <ChevronRight size={13} className={`transition-transform duration-150 ${open ? 'rotate-90' : ''}`} aria-hidden />
              </button>
              <input
                type="checkbox"
                className="file-check"
                checked={allSelected}
                ref={(el) => { if (el) el.indeterminate = someSelected }}
                aria-label={groupLabel}
                disabled={row.count === 0 || !!bulkAction || isBusy}
                onChange={() => {
                  if (row.count === 0 || !!bulkAction || isBusy) return
                  toggleGroupChecked(groupKind)
                }}
              />
              <button
                type="button"
                aria-expanded={open}
                className="wb-group-toggle"
                title={checked ? t.stagedHint : t.unstagedHint}
                onClick={() => toggle(!open)}
              >
                <span className="truncate">{groupLabel}</span>
                <span className="count tabular-nums">{hasSelection ? `${selectedPaths.length}/${row.count}` : row.count}</span>
              </button>
              <span className="ml-auto flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  className={hasSelection ? 'wb-group-pill' : (checked ? 'wb-group-icon' : 'wb-group-icon is-stage')}
                  aria-label={stageActionLabel}
                  title={stageActionLabel}
                  disabled={!row.count || !!bulkAction || isBusy}
                  onClick={() => {
                    if (checked) void (hasSelection ? handleUnstageSubset(selectedPaths) : handleUnstageAll())
                    else void (hasSelection ? handleStageSubset(selectedPaths) : handleStageAll())
                  }}
                >
                  {bulkAction === (checked ? 'unstage' : 'stage')
                    ? <Loader2 size={11} className="animate-spin" aria-hidden />
                    : (checked ? <Minus size={13} aria-hidden /> : <Plus size={13} aria-hidden />)}
                  {hasSelection && <span className="tabular-nums">{selectedPaths.length}</span>}
                </button>
              </span>
            </>
          ) : (
            <>
              <span className="files-section-title is-staged" title={t.stagedHint}>
                {t.staged}<span className="count-badge">{filteredStaged.length}</span><SectionHint text={t.stagedHint} />
              </span>
              <button
                type="button"
                className="wb-group-icon"
                aria-label={t.unstageAll}
                title={t.unstageAll}
                disabled={!row.count || !!bulkAction || isBusy}
                onClick={() => void handleUnstageAll()}
              >
                {bulkAction === 'unstage' ? <Loader2 size={11} className="animate-spin" aria-hidden /> : <Minus size={13} aria-hidden />}
              </button>
            </>
          )}
        </div>
      </div>
    )
  }

  const hideLeftPane = Boolean(workbench?.collapsed)

  return (
    <div className="flex h-full">
      <h1 className="sr-only">{t.title}</h1>
      {!hideLeftPane && (
      <div
        className={`${workbench ? 'wb-changes-pane ' : ''}flex flex-col overflow-hidden bg-obsidian-panel ${narrow ? (showFileDetail ? 'hidden' : 'min-w-0 w-full') : 'shrink-0'}`}
        style={narrow ? undefined : { width: effectiveSidebarWidth }}
      >
        {workbench?.leftHeader?.(!workbench.leftOverride && (
          <>
            {filterOpen && (
              <input ref={(el) => { if (el && !filter) el.focus() }} type="search" value={filter}
                aria-label={t.filterFiles} placeholder={t.filterFiles}
                className="field h-7 min-w-0 max-w-52 px-2 py-0 text-caption"
                onChange={(e) => { setFilter(e.target.value); setStagedOpen(true); setUnstagedOpen(true) }}
                onBlur={(e) => {
                  if (e.relatedTarget instanceof Element && e.relatedTarget.closest('.wb-filter-options')) return
                  if (!filter && !currentOnly) setFilterOpen(false)
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return
                  if (e.key === 'Escape') { setFilter(''); setCurrentOnly(false); setFilterOpen(false); filterButtonRef.current?.focus() }
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) listRef.current?.focus()
                }} />
            )}
            {filterOpen && (
              <div className="wb-filter-options flex shrink-0 items-center">
                {filter && <button type="button" className="btn-ghost size-7 px-0" title={t.clearFilter} aria-label={t.clearFilter} onClick={() => { setFilter(''); filterButtonRef.current?.focus() }}><X size={13} aria-hidden /></button>}
                <button type="button" className={`btn-ghost size-7 px-0 ${currentOnly ? 'text-command-blue' : ''}`} aria-pressed={currentOnly} aria-label={t.currentFileFilter} title={t.currentFileFilter} disabled={!selectedFile?.staged} onClick={() => setCurrentOnly((v) => !v)}><FileDiff size={14} aria-hidden /></button>
              </div>
            )}
            <button
              type="button"
              disabled={totalCount === 0 || isBusy || !!bulkAction}
              className={checkedAllPaths.length > 0 ? 'wb-group-pill' : 'btn-ghost size-6 shrink-0 px-0'}
              aria-label={checkedAllPaths.length > 0 ? t.stashSelected(checkedAllPaths.length) : t.stashAllChanges}
              title={checkedAllPaths.length > 0 ? t.stashSelected(checkedAllPaths.length) : t.stashAllChanges}
              onClick={() => void handleQuickStash(checkedAllPaths.length > 0 ? checkedAllPaths : undefined)}
            >
              <Archive size={13} aria-hidden />
              {checkedAllPaths.length > 0 && <span className="tabular-nums">{checkedAllPaths.length}</span>}
            </button>
            {refreshListButton('btn-ghost size-6 shrink-0 px-0')}
            <button ref={filterButtonRef} type="button" className={`btn-ghost size-6 shrink-0 px-0 ${filter || currentOnly ? 'text-command-blue' : ''}`}
              aria-label={t.filterFiles} aria-expanded={filterOpen} title={filter ? `${t.filterFiles}: ${filter}` : t.filterFiles}
              onClick={() => { setFilterOpen((v) => !v) }}>
              <Search size={15} aria-hidden />
            </button>
          </>
        ))}
        <div id={statusRegionId} className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {liveMessage}
        </div>
        {workbench?.leftOverride ? (
          <div className="min-h-0 flex-1 overflow-y-auto">{workbench.leftOverride}</div>
        ) : (
        <div className={workbench ? 'wb-tree-pane flex min-h-0 flex-1 flex-col overflow-hidden' : 'contents'}>

        {sequenceOperation && (
          <section className="border-b border-warning-amber/20 bg-warning-amber-soft p-3">
            <h2 className="mb-2 flex items-center gap-1.5 text-label uppercase tracking-wide text-warning-amber">
              <GitMerge size={13} aria-hidden /> {t.operationInProgress(sequenceOperation)}
            </h2>
            <p className="mb-2 text-caption text-secondary-text">
              {conflicted.length > 0 ? t.operationConflictsHint : t.operationResolvedHint}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleContinue(false)}
                disabled={isBusy || conflicted.length > 0}
                className="btn-primary flex-1 justify-center"
              >
                <StepForward size={13} aria-hidden /> {t.continueOperation}
              </button>
              <button
                type="button"
                onClick={() => setConfirm({ type: 'abort' })}
                disabled={isBusy}
                className="btn-secondary flex-1 justify-center border-warning-amber/40 text-warning-amber"
              >
                {t.abortOperation}
              </button>
            </div>
            {conflicted.length === 0 && staged.length === 0 && unstaged.length === 0 && (
              <button type="button" onClick={() => void handleContinue(true)} disabled={isBusy} className="btn-secondary mt-2 w-full justify-center">
                {t.skipEmptyCommit}
              </button>
            )}
          </section>
        )}

        {canConcludeMerge && (
          <section className="border-b border-warning-amber/20 bg-warning-amber-soft p-3">
            <h2 className="mb-2 flex items-center gap-1.5 text-label uppercase tracking-wide text-warning-amber">
              <GitMerge size={13} aria-hidden /> {t.mergeInProgress}
            </h2>
            <p className="mb-2 text-caption text-secondary-text">{t.mergeResolvedHint}</p>
            <button
              type="button"
              onClick={() => setConfirm({ type: 'abort' })}
              disabled={isBusy}
              className="btn-secondary w-full justify-center border-warning-amber/40 text-warning-amber"
            >
              {t.abortMerge}
            </button>
          </section>
        )}

        {conflicted.length > 0 && (
          <section className="nl-stripe-amber border-b p-2.5">
            <h2 className="mb-1.5 flex items-center gap-1.5 text-label uppercase tracking-wide text-warning-amber">
              <AlertTriangle size={12} aria-hidden /> {t.conflicts}
              <span className="count-badge bg-warning-amber/25 text-warning-amber">{conflicted.length}</span>
            </h2>
            {!sequenceOperation && <p className="mb-2 text-caption text-secondary-text">{t.conflictsHint}</p>}
            <ul className="flex flex-col gap-0.5">
              {conflicted.map((entry) => {
                const flatIdx = flatEntries.findIndex((f) => f.kind === 'conflict' && f.entry.path === entry.path)
                return (
                  <li key={entry.path}>
                    <button
                      type="button"
                      onClick={() => selectFlat(flatIdx)}
                      onContextMenu={(e) => void openFileContextMenu(e, entry)}
                      className={`list-row w-full text-left ${selectedFile?.path === entry.path ? 'is-selected' : ''} [--row-accent:var(--color-warning-amber)] ${isRowFocused('conflict', entry.path) ? 'ring-1 ring-command-blue/50' : ''}`}
                    >
                      <AlertTriangle size={14} className="shrink-0 text-warning-amber" aria-hidden />
                      <span className="truncate text-body text-primary-text" title={entry.path}>
                        {entry.path}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {!sequenceOperation && (
              <button
                type="button"
                onClick={() => setConfirm({ type: 'abort' })}
                disabled={isBusy}
                className="btn-secondary mt-2 w-full justify-center border-warning-amber/40 text-warning-amber"
              >
                {t.abortMerge}
              </button>
            )}
          </section>
        )}

        {caseCollisions.length > 0 && (
          <section className="border-b border-warning-amber/20 bg-warning-amber-soft p-3">
            <h2 className="mb-2 flex items-center gap-1.5 text-label uppercase tracking-wide text-warning-amber">
              <CaseSensitive size={14} aria-hidden /> {t.caseTitle}
            </h2>
            <p className="mb-2.5 text-caption text-secondary-text">{t.caseHint}</p>
            <ul className="flex flex-col gap-2.5">
              {caseCollisions.map((collision) => {
                const first = collision.versions[0].path
                const folder = first.includes('/') ? first.slice(0, first.lastIndexOf('/') + 1) : ''
                return (
                  <li key={first}>
                    {folder && (
                      <p className="truncate font-mono text-caption text-tertiary-text" title={folder}>
                        {folder}
                      </p>
                    )}
                    <p className="mb-2 flex flex-wrap items-center gap-1.5">
                      {collision.versions.map((v) => (
                        <span
                          key={v.path}
                          className="max-w-full truncate rounded border border-warning-amber/30 bg-obsidian-panel/60 px-1.5 py-0.5 font-mono text-caption text-primary-text"
                          title={v.path}
                        >
                          {v.path.slice(folder.length)}
                        </span>
                      ))}
                    </p>
                    <button
                      type="button"
                      onClick={() => setCaseDialog(collision)}
                      disabled={isBusy}
                      className="btn-secondary w-full justify-center border-warning-amber/40 text-warning-amber"
                    >
                      {t.caseFix}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {!inWorkbench && totalCount > 0 && <ChangeMeter entries={meterEntries} stagedCount={staged.length} lines={meterLines} />}

        {!inWorkbench && (
        <div className="px-2.5 pt-2 pb-1">
          <div className="flex items-center gap-1.5">
            <label className="field flex h-[28px] min-w-0 flex-1 items-center gap-1.5 py-0">
              <Search size={13} className="shrink-0 text-tertiary-text" aria-hidden />
              <input
                type="text"
                placeholder={t.filterFiles}
                aria-label={t.filterFiles}
                value={filter}
                onChange={(e) => { setFilter(e.target.value); setStagedOpen(true); setUnstagedOpen(true) }}
                className="min-w-0 flex-1 bg-transparent text-caption text-primary-text outline-none placeholder:text-tertiary-text"
              />
            </label>
            {refreshListButton('btn-ghost size-7 shrink-0 px-0')}
            <SectionHint align="right">
              <p className="mb-2 font-medium text-primary-text">{t.shortcuts}</p>
              <dl className="space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <dt className="kbd">↑ ↓</dt>
                  <dd className="text-right">{t.shortcutNavigate}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="kbd">{t.keySpace}</dt>
                  <dd className="text-right">{t.shortcutToggle}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="kbd">{MOD_KEY} + Enter</dt>
                  <dd className="text-right">{t.shortcutCommit}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="kbd">{MOD_KEY} + Shift + S</dt>
                  <dd className="text-right">{t.shortcutStageAll}</dd>
                </div>
              </dl>
            </SectionHint>
          </div>
        </div>
        )}

        {totalCount === 0 ? (
          <div className="min-h-0 flex-1" />
        ) : (
          <div
            className="relative flex min-h-0 flex-1 flex-col"
            onPointerEnter={pokeListThumb}
            onPointerLeave={scheduleListThumbHide}
          >
          <div
            ref={listRef}
            tabIndex={0}
            role="grid"
            aria-label={t.changedFiles}
            aria-activedescendant={
              flatEntries[focusIndex]
                ? rowId(flatEntries[focusIndex].kind, flatEntries[focusIndex].entry.path)
                : undefined
            }
            onKeyDown={handleListKeyDown}
            onScroll={pokeListThumb}
            className="changes-list-scroll flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-command-blue"
          >
            {inWorkbench && !filteredStaged.length && !filteredUnstaged.length && filter && (
              <p className="px-3 py-2 text-caption text-tertiary-text">{t.changedFiles} · 0</p>
            )}
            <div ref={listContentRef} className="relative w-full shrink-0" style={shouldVirtualize ? { height: fileVirtualizer.getTotalSize() } : undefined}>
              {(shouldVirtualize ? fileVirtualizer.getVirtualItems() : virtualRows.map((_, index) => ({ index, start: 0 }))).map(({ index, start }) => {
                const row = virtualRows[index]
                return (
                  <div key={row.key} data-index={index} ref={shouldVirtualize ? fileVirtualizer.measureElement : undefined}
                    style={shouldVirtualize ? { position: 'absolute', top: 0, width: '100%', transform: 'translateY(' + start + 'px)' } : undefined}>
                    {renderChangeRow(row)}
                  </div>
                )
              })}
            </div>
          </div>
          {listThumb.height > 0 && (
            <div
              aria-hidden
              onPointerDown={handleListThumbPointerDown}
              className={`absolute right-[2px] top-0 w-[5px] touch-none rounded-full bg-tertiary-text/45 transition-opacity duration-150 hover:bg-tertiary-text/80 ${listThumb.visible ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
              style={{ height: listThumb.height, transform: `translateY(${listThumb.top}px)` }}
            />
          )}
          </div>
        )}

        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label={t.resizeCommitPanel}
          aria-valuemin={panelMin}
          aria-valuemax={panelMax}
          aria-valuenow={displayHeight}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- an ARIA window splitter (separator with a value): focusable on purpose
          tabIndex={0}
          title={t.resizeCommitPanel}
          onDoubleClick={() => setCommitPanelHeight(inWorkbench ? WB_DEFAULT_COMMIT_HEIGHT : DEFAULT_COMMIT_PANEL_HEIGHT)}
          onPointerDown={handleCommitPanelResizeStart}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              resizePanel(displayHeight + 16)
            } else if (e.key === 'ArrowDown') {
              e.preventDefault()
              resizePanel(displayHeight - 16)
            }
          }}
          className={`${workbench ? 'wb-row-grip ' : ''}touch-none h-1.5 shrink-0 cursor-row-resize border-t border-default-border bg-transparent transition-colors hover:bg-command-blue/40 active:bg-command-blue/60 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-command-blue`}
        />

        <div
          ref={commitPanelRef}
          className={`flex shrink-0 flex-col border-t border-default-border bg-obsidian-panel ${inWorkbench ? 'wb-commit-panel overflow-hidden' : 'overflow-y-auto gap-2 p-3'}`}
          style={
            workbench
              ? { height: displayHeight }
              : { minHeight: commitPanelHeight }
          }
        >
          {inWorkbench ? (
            <div className="wb-commit-info flex shrink-0 items-center justify-between gap-2 text-caption text-secondary-text">
              <span className="truncate">{commitDisabledReason ?? t.stagedShort(staged.length)}</span>
              {meterLines && <span className="shrink-0 tabular-nums" title={t.linesAria(meterLines.additions, meterLines.deletions)}>
                <span className="text-diff-add-ink">+{meterLines.additions}</span> <span className="text-danger-red">−{meterLines.deletions}</span>
              </span>}
            </div>
          ) : (
          <div className="flex shrink-0 items-center justify-between gap-2">
            <h2 className="text-caption font-semibold text-secondary-text">{t.commitHeading}</h2>
            <span className="branch-chip" title={currentBranch}>
              <GitBranch size={12} aria-hidden />
              <span className="truncate">{currentBranch}</span>
            </span>
          </div>
          )}
          {currentRepoPath && <CommitIdentityNotice repoPath={currentRepoPath} />}
          {lockedStaged.length > 0 && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-md border border-warning-amber/35 bg-warning-amber-soft px-2.5 py-1.5 text-caption" role="status">
              <span className="flex min-w-0 items-center gap-1.5 text-primary-text">
                <Lock size={12} className="shrink-0 text-warning-amber" aria-hidden />
                <span className="truncate">{t.lockedStagedBanner(lockedStaged.length)}</span>
              </span>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void unstagePaths(lockedStaged.map((e) => e.path))}
                className="btn-secondary h-6 shrink-0 px-2 text-[11px]"
              >
                {t.unstageLocked}
              </button>
            </div>
          )}
          {aiError && (
            <div className="flex items-start gap-2 rounded-md border border-danger-red/30 bg-danger-red-soft px-2.5 py-2 text-caption text-danger-red" role="alert">
              <span className="flex-1">{aiError}</span>
              <button type="button" className="underline" onClick={() => setAiError(null)} aria-label={t.dismissAiError}>
                {t.close}
              </button>
            </div>
          )}

          {/* Summary, description and the AI action share one bordered composer. */}
          <div
            className={`field commit-composer relative flex shrink-0 grow basis-auto flex-col p-0 ${
              generating ? 'is-generating' : ''
            }`}
          >
            <label htmlFor={summaryId} className="sr-only">
              {t.commitSummary}
            </label>
            <div className="relative shrink-0">
            <textarea
              id={summaryId}
              placeholder={
                generating
                  ? t.generatingWithAgent
                  : canConcludeMerge
                    ? t.summaryOptionalMerge
                    : t.summaryPlaceholder
              }
              aria-label={t.commitSummary}
              aria-required={!canConcludeMerge}
              value={summary}
              onChange={(e) => setSummary(e.target.value.replace(/\r?\n/g, ' '))}
              onKeyDown={(e) => {
                // The commit summary is conventionally a single logical line —
                // Enter shouldn't insert a line break into it.
                if (e.key === 'Enter') e.preventDefault()
              }}
              rows={1}
              className="commit-summary max-h-24 w-full shrink-0 resize-none border-0 border-b border-default-border bg-transparent py-2.5 pr-14 pl-3 text-body font-medium leading-[1.45] text-primary-text outline-none [field-sizing:content] placeholder:text-tertiary-text disabled:opacity-60"
            />
            {!canConcludeMerge && summary.length === 0 && (
              <span aria-hidden="true" className="pointer-events-none absolute top-1.5 right-2.5 text-caption leading-none text-danger-red">
                *
              </span>
            )}
            {summary.length > 0 && (
              <span
                className={`pointer-events-none absolute top-3 right-3 text-caption tabular-nums ${summary.length > SUMMARY_SOFT_LIMIT ? 'text-attention-orange' : 'text-tertiary-text'}`}
                aria-label={t.summaryCounterAria(summary.length, SUMMARY_SOFT_LIMIT)}
                title={summary.length > SUMMARY_SOFT_LIMIT ? t.summaryTooLong : undefined}
              >
                {summary.length}/{SUMMARY_SOFT_LIMIT}
              </span>
            )}
            </div>

            <div className="relative flex min-h-0 flex-1 flex-col">
              <textarea
                placeholder={t.descriptionPlaceholder}
                aria-label={t.commitDescription}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="commit-description max-h-32 min-h-10 w-full flex-1 resize-none overflow-y-auto border-0 bg-transparent px-3 pt-3 pb-11 text-body leading-[1.55] text-primary-text outline-none [field-sizing:content] placeholder:text-tertiary-text disabled:opacity-60"
              />
              <div className="wb-commit-footer pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-2 px-2.5 pb-[7px]">
                <button
                  type="button"
                  onClick={() => void handleGenerateWithAi()}
                  disabled={generating || staged.length === 0 || !commitAiAvailable}
                  title={commitAiAvailable ? ui.generateCommitTitle : aiNotConfigured}
                  aria-label={
                    !commitAiAvailable ? aiNotConfigured : generating ? ui.generatingCommit : ui.generateCommit
                  }
                  aria-busy={generating}
                  className={`btn-agent btn-agent-icon pointer-events-auto shrink-0${generating ? ' is-generating' : ''}`}
                >
                  <WandSparkles size={14} className="shrink-0" aria-hidden />
                </button>
                <div className="wb-commit-actions pointer-events-auto flex min-w-0 items-center gap-px">
                  {inWorkbench ? (
                    [false, true].map((push) => (
                      <button key={String(push)} type="button"
                        className={push ? 'btn-secondary min-w-0' : 'btn-primary min-w-0'}
                        title={push ? t.commitAndPushTo(currentBranch) : t.commitTo(currentBranch)}
                        disabled={commitButtonDisabled || (push && !status?.branch)}
                        onClick={() => void handleCommit({ push })}>
                        <span className="truncate">{(committing || justCommitted) && push === pushRequested ? commitLabel
                          : canConcludeMerge ? (push ? t.concludeMergeAndPush : t.concludeMerge)
                          : push ? t.protectedPhasePush : t.commitHeading}</span>
                      </button>
                    ))
                  ) : (
                  <button
                    type="button"
                    onClick={() => void handleCommit()}
                    disabled={commitButtonDisabled}
                    aria-describedby={commitDisabledReason ? `${summaryId}-commit-hint` : undefined}
                    aria-busy={committing || undefined}
                    className={`btn-primary min-w-0 overflow-hidden ${log.length > 0 ? 'rounded-r-none active:scale-100' : ''} ${
                      committing ? 'btn-commit-working' : justCommitted ? 'btn-commit-done' : ''
                    }`}
                  >
                    {committing ? (
                      <>
                        <Loader2 size={14} className="shrink-0 animate-spin" aria-hidden />
                        <span className="truncate">{commitLabel}</span>
                      </>
                    ) : justCommitted ? (
                      <>
                        <span className="commit-done-check" aria-hidden>
                          <Check size={12} strokeWidth={3} />
                        </span>
                        <span className="truncate">{commitLabel}</span>
                      </>
                    ) : (
                      <>
                        <GitCommitHorizontal size={14} className="shrink-0" aria-hidden />
                        <span className="truncate">{commitLabel}</span>
                      </>
                    )}
                  </button>
                  )}
                  {log.length > 0 && (
                    <LastCommitMenu
                      disabled={isBusy || committing}
                      muted={commitButtonDisabled}
                      onUndo={() => setConfirm({ type: 'undo' })}
                      onAmend={() => setConfirm({ type: 'amend' })}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>

          {commitDisabledReason && (
            <p id={`${summaryId}-commit-hint`} className={inWorkbench ? 'sr-only' : 'shrink-0 text-caption text-tertiary-text'}>
              {commitDisabledReason}
            </p>
          )}
        </div>
        </div>
        )}
      </div>
      )}

      {!narrow && !hideLeftPane && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={t.resizeChangesPanel}
          aria-valuemin={MIN_SIDEBAR_WIDTH}
          aria-valuemax={MAX_SIDEBAR_WIDTH}
          aria-valuenow={effectiveSidebarWidth}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- an ARIA window splitter (separator with a value): focusable on purpose
          tabIndex={0}
          title={t.resizeChangesPanel}
          onPointerDown={handleResizeStart}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault()
              updateSidebarWidth(effectiveSidebarWidth - 16)
            } else if (e.key === 'ArrowRight') {
              e.preventDefault()
              updateSidebarWidth(effectiveSidebarWidth + 16)
            }
          }}
          className={`${workbench ? 'wb-column-grip ' : ''}touch-none w-1 shrink-0 cursor-col-resize border-r border-default-border bg-transparent transition-colors hover:bg-command-blue/40 active:bg-command-blue/60 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-command-blue`}
        />
      )}

      <div className={`${workbench ? 'wb-preview-pane ' : ''}min-w-0 flex-1 overflow-hidden ${narrow && !showFileDetail ? 'hidden' : 'flex flex-col'}`}>
        {workbench?.rightTopBar}
        {workbench?.overrideDiff ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{workbench.overrideDiff}</div>
        ) : (
        <>
        {narrow && selectedFile && (
          <button
            type="button"
            onClick={() => clearSelectedFile()}
            className="flex h-10 shrink-0 items-center gap-2 border-b border-default-border px-3 text-body text-secondary-text hover:bg-hover-overlay hover:text-primary-text"
            aria-label={t.backToFileList}
          >
            <ArrowLeft size={16} aria-hidden /> {t.files}
          </button>
        )}
        <div className="min-h-0 flex-1 overflow-auto">
          {selectedFile?.conflicted && conflictContent !== null ? (
            <ConflictResolver path={selectedFile.path} content={conflictContent} />
          ) : !status && isBusy ? (
            <PreviewLoading label={topBar.loadingFile} />
          ) : diffLoading && selectedFile ? (
            <DiffLoading label={topBar.loadingFile} title={selectedFile.path} />
          ) : totalCount > 0 && !selectedFile ? (
            <EmptyState icon={FileDiff} tone="command" title={t.reviewTitle} hint={t.reviewHint} className="h-full justify-center p-6">
              {flatEntries.length > 0 && (
                <button type="button" onClick={() => selectFlat(0)} className="btn-secondary mt-3">
                  <FileDiff size={14} aria-hidden />
                  {t.reviewFirst}
                </button>
              )}
            </EmptyState>
          ) : selectedIsUntracked && currentRepoPath && selectedFile ? (
            <FilePreviewer repoPath={currentRepoPath} filePath={selectedFile.path} />
          ) : (
            <DiffViewer
              diffText={diffText}
              filePath={selectedFile?.path}
              repoPath={currentRepoPath}
              {...contents}
              snapshot={selectedFile ? snapshot : null}
              headerPrefix={selectedFile && diffText ? (
                <>
                  {selectedEntry && <StatusBadge code={statusCode(selectedEntry, Boolean(selectedFile.staged))} />}
                  <span className="flex min-w-0 flex-1 items-baseline gap-1.5" title={selectedFile.path}>
                    <span className="max-w-full shrink-0 truncate font-mono text-[12px] font-semibold text-primary-text">{splitPath(selectedFile.path).name}</span>
                    <span className="hidden min-w-0 truncate text-meta text-tertiary-text lg:inline">{splitPath(selectedFile.path).dir}</span>
                  </span>
                  {selectedStat && <LineStat stat={selectedStat} />}
                </>
              ) : undefined}
              headerActions={selectedFile && diffText ? (
                <button
                  type="button"
                  onClick={() => void explainDiff(selectedFile.path, diffText)}
                  disabled={!aiConfigured || aiBusy}
                  title={aiConfigured ? ui.explainDiff : aiNotConfigured}
                  aria-label={aiConfigured ? ui.explainDiffAria(selectedFile.path) : aiNotConfigured}
                  className="btn-secondary !h-6 shrink-0 gap-1 !px-2 text-meta disabled:opacity-40"
                >
                  <Sparkles size={12} aria-hidden />
                  {ui.explainDiff}
                </button>
              ) : undefined}
              hunkMode={hunkMode}
              hunkActionsDisabled={isHunkBusy}
              onStageHunk={(index) => applySelectedHunk(index, 'stage')}
              onUnstageHunk={(index) => applySelectedHunk(index, 'unstage')}
              onDiscardHunk={(index) => applySelectedHunk(index, 'discard')}
            />
          )}
        </div>
        </>
        )}
      </div>

      <ProtectedBranchDialog
        block={protectedBlock}
        existingBranches={branches.map((b) => b.name)}
        onCancel={() => setProtectedBlock(null)}
        onCreateBranch={(name) => {
          setProtectedBlock(null)
          // checkout -b keeps the working tree and the index: the staged files
          // and the message typed so far are all still there on the new branch.
          void createBranch(name, true)
        }}
      />
      <SensitiveFilesDialog
        findings={sensitiveFindings}
        mode={sensitiveCheckMode}
        onCancel={() => setSensitiveFindings(null)}
        onUnstage={(split) => {
          setSensitiveFindings(null)
          void unstageSensitive(split)
        }}
        onIgnore={(split) => {
          setSensitiveFindings(null)
          void ignoreSensitive(split)
        }}
        onCommitAnyway={() => {
          setSensitiveFindings(null)
          void handleCommit({ skipSensitiveCheck: true, push: pushRequested })
        }}
        onOpenSettings={() => {
          setSensitiveFindings(null)
          openSettings('security')
        }}
      />
      <ConfirmDialog
        open={confirm?.type === 'abort'}
        title={sequenceOperation ? t.abortOperationTitle(sequenceOperation) : t.abortMergeTitle}
        message={t.abortMergeMessage}
        confirmLabel={sequenceOperation ? t.abortOperation : t.abortMerge}
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={() => void runConfirmed()}
      />
      <ConfirmDialog
        open={confirm?.type === 'discard'}
        title={
          confirm?.type === 'discard' && confirm.paths.length > 1
            ? t.discardManyTitle(confirm.paths.length)
            : t.discardTitle
        }
        message={confirm?.type === 'discard' ? discardMessage(confirm.paths) : ''}
        confirmLabel={t.discard}
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={() => void runConfirmed()}
      />

      <ConfirmDialog
        open={confirm?.type === 'undo'}
        title={t.undoTitle}
        message={status?.upstream && status.ahead === 0 ? t.undoPublishedMessage : t.undoMessage}
        confirmLabel={t.undoConfirm}
        danger={Boolean(status?.upstream && status.ahead === 0)}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void runConfirmed()}
      />
      <ConfirmDialog
        open={confirm?.type === 'amend'}
        title={t.amendTitle}
        message={status?.upstream && status.ahead === 0 ? t.amendPublishedMessage : t.amendMessage}
        confirmLabel={t.amendConfirm}
        danger={Boolean(status?.upstream && status.ahead === 0)}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void runConfirmed()}
      />
      <CaseCollisionDialog
        collision={caseDialog}
        onCancel={() => setCaseDialog(null)}
        onConfirm={(keepPath, source) => {
          setCaseDialog(null)
          void resolveCaseCollision(keepPath, source).then((done) => {
            if (done) setLiveMessage(t.caseResolved(keepPath))
          })
        }}
      />
      <FileContextMenu
        open={contextMenu !== null}
        x={contextMenu?.x ?? 0}
        y={contextMenu?.y ?? 0}
        target={contextMenu?.target ?? null}
        discardPaths={contextMenu?.discardPaths}
        discardLabel={contextMenu?.discardPaths ? t.discardSelected(contextMenu.discardPaths.length) : undefined}
        stashLabel={contextMenu?.discardPaths ? t.stashSelected(contextMenu.discardPaths.length) : t.stashFile}
        isLocked={contextMenu?.target ? lockedSet.has(contextMenu.target.path) : false}
        lockLabel={
          contextMenu?.target && lockedSet.has(contextMenu.target.path)
            ? t.unlockFile
            : contextMenu?.discardPaths
              ? t.lockSelected(contextMenu.discardPaths.length)
              : t.lockFile
        }
        fullPath={contextMenu?.fullPath ?? null}
        fileExists={contextMenu?.fileExists ?? false}
        onClose={() => setContextMenu(null)}
        onToggleLock={(paths, lock) => void handleToggleLock(paths, lock)}
        onStash={(paths) => void handleQuickStash(paths)}
        onDiscard={(paths) => requestDiscard(paths)}
        onIgnore={(patterns, paths, stopTracking) => void ignorePatterns(patterns, paths, stopTracking)}
        onCopy={(text) => void handleCopyPath(text)}
        onShowInExplorer={(path) => void handleShowInExplorer(path)}
        onOpenDefault={(path) => void handleOpenDefault(path)}
        onOpenSource={inWorkbench ? (path) => useWorkbenchLayoutStore.getState().setSelectedProjectFile(path) : undefined}
        onShowTimeline={(path) => useRepoStore.getState().openFileInsight(path)}
      />
    </div>
  )
}

export default ChangesView
