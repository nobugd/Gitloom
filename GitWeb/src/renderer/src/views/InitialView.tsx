import WorkspaceManagerDialog, { DeleteWorkspaceDialog } from '../components/WorkspaceManagerDialog'
import { orderedGroupRepos } from '../lib/workspaces'
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import DarkSurfaceButton from '../components/DarkSurfaceButton'
import ThemeToggleButton from '../components/ThemeToggleButton'
import CreateRepositoryDialog from '../components/CreateRepositoryDialog'
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowDownToLine,
  ArrowRight,
  ArrowUp,
  Check,
  CloudDownload,
  Folder,
  FolderInput,
  GitBranch,
  GitCommitHorizontal,
  Pencil,
  CloudOff,
  Server,
  DownloadCloud,
  FolderOpen,
  FolderPlus,
  Inbox,
  Info,
  Loader2,
  RefreshCw,
  Search,
  Settings2,
  Trash2,
  X,
  type LucideIcon
} from 'lucide-react'
import Github from '../components/icons/Github'
import { createWorkspace, useRepoStore } from '../store/repoStore'
import { useGithubAuthStore } from '../store/githubAuthStore'
import { pendingMessageCount, useInboxStore } from '../store/inboxStore'
import GithubLoginModal from '../components/GithubLoginModal'
import RepoPickerModal from '../components/RepoPickerModal'
import CloneModal from '../components/CloneModal'
import ConfirmDialog from '../components/ConfirmDialog'
import RepoGroupSection, { REPO_DRAG_TYPE } from '../components/RepoGroupSection'
import SegmentThumb from '../components/SegmentThumb'
import { groupByOwner, isGitHubOwner, loadCollapsedOwners, loadRepoGrouping, remoteOwner, saveCollapsedOwners, saveRepoGrouping, type RepoGrouping } from '../lib/repoOwners'
import { runWithConcurrency } from '../lib/recentRepoScan'
import { useClickOutside } from '../lib/useClickOutside'
import { useDragAutoScroll } from '../lib/useDragAutoScroll'
import type {
  RecentRepository,
  RepoGroup,
  RepoUpdateResult,
  RepoUpdateStatus
} from '../../../shared/git'
import type { Messages } from '../../../shared/i18n'
import { useLocale, useT } from '../lib/i18n'
import { relativeTime } from '../lib/relativeTime'
import RepoLane, { LaneMark } from '../components/RepoLane'
import BenchPulse, { WINDOW_DAYS } from '../components/BenchPulse'
import ProgressBar from '../components/ProgressBar'

type InitialMessages = Messages['initial']

/** Local re-check of the recent repos (no network) while the start screen is visible. */
const RECENT_LOCAL_INTERVAL_MS = 6000
/** How often that re-check also fetches, so "behind" counts follow the remote. */
const RECENT_FETCH_INTERVAL_MS = 5 * 60 * 1000
/**
 * The local re-check while the window is open but not in focus: nobody is
 * looking closely, and focusing it re-checks at once. Every 4 s for hours was
 * ~2 s of `git status` work out of every 4 with 30 repositories.
 */
const RECENT_BACKGROUND_INTERVAL_MS = 60 * 1000

function FetchCheckBadge({ check }: { check?: RepoUpdateStatus }): JSX.Element | null {
  if (!check) return null
  if (check.refreshing) return <Loader2 size={14} className="shrink-0 animate-spin text-tertiary-text" />
  switch (check.state) {
    case 'checking':
      return <Loader2 size={14} className="shrink-0 animate-spin text-tertiary-text" />
    case 'upToDate':
      return <Check size={14} className="shrink-0 text-success-green" />
    case 'behind':
      return <CloudDownload size={14} className="shrink-0 text-attention-orange" />
    case 'diverged':
      return <AlertTriangle size={14} className="shrink-0 text-attention-orange" />
    case 'noRemote':
    case 'noDefaultBranch':
      return <CloudOff size={14} className="shrink-0 text-tertiary-text" />
    case 'failed':
      return <AlertTriangle size={14} className="shrink-0 text-danger-red" />
    default:
      return null
  }
}

/** The header summary's dot colours, for one repo: the same legend, reused. */
function railTone(check?: RepoUpdateStatus): string {
  if (!check || check.state === 'checking') return 'bg-tertiary-text/50'
  if (check.state === 'failed') return 'bg-danger-red'
  if (check.state === 'diverged') return 'bg-warning-amber'
  if (check.state === 'behind') return 'bg-attention-orange'
  if (check.localChanges > 0) return 'bg-command-blue'
  if (check.state === 'upToDate') return 'bg-success-green'
  return 'bg-tertiary-text/50'
}

interface StatusChip {
  icon: LucideIcon
  value: string
  /** Full sentence, shown on hover and to screen readers. */
  title: string
}


/**
 * Per-repo status as icon + number only. Words here repeat on every card and
 * are what made the list bulky; the meaning lives in the tooltip, and the
 * badge at the end of the row already carries the overall state.
 */
function repoStatusChips(t: InitialMessages, check: RepoUpdateStatus): StatusChip[] {
  const chips: StatusChip[] = []
  const def = check.defaultBranch ?? ''
  // Plural forms are whole words — suffix concatenation produced "alteraçãoões".
  const commits = t.commits

  if (check.state === 'diverged') {
    chips.push({
      icon: GitBranch,
      value: `↑${check.localDefaultAhead} ↓${check.localDefaultBehind}`,
      title: t.chipDiverged(def, commits(check.localDefaultAhead), commits(check.localDefaultBehind))
    })
  } else if (check.state === 'behind') {
    chips.push({
      icon: ArrowDown,
      value: String(check.behindDefault),
      title: t.chipBehind(commits(check.behindDefault), def)
    })
    // On another branch the headline number is not what a pull would fix, so
    // the local default branch gets its own chip.
    if (check.branch !== def && check.hasLocalDefault && check.localDefaultBehind > 0) {
      chips.push({
        icon: GitBranch,
        value: String(check.localDefaultBehind),
        title: t.chipLocalDefaultBehind(def, commits(check.localDefaultBehind))
      })
    } else if (!check.hasLocalDefault) {
      // No local default branch means no checkbox and no batch update for this
      // card. Without this chip the row shows a warning it offers no way to act
      // on, and the reason is only visible by hovering the badge.
      chips.push({
        icon: GitBranch,
        value: t.chipNoLocalDefault(def),
        title: t.chipNoLocalDefaultTitle(def)
      })
    }
  }

  if (check.ahead > 0) {
    chips.push({
      icon: ArrowUp,
      value: String(check.ahead),
      title: t.chipAhead(commits(check.ahead))
    })
  }
  if (check.localChanges > 0) {
    chips.push({
      icon: Pencil,
      value: String(check.localChanges),
      title: t.chipLocalChanges(check.localChanges)
    })
  }

  return chips
}


function outcomeClass(outcome: RepoUpdateResult['outcome']): string {
  if (outcome === 'updated' || outcome === 'alreadyUpToDate') return 'text-success-green'
  if (outcome === 'failed') return 'text-danger-red'
  return 'text-attention-orange'
}

function summarizeBatch(t: InitialMessages, results: Record<string, RepoUpdateResult>): string | null {
  const all = Object.values(results)
  if (all.length === 0) return null

  const updated = all.filter((r) => r.outcome === 'updated').length
  const commits = all.reduce((sum, r) => sum + r.commitsPulled, 0)
  const skipped = all.filter((r) => r.outcome.startsWith('skipped')).length
  const failed = all.filter((r) => r.outcome === 'failed').length
  const alreadyOk = all.filter((r) => r.outcome === 'alreadyUpToDate').length

  const parts: string[] = []
  if (updated > 0) parts.push(t.batchUpdated(updated, commits))
  if (alreadyOk > 0) parts.push(t.batchAlreadyOk(alreadyOk))
  if (skipped > 0) parts.push(t.batchSkipped(skipped))
  if (failed > 0) parts.push(t.batchFailed(failed))
  return parts.join(' · ')
}

/** Keyboard/click path to the same thing dragging a card does. */
function MoveToGroupMenu({
  groups,
  currentGroupId,
  onSelect,
  onClose
}: {
  groups: RepoGroup[]
  currentGroupId: string | null
  onSelect: (groupId: string | null) => void
  onClose: () => void
}): JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const t = useT().initial
  useClickOutside(ref, onClose)

  const options: { id: string | null; name: string }[] = [
    { id: null, name: t.noFolder },
    ...groups.map((g) => ({ id: g.id as string | null, name: g.name }))
  ]

  return (
    <div
      ref={ref}
      className="absolute right-2 top-10 z-20 min-w-44 rounded-md border border-default-border bg-obsidian-panel p-1 shadow-floating"
      role="menu"
      tabIndex={-1}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      {options.map((option) => (
        <button
          key={option.id ?? 'none'}
          type="button"
          role="menuitem"
          disabled={option.id === currentGroupId}
          onClick={() => onSelect(option.id)}
          className="flex w-full items-center gap-2 rounded-sm px-2.5 py-[7px] text-left text-body text-primary-text transition-colors duration-75 hover:bg-hover-overlay disabled:text-tertiary-text disabled:hover:bg-transparent"
        >
          <Folder size={13} className="shrink-0 text-tertiary-text" aria-hidden />
          <span className="truncate">{option.name}</span>
          {option.id === currentGroupId && <Check size={12} className="ml-auto shrink-0 text-tertiary-text" />}
        </button>
      ))}
      {groups.length === 0 && (
        <p className="px-2.5 py-1.5 text-caption text-tertiary-text">{t.createFolderFirst}</p>
      )}
    </div>
  )
}

/** `git remote get-url` is a short local process: a few at a time, not one per repository at once. */
const OWNER_READ_CONCURRENCY = 4
/** Owners read within this long after the first answer go on screen together, so the groups don't reshuffle one by one. */
const OWNER_FLUSH_MS = 250

function InitialView(): JSX.Element {
  const pendingMessages = useInboxStore(pendingMessageCount)
  const messagesLabel = useT().inbox.title
  const recentRepos = useRepoStore((s) => s.recentRepos)
  const recentRepoChecks = useRepoStore((s) => s.recentRepoChecks)
  const selectedRepoPaths = useRepoStore((s) => s.selectedRepoPaths)
  const batchUpdateResults = useRepoStore((s) => s.batchUpdateResults)
  const isBatchUpdating = useRepoStore((s) => s.isBatchUpdating)
  const toggleRepoSelection = useRepoStore((s) => s.toggleRepoSelection)
  const selectAllUpdatableRepos = useRepoStore((s) => s.selectAllUpdatableRepos)
  const clearRepoSelection = useRepoStore((s) => s.clearRepoSelection)
  const clearBatchResults = useRepoStore((s) => s.clearBatchResults)
  const repoGroups = useRepoStore((s) => s.repoGroups)
  const openWorkspace = useRepoStore((s) => s.openWorkspace)
  const renameRepoGroup = useRepoStore((s) => s.renameRepoGroup)
  const [manager, setManager] = useState<string | null>(null)
  const moveRepoToGroup = useRepoStore((s) => s.moveRepoToGroup)
  const toggleRepoGroupCollapsed = useRepoStore((s) => s.toggleRepoGroupCollapsed)
  const updateSelectedRepos = useRepoStore((s) => s.updateSelectedRepos)
  const isBusy = useRepoStore((s) => s.isBusy)
  const error = useRepoStore((s) => s.error)
  const loadRecentRepos = useRepoStore((s) => s.loadRecentRepos)
  const openRepository = useRepoStore((s) => s.openRepository)
  const createRepository = useRepoStore((s) => s.createRepository)
  const addRecentRepositories = useRepoStore((s) => s.addRecentRepositories)
  const removeRecentRepo = useRepoStore((s) => s.removeRecentRepo)
  const fetchRecentRepo = useRepoStore((s) => s.fetchRecentRepo)
  const pullRecentRepo = useRepoStore((s) => s.pullRecentRepo)
  const clearError = useRepoStore((s) => s.clearError)
  const setError = useRepoStore((s) => s.setError)
  const setView = useRepoStore((s) => s.setView)
  const messages = useT()
  const t = messages.initial
  const locale = useLocale()

  // Single source of truth for "is the user signed in to GitHub" — shared
  // with CloneModal's GitHub tab, so cloning reflects an existing login
  // instead of re-asking to "Continuar com GitHub".
  const user = useGithubAuthStore((s) => s.user)
  const loadCurrentUser = useGithubAuthStore((s) => s.loadCurrentUser)

  const [showClone, setShowClone] = useState(false)
  const [accountChecked, setAccountChecked] = useState(false)
  const [loginModalOpen, setLoginModalOpen] = useState(false)
  const [isScanningFolder, setIsScanningFolder] = useState(false)
  const [foundRepoPaths, setFoundRepoPaths] = useState<string[] | null>(null)
  const [pullTarget, setPullTarget] = useState<{ path: string; name: string } | null>(null)
  /** Group just created by "Nova pasta", so its header opens in edit mode. */
  const [newGroupId, setNewGroupId] = useState<string | null>(null)
  const [groupToDelete, setGroupToDelete] = useState<RepoGroup | null>(null)
  const [moveTarget, setMoveTarget] = useState<string | null>(null)
  const [draggingPath, setDraggingPath] = useState<string | null>(null)
  const [ungroupedCollapsed, setUngroupedCollapsed] = useState(false)
  const [grouping, setGrouping] = useState<RepoGrouping>(loadRepoGrouping)
  // Owner of each repository's origin, read once per path while this screen is open, for the automatic grouping.
  const [owners, setOwners] = useState<Record<string, string | null>>({})
  const [collapsedOwners, setCollapsedOwners] = useState<Set<string>>(loadCollapsedOwners)

  // The page itself is the scroll container; without this a card at the bottom
  // cannot be dragged to a folder scrolled off the top.
  const scrollRef = useRef<HTMLElement>(null)
  useDragAutoScroll(scrollRef, draggingPath !== null)

  useEffect(() => {
    loadRecentRepos()
  }, [loadRecentRepos])

  // Each path is asked once while its folder is there (and again once a missing one is back). Answers go on
  // screen in batches: together for a local list, a few at a time when one is slow (a network drive). Switching
  // modes or adding a repository does not throw away what was read.
  const ownersAsked = useRef(new Set<string>())
  // A folder git could not read is asked again when the window comes back (a drive mounted meanwhile).
  const ownersFailed = useRef(false)
  const [ownersRetry, setOwnersRetry] = useState(0)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => {
    if (grouping !== 'auto') return
    const askKey = (repo: (typeof recentRepos)[number]): string => (repo.missing ? `${repo.path}\0missing` : repo.path)
    const fresh = recentRepos.filter((r) => !ownersAsked.current.has(askKey(r)))
    if (fresh.length === 0) return
    for (const repo of fresh) ownersAsked.current.add(askKey(repo))
    let batch: Record<string, string | null> = {}
    let timer: number | undefined
    const flush = (): void => {
      window.clearTimeout(timer)
      timer = undefined
      const answers = batch
      batch = {}
      if (mounted.current && Object.keys(answers).length > 0) setOwners((known) => ({ ...known, ...answers }))
    }
    void runWithConcurrency(
      fresh,
      async (repo) => {
        // A folder that is gone has no remote to read; it is read once it is back.
        const owner = repo.missing
          ? null
          : await window.api.git.remoteUrl(repo.path, 'origin', true).then(remoteOwner, () => {
              // A folder git could not read (a drive not mounted yet) is not "no remote": asked again on the next focus.
              ownersAsked.current.delete(askKey(repo))
              ownersFailed.current = true
              return null
            })
        batch[repo.path] = owner
        timer ??= window.setTimeout(flush, OWNER_FLUSH_MS)
      },
      OWNER_READ_CONCURRENCY
    ).then(flush)
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- ownersRetry is the trigger: the window came back with a folder that could not be read
  }, [grouping, recentRepos, ownersRetry])
  const ownerGroups = useMemo(() => (grouping === 'auto' ? groupByOwner(recentRepos, owners) : []), [grouping, recentRepos, owners])
  const ownersPending = useMemo(() => (grouping === 'auto' ? recentRepos.filter((r) => owners[r.path] === undefined) : []), [grouping, recentRepos, owners])

  // Keep the bench honest while it sits open: files edited in another program,
  // a commit from the terminal, a pull in another tool. Local state (git status
  // and the counts against the remote refs already on disk) is re-read the
  // moment the window comes back and every few seconds while it is visible;
  // the network is touched only every few minutes.
  const checkedAt = useRepoStore((s) => s.recentRepoCheckedAt)
  // 用稳定的回调绑定实际挂载的行，筛选、折叠及切换分组时同步停止观察。
  const [visibility] = useState(() => {
    if (typeof IntersectionObserver === 'undefined') return null
    const paths = new Set<string>()
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const path = entry.target.getAttribute('data-repo-path')
        if (!path) continue
        if (entry.isIntersecting && entry.target.isConnected) paths.add(path)
        else paths.delete(path)
      }
    })
    return {
      paths,
      observe(row: HTMLLIElement | null) {
        if (!row) return
        observer.observe(row)
        return () => {
          observer.unobserve(row)
          paths.delete(row.dataset.repoPath!)
        }
      }
    }
  })
  const refreshRecentRepoChecks = useRepoStore((s) => s.refreshRecentRepoChecks)
  useEffect(() => {
    let lastFetch = Date.now()
    let lastCheck = Date.now()
    function tick(event?: Event): void {
      if (document.visibilityState !== 'visible') return
      const now = Date.now()
      const fetch = now - lastFetch >= RECENT_FETCH_INTERVAL_MS
      if (!event && !fetch && !document.hasFocus() && now - lastCheck < RECENT_BACKGROUND_INTERVAL_MS) return
      if (fetch) lastFetch = now
      lastCheck = now
      void refreshRecentRepoChecks({ fetch, visible: visibility?.paths })
      if (event && ownersFailed.current) {
        ownersFailed.current = false
        setOwnersRetry((n) => n + 1)
      }
    }
    const interval = window.setInterval(() => tick(), RECENT_LOCAL_INTERVAL_MS)
    window.addEventListener('focus', tick)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('focus', tick)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [refreshRecentRepoChecks, visibility])

  useEffect(() => {
    void loadCurrentUser('github.com').finally(() => setAccountChecked(true))
  }, [loadCurrentUser])

  // Tri-state (null while the initial check is in flight) avoids a flash of
  // the "Entrar com GitHub" tile for the common case where the user is
  // already signed in.
  const hasGithubAccount = accountChecked ? Boolean(user) : null

  // A check still waiting on its fetch may be stale — only offer what was just measured.
  const canUpdate = (path: string): boolean =>
    Boolean(recentRepoChecks[path]?.canFastForward && !recentRepoChecks[path]?.refreshing)
  const updatablePaths = recentRepos.map((r) => r.path).filter(canUpdate)
  const selectedCount = selectedRepoPaths.filter(canUpdate).length
  const allUpdatableSelected = updatablePaths.length > 0 && selectedCount === updatablePaths.length
  const batchSummary = summarizeBatch(t, batchUpdateResults)
  // Kept visible during and after a run: `canFastForward` flips to false as
  // repos get updated, and the column vanishing mid-run would shift the layout.
  const showSelection = updatablePaths.length > 0 || isBatchUpdating || batchSummary !== null

  const ungrouped = recentRepos.filter((repo) => !repo.groupId)

  async function handleCreateGroup(): Promise<void> {
    setNewGroupId(await createWorkspace())
  }

  async function handleOpen(): Promise<void> {
    const path = await window.api.dialogs.openDirectory()
    if (!path) return

    if (await window.api.git.repositoryRoot(path)) {
      await openRepository(path)
      return
    }

    setIsScanningFolder(true)
    try {
      const found = await window.api.git.scanForRepositories(path)
      if (found.length === 0) {
        setError(t.noRepoFound(path))
      } else if (found.length === 1) {
        await openRepository(found[0])
      } else {
        setFoundRepoPaths(found)
      }
    } finally {
      setIsScanningFolder(false)
    }
  }

  async function handleConfirmRepoPicker(selectedPaths: string[]): Promise<void> {
    setFoundRepoPaths(null)
    await addRecentRepositories(selectedPaths)
  }

  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const matches = (repo: RecentRepository): boolean =>
    !needle ||
    repo.name.toLowerCase().includes(needle) ||
    repo.path.toLowerCase().includes(needle) ||
    (recentRepoChecks[repo.path]?.branch ?? '').toLowerCase().includes(needle)
  const filtered = needle ? recentRepos.filter(matches) : []

  // One line that says how the whole bench is doing, before any row is read.
  const summary = (() => {
    let behind = 0
    let diverged = 0
    let changes = 0
    let ok = 0
    let failed = 0
    let checking = false
    // A row that only has its local answer counts half: the remote one is still coming.
    let progress = 0
    let total = 0
    for (const repo of recentRepos) {
      if (repo.missing) continue
      total++
      const check = recentRepoChecks[repo.path]
      if (!check || check.state === 'checking' || check.refreshing) checking = true
      if (!check || check.state === 'checking') continue
      progress += check.refreshing ? 0.5 : 1
      if (check.state === 'behind') behind++
      else if (check.state === 'diverged') diverged++
      else if (check.state === 'failed') failed++
      if (check.localChanges > 0) changes++
      else if (check.state === 'upToDate') ok++
    }
    return { behind, diverged, changes, ok, failed, checking, progress, total }
  })()

  // When the check ends the bar stays a moment, full and green, then fades out.
  const [scanFinishing, setScanFinishing] = useState(false)
  const [wasChecking, setWasChecking] = useState(summary.checking)
  if (wasChecking !== summary.checking) {
    setWasChecking(summary.checking)
    setScanFinishing(!summary.checking)
  }
  useEffect(() => {
    if (!scanFinishing) return
    const timer = setTimeout(() => setScanFinishing(false), 1000)
    return () => clearTimeout(timer)
  }, [scanFinishing])

  function renderRepoCard(repo: RecentRepository, index: number): JSX.Element {
    const check = repo.missing ? undefined : recentRepoChecks[repo.path]
    const result = batchUpdateResults[repo.path]
    const selectable = Boolean(check?.canFastForward && !check.refreshing)
    const chips = check && check.state !== 'checking' ? repoStatusChips(t, check) : []
    const laneTitle = chips.length > 0 ? chips.map((c) => c.title).join('\n') : check?.message
    const lastCommit = check?.lastCommit ?? null

    return (
      // The row click is a pointer convenience only: keyboard users open the
      // repo through the button inside it, which stays the accessible target.
      // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
      <li
        key={repo.path}
        ref={visibility?.observe}
        data-repo-path={repo.path}
        title={checkedAt[repo.path] ? t.lastChecked(new Date(checkedAt[repo.path]).toLocaleTimeString(locale)) : undefined}
        // Only the user's own folders take a dragged repository.
        draggable={grouping === 'manual'}
        onDragStart={(e) => {
          e.dataTransfer.setData(REPO_DRAG_TYPE, repo.path)
          e.dataTransfer.effectAllowed = 'move'
          setDraggingPath(repo.path)
        }}
        onDragEnd={() => setDraggingPath(null)}
        // The whole row reads as one target (it highlights on hover), so a click
        // anywhere on it opens the repo — except on its own controls and menu.
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('button, input, a, [role="menu"]')) return
          if (!isBusy && !repo.missing) openRepository(repo.path)
        }}
        style={{ animationDelay: `${Math.min(index, 12) * 20}ms` }}
        className={`workbench-row workbench-row-enter group flex ${repo.missing ? 'cursor-grab' : 'cursor-pointer'} items-center gap-1 py-1 pl-2 pr-1.5 ${repo.missing ? 'opacity-60' : ''}`}
      >
        {showSelection && (
          <span className="flex w-5 shrink-0 items-center justify-start">
            {selectable && (
              <input
                type="checkbox"
                className="file-check"
                checked={selectedRepoPaths.includes(repo.path)}
                onChange={() => toggleRepoSelection(repo.path)}
                disabled={isBusy}
                aria-label={t.selectToUpdate(repo.name)}
              />
            )}
          </span>
        )}
        <button
          onClick={() => openRepository(repo.path)}
          disabled={isBusy || repo.missing}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-sm py-0.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-border active:scale-[0.995]"
        >
          <RepoLane check={check} missing={repo.missing} title={laneTitle} />
          <span className="flex min-w-0 flex-1 flex-col gap-px">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-body font-medium text-primary-text">{repo.name}</span>
              {check?.branch && (
                <span className="inline-flex min-w-0 shrink items-center gap-1 rounded-pill border border-default-border bg-coal-raised/80 px-1.5 py-px font-mono text-meta leading-3.5 text-secondary-text">
                  <GitBranch size={10} className="shrink-0" aria-hidden />
                  <span className="truncate">{check.branch}</span>
                </span>
              )}
              <span className="hidden min-w-0 truncate text-meta text-tertiary-text/80 xl:inline" title={repo.path}>
                {repo.path}
              </span>
            </span>
            <span className="truncate text-meta text-tertiary-text xl:hidden" title={repo.path}>
              {repo.path}
            </span>
            {repo.missing && (
              <span className="flex items-center gap-1 text-meta text-attention-orange">
                <AlertTriangle size={11} aria-hidden />
                {t.folderNotFound}
              </span>
            )}
            {result && (
              <span className={`text-meta ${outcomeClass(result.outcome)}`}>
                {t.outcome[result.outcome]}: {result.message}
              </span>
            )}
          </span>
        </button>

        {!repo.missing && (
          <span className="hidden w-[290px] shrink-0 items-center justify-end gap-2 overflow-hidden md:flex">
            {chips.length > 0 ? (
              <span className="flex shrink-0 items-center gap-1">
                {chips.map((chip) => (
                  <span
                    key={chip.title}
                    className="inline-flex items-center gap-1 rounded-pill bg-attention-orange-soft px-1.5 py-px text-meta font-semibold leading-4 tabular-nums text-attention-orange"
                    title={chip.title}
                    aria-label={chip.title}
                  >
                    <chip.icon size={12} aria-hidden />
                    {chip.value}
                  </span>
                ))}
              </span>
            ) : check?.state === 'failed' || !lastCommit ? (
              <span
                className={`truncate text-meta leading-4 ${check?.state === 'failed' ? 'text-danger-red' : 'text-tertiary-text'}`}
                title={check?.message}
              >
                {check?.message ?? ''}
              </span>
            ) : (
              <span className="flex min-w-0 items-center gap-1.5" title={lastCommit.subject}>
                <GitCommitHorizontal size={12} className="shrink-0 text-tertiary-text" aria-hidden />
                <span className="truncate text-caption leading-4 text-secondary-text">{lastCommit.subject}</span>
              </span>
            )}
            {lastCommit && (
              <time
                dateTime={lastCommit.date}
                title={new Date(lastCommit.date).toLocaleString(locale)}
                className="shrink-0 text-meta leading-4 tabular-nums text-tertiary-text"
              >
                {relativeTime(locale, lastCommit.date)}
              </time>
            )}
          </span>
        )}

        <span className="workbench-row-actions pointer-events-none absolute right-8 top-1/2 flex -translate-y-1/2 items-center justify-end rounded-r-md py-1 pl-8 opacity-0 transition-opacity duration-100 focus-within:pointer-events-auto focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100">
          {/* Keyboard-reachable equivalent of dragging the row; folders are only the manual mode's. */}
          {grouping === 'manual' && (
            <button
              type="button"
              onClick={() => setMoveTarget(moveTarget === repo.path ? null : repo.path)}
              className="btn-ghost shrink-0 px-1.5 text-caption"
              title={t.moveToFolder}
              aria-label={t.moveToFolderAria(repo.name)}
              aria-expanded={moveTarget === repo.path}
            >
              <FolderInput size={14} />
            </button>
          )}
          {!repo.missing && check && check.state !== 'checking' && !check.refreshing && check.state !== 'noRemote' && (
            <button
              type="button"
              onClick={() => void fetchRecentRepo(repo.path)}
              disabled={isBusy}
              className="btn-ghost shrink-0 px-1.5 text-caption"
              title={t.fetchRecheck}
              aria-label={t.fetchAria(repo.name)}
            >
              <CloudDownload size={14} />
            </button>
          )}
          {(check?.behind ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => setPullTarget({ path: repo.path, name: repo.name })}
              disabled={isBusy}
              className="btn-ghost shrink-0 px-1.5 text-caption"
              title={t.pull}
              aria-label={t.pullAria(repo.name)}
            >
              <ArrowDownToLine size={14} />
            </button>
          )}
          <button
            onClick={() => removeRecentRepo(repo.path)}
            disabled={isBusy}
            className="shrink-0 rounded-md p-1.5 text-tertiary-text hover:bg-danger-red-soft hover:text-danger-red"
            aria-label={t.removeAria(repo.name)}
            title={t.removeTitle}
          >
            <Trash2 size={15} />
          </button>
        </span>

        <span className="flex w-6 shrink-0 items-center justify-center" title={check?.message}>
          <FetchCheckBadge check={check} />
        </span>

        {grouping === 'manual' && moveTarget === repo.path && (
          <MoveToGroupMenu
            groups={repoGroups}
            currentGroupId={repo.groupId}
            onSelect={(groupId) => {
              setMoveTarget(null)
              void moveRepoToGroup(repo.path, groupId)
            }}
            onClose={() => setMoveTarget(null)}
          />
        )}
      </li>
    )
  }

  const [createOpen, setCreateOpen] = useState(false)
  function handleCreate(): void {
    setCreateOpen(true)
  }

  const recentlyOpened = recentRepos.filter((r) => !r.missing).slice(0, 5)
  const pulsePoints = recentRepos.flatMap((r) => {
    const last = r.missing ? null : recentRepoChecks[r.path]?.lastCommit
    return last ? [{ name: r.name, date: last.date }] : []
  })

  const summaryParts: { tone: string; text: string }[] = [
    summary.behind > 0 && { tone: 'bg-attention-orange', text: t.summaryBehind(summary.behind) },
    summary.diverged > 0 && { tone: 'bg-warning-amber', text: t.summaryDiverged(summary.diverged) },
    summary.changes > 0 && { tone: 'bg-command-blue', text: t.summaryChanges(summary.changes) },
    summary.failed > 0 && { tone: 'bg-danger-red', text: t.summaryFailed(summary.failed) },
    summary.ok > 0 && { tone: 'bg-success-green', text: t.summaryOk(summary.ok) }
  ].filter(Boolean) as { tone: string; text: string }[]

  const messagesLink = (
    <button
      type="button"
      onClick={() => setView('messages')}
      aria-label={pendingMessages > 0 ? `${messagesLabel} (${pendingMessages})` : messagesLabel}
      className="flex items-center gap-1.5 rounded-sm px-1.5 py-1 text-caption text-tertiary-text transition-colors duration-100 hover:bg-hover-overlay hover:text-primary-text"
    >
      <Inbox size={13} aria-hidden />
      {messagesLabel}
      {pendingMessages > 0 && <span className="count-badge is-attention">{pendingMessages}</span>}
    </button>
  )

  return (
    <main className="nl-shell flex h-screen w-full flex-col overflow-hidden lg:flex-row">
      {/* Northline-style frosted left navigation rail */}
      <aside className="nl-sidebar flex shrink-0 flex-col border-b border-default-border lg:h-full lg:w-[244px] lg:border-b-0 lg:border-r">
        <div className="flex flex-col gap-4 px-3.5 pb-3 pt-4 lg:flex-1 lg:overflow-y-auto">
          <div className="rise-in flex items-center gap-2.5 px-1">
            <LaneMark size={28} />
            <h1 className="min-w-0 truncate text-title font-semibold text-primary-text">
              Gitloom
            </h1>
          </div>

          <nav aria-label={t.repositories} className="rise-in grid gap-1.5 [animation-delay:50ms] sm:grid-cols-3 lg:grid-cols-1">
            <button
              type="button"
              onClick={handleOpen}
              disabled={isBusy || isScanningFolder}
              className="group/open flex h-auto flex-col items-start gap-0.5 rounded-md bg-action-surface px-3 py-2 text-left text-action-ink shadow-[var(--shadow-button)] transition-[filter,transform] duration-150 [transition-timing-function:var(--ease-out-expo)] hover:brightness-95 active:scale-[0.98] disabled:opacity-60 sm:col-span-3 lg:col-span-1"
            >
              <span className="flex w-full items-center gap-2 text-body font-semibold">
                {isScanningFolder ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <FolderOpen size={15} aria-hidden />}
                {t.openRepository}
                <ArrowRight
                  size={14}
                  className="ml-auto transition-transform duration-200 [transition-timing-function:var(--ease-out-expo)] group-hover/open:translate-x-0.5"
                  aria-hidden
                />
              </span>
              <span className="text-meta opacity-70">{t.openHint}</span>
            </button>
            <RailAction icon={DownloadCloud} label={t.clone} description={t.cloneHint} onClick={() => setShowClone(true)} disabled={isBusy} active={showClone} />
            <RailAction icon={FolderPlus} label={t.create} description={t.createHint} onClick={handleCreate} disabled={isBusy} />
            <CreateRepositoryDialog
              open={createOpen}
              onClose={() => setCreateOpen(false)}
              onCreate={(path, options) => {
                setCreateOpen(false)
                void createRepository(path, options)
              }}
            />
            {hasGithubAccount === false && (
              <RailAction icon={Github} label={t.signInGithub} description={t.signInGithubHint} onClick={() => setLoginModalOpen(true)} disabled={isBusy} />
            )}
          </nav>

          {recentlyOpened.length > 0 && (
            <section aria-labelledby="rail-recent" className="rise-in hidden flex-col gap-1 border-t border-default-border pt-3 [animation-delay:100ms] lg:flex">
              <h2 id="rail-recent" className="flex items-center justify-between px-1 pb-0.5">
                <span className="text-caption font-medium text-tertiary-text">{t.recentlyOpened}</span>
                <span className="text-meta tabular-nums text-tertiary-text/80">{recentlyOpened.length}</span>
              </h2>
              <ul className="flex flex-col gap-0.5">
                {recentlyOpened.map((repo) => {
                  const check = recentRepoChecks[repo.path]
                  const when = check?.lastCommit ? relativeTime(locale, check.lastCommit.date) : null
                  return (
                    <li key={repo.path}>
                      <button
                        type="button"
                        onClick={() => openRepository(repo.path)}
                        disabled={isBusy}
                        title={repo.path}
                        aria-label={t.openRecent(repo.name)}
                        className="list-row w-full gap-2 px-2 py-1 text-left disabled:cursor-default disabled:opacity-60"
                      >
                        <span className={`size-1.5 shrink-0 rounded-full ${railTone(check)}`} aria-hidden />
                        <span className="min-w-0 flex-1 truncate text-caption text-primary-text">{repo.name}</span>
                        {when && <span className="shrink-0 text-meta tabular-nums text-tertiary-text">{when}</span>}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>

        <footer className="hidden border-t border-default-border px-3 pb-3 pt-2.5 lg:block">
          <div className="flex flex-col">
            <div className="flex min-w-0 items-center gap-2">
              {user && (
                <span className="flex min-w-0 flex-1 items-center gap-2" title={`${t.githubAccount(user.login)} · ${t.githubConnected}`}>
                  <span className="relative shrink-0">
                    <img src={user.avatarUrl} alt="" className="size-7 rounded-full object-cover ring-1 ring-default-border" />
                    <span className="absolute -bottom-px -right-px size-2.5 rounded-full border-2 border-obsidian-panel bg-success-green" aria-hidden />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-caption font-semibold leading-4 text-primary-text">{user.name || user.login}</span>
                    <span className="flex min-w-0 items-center gap-1 text-meta leading-3.5 text-tertiary-text">
                      <Github size={10} className="shrink-0" />
                      <span className="truncate">{user.login}</span>
                      <span className="sr-only">· {t.githubConnected}</span>
                    </span>
                  </span>
                </span>
              )}
              <nav className="ml-auto flex shrink-0 items-center">
                <FooterIcon icon={Inbox} label={messagesLabel} badge={pendingMessages} onClick={() => setView('messages')} />
                <FooterThemes />
                <FooterIcon icon={Settings2} label={t.settings} onClick={() => setView('settings')} />
                <FooterIcon icon={Info} label={t.about} onClick={() => setView('about')} />
              </nav>
            </div>
            {user && (
              <BenchPulse points={pulsePoints} locale={locale} windowLabel={t.pulseWindow(WINDOW_DAYS)} title={t.pulseTitle(WINDOW_DAYS)} />
            )}
          </div>
        </footer>
      </aside>

      {/* Main high-density workbench canvas */}
      <section ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[1260px] flex-col gap-3.5 px-5 pb-8 pt-5 sm:px-7">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="flex items-baseline gap-2 text-headline font-semibold text-primary-text">
                {t.repositories}
              </h2>
              {recentRepos.length > 0 && summaryParts.length > 0 && (
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-caption text-tertiary-text" aria-live="polite">
                  {summaryParts.map((part) => (
                    <span key={part.text} className="flex items-center gap-1.5">
                      <span className={`size-1.5 rounded-full ${part.tone}`} aria-hidden />
                      {part.text}
                    </span>
                  ))}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {recentRepos.length > 0 && <>
                <button
                  type="button"
                  className="rounded-md p-2 text-secondary-text hover:bg-hover-overlay"
                  disabled={isBatchUpdating}
                  title={t.refreshAll}
                  aria-label={t.refreshAll}
                  onClick={() => void useRepoStore.getState().scanRecentRepos()}
                >
                  <RefreshCw size={14} aria-hidden />
                </button>
                <label className="relative flex w-52 items-center">
                  <Search size={13} className="pointer-events-none absolute left-2.5 text-tertiary-text" aria-hidden />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t.filterPlaceholder}
                    aria-label={t.filterAria}
                    className="field h-[30px] w-full py-0 pl-8 text-caption"
                  />
                </label>
              </>}
              <div className="clone-segmented w-auto" role="radiogroup" aria-label={t.groupingAria}>
                <SegmentThumb activeKey={grouping} />
                {(['manual', 'auto'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={grouping === value}
                    title={value === 'auto' ? t.groupingAutoHint : undefined}
                    onClick={() => {
                      setGrouping(value)
                      saveRepoGrouping(value)
                    }}
                    className="clone-segment px-2.5"
                  >
                    {value === 'manual' ? t.groupingManual : t.groupingAuto}
                  </button>
                ))}
              </div>
              {grouping === 'manual' && (
                <>
                  <button type="button" onClick={() => setManager('')} className="btn-secondary h-[30px] px-2.5 text-caption">{t.manageWorkspaces}</button>
                  <button type="button" onClick={() => void handleCreateGroup()} disabled={isBusy} className="btn-secondary h-[30px] gap-1.5 px-2.5 text-caption">
                    <FolderPlus size={13} aria-hidden />
                    {t.newFolder}
                  </button>
                </>
              )}
            </div>
          </header>

          {/* Northline Hero KPI telemetry strip */}
          {recentRepos.length > 0 && (
            <section className="grid grid-cols-2 gap-3 border-b border-default-border pb-3.5 sm:grid-cols-4">
              <div className="flex flex-col gap-0.5">
                <span className="nl-kpi-number text-primary-text">{recentRepos.length}</span>
                <span className="text-caption text-tertiary-text">{t.repositories}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className={`nl-kpi-number ${summary.behind + summary.diverged > 0 ? 'text-warning-amber' : 'text-primary-text'}`}>
                  {summary.behind + summary.diverged}
                </span>
                <span className="text-caption text-tertiary-text">
                  {summary.diverged > 0 ? t.summaryDiverged(summary.diverged) : t.summaryBehind(summary.behind)}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="nl-kpi-number text-primary-text">{summary.changes}</span>
                <span className="text-caption text-tertiary-text">{t.summaryChanges(summary.changes)}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="nl-kpi-number text-primary-text">{summary.ok}</span>
                <span className="text-caption text-tertiary-text">{t.summaryOk(summary.ok)}</span>
              </div>
            </section>
          )}

          {/* Northline amber spotlight bar when repositories can be fast-forwarded */}
          {(showSelection || (summary.checking || scanFinishing) && summary.total > 0) && (
            <div className="flex flex-wrap items-center gap-3">
              {showSelection && (
                <div className="nl-alert-card flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-pill bg-warning-amber-soft px-2 py-0.5 text-meta font-semibold text-warning-amber">
                      {updatablePaths.length}
                    </span>
                    <span className="text-caption font-medium text-primary-text">
                      {t.selectOutdated(updatablePaths.length)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {updatablePaths.length > 0 && (
                      <button
                        type="button"
                        onClick={() => (allUpdatableSelected ? clearRepoSelection() : selectAllUpdatableRepos())}
                        disabled={isBusy}
                        className="btn-ghost h-7 px-2 text-caption text-secondary-text hover:text-primary-text"
                      >
                        {allUpdatableSelected ? t.deselectAll : t.selectOutdated(updatablePaths.length)}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void updateSelectedRepos()}
                      disabled={isBusy || selectedCount === 0}
                      className="btn-primary h-7 gap-1.5 px-3 text-caption"
                    >
                      {isBatchUpdating ? <Loader2 size={12} className="animate-spin" aria-hidden /> : <ArrowDownToLine size={12} aria-hidden />}
                      {isBatchUpdating ? t.updating : t.updateSelected(selectedCount)}
                    </button>
                  </div>
                </div>
              )}
              {(summary.checking || scanFinishing) && summary.total > 0 && (
                <div className={`progress-reveal min-w-[200px] max-w-xs flex-1${summary.checking ? '' : ' is-leaving'}`}>
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-meta">
                    <span className={summary.checking ? 'agent-busy-shimmer' : 'text-secondary-text'}>{t.summaryChecking}</span>
                    <span className="tabular-nums text-tertiary-text">
                      {t.summaryCheckingCount(Math.floor(summary.progress), summary.total)}
                    </span>
                  </div>
                  <ProgressBar
                    percent={(summary.progress / summary.total) * 100}
                    label={t.summaryChecking}
                    active={summary.checking}
                    done={!summary.checking}
                  />
                </div>
              )}
            </div>
          )}

          {/* While cloning, the modal shows this same error inside itself. */}
          {error && !showClone && (
            <div className="flex w-full items-center gap-2 rounded-md border border-danger-red/30 bg-danger-red-soft px-3.5 py-2 text-caption text-danger-red" role="alert">
              <AlertCircle size={13} className="shrink-0" aria-hidden />
              <span className="flex-1">{error}</span>
              <button type="button" className="hit-area rounded-sm p-1 hover:bg-hover-overlay" onClick={clearError} aria-label={messages.common.dismissError}>
                <X size={13} />
              </button>
            </div>
          )}

          {batchSummary && (
            <div className="flex items-center gap-2 rounded-md border border-default-border bg-obsidian-panel px-3 py-2 text-caption text-secondary-text">
              <Check size={13} className="shrink-0 text-success-green" aria-hidden />
              <span className="flex-1">{batchSummary}</span>
              <button type="button" className="hit-area rounded-sm p-1 hover:bg-hover-overlay" onClick={clearBatchResults} aria-label={t.dismissBatchSummary}>
                <X size={13} />
              </button>
            </div>
          )}

          {recentRepos.length === 0 && (grouping === 'auto' || repoGroups.length === 0) ? (
            <EmptyBench title={t.emptyTitle} body={t.emptyBody} />
          ) : needle ? (
            filtered.length === 0 ? (
              <p className="px-2 py-8 text-center text-body text-secondary-text">{t.noMatches(query.trim())}</p>
            ) : (
              <ul className="flex flex-col gap-0.5">{filtered.map(renderRepoCard)}</ul>
            )
          ) : grouping === 'auto' ? (
            <div className="-mx-2 flex flex-col gap-1">
              {ownerGroups.map(({ owner, repos }) => {
                const key = owner?.toLowerCase() ?? ''
                return (
                  <RepoGroupSection
                    key={key}
                    id={null}
                    name={owner ?? t.noRemoteOwner}
                    count={repos.length}
                    collapsed={collapsedOwners.has(key)}
                    icon={owner === null ? CloudOff : isGitHubOwner(owner) ? Github : Server}
                    onToggleCollapsed={() => {
                      const next = new Set(collapsedOwners)
                      if (!next.delete(key)) next.add(key)
                      setCollapsedOwners(next)
                      saveCollapsedOwners(next)
                    }}
                  >
                    <ul className="flex flex-col gap-0.5">{repos.map(renderRepoCard)}</ul>
                  </RepoGroupSection>
                )
              })}
              {/* Still on screen while their owner is read, after the groups so those don't move under them. */}
              {ownersPending.length > 0 && (
                <div className="flex flex-col gap-0.5">
                  <p className="flex items-center gap-2 px-2 py-1 text-caption text-tertiary-text" role="status">
                    <Loader2 size={13} className="animate-spin" aria-hidden /> {t.readingOwners(ownersPending.length)}
                  </p>
                  <ul className="flex flex-col gap-0.5">{ownersPending.map(renderRepoCard)}</ul>
                </div>
              )}
            </div>
          ) : (
            <div className="-mx-2 flex flex-col gap-1">
              {repoGroups.map((group) => {
                const members = orderedGroupRepos(group, recentRepos)
                return <RepoGroupSection
                  key={group.id}
                  id={group.id}
                  name={group.name}
                  count={members.length}
                  color={group.color}
                  onOpen={members.some((r) => !r.missing) ? () => void openWorkspace(group.id) : undefined}
                  onConfigure={() => setManager(group.id)}
                  collapsed={group.collapsed}
                  startEditing={group.id === newGroupId}
                  onToggleCollapsed={() => void toggleRepoGroupCollapsed(group.id)}
                  onRename={(name) => {
                    setNewGroupId(null)
                    void renameRepoGroup(group.id, name)
                  }}
                  onDelete={() => setGroupToDelete(group)}
                  onDropRepo={(path) => void moveRepoToGroup(path, group.id)}
                >
                  <ul className="flex flex-col gap-0.5">{members.map(renderRepoCard)}</ul>
                </RepoGroupSection>
              })}

              {/* Stays mounted while dragging even when empty, so a row can be
                  pulled back out of a folder. */}
              {(ungrouped.length > 0 || repoGroups.length === 0 || draggingPath !== null) && (
                <RepoGroupSection
                  id={null}
                  name={t.noFolder}
                  count={ungrouped.length}
                  collapsed={ungroupedCollapsed}
                  onToggleCollapsed={() => setUngroupedCollapsed((v) => !v)}
                  onDropRepo={(path) => void moveRepoToGroup(path, null)}
                >
                  <ul className="flex flex-col gap-0.5">{ungrouped.map(renderRepoCard)}</ul>
                </RepoGroupSection>
              )}
            </div>
          )}

          {/* Narrow windows hide the rail's footer; its links live here instead. */}
          <footer className="flex flex-wrap items-center justify-center gap-1 pt-2 lg:hidden">
            <FooterThemes />
            {messagesLink}
            <button
              type="button"
              onClick={() => setView('settings')}
              className="flex items-center gap-1.5 rounded-sm px-1.5 py-1 text-caption text-tertiary-text transition-colors duration-100 hover:bg-hover-overlay hover:text-primary-text"
            >
              <Settings2 size={13} aria-hidden />
              {t.settings}
            </button>
            <button
              type="button"
              onClick={() => setView('about')}
              className="flex items-center gap-1.5 rounded-sm px-1.5 py-1 text-caption text-tertiary-text transition-colors duration-100 hover:bg-hover-overlay hover:text-primary-text"
            >
              <Info size={13} aria-hidden />
              {t.about}
            </button>
          </footer>
        </div>
      </section>

      <GithubLoginModal open={loginModalOpen} onClose={() => setLoginModalOpen(false)} host="github.com" onSuccess={() => setLoginModalOpen(false)} />

      <CloneModal
        open={showClone}
        onClose={() => {
          setShowClone(false)
          // The error belonged to the attempt shown inside the modal — unless
          // the clone opened a repository, whose warning (a fork's upstream
          // that failed to link) is for the repository view.
          if (!useRepoStore.getState().currentRepoPath) useRepoStore.getState().clearError()
        }}
      />

      <RepoPickerModal
        open={foundRepoPaths !== null}
        repoPaths={foundRepoPaths ?? []}
        onConfirm={handleConfirmRepoPicker}
        onCancel={() => setFoundRepoPaths(null)}
      />

      {manager !== null && <WorkspaceManagerDialog initialId={manager} close={() => setManager(null)} />}
      {groupToDelete && <DeleteWorkspaceDialog group={groupToDelete} close={() => setGroupToDelete(null)} />}
      <ConfirmDialog
        open={pullTarget !== null}
        title={t.pullTitle(pullTarget?.name ?? '')}
        message={t.pullMessage}
        confirmLabel={t.pullConfirm}
        onCancel={() => setPullTarget(null)}
        onConfirm={() => {
          const target = pullTarget
          setPullTarget(null)
          if (target) void pullRecentRepo(target.path)
        }}
      />
    </main>
  )
}

/** A quiet icon at the end of the account row; the name lives in its tooltip. */
const footerIconClass = 'relative flex size-8 items-center justify-center rounded-md text-tertiary-text transition-colors duration-100 hover:bg-hover-overlay hover:text-primary-text active:bg-primary-text/10'

function FooterThemes(): JSX.Element {
  return <>
    <ThemeToggleButton className={footerIconClass} />
    <DarkSurfaceButton className={footerIconClass} />
  </>
}

function FooterIcon({
  icon: Icon,
  label,
  badge = 0,
  onClick
}: {
  icon: LucideIcon
  label: string
  badge?: number
  onClick: () => void
}): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      title={badge > 0 ? `${label} (${badge})` : label}
      aria-label={badge > 0 ? `${label} (${badge})` : label}
      className={footerIconClass}
    >
      <Icon size={16} aria-hidden />
      {badge > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full border-2 border-obsidian-panel bg-command-blue" aria-hidden />}
    </button>
  )
}

/** Clone / create / sign in: secondary ways onto the bench, under the primary Open. */
function RailAction({
  icon: Icon,
  label,
  description,
  onClick,
  disabled,
  active
}: {
  icon: LucideIcon | ComponentType<{ size?: number | string; className?: string }>
  label: string
  description: string
  onClick: () => void
  disabled?: boolean
  active?: boolean
}): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`group/rail flex items-center gap-2.5 rounded-md border px-2.5 py-1.5 text-left transition-[background-color,border-color] duration-150 ${
        active
          ? 'border-primary-text/15 bg-active-overlay'
          : 'border-default-border bg-primary-text/[0.03] hover:border-primary-text/15 hover:bg-hover-overlay'
      }`}
    >
      <span
        className={`flex size-7 shrink-0 items-center justify-center rounded-sm border transition-colors duration-150 ${
          active
            ? 'border-primary-text/15 bg-active-overlay text-primary-text'
            : 'border-default-border bg-coal-raised/80 text-secondary-text group-hover/rail:text-primary-text'
        }`}
      >
        <Icon size={14} />
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-caption font-medium text-primary-text">{label}</span>
        <span className="truncate text-meta text-tertiary-text">{description}</span>
      </span>
    </button>
  )
}

/** First run: the bench drawn empty — a trunk waiting for its first branch. */
function EmptyBench({ title, body }: { title: string; body: string }): JSX.Element {
  return (
    <div className="flex flex-col items-center gap-5 px-4 py-14 text-center">
      <svg width="260" height="96" viewBox="0 0 260 96" aria-hidden className="rise-in">
        <path d="M 10 48 L 90 48" stroke="var(--color-tertiary-text)" strokeWidth={2.5} strokeLinecap="round" opacity={0.5} className="lane-path" />
        <path d="M 90 48 C 112 48, 104 22, 128 22 L 210 22" stroke="var(--color-attention-orange)" strokeWidth={2.5} fill="none" strokeLinecap="round" strokeDasharray="2 7" />
        <path d="M 90 48 C 112 48, 104 74, 128 74 L 210 74" stroke="var(--color-command-blue)" strokeWidth={2.5} fill="none" strokeLinecap="round" strokeDasharray="2 7" />
        <circle cx={90} cy={48} r={6} fill="var(--color-obsidian-panel)" stroke="var(--color-tertiary-text)" strokeWidth={2.5} />
        <circle cx={222} cy={22} r={7} fill="var(--color-obsidian-panel)" stroke="var(--color-attention-orange)" strokeWidth={2.5} strokeDasharray="3 2.5" />
        <circle cx={222} cy={74} r={7} fill="var(--color-obsidian-panel)" stroke="var(--color-command-blue)" strokeWidth={2.5} strokeDasharray="3 2.5" />
      </svg>
      <div className="flex max-w-[46ch] flex-col gap-2">
        <h3 className="text-headline font-semibold text-primary-text">{title}</h3>
        <p className="text-body text-pretty text-secondary-text">{body}</p>
      </div>
    </div>
  )
}

export default InitialView
