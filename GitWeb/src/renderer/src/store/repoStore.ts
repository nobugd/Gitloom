import { create } from 'zustand'
import type { PublishRepositoryInput, PublishRepositoryResult } from '../../../shared/github'
import type { ReorganizeResult, RepoMove } from '../../../shared/repoOrganize'
import {
  isConflicted,
  isHistoryRewrittenMessage,
  parseWorktreeConflict,
  sameRepoStatus,
  stashBranchName
} from '../../../shared/git'
import type {
  BranchInfo,
  CommitFile,
  CommitTarget,
  ConflictSide,
  GitResult,
  GraphCommit,
  RebaseStep,
  RecentReposData,
  RecentRepository,
  RepoGroup,
  RepoGroupPatch,
  RepoStatus,
  RepoUpdateResult,
  RepoUpdateStatus,
  StashEntry,
  StatusEntry,
  WorkingDiff
} from '../../../shared/git'
import { invalidateWorkingDiff, readWorkingDiff } from '../lib/workingDiff'
import {
  checkRepoUpdate,
  checkingPlaceholder,
  localCheckPaths,
  failedCheck,
  runWithConcurrency,
  scanReposForUpdates,
  reposNeedingFetch
} from '../lib/recentRepoScan'
import { useAppSettingsStore } from './appSettingsStore'
import { useWorkbenchLayoutStore } from './workbenchLayoutStore'
import { getT } from '../lib/i18n'
import { directPushBlock } from '../lib/branchProtection'
import { readConflictedFile } from '../lib/conflicts'
import { displayFolder, isInsidePath, joinPath, pathKey } from '../lib/path'
import { nextWorkspaceColor, orderedGroupRepos, pickWorkspaceTargetRepo } from '../lib/workspaces'
import { clearLockedFiles, loadLockedFiles } from '../lib/lockedFiles'
import { extractHunkPatch, parseFileDiff } from '../../../shared/patch'

export type ViewName = 'changes' | 'history' | 'stash' | 'pullRequests' | 'actions' | 'collaborators' | 'dashboard' | 'messages' | 'settings' | 'about'

// Locks live in the main process now; migrate the old localStorage list once.
async function loadRepositoryLocks(path: string): Promise<string[]> {
  const legacy = loadLockedFiles(path)
  let stored: string[]
  try {
    stored = await window.api.git.lockedFiles(path)
  } catch {
    return legacy
  }
  if (legacy.length === 0) return stored
  const merged = Array.from(new Set([...stored, ...legacy]))
  try {
    const saved = await window.api.git.setLockedFiles(merged, path)
    clearLockedFiles(path)
    return saved
  } catch {
    return merged
  }
}

interface SelectedFile {
  path: string
  staged: boolean
  conflicted: boolean
}

interface SelectedCommit {
  hash: string
  files: CommitFile[]
  selectedPath: string | null
}

interface RepoChangesContext {
  stagedOpen: boolean
  unstagedOpen: boolean
  lockedOpen: boolean
  filter: string
  filterOpen: boolean
  currentOnly: boolean
  commitPanelHeight: number
  checked: string[]
}

interface RepoViewContext {
  view?: ViewName
  commit?: { summary: string; description: string }
  changes?: RepoChangesContext
  history?: {
    query: string
    useRegex: boolean
    matchCase: boolean
    authorFilter: string | null
    dateFilter: { kind: 'all' | '1d' | '7d' | '30d' | '90d'; cutoffMs: number | null }
    requestedPage?: number
    logPath: string | null
    logBranch: string | null
    logScope: 'branch' | 'all'
    hash: string | null
    limit: number
  }
  stashes?: {
    openHashes: string[]
    selectedHash: string | null
    file: { stashHash: string; path: string } | null
  }
}

interface RepoDataSnapshot {
  status: RepoStatus | null
  branches: BranchInfo[]
  remoteBranches: string[]
  log: GraphCommit[]
  stashes: StashEntry[]
  selectedFile: SelectedFile | null
  diffText: string
  diffLoading: boolean
  conflictContent: string | null
  selectedCommit: SelectedCommit | null
  commitDiffText: string
  lastFetchedAt: number | null
  logPath: string | null
  logBranch: string | null
  logScope: 'branch' | 'all'
}

const MAX_REPO_DATA_SNAPSHOTS = 16
const repoDataSnapshots = new Map<string, RepoDataSnapshot>()
let snapshotRepoPath: string | null = null

function clearRepoDataSnapshots(): void {
  repoDataSnapshots.clear()
  snapshotRepoPath = null
}

function saveRepoDataSnapshot(path: string, state: RepoState): void {
  repoDataSnapshots.delete(path)
  repoDataSnapshots.set(path, {
    status: state.status,
    branches: state.branches,
    remoteBranches: state.remoteBranches,
    log: state.log,
    stashes: state.stashes,
    selectedFile: state.selectedFile,
    diffText: state.diffText,
    diffLoading: false,
    conflictContent: state.conflictContent,
    selectedCommit: state.selectedCommit,
    commitDiffText: state.commitDiffText,
    lastFetchedAt: state.lastFetchedAt,
    logPath: state.logPath,
    logBranch: state.logBranch,
    logScope: state.logScope
  })
  if (repoDataSnapshots.size > MAX_REPO_DATA_SNAPSHOTS) {
    const oldest = repoDataSnapshots.keys().next().value
    if (oldest !== undefined && oldest !== path) repoDataSnapshots.delete(oldest)
  }
  snapshotRepoPath = path
}

interface RepoState {
  repoTabBadges: Record<string, Pick<RepoUpdateStatus, 'branch' | 'localChanges' | 'ahead' | 'behind'>>
  repoViewContext: Record<string, RepoViewContext>
  saveViewContext: (path: string, context: RepoViewContext) => void
  currentRepoPath: string | null
  recentRepos: RecentRepository[]
  /** User-created folders on the initial screen, in creation order. */
  repoGroups: RepoGroup[]
  recentRepoCheckedAt: Record<string, number>
  recentRepoChecks: Record<string, RepoUpdateStatus>
  /** Paths ticked in the recent-repos list for the batch update. */
  selectedRepoPaths: string[]
  /** Outcome of the last batch update, per repo path. */
  batchUpdateResults: Record<string, RepoUpdateResult>
  isBatchUpdating: boolean
  status: RepoStatus | null
  branches: BranchInfo[]
  /** Every origin remote branch, including ones that also exist locally. */
  remoteBranches: string[]
  /** Set when a push was refused because already-pushed commits were rewritten locally. */
  forcePushPrompt: { branch: string } | null
  pushActivity: { repoPath: string; target: string; phase: 'pushing' | 'done' | 'failed'; error?: string } | null
  mergeActivity: { repoPath: string; target: string; phase: 'merging' | 'done' | 'failed'; error?: string } | null
  pushPreview: { branch: string; mode: 'push' | 'publish' | 'sync' } | null
  /** A switch git refused because it would overwrite these local changes. */
  switchBlocked: { from: string; target: string; remote: boolean; files: string[] } | null
  /**
   * A switch git refused because the branch is checked out in another
   * worktree; `missing` when that worktree's folder no longer exists.
   */
  worktreeBlocked: { target: string; path: string; missing: boolean } | null
  /** Just switched onto a branch that has changes parked in a stash. */
  branchStashHint: { repoPath: string; branch: string } | null
  /** Every branch, remote and tag with parents and refs — the History graph's input. */
  log: GraphCommit[]
  /** Commit the History view should scroll to and flash (set by the agent's show_in_history). */
  historyFocus: { hash: string; nonce: number } | null
  /** File whose timeline/blame dialog is open, optionally on one line. */
  fileInsight: { path: string; line?: number; nonce: number } | null
  rebasePlannerOpen: boolean
  stashes: StashEntry[]
  view: ViewName
  /**
   * Asked before setView leaves the view on screen, by a view with unsaved work that would go with it.
   * It returns true when it takes over (to confirm first), and then calls `leave` once the user agrees.
   */
  leaveViewGuard: ((leave: () => void) => boolean) | null
  /** Runs `leave` now, or once the view that would lose something agrees. */
  leaveView: (leave: () => void) => void
  selectedFile: SelectedFile | null
  workingDiff: WorkingDiff | null
  diffText: string
  diffLoading: boolean
  conflictContent: string | null
  selectedCommit: SelectedCommit | null
  commitDiffText: string
  lastFetchedAt: number | null
  logPath: string | null
  /** Explicit branch/ref filter chosen in the branch tree or log bar; null follows logScope. */
  logBranch: string | null
  /** History shows the checked-out branch ('branch') or every branch, remote and tag ('all'). */
  logScope: 'branch' | 'all'
  isBusy: boolean
  /** A hunk apply is in flight; hunk indexes from the current diff are stale until it settles. */
  isHunkBusy: boolean
  error: string | null
  /**
   * The commit form's text. Kept here rather than in ChangesView so a draft
   * survives switching tabs (the view unmounts); cleared per repository.
   */
  commitSummary: string
  commitDescription: string
  setCommitDraft: (draft: { summary?: string; description?: string }) => void

  loadRecentRepos: () => Promise<void>
  openWorkspace: (groupId: string) => Promise<boolean>
  reorderGroupRepo: (groupId: string, fromPath: string, toPath: string) => Promise<void>
  updateRepoGroup: (id: string, patch: RepoGroupPatch) => Promise<void>
  setRepoGroupRepos: (id: string, paths: string[]) => Promise<void>
  createRepoGroup: (name: string, color?: string | null) => Promise<void>
  renameRepoGroup: (id: string, name: string) => Promise<void>
  deleteRepoGroup: (id: string) => Promise<void>
  moveRepoToGroup: (path: string, groupId: string | null) => Promise<void>
  toggleRepoGroupCollapsed: (id: string) => Promise<void>
  scanRecentRepos: () => Promise<void>
  /**
   * Re-measures every recent repo in the background without the "checking"
   * placeholders, writing only what changed — keeps the start screen in step
   * with edits made outside the app. `fetch` also refreshes remote refs.
   */
  refreshRecentRepoChecks: (options?: { fetch?: boolean; visible?: ReadonlySet<string> }) => Promise<void>
  addRecentRepositories: (paths: string[]) => Promise<void>
  removeRecentRepo: (path: string) => Promise<void>
  openRepository: (path: string, workspaceId?: string) => Promise<void>
  createRepository: (path: string, options?: { initialCommit?: boolean; publish?: boolean }) => Promise<void>
  /** Set by "create and publish": the top bar opens the publish dialog once the repo is open. */
  publishPrompt: boolean
  clearPublishPrompt: () => void
  /** With `upstreamUrl` (a fork's original), adds it as the `upstream` remote before opening. */
  cloneRepository: (url: string, destination: string, options?: { upstreamUrl?: string; upstreamBranch?: string }) => Promise<'ok' | 'cancelled' | 'failed'>
  cancelClone: (destination: string) => Promise<void>
  reorganizeRepositories: (rootPath: string, confirmedMoves: RepoMove[]) => Promise<ReorganizeResult>
  closeRepository: () => void
  refreshStatus: (options?: { background?: boolean }) => Promise<void>
  refreshBranches: () => Promise<void>
  refreshLog: () => Promise<void>
  refreshStashes: () => Promise<void>
  setView: (view: ViewName) => void
  selectFile: (path: string, staged: boolean) => Promise<void>
  /** Re-reads the open file's diff in place; nothing changes on screen unless the content did. */
  refreshSelectedFile: () => Promise<void>
  clearSelectedFile: () => void
  stagePaths: (paths: string[]) => Promise<void>
  unstagePaths: (paths: string[]) => Promise<void>
  saveWorkingFile: (repoPath: string, path: string, original: string, text: string) => Promise<void>
  /** After the app writes a repo file: a tracked edit goes to the stage; a new file stays untracked. Returns whether it was staged. */
  stageEditedFile: (repoPath: string, path: string) => Promise<boolean>
  /** Paths locked locally in this repository to prevent accidental staging or committing. */
  lockedFiles: string[]
  lockFiles: (paths: string[]) => Promise<void>
  unlockFiles: (paths: string[]) => Promise<void>
  discardPaths: (paths: string[]) => Promise<void>
  ignorePatterns: (patterns: string[], paths: string[], stopTracking: boolean) => Promise<void>
  /** Keeps one path of a case collision (agents.md / AGENTS.md); `source` picks the content. */
  resolveCaseCollision: (keepPath: string, source: string) => Promise<boolean>
  /** `expected`: the commit an approval card showed; main stages its paths and commits only if nothing moved. */
  commitChanges: (summary: string, description: string, expected?: CommitTarget, api?: Window['api'], pushAfterCommit?: boolean) => Promise<void>
  /** Creates the repo on GitHub, sets origin and pushes; null (with `error` set) on failure. */
  publishRepository: (input: PublishRepositoryInput) => Promise<PublishRepositoryResult | null>
  /** With `expectedHash`, refuses unless HEAD is still that commit and unpublished. */
  undoLastCommit: (expectedHash?: string, api?: Window['api']) => Promise<boolean>
  amendCommit: (summary?: string, description?: string) => Promise<void>
  applyHunk: (path: string, hunkIndex: number, action: 'stage' | 'unstage' | 'discard') => Promise<void>
  fetchRecentRepo: (path: string) => Promise<void>
  pullRecentRepo: (path: string) => Promise<void>
  toggleRepoSelection: (path: string) => void
  selectAllUpdatableRepos: () => void
  clearRepoSelection: () => void
  clearBatchResults: () => void
  updateSelectedRepos: () => Promise<void>
  setLogPath: (path: string | null) => Promise<void>
  setLogBranch: (branch: string | null) => Promise<void>
  setLogScope: (scope: 'branch' | 'all') => Promise<void>
  updateBranch: (name: string) => Promise<void>
  pushBranch: (name: string, target: string) => Promise<boolean>
  openPushPreview: (branch: string, mode: 'push' | 'publish' | 'sync') => void
  closePushPreview: () => void
  /**
   * Resolves true once the branch is checked out. When local changes block it,
   * `interactive` (the default) opens the stash-and-switch dialog; otherwise
   * the refusal lands in `error` — what the AI tool path wants.
   */
  switchBranch: (name: string, options?: { interactive?: boolean }) => Promise<boolean>
  /** Same contract as switchBranch, for an origin/* branch with no local counterpart yet. */
  checkoutRemoteBranch: (remoteBranch: string, options?: { interactive?: boolean }) => Promise<boolean>
  /** Shared body of switchBranch / checkoutRemoteBranch. */
  runCheckout: (target: string, remote: boolean, options?: { interactive?: boolean }) => Promise<boolean>
  /** Stashes everything on the current branch, then retries the blocked switch. */
  stashAndSwitch: () => Promise<void>
  cancelBlockedSwitch: () => void
  /** Opens another worktree's folder as the current repository. */
  openWorktree: (path: string) => Promise<void>
  /**
   * `git worktree prune` (forgets worktrees whose folder was deleted), then the
   * switch to `branch` they were blocking. Same contract as switchBranch.
   */
  pruneWorktreesAndSwitch: (branch: string, options?: { interactive?: boolean }) => Promise<boolean>
  dismissWorktreeBlocked: () => void
  restoreBranchStash: () => Promise<void>
  dismissBranchStashHint: () => void
  deleteBranch: (name: string, force: boolean) => Promise<boolean>
  /** Deletes a branch the user confirmed after its delete check; false when it failed. */
  /** remoteTip: also delete origin/<name>, only while it is still at that commit; null keeps it. */
  deleteCheckedBranch: (name: string, expectedTip: string, remoteTip: string | null) => Promise<boolean>
  renameBranch: (oldName: string, newName: string) => Promise<void>
  forcePush: () => Promise<void>
  dismissForcePush: () => void
  createBranch: (name: string, checkout: boolean, from?: string) => Promise<void>
  /** `api`, here and in the actions the assistant also runs: its tools pass window.assistantApi. */
  mergeBranch: (branchName: string, api?: Window['api']) => Promise<void>
  /** Brings origin/<base> into <head> locally (GitHub's "Update branch"), switching to <head> first. */
  integrateBaseIntoBranch: (head: string, base: string) => Promise<void>
  revertCommit: (hash: string) => Promise<void>
  abortMerge: () => Promise<void>
  /**
   * Continues the rebase, cherry-pick or revert that stopped (or, with skip,
   * drops the commit it stopped on once resolving left it empty). git's result
   * as is: it can stop again on new conflicts. null when the call failed.
   */
  continueOperation: (skip?: boolean, api?: Window['api']) => Promise<GitResult | null>
  sync: () => Promise<boolean>
  /** False when nothing was stashed, so the caller keeps the message. */
  pushStash: (message: string, paths?: string[]) => Promise<boolean>
  /** hash: the stash commit the user picked; refused if ref no longer names it. */
  applyStash: (ref: string, hash?: string) => Promise<void>
  popStash: (ref: string, hash?: string) => Promise<void>
  dropStash: (ref: string, hash?: string) => Promise<void>
  /** `expected`: the text the resolution was made from; refused when the file is no longer that. */
  resolveConflict: (path: string, content: string, expected: string) => Promise<void>
  /** Keeps one side's whole file (or its deletion): for conflicts with no text blocks. */
  resolveConflictWithSide: (path: string, side: ConflictSide) => Promise<void>
  selectCommit: (hash: string) => Promise<void>
  clearSelectedCommit: () => void
  selectCommitFile: (path: string) => Promise<void>
  /** Opens History on `hash` (loading deeper history if needed); false when the commit is unknown. */
  focusCommitInHistory: (hash: string) => Promise<boolean>
  openFileInsight: (path: string, line?: number) => void
  closeFileInsight: () => void
  setRebasePlannerOpen: (open: boolean) => void
  createTag: (name: string, ref: string, message?: string) => Promise<boolean>
  pushTag: (name: string) => Promise<boolean>
  runLocalRebase: (steps: RebaseStep[], expectedHead: string, api?: Window['api']) => Promise<number | null>
  clearError: () => void
  setError: (message: string | null) => void
}

const GRAPH_LOG_LIMIT = 400
/** How much of a new, untracked file the diff pane shows. */
const NEW_FILE_PREVIEW_CHARS = 200_000
const GRAPH_LOG_DEEP_LIMIT = 3000
let historyFocusNonce = 0

/** The order the initial screen renders cards in: each folder, then the loose ones. */
function displayOrderedRepos(state: Pick<RepoState, 'recentRepos' | 'repoGroups'>): RecentRepository[] {
  const ordered: RecentRepository[] = []
  for (const group of state.repoGroups) {
    for (const repo of state.recentRepos) if (repo.groupId === group.id) ordered.push(repo)
  }
  for (const repo of state.recentRepos) if (repo.groupId === null) ordered.push(repo)
  return ordered
}

/** Both halves of a recentRepos:* response always land together. */
function applyRecentData(
  set: (partial: Partial<RepoState>) => void,
  data: RecentReposData
): void {
  set({ recentRepos: data.repos, repoGroups: data.groups })
}

// 工作区 ID 由后端分配，创建后只选中新返回的分组。
export async function createWorkspace(): Promise<string | null> {
  const { repoGroups, createRepoGroup } = useRepoStore.getState()
  await createRepoGroup(getT().initial.newFolder, nextWorkspaceColor(repoGroups))
  const before = new Set(repoGroups.map((g) => g.id))
  return useRepoStore.getState().repoGroups.find((g) => !before.has(g.id))?.id ?? null
}

async function changeGroup(set: (partial: Partial<RepoState>) => void, request: Promise<RecentReposData>) {
  try {
    applyRecentData(set, await request)
  } catch (err) {
    set({ error: describeError(err) })
  }
}

function describeError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err)
  // git's "'x' is already used by worktree at 'p'" (checkout, delete…) says
  // nothing about what to do; explain it in the user's language instead.
  const inWorktree = parseWorktreeConflict(message)
  return inWorktree ? describeWorktreeConflict(inWorktree.branch, inWorktree.path, false) : message
}

function describeWorktreeConflict(branch: string, path: string, missing: boolean): string {
  const t = getT().stores
  return missing ? t.branchInMissingWorktree(branch, displayFolder(path)) : t.branchInWorktree(branch, displayFolder(path))
}

function isHistoryRewritten(err: unknown): boolean {
  return isHistoryRewrittenMessage(describeError(err))
}

/** What the diff pane shows for one changed path: conflict sides, an untracked file's head, or the diff. */
async function readFileView(
  repoPath: string,
  path: string,
  staged: boolean,
  entry: StatusEntry | undefined
): Promise<{ conflictContent: string } | { diffText: string; workingDiff?: WorkingDiff }> {
  if (entry && isConflicted(entry)) {
    // Missing when one side deleted the file: the resolver then offers whole sides.
    return { conflictContent: (await readConflictedFile(repoPath, path)) ?? '' }
  }
  // git status reports an untracked directory as a single entry ending in
  // "/" (it doesn't recurse into it) — that's not a file, so reading it
  // would throw EISDIR.
  if (path.endsWith('/')) return { diffText: getT().stores.untrackedFolder }
  const isNewUntracked = !staged && entry?.index === '?' && entry?.worktree === '?'
  if (isNewUntracked) {
    // `git diff` shows nothing for untracked files; read the raw content instead.
    // Only its head: a character takes at most 4 bytes, so this many bytes
    // still tell whether there is more than the preview shows.
    const content = await window.api.fs.readRepoFile(repoPath, path, NEW_FILE_PREVIEW_CHARS * 4 + 4)
    const preview =
      content.length > NEW_FILE_PREVIEW_CHARS ? `${content.slice(0, NEW_FILE_PREVIEW_CHARS)}\n${getT().stores.fileTruncated}` : content
    return { diffText: preview || getT().stores.emptyNewFile }
  }
  const workingDiff = await readWorkingDiff(repoPath, path, staged)
  return { diffText: workingDiff?.diffText ?? '', workingDiff }
}

// Guards against a stale scan (from a previous mount of the recent-repos
// list) overwriting fresher results if two scans overlap.
let recentRepoScanGeneration = 0

// A check still waiting on its fetch may be stale, so it never feeds a fast-forward.
function isUpdatable(check: RepoUpdateStatus | undefined): boolean {
  return Boolean(check?.canFastForward && !check.refreshing)
}
// A full scan owns the checks while it runs (its `refreshing` results are
// placeholders for the fetch pass); a quiet refresh never overlaps it or itself.
let recentScanInFlight = false
let quietRefreshInFlight = false

function sameCheck(a: RepoUpdateStatus | undefined, b: RepoUpdateStatus): boolean {
  return a !== undefined && JSON.stringify(a) === JSON.stringify(b)
}

// Bumped on every open/close so in-flight status/log/diff refreshes for a
// previous repo cannot overwrite the newly selected one.
let repoOpenGeneration = 0
// 同一路径重新打开也属于新一代，旧请求不能清理新一代的在途合并。
let statusRequestSeq = 0
let statusAppliedSeq = 0
let statusFlight: { path: string; generation: number; done: Promise<void> } | undefined
/** Tracked edits the user unstaged by hand; auto-staging leaves them alone until they are staged or disappear. */
const autoStageSkipped = new Map<string, Set<string>>()

function autoStageSkipSet(repoPath: string): Set<string> {
  let set = autoStageSkipped.get(repoPath)
  if (!set) {
    set = new Set()
    autoStageSkipped.set(repoPath, set)
  }
  return set
}

function tabBadges(state: RepoState, path: string, status: RepoStatus) {
  const { branch, ahead, behind, entries } = status
  return { ...state.repoTabBadges, [path]: { branch, ahead, behind, localChanges: entries.length } }
}

// 切换前保存草稿与当前页面，空草稿覆盖旧内容，避免已提交的消息再次出现。
function rememberRepo(state: RepoState) {
  const { currentRepoPath: path, status, view, commitSummary: summary, commitDescription: description } = state
  if (!path) return {}
  state.saveViewContext(path, {
    ...(view !== 'settings' && view !== 'about' ? { view } : {}),
    commit: summary || description ? { summary, description } : undefined
  })
  return status ? { repoTabBadges: tabBadges(state, path, status) } : {}
}

function checkedRepo(state: RepoState, path: string, check: RepoUpdateStatus) {
  return {
    recentRepoCheckedAt: { ...state.recentRepoCheckedAt, [path]: Date.now() },
    recentRepoChecks: sameCheck(state.recentRepoChecks[path], check)
      ? state.recentRepoChecks
      : { ...state.recentRepoChecks, [path]: check }
  }
}
// A diff or commit-file read started for an earlier click can resolve after
// the next one. Only the latest click may write the pane.
let selectFileSeq = 0
let selectCommitSeq = 0
let selectCommitFileSeq = 0
// graphLog does not wait in main's git queue either: switching the scope or the
// file filter back and forth can land the older, slower answer last.
let refreshLogSeq = 0
// Same for branches and stashes: an App branch-switch effect and an action's
// own refresh can overlap on the same repo.
let refreshBranchesSeq = 0
let refreshStashesSeq = 0

export const useRepoStore = create<RepoState>((set, get) => ({
  currentRepoPath: null,
  recentRepos: [],
  repoGroups: [],
  repoTabBadges: {},
  repoViewContext: {},
  saveViewContext: (path, context) => set(({ repoViewContext }) => {
    // 按最近使用顺序保留 16 个仓库，避免缓存文件内容或完整提交列表。
    const next = { ...repoViewContext }
    delete next[path]
    next[path] = { ...repoViewContext[path], ...context }
    // 历史视图可淘汰，未提交的草稿必须保留。
    const cached = Object.keys(next).filter((key) => !next[key].commit)
    if (cached.length > 16) delete next[cached[0]]
    return { repoViewContext: next }
  }),
  recentRepoCheckedAt: {},
  recentRepoChecks: {},
  selectedRepoPaths: [],
  batchUpdateResults: {},
  isBatchUpdating: false,
  status: null,
  lockedFiles: [],
  branches: [],
  remoteBranches: [],
  forcePushPrompt: null,
  pushPreview: null,
  pushActivity: null,
  mergeActivity: null,
  switchBlocked: null,
  worktreeBlocked: null,
  branchStashHint: null,
  log: [],
  historyFocus: null,
  fileInsight: null,
  rebasePlannerOpen: false,
  stashes: [],
  view: 'changes',
  leaveViewGuard: null,
  selectedFile: null,
  workingDiff: null,
  diffText: '',
  diffLoading: false,
  conflictContent: null,
  selectedCommit: null,
  commitDiffText: '',
  lastFetchedAt: null,
  logPath: null,
  logBranch: null,
  logScope: 'branch',
  isBusy: false,
  isHunkBusy: false,
  error: null,
  commitSummary: '',
  commitDescription: '',
  setCommitDraft: (draft) =>
    set((state) => ({
      commitSummary: draft.summary ?? state.commitSummary,
      commitDescription: draft.description ?? state.commitDescription
    })),

  loadRecentRepos: async () => {
    applyRecentData(set, await window.api.recentRepos.list())
    if (useAppSettingsStore.getState().settings?.autoRefreshRepos ?? true) void get().scanRecentRepos()
  },

  // Fire-and-forget background scan — runs a real `git fetch` against every
  // recent repo (throttled) so the commit counts against origin/<default> are
  // current, without blocking the recent-repos list from rendering. The fetch
  // only moves remote-tracking refs; no working tree is touched.
  scanRecentRepos: async () => {
    const generation = ++recentRepoScanGeneration
    // Scanned in the order the cards are actually rendered (folders first, in
    // their own order, then the loose ones) — `recentRepos` alone is the file's
    // order, which stopped matching the screen once folders existed, so results
    // appeared to land at random.
    const repos = displayOrderedRepos(get()).filter((r) => !r.missing)
    if (repos.length === 0) return

    set((state) => {
      const checking: Record<string, RepoUpdateStatus> = { ...state.recentRepoChecks }
      for (const repo of repos) checking[repo.path] = checkingPlaceholder()
      return { recentRepoChecks: checking }
    })

    recentScanInFlight = true
    try {
      await scanReposForUpdates(
        repos.map((r) => r.path),
        (path, check) => {
          if (generation !== recentRepoScanGeneration) return
          set((state) => checkedRepo(state, path, check))
        }
      )
    } finally {
      if (generation === recentRepoScanGeneration) recentScanInFlight = false
    }
  },

  refreshRecentRepoChecks: async (options) => {
    if (recentScanInFlight || quietRefreshInFlight || get().isBatchUpdating || get().currentRepoPath) return
    const repos = displayOrderedRepos(get()).filter((r) => !r.missing)
    if (repos.length === 0) return
    const paths = options?.visible && !options.fetch
      ? localCheckPaths(get().recentRepos.filter((r) => !r.missing).map((r) => r.path), options.visible, get().recentRepoCheckedAt, Date.now())
      : repos.map((r) => r.path)
    quietRefreshInFlight = true
    const generation = recentRepoScanGeneration
    try {
      // No remote: a fetch has nothing to bring, the local check is the answer.
      const fetchable = options?.fetch
        ? await reposNeedingFetch(paths.filter((p) => get().recentRepoChecks[p]?.state !== 'noRemote'))
        : null
      await runWithConcurrency(
        paths,
        async (path) => {
          const current = get().recentRepoChecks[path]
          // A row still waiting on its first real answer belongs to the scan.
          if (current?.state === 'checking' || current?.refreshing) return
          // A failed fetch is only re-judged by another fetch; a local pass
          // would flip the row between "error" and stale counts every tick.
          if (current?.state === 'failed' && !options?.fetch) return
          const fetch = Boolean(fetchable?.has(path))
          let check: RepoUpdateStatus
          try {
            check = await checkRepoUpdate(path, fetch)
          } catch {
            // A transient failure (file lock, network blip) keeps the last good answer.
            return
          }
          if (generation !== recentRepoScanGeneration || recentScanInFlight) return
          set((state) => checkedRepo(state, path, check))
        },
        options?.fetch ? 4 : 6
      )
    } finally {
      quietRefreshInFlight = false
    }
  },

  openWorkspace: async (id) => {
    const group = get().repoGroups.find((g) => g.id === id)
    const target = group && pickWorkspaceTargetRepo(group, get().recentRepos)
    if (!target) return false
    await get().openRepository(target.path)
    return true
  },

  reorderGroupRepo: async (id, fromPath, toPath) => {
    const group = get().repoGroups.find((g) => g.id === id)
    if (!group) return
    const repoOrder = orderedGroupRepos(group, get().recentRepos).map((r) => r.path)
    const from = repoOrder.indexOf(fromPath)
    const to = repoOrder.indexOf(toPath)
    if (from < 0 || to < 0 || from === to) return
    repoOrder.splice(to, 0, ...repoOrder.splice(from, 1))
    await get().updateRepoGroup(id, { repoOrder })
  },

  createRepoGroup: (name, color) => changeGroup(set, window.api.recentRepos.createGroup(name, color)),
  updateRepoGroup: (id, patch) => changeGroup(set, window.api.recentRepos.updateGroup(id, patch)),
  setRepoGroupRepos: (id, paths) => changeGroup(set, window.api.recentRepos.setGroupRepos(id, paths)),
  renameRepoGroup: (id, name) => changeGroup(set, window.api.recentRepos.renameGroup(id, name)),
  deleteRepoGroup: (id) => changeGroup(set, window.api.recentRepos.deleteGroup(id)),
  moveRepoToGroup: (path, groupId) => changeGroup(set, window.api.recentRepos.setRepoGroup(path, groupId)),

  // Pure UI state, but persisted so a collapsed folder stays collapsed across
  // restarts — hence an IPC round-trip rather than local state.
  toggleRepoGroupCollapsed: async (id: string) => {
    const group = get().repoGroups.find((g) => g.id === id)
    if (!group) return
    await changeGroup(set, window.api.recentRepos.setGroupCollapsed(id, !group.collapsed))
  },

  addRecentRepositories: async (paths: string[]) => {
    if (paths.length === 0) return
    applyRecentData(set, await window.api.recentRepos.addMany(paths))
    void get().scanRecentRepos()
  },

  removeRecentRepo: async (path: string) => {
    const data = await window.api.recentRepos.remove(path)
    set((state) => {
      const recentRepoChecks = { ...state.recentRepoChecks }
      delete recentRepoChecks[path]
      const recentRepoCheckedAt = { ...state.recentRepoCheckedAt }
      delete recentRepoCheckedAt[path]
      const batchUpdateResults = { ...state.batchUpdateResults }
      delete batchUpdateResults[path]
      return {
        recentRepos: data.repos,
        repoGroups: data.groups,
        recentRepoCheckedAt,
        recentRepoChecks,
        batchUpdateResults,
        selectedRepoPaths: state.selectedRepoPaths.filter((p) => p !== path)
      }
    })
  },

  openRepository: async (chosen, workspaceId) => {
    const generation = ++repoOpenGeneration
    invalidateWorkingDiff()
    set({ isBusy: true, error: null })
    try {
      // A subfolder opens its repository: git names files from the top one.
      const path = await window.api.git.repositoryRoot(chosen)
      if (!path) throw new Error(getT().stores.notARepo(chosen))
      if (generation !== repoOpenGeneration) return
      autoStageSkipped.delete(path)

      // 先验证 Git 根目录并加入工作区，再更新最近记录，让首次打开也记住目标标签。
      if (workspaceId) {
        const group = get().repoGroups.find((g) => g.id === workspaceId)
        if (group && !group.repoOrder.some((p) => pathKey(p) === pathKey(path))) {
          await window.api.recentRepos.setGroupRepos(workspaceId, [...group.repoOrder, path])
          if (generation !== repoOpenGeneration) return
        }
      }
      const recentData = await window.api.recentRepos.add(path)
      await window.api.settings.setLastRepositoryPath(path)
      const lockedFiles = await loadRepositoryLocks(path)
      if (generation !== repoOpenGeneration) return
      // Another repo's status, branches and log would otherwise stay on screen
      // (and drive clicks, such as opening its first file) until this one loads.
      const switching = get().currentRepoPath !== path
      const previous = rememberRepo(get())
      const { view: savedView, history: saved, commit } = get().repoViewContext[path] ?? {}
      if (!switching) {
        // Reopening the active repository in place refreshes it without
        // evicting the cached pages of the other workspace tabs.
        if (!get().currentRepoPath || snapshotRepoPath !== path) repoDataSnapshots.clear()
        snapshotRepoPath = path
      } else {
        const leavingPath = get().currentRepoPath
        if (snapshotRepoPath !== leavingPath) repoDataSnapshots.clear()
        if (leavingPath) saveRepoDataSnapshot(leavingPath, get())
      }
      const cached = switching && snapshotRepoPath !== path ? repoDataSnapshots.get(path) : undefined
      if (cached) {
        // Keep recently used snapshots from being evicted first.
        repoDataSnapshots.delete(path)
        repoDataSnapshots.set(path, cached)
      }
      snapshotRepoPath = path
      useWorkbenchLayoutStore.getState().switchRepo(path)
      set({
        ...(switching && !cached
          ? { status: null, branches: [], remoteBranches: [], log: [], stashes: [], forcePushPrompt: null, pushPreview: null, commitDiffText: '' }
          : {}),
        ...(cached
          ? {
              status: cached.status,
              branches: cached.branches,
              remoteBranches: cached.remoteBranches,
              log: cached.log,
              stashes: cached.stashes,
              forcePushPrompt: null,
              pushPreview: null
            }
          : {}),
        currentRepoPath: path,
        recentRepos: recentData.repos,
        repoGroups: recentData.groups,
        ...previous,
        view: savedView ?? 'changes',
        lockedFiles,
        selectedFile: cached?.selectedFile ?? null,
        workingDiff: null,
        diffText: cached?.diffText ?? '',
        diffLoading: false,
        conflictContent: cached?.conflictContent ?? null,
        selectedCommit: cached?.selectedCommit ?? null,
        commitDiffText: cached?.commitDiffText ?? '',
        lastFetchedAt: cached?.lastFetchedAt ?? null,
        logPath: cached?.logPath ?? saved?.logPath ?? null,
        logBranch: cached?.logBranch ?? saved?.logBranch ?? null,
        logScope: cached?.logScope ?? saved?.logScope ?? 'branch',
        historyFocus: null,
        fileInsight: null,
        rebasePlannerOpen: false,
        commitSummary: commit?.summary ?? '',
        commitDescription: commit?.description ?? '',
        switchBlocked: null,
        worktreeBlocked: null,
        branchStashHint: null
      })
      await Promise.all([get().refreshStatus(), get().refreshBranches(), get().refreshLog()])
      // Refresh the restored diff only after status has caught up, so the right
      // pane does not render a diff computed from stale cached status.
      if (cached?.selectedFile && get().currentRepoPath === path) await get().refreshSelectedFile()
    } catch (err) {
      if (generation !== repoOpenGeneration) return
      set({ error: describeError(err) })
    } finally {
      if (generation === repoOpenGeneration) set({ isBusy: false })
    }
  },

  createRepository: async (path, options = {}) => {
    set({ isBusy: true, error: null })
    try {
      await window.api.git.init(path)
      // Publishing needs a commit, so it implies the first one.
      if (options.initialCommit || options.publish) await window.api.git.initialCommit(path)
      await get().openRepository(path)
      if (options.publish) set({ publishPrompt: true })
    } catch (err) {
      const message = describeError(err)
      // The repository exists even if the first commit was refused (a
      // sensitive file in block mode): open it so the user can fix that.
      // Opening clears the error, so the reason is set after it.
      if (get().currentRepoPath !== path)
        await get()
          .openRepository(path)
          .catch(() => undefined)
      set({ error: message, isBusy: false })
    }
  },

  publishPrompt: false,
  clearPublishPrompt: () => set({ publishPrompt: false }),

  cloneRepository: async (url: string, destination: string, options?: { upstreamUrl?: string; upstreamBranch?: string }) => {
    set({ isBusy: true, error: null })
    try {
      const outcome = await window.api.git.clone(url, destination)
      // Cancelling is not a failure: no error banner, and nothing to open. The
      // success path leaves isBusy to openRepository's finally, so the cancel
      // path has to clear it itself.
      if (outcome.status === 'cancelled') {
        set({ isBusy: false })
        return 'cancelled'
      }
      // A fork's clone: link the original before opening, so its branches are
      // in the first branch list. The clone itself worked either way, so a
      // failure here opens the repository and says what is missing.
      let upstreamError: string | null = null
      if (options?.upstreamUrl) {
        await window.api.git.addUpstreamRemote(destination, options.upstreamUrl, options.upstreamBranch).catch((err: unknown) => {
          upstreamError = describeError(err)
        })
      }
      await get().openRepository(destination)
      // A clone is a full fetch — "never fetched" would be wrong right after it.
      if (get().currentRepoPath === destination) {
        set({ lastFetchedAt: Date.now() })
        if (upstreamError) set({ error: getT().clone.upstreamFailed(upstreamError) })
      }
      return 'ok'
    } catch (err) {
      set({ error: describeError(err), isBusy: false })
      return 'failed'
    }
  },

  cancelClone: async (destination: string) => {
    await window.api.git.cancelClone(destination)
  },

  reorganizeRepositories: async (rootPath, confirmedMoves) => {
    const errorBefore = get().error
    const result = await window.api.repoOrganize.apply(rootPath, confirmedMoves)
    const follow = (path: string): string => {
      const move = result.moved.find(({ from }) => pathKey(from) === pathKey(path) || isInsidePath(from, path))
      if (!move) return path
      const suffix = path.replace(/\\/g, '/').slice(pathKey(move.from).length)
      return joinPath(move.to, move.to.includes('\\') ? suffix.replace(/\//g, '\\') : suffix)
    }
    const followKeys = <T,>(record: Record<string, T>): Record<string, T> =>
      Object.fromEntries(Object.entries(record).map(([path, value]) => [follow(path), value]))

    set((state) => ({
      recentRepos: result.recent.repos,
      repoGroups: result.recent.groups,
      repoTabBadges: followKeys(state.repoTabBadges),
      repoViewContext: followKeys(state.repoViewContext),
      recentRepoCheckedAt: followKeys(state.recentRepoCheckedAt),
      recentRepoChecks: followKeys(state.recentRepoChecks),
      batchUpdateResults: followKeys(state.batchUpdateResults),
      selectedRepoPaths: state.selectedRepoPaths.map(follow)
    }))

    // The open repository follows in place: reopening it would leave Settings,
    // and anything still in flight for the old path must be dropped.
    const current = get().currentRepoPath
    if (current && follow(current) !== current) {
      // A background refresh that ran between the rename and now failed on the
      // old path; its "folder is gone" error says nothing about the repository.
      repoOpenGeneration++
      useWorkbenchLayoutStore.getState().moveRepo(current, follow(current))
      set({ currentRepoPath: follow(current), error: errorBefore })
      await window.api.settings.setLastRepositoryPath(follow(current))
      await Promise.all([get().refreshStatus(), get().refreshBranches(), get().refreshLog()])
    }
    return result
  },

  closeRepository: () => {
    repoOpenGeneration++
    invalidateWorkingDiff()
    const closedPath = get().currentRepoPath
    if (closedPath) autoStageSkipped.delete(closedPath)
    clearRepoDataSnapshots()
    useWorkbenchLayoutStore.getState().switchRepo(null)
    void window.api.settings.setLastRepositoryPath(null)
    set({
      ...rememberRepo(get()),
      // An open still loading would leave the start screen disabled: its
      // finally only clears isBusy for the current generation.
      isBusy: false,
      currentRepoPath: null,
      status: null,
      lockedFiles: [],
      branches: [],
      remoteBranches: [],
      forcePushPrompt: null,
      pushPreview: null,
      switchBlocked: null,
      worktreeBlocked: null,
      branchStashHint: null,
      log: [],
      stashes: [],
      selectedFile: null,
      workingDiff: null,
      diffText: '',
      conflictContent: null,
      selectedCommit: null,
      commitDiffText: '',
      logPath: null,
      logBranch: null,
      historyFocus: null,
      fileInsight: null,
      rebasePlannerOpen: false,
      commitSummary: '',
      commitDescription: ''
    })
  },

  refreshStatus: async (options) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    const path = currentRepoPath
    const generation = repoOpenGeneration
    const current = (): boolean => generation === repoOpenGeneration && get().currentRepoPath === path
    const active = statusFlight
    if (options?.background && active && active.path === path && active.generation === generation) {
      return active.done
    }

    const seq = ++statusRequestSeq
    const flight: NonNullable<typeof statusFlight> = { path, generation, done: Promise.resolve() }
    statusFlight = flight
    flight.done = (async () => {
      try {
        let status = await window.api.git.status(path)
        if (!current() || seq < statusAppliedSeq) return

        // A tracked edit starts staged; a new (untracked) file stays out. The
        // user can still unstage a file by hand: those paths stay unstaged until
        // they are staged or leave the status list.
        const skipped = autoStageSkipped.get(path)
        if (skipped) {
          const entriesByPath = new Map(status.entries.map((entry) => [entry.path, entry]))
          for (const skippedPath of skipped) {
            const entry = entriesByPath.get(skippedPath)
            if (!entry || entry.index === '?' || entry.worktree === ' ') skipped.delete(skippedPath)
          }
          if (skipped.size === 0) autoStageSkipped.delete(path)
        }
        if (!status.operation && !status.mergeInProgress) {
          const locked = new Set(get().lockedFiles)
          const stageable = status.entries.filter(
            (entry) =>
              entry.index !== '?' &&
              entry.worktree !== ' ' &&
              !isConflicted(entry) &&
              !locked.has(entry.path) &&
              !(skipped?.has(entry.path) ?? false)
          )
          if (stageable.length > 0) {
            try {
              await window.api.git.stage(
                stageable.map((entry) => entry.path),
                path
              )
              if (!current()) return
              status = await window.api.git.status(path)
            } catch (err) {
              if (current()) set({ error: describeError(err) })
            }
          }
        }
        if (!current() || seq < statusAppliedSeq) return
        statusAppliedSeq = seq
        if (!sameRepoStatus(get().status, status) || !get().repoTabBadges[path]) {
          set({ status, repoTabBadges: tabBadges(get(), path, status) })
        }
      } catch (err) {
        if (!current() || seq < statusAppliedSeq) return
        set({ error: describeError(err) })
      } finally {
        if (statusFlight === flight) statusFlight = undefined
      }
    })()
    return flight.done
  },

  refreshBranches: async () => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    const path = currentRepoPath
    const generation = repoOpenGeneration
    const request = ++refreshBranchesSeq
    const stale = (): boolean => request !== refreshBranchesSeq || generation !== repoOpenGeneration || get().currentRepoPath !== path
    try {
      const [branches, remote] = await Promise.all([
        window.api.git.branches(path),
        window.api.git.remoteBranches(path).catch(() => [] as string[])
      ])
      if (stale()) return
      set({ branches, remoteBranches: remote })
    } catch (err) {
      if (stale()) return
      set({ error: describeError(err) })
    }
  },

  refreshLog: async () => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    const path = currentRepoPath
    const generation = repoOpenGeneration
    const request = ++refreshLogSeq
    const stale = (): boolean => request !== refreshLogSeq || generation !== repoOpenGeneration || get().currentRepoPath !== path
    try {
      // Keeps a deeper load (from focusing an old commit) instead of shrinking back.
      const limit = Math.max(GRAPH_LOG_LIMIT, get().log.length, get().repoViewContext[path]?.history?.limit ?? 0)
      const { logPath, logScope, logBranch } = get()
      const log = await window.api.git.graphLog(
        path,
        limit,
        logPath ?? undefined,
        logScope === 'all' && !logBranch,
        logBranch ?? undefined
      )
      if (stale()) return
      set({ log })
    } catch (err) {
      if (stale()) return
      set({ error: describeError(err) })
    }
  },

  refreshStashes: async () => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    const path = currentRepoPath
    const generation = repoOpenGeneration
    const request = ++refreshStashesSeq
    const stale = (): boolean => request !== refreshStashesSeq || generation !== repoOpenGeneration || get().currentRepoPath !== path
    try {
      const stashes = await window.api.git.stashList(path)
      if (stale()) return
      set({ stashes })
    } catch (err) {
      if (stale()) return
      set({ error: describeError(err) })
    }
  },

  leaveView: (leave) => {
    // Asked once: from here on the view is free to go.
    const go = (): void => {
      set({ leaveViewGuard: null })
      leave()
    }
    if (!get().leaveViewGuard?.(go)) go()
  },

  setView: (view) => {
    if (get().leaveViewGuard && view !== get().view) {
      get().leaveView(() => get().setView(view))
      return
    }
    set({ view })
    if (view === 'stash') get().refreshStashes()
    // Files edited in another program show up now, not at the next poll tick
    // (the Stash view also gates its button on there being changes).
    if (view === 'changes' || view === 'stash') void get().refreshStatus({ background: true })
  },

  selectFile: async (path: string, staged: boolean) => {
    const { currentRepoPath, status } = get()
    if (!currentRepoPath) return
    const repoPath = currentRepoPath
    const generation = repoOpenGeneration
    const request = ++selectFileSeq

    const entry = status?.entries.find((e) => e.path === path)
    const conflicted = entry ? isConflicted(entry) : false
    set({
      selectedFile: { path, staged, conflicted },
      workingDiff: null,
      diffText: '',
      diffLoading: true,
      conflictContent: null
    })

    const stillCurrent = (): boolean => {
      const selected = get().selectedFile
      return (
        request === selectFileSeq &&
        generation === repoOpenGeneration &&
        get().currentRepoPath === repoPath &&
        selected?.path === path &&
        selected.staged === staged
      )
    }

    try {
      const view = await readFileView(repoPath, path, staged, entry)
      if (!stillCurrent()) return
      set({ ...view, workingDiff: 'diffText' in view ? view.workingDiff ?? null : null, diffLoading: false })
    } catch (err) {
      if (!stillCurrent()) return
      set({ error: describeError(err), diffLoading: false })
    }
  },

  refreshSelectedFile: async () => {
    const { currentRepoPath, status, selectedFile } = get()
    // 正在读取新选中的文件时不要插队：否则会递增请求号，取消这次选中并多发一次读取。
    if (!currentRepoPath || !selectedFile || !status || get().diffLoading) return
    const repoPath = currentRepoPath
    const generation = repoOpenGeneration
    const request = ++selectFileSeq
    const path = selectedFile.path
    const entry = status.entries.find((e) => e.path === path)
    if (!entry) {
      set({ selectedFile: null, workingDiff: null, diffText: '', diffLoading: false, conflictContent: null })
      return
    }

    const conflicted = isConflicted(entry)
    // A file staged or unstaged outside the app changed section: follow it so
    // the diff still matches the entry the list shows as selected.
    const { staged: stagedList, unstaged } = splitStatus(status)
    const inStaged = stagedList.some((e) => e.path === path)
    const inUnstaged = unstaged.some((e) => e.path === path)
    const staged = conflicted ? false : selectedFile.staged ? inStaged || !inUnstaged : inUnstaged ? false : inStaged
    const slotChanged = selectedFile.staged !== staged || selectedFile.conflicted !== conflicted

    const stillCurrent = (): boolean => {
      const selected = get().selectedFile
      return (
        request === selectFileSeq &&
        generation === repoOpenGeneration &&
        get().currentRepoPath === repoPath &&
        selected?.path === path
      )
    }

    try {
      const view = await readFileView(repoPath, path, staged, entry)
      if (!stillCurrent()) return
      const current = get()
      if ('conflictContent' in view) {
        if (slotChanged) {
          set({
            selectedFile: { path, staged, conflicted },
            workingDiff: null,
            diffText: '',
            conflictContent: view.conflictContent,
            diffLoading: false
          })
        } else if (current.conflictContent !== view.conflictContent) {
          set({ conflictContent: view.conflictContent, diffLoading: false })
        } else if (current.diffLoading) {
          set({ diffLoading: false })
        }
      } else if (slotChanged || current.diffText !== view.diffText || current.workingDiff !== (view.workingDiff ?? null) || current.conflictContent !== null) {
        set({
          ...(slotChanged ? { selectedFile: { path, staged, conflicted } } : {}),
          diffText: view.diffText,
          workingDiff: view.workingDiff ?? null,
          conflictContent: null,
          diffLoading: false
        })
      } else if (current.diffLoading) {
        set({ diffLoading: false })
      }
    } catch (err) {
      if (!stillCurrent()) return
      set({ error: describeError(err), diffLoading: false })
    }
  },

  clearSelectedFile: () => {
    set({ selectedFile: null, workingDiff: null, diffText: '', diffLoading: false, conflictContent: null })
  },

  stagePaths: async (paths: string[]) => {
    const { currentRepoPath, lockedFiles } = get()
    if (!currentRepoPath) return
    const locked = new Set(lockedFiles)
    const allowed = paths.filter((p) => !locked.has(p))
    if (allowed.length === 0) return
    try {
      await window.api.git.stage(allowed, currentRepoPath)
      for (const path of allowed) invalidateWorkingDiff(currentRepoPath, path)
      const skipped = autoStageSkipped.get(currentRepoPath)
      for (const p of allowed) skipped?.delete(p)
      await get().refreshStatus()
    } catch (err) {
      set({ error: describeError(err) })
    }
  },

  unstagePaths: async (paths: string[]) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    try {
      await window.api.git.unstage(paths, currentRepoPath)
      for (const path of paths) invalidateWorkingDiff(currentRepoPath, path)
      const skipped = autoStageSkipSet(currentRepoPath)
      for (const p of paths) skipped.add(p)
      await get().refreshStatus()
    } catch (err) {
      set({ error: describeError(err) })
    }
  },

  saveWorkingFile: async (repoPath, path, original, text) => {
    // 比较未经换行转换的原文，外部编辑、删除或切换分支后不覆盖磁盘。
    const disk = await window.api.fs.readRepoFile(repoPath, path, new TextEncoder().encode(original).length + 1)
    if (disk !== original || get().currentRepoPath !== repoPath) throw new Error(getT().actions.fileChangedOnDisk)
    await window.api.fs.writeRepoFile(repoPath, path, text)
    invalidateWorkingDiff(repoPath, path)
    if (get().currentRepoPath !== repoPath) return
    // 直接编辑只写工作区，保留用户此前挑选的暂存内容。
    autoStageSkipSet(repoPath).add(path)
    await get().refreshStatus()
    const selected = get().selectedFile
    if (get().currentRepoPath === repoPath && selected?.path === path && !selected.staged) await get().refreshSelectedFile()
  },

  stageEditedFile: async (repoPath, path) => {
    if (get().currentRepoPath !== repoPath) return false
    try {
      const entry = (await window.api.git.status(repoPath)).entries.find((item) => item.path === path)
      // Only an edit to a file Git already tracks is staged by default; a new
      // (untracked) file waits for the user to stage it. Locked files never stage.
      if (!entry || entry.index === '?' || get().lockedFiles.includes(path)) return false
      await window.api.git.stage([path], repoPath)
      invalidateWorkingDiff(repoPath, path)
      autoStageSkipped.get(repoPath)?.delete(path)
      await get().refreshStatus()
      return true
    } catch (err) {
      set({ error: describeError(err) })
      return false
    }
  },

  lockFiles: async (paths: string[]) => {
    const { currentRepoPath, lockedFiles, status } = get()
    if (!currentRepoPath || paths.length === 0) return
    const next = Array.from(new Set([...lockedFiles, ...paths]))
    try {
      const saved = await window.api.git.setLockedFiles(next, currentRepoPath)
      set({ lockedFiles: saved })
    } catch (err) {
      set({ error: describeError(err) })
      return
    }
    const stagedSet = new Set(splitStatus(status).staged.map((e) => e.path))
    const toUnstage = paths.filter((p) => stagedSet.has(p))
    if (toUnstage.length > 0) {
      try {
        await window.api.git.unstage(toUnstage, currentRepoPath)
        for (const path of toUnstage) invalidateWorkingDiff(currentRepoPath, path)
        const skipped = autoStageSkipSet(currentRepoPath)
        for (const p of toUnstage) skipped.add(p)
        await get().refreshStatus()
      } catch (err) {
        set({ error: describeError(err) })
      }
    }
  },

  unlockFiles: async (paths: string[]) => {
    const { currentRepoPath, lockedFiles } = get()
    if (!currentRepoPath || paths.length === 0) return
    const removing = new Set(paths)
    const next = lockedFiles.filter((p) => !removing.has(p))
    try {
      const saved = await window.api.git.setLockedFiles(next, currentRepoPath)
      set({ lockedFiles: saved })
    } catch (err) {
      set({ error: describeError(err) })
    }
  },

  discardPaths: async (paths: string[]) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    try {
      await window.api.git.discard(paths, currentRepoPath)
      for (const path of paths) invalidateWorkingDiff(currentRepoPath, path)
      set({ selectedFile: null, workingDiff: null, diffText: '' })
      await get().refreshStatus()
    } catch (err) {
      set({ error: describeError(err) })
    }
  },

  ignorePatterns: async (patterns, paths, shouldStopTracking) => {
    const { currentRepoPath, lockedFiles } = get()
    if (!currentRepoPath) return
    const blocked = paths.filter((path) => lockedFiles.includes(path))
    if (blocked.length > 0) {
      set({ error: getT().stores.lockedFilesBlocked(blocked.join(', ')) })
      return
    }
    set({ isBusy: true, error: null })
    try {
      const result = await window.api.git.addToGitIgnore(currentRepoPath, patterns)
      if (!result.success) throw new Error(result.message)
      if (shouldStopTracking && paths.length > 0) {
        const tracked = await window.api.git.stopTracking(currentRepoPath, paths)
        if (!tracked.success) throw new Error(tracked.message)
      }
      set({ selectedFile: null, workingDiff: null, diffText: '' })
      await get().refreshStatus()
    } catch (err) {
      set({ error: describeError(err) })
    } finally {
      set({ isBusy: false })
    }
  },

  resolveCaseCollision: async (keepPath, source) => {
    const { currentRepoPath, lockedFiles, status } = get()
    if (!currentRepoPath) return false
    const collision = status?.caseCollisions?.find((item) => item.versions.some((version) => version.path.toLowerCase() === keepPath.toLowerCase()))
    const touched = Array.from(new Set([keepPath, source, ...(collision?.versions.map((version) => version.path) ?? [])]))
    const blocked = touched.filter((path) => lockedFiles.includes(path))
    if (blocked.length > 0) {
      set({ error: getT().stores.lockedFilesBlocked(blocked.join(', ')) })
      return false
    }
    set({ isBusy: true, error: null })
    try {
      await window.api.git.resolveCaseCollision(currentRepoPath, keepPath, source)
      set({ selectedFile: null, workingDiff: null, diffText: '' })
      await get().refreshStatus()
      return true
    } catch (err) {
      set({ error: describeError(err) })
      return false
    } finally {
      set({ isBusy: false })
    }
  },

  publishRepository: async (input) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return null
    set({ isBusy: true, error: null })
    try {
      const result = await window.api.github.publishRepository(currentRepoPath, input)
      set({ lastFetchedAt: Date.now() })
      return result
    } catch (err) {
      set({ error: describeError(err) })
      return null
    } finally {
      // Also after a failed push: the repository and origin may already exist.
      await Promise.all([get().refreshStatus(), get().refreshBranches(), get().refreshLog()])
      set({ isBusy: false })
    }
  },

  commitChanges: async (summary: string, description: string, expected?: CommitTarget, api = window.api, pushAfterCommit?: boolean) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    set({ isBusy: true, error: null })
    try {
      // Never commit onto a branch that would refuse the push: the commit
      // would be stranded locally, ahead of a remote it can never reach.
      // An approved commit asks git for the branch: the store's copy can lag
      // a checkout made in a terminal while the card waited.
      const liveStatus = expected ? await window.api.git.status(currentRepoPath) : get().status
      const lockedSet = new Set(get().lockedFiles)
      if (lockedSet.size > 0) {
        const candidatePaths = Array.from(new Set([...(expected?.paths ?? []), ...splitStatus(liveStatus).staged.map((e) => e.path)]))
        const lockedInCommit = candidatePaths.filter((p) => lockedSet.has(p))
        if (lockedInCommit.length > 0) {
          set({ error: getT().stores.lockedFilesBlocked(lockedInCommit.join(', ')) })
          return
        }
      }

      const block = await directPushBlock(liveStatus)
      if (block) {
        const { branch, rules } = block
        set({ error: getT().stores.protectedBranchBlocked(branch, rules.requiresPullRequest, (rules.requiredChecks ?? []).join(', ')) })
        return
      }

      const generation = repoOpenGeneration
      await api.git.commit(summary, description, currentRepoPath, expected)
      set({ selectedFile: null, workingDiff: null, diffText: '' })
      await Promise.all([get().refreshStatus(), get().refreshLog()])

      if (pushAfterCommit ?? useAppSettingsStore.getState().settings?.commitAndPush) {
        // Read from the repo committed to: the store's status is whichever
        // repo is open now, and the user may have switched during the commit.
        const status = await window.api.git.status(currentRepoPath)
        if (status.branch) {
          try {
            await api.git.push(currentRepoPath, status.branch, !status.upstream)
            set({ lastFetchedAt: Date.now() })
            await Promise.all([get().refreshStatus(), get().refreshBranches()])
          } catch (err) {
            if (isHistoryRewritten(err)) {
              if (generation === repoOpenGeneration) set({ forcePushPrompt: { branch: status.branch } })
            }
            else set({ error: getT().stores.pushFailedAfterCommit(describeError(err)) })
          }
        }
      }
    } catch (err) {
      set({ error: describeError(err) })
    } finally {
      set({ isBusy: false })
    }
  },

  undoLastCommit: async (expectedHash?: string, api = window.api) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return false
    set({ isBusy: true, error: null })
    try {
      if (expectedHash) await api.git.undoUnpublishedCommit(currentRepoPath, expectedHash)
      else await api.git.resetSoftHead(currentRepoPath)
      selectCommitSeq++
      set({ selectedFile: null, workingDiff: null, diffText: '', selectedCommit: null, commitDiffText: '' })
      await Promise.all([get().refreshStatus(), get().refreshLog()])
      return true
    } catch (err) {
      set({ error: describeError(err) })
      return false
    } finally {
      set({ isBusy: false })
    }
  },

  amendCommit: async (summary?: string, description?: string) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    set({ isBusy: true, error: null })
    try {
      await window.api.git.commitAmend(currentRepoPath, summary, description)
      set({ selectedFile: null, workingDiff: null, diffText: '' })
      await Promise.all([get().refreshStatus(), get().refreshLog()])
    } catch (err) {
      set({ error: describeError(err) })
    } finally {
      set({ isBusy: false })
    }
  },

  applyHunk: async (path, hunkIndex, action) => {
    const { currentRepoPath, selectedFile, isHunkBusy, lockedFiles } = get()
    if (!currentRepoPath) return
    if (action === 'stage' && lockedFiles.includes(path)) return
    // hunkIndex refers to the diff the user is looking at. While a previous apply
    // is still refreshing, that diff is about to change — a second click would
    // resolve the index against the new diff and stage the wrong hunk.
    if (isHunkBusy) return
    const generation = repoOpenGeneration
    // 只校验点击时看到的差异，切换选择不能绕过校验。
    const stagedDiff = action === 'unstage'
    const expectedDiffText = get().diffText
    if (get().diffLoading || selectedFile?.path !== path || selectedFile.staged !== stagedDiff) return
    set({ isHunkBusy: true })
    try {
      const diffText = await window.api.git.diff(path, currentRepoPath, stagedDiff)
      if (generation !== repoOpenGeneration || get().currentRepoPath !== currentRepoPath) return
      if (expectedDiffText !== diffText) {
        invalidateWorkingDiff(currentRepoPath, path)
        const current = get().selectedFile
        if (current?.path === path && current.staged === stagedDiff) await get().selectFile(path, stagedDiff)
        throw new Error(getT().stores.fileChangedSinceDiff)
      }
      const parsed = parseFileDiff(diffText)
      if (!parsed) throw new Error(getT().stores.cannotReadHunks)
      const patch = extractHunkPatch(parsed, hunkIndex, action !== 'stage')
      if (!patch.trim()) throw new Error(getT().stores.invalidHunk)
      invalidateWorkingDiff(currentRepoPath, path)
      await window.api.git.applyPatch(currentRepoPath, patch, action !== 'discard', action !== 'stage')
      invalidateWorkingDiff(currentRepoPath, path)
      // A hunk decision is deliberate: leave the remaining hunks of that file
      // alone until the file is fully staged or discarded.
      autoStageSkipSet(currentRepoPath).add(path)
      await get().refreshStatus()
      // Another file clicked, or another repo opened, meanwhile: keep that selection.
      if (generation !== repoOpenGeneration || get().currentRepoPath !== currentRepoPath || get().selectedFile?.path !== path) return
      const { staged, unstaged } = splitStatus(get().status)
      const stillUnstaged = unstaged.some((entry) => entry.path === path)
      const stillStaged = staged.some((entry) => entry.path === path)
      if (!stillUnstaged && !stillStaged) {
        set({ selectedFile: null, workingDiff: null, diffText: '' })
        return
      }
      const viewStaged = stillStaged && (action === 'unstage' || !stillUnstaged)
      await get().selectFile(path, viewStaged)
    } catch (err) {
      if (generation === repoOpenGeneration) set({ error: describeError(err) })
      throw err
    } finally {
      set({ isHunkBusy: false })
    }
  },

  fetchRecentRepo: async (path: string) => {
    set({ isBusy: true, error: null })
    try {
      await window.api.git.fetch(path)
      const check = await checkRepoUpdate(path, false)
      set((state) => checkedRepo(state, path, check))
      if (get().currentRepoPath === path) await get().refreshStatus()
    } catch (err) {
      set({ error: describeError(err) })
    } finally {
      set({ isBusy: false })
    }
  },

  pullRecentRepo: async (path: string) => {
    set({ isBusy: true, error: null })
    try {
      const result = await window.api.git.pull(path)
      // git prints "CONFLICT (content): …" to stdout, not stderr.
      if (result.exitCode !== 0 && !/conflict/i.test(`${result.stdout}\n${result.stderr}`)) {
        throw new Error(result.stderr.trim() || getT().stores.pullFailed)
      }
      const check = await checkRepoUpdate(path, false)
      set((state) => checkedRepo(state, path, check))
      if (get().currentRepoPath === path) {
        await Promise.all([get().refreshStatus(), get().refreshLog()])
      }
    } catch (err) {
      set({ error: describeError(err) })
    } finally {
      set({ isBusy: false })
    }
  },

  toggleRepoSelection: (path: string) => {
    set((state) => ({
      selectedRepoPaths: state.selectedRepoPaths.includes(path)
        ? state.selectedRepoPaths.filter((p) => p !== path)
        : [...state.selectedRepoPaths, path]
    }))
  },

  selectAllUpdatableRepos: () => {
    const { recentRepos, recentRepoChecks } = get()
    set({
      selectedRepoPaths: recentRepos
        .map((r) => r.path)
        .filter((path) => isUpdatable(recentRepoChecks[path]))
    })
  },

  clearRepoSelection: () => set({ selectedRepoPaths: [] }),

  clearBatchResults: () => set({ batchUpdateResults: {} }),

  // Batch fast-forward. Each repo is independent: a failure or a skip is
  // recorded in batchUpdateResults and the rest keep going, so one offline
  // remote never aborts the run.
  updateSelectedRepos: async () => {
    const { selectedRepoPaths, recentRepoChecks } = get()
    const targets = selectedRepoPaths.filter((path) => isUpdatable(recentRepoChecks[path]))
    if (targets.length === 0) return

    set({ isBatchUpdating: true, isBusy: true, error: null, batchUpdateResults: {} })
    try {
      await runWithConcurrency(targets, async (path) => {
        let result: RepoUpdateResult
        try {
          result = await window.api.git.updateToDefaultBranch(path)
        } catch (err) {
          result = { outcome: 'failed', message: describeError(err), commitsPulled: 0 }
        }

        // updateToDefaultBranch already fetched, so re-check without another
        // network round-trip.
        const check = await checkRepoUpdate(path, false).catch((err) => failedCheck(err))

        set((state) => ({
          batchUpdateResults: { ...state.batchUpdateResults, [path]: result },
          ...checkedRepo(state, path, check),
          selectedRepoPaths: state.selectedRepoPaths.filter((p) => p !== path)
        }))

        if (get().currentRepoPath === path) {
          await Promise.all([get().refreshStatus(), get().refreshBranches(), get().refreshLog()])
        }
      })
    } finally {
      set({ isBatchUpdating: false, isBusy: false })
    }
  },

  setLogPath: async (path) => {
    selectCommitSeq++
    set({ logPath: path, selectedCommit: null, commitDiffText: '' })
    await get().refreshLog()
  },

  setLogBranch: async (branch) => {
    const next = branch?.trim() || null
    if (get().logBranch === next) return
    selectCommitSeq++
    set({ logBranch: next, selectedCommit: null, commitDiffText: '' })
    await get().refreshLog()
  },

  setLogScope: async (scope) => {
    if (get().logScope === scope && get().logBranch === null) return
    selectCommitSeq++
    set({ logScope: scope, logBranch: null, selectedCommit: null, commitDiffText: '' })
    await get().refreshLog()
  },

  updateBranch: async (name) => {
    const { currentRepoPath, status } = get()
    if (!currentRepoPath) return
    set({ isBusy: true, error: null })
    try {
      if (status?.branch === name) {
        const result = await window.api.git.pull(currentRepoPath)
        await get().refreshStatus()
        const hasConflicts = get().status?.entries.some(isConflicted)
        if (result.exitCode !== 0 && !hasConflicts) {
          throw new Error(result.stderr.trim() || getT().stores.pullFailed)
        }
        if (hasConflicts) set({ error: getT().stores.pullConflicts })
      } else {
        await window.api.git.fetch(currentRepoPath)
      }
      set({ lastFetchedAt: Date.now() })
      await Promise.all([get().refreshStatus(), get().refreshBranches(), get().refreshLog()])
    } catch (err) {
      set({ error: describeError(err) })
    } finally {
      set({ isBusy: false })
    }
  },

  openPushPreview: (branch, mode) => {
    if (get().pushActivity?.phase === 'pushing') return
    set({ pushPreview: { branch, mode }, pushActivity: null, error: null })
  },
  closePushPreview: () => set({ pushPreview: null }),

  pushBranch: async (name, target) => {
    const { currentRepoPath, status, remoteBranches, pushPreview, pushActivity } = get()
    if (!currentRepoPath || pushPreview?.branch !== name || pushActivity?.phase === 'pushing') return false
    const task = { repoPath: currentRepoPath, target }
    const generation = repoOpenGeneration
    const needsUpstream =
      status?.branch === name ? !status.upstream : !remoteBranches.some((r) => r.endsWith(`/${name}`))
    // 在首次 await 前撤掉确认框并锁定本次目标。推送可能整合上游，保留当前仓库的 Git 写操作保护。
    set({ isBusy: true, error: null, pushPreview: null, pushActivity: { ...task, phase: 'pushing' } })
    try {
      // 有待推送提交的同步也走同一宿主入口，由宿主先 fetch 并按需整合上游。
      await window.api.git.push(currentRepoPath, name, needsUpstream)
      if (generation === repoOpenGeneration) {
        set({ lastFetchedAt: Date.now() })
        await Promise.all([get().refreshStatus(), get().refreshBranches(), get().refreshLog()])
      }
      set({ pushActivity: { ...task, phase: 'done' } })
      return true
    } catch (err) {
      if (generation === repoOpenGeneration && isHistoryRewritten(err)) {
        set({ forcePushPrompt: { branch: name }, pushActivity: null })
      } else {
        const error = describeError(err)
        set({ pushActivity: { ...task, phase: 'failed', error }, ...(generation === repoOpenGeneration ? { error } : {}) })
      }
      return false
    } finally {
      // 切换仓库后，旧请求不能解锁新仓库正在进行的操作。
      if (generation === repoOpenGeneration) set({ isBusy: false })
    }
  },

  switchBranch: (name, options) => get().runCheckout(name, false, options),

  checkoutRemoteBranch: (remoteBranch, options) => get().runCheckout(remoteBranch, true, options),

  runCheckout: async (target, remote, options) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return false
    // Another repository opened meanwhile: false, so no caller goes on in that one.
    const generation = repoOpenGeneration
    const left = (): boolean => generation !== repoOpenGeneration
    const from = get().status?.branch ?? 'HEAD'
    set({ isBusy: true, error: null, branchStashHint: null })
    try {
      const result = remote
        ? await window.api.git.checkoutRemoteBranch(target, currentRepoPath)
        : await window.api.git.switchBranch(target, currentRepoPath)
      if (left()) return false
      if (!result.switched && 'worktreePath' in result) {
        // From origin/x, git tried the local x — that is the branch held elsewhere.
        const branch = remote ? target.slice(target.indexOf('/') + 1) : target
        // Refreshed so the branch menu shows where the branch lives, and so we
        // know whether that folder still exists.
        await get().refreshBranches()
        if (left()) return false
        const missing = get().branches.find((b) => b.name === branch)?.worktreeMissing ?? false
        if (options?.interactive === false) {
          set({ error: describeWorktreeConflict(branch, result.worktreePath, missing) })
        } else {
          set({ worktreeBlocked: { target: branch, path: result.worktreePath, missing } })
        }
        return false
      }
      if (!result.switched) {
        if (options?.interactive === false) {
          set({ error: getT().stores.switchBlocked(target, result.blockingFiles.join(', ')) })
        } else {
          set({ switchBlocked: { from, target, remote, files: result.blockingFiles } })
        }
        return false
      }
      await Promise.all([get().refreshStatus(), get().refreshBranches(), get().refreshLog(), get().refreshStashes()])
      if (left()) return false
      // A branch just created from origin/* can't have stashes of its own yet.
      if (!remote && get().stashes.some((stash) => stashBranchName(stash.message) === target)) {
        set({ branchStashHint: { repoPath: currentRepoPath, branch: target } })
      }
      return true
    } catch (err) {
      if (!left()) set({ error: describeError(err) })
      return false
    } finally {
      set({ isBusy: false })
    }
  },

  stashAndSwitch: async () => {
    const { switchBlocked, currentRepoPath } = get()
    if (!switchBlocked || !currentRepoPath) return
    const generation = repoOpenGeneration
    set({ switchBlocked: null, isBusy: true, error: null })
    try {
      // -u: untracked files can block a checkout just like tracked edits.
      await window.api.git.stashPush(currentRepoPath, getT().stores.leftChangesStash(switchBlocked.from))
      if (generation === repoOpenGeneration) set({ selectedFile: null, workingDiff: null, diffText: '' })
    } catch (err) {
      set({ error: describeError(err), isBusy: false })
      return
    }
    set({ isBusy: false })
    if (generation !== repoOpenGeneration) return
    // Should the switch still fail, the changes are already safe in the stash.
    const switched = await get().runCheckout(switchBlocked.target, switchBlocked.remote, { interactive: false })
    if (!switched) await Promise.all([get().refreshStatus(), get().refreshStashes()])
  },

  cancelBlockedSwitch: () => set({ switchBlocked: null }),

  openWorktree: async (path) => {
    set({ worktreeBlocked: null })
    await get().openRepository(path)
  },

  pruneWorktreesAndSwitch: async (branch, options) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return false
    const generation = repoOpenGeneration
    set({ worktreeBlocked: null, isBusy: true, error: null })
    try {
      await window.api.git.pruneWorktrees(currentRepoPath)
      // prune keeps locked worktrees (a removable or network drive that is
      // just offline): say so, instead of a switch that would land right back
      // on the same dialog.
      const held = (await window.api.git.worktrees(currentRepoPath)).find((w) => w.branch === branch && w.locked)
      if (held) {
        set({ error: getT().stores.branchInLockedWorktree(branch, displayFolder(held.path)) })
        return false
      }
    } catch (err) {
      set({ error: describeError(err) })
      return false
    } finally {
      set({ isBusy: false })
    }
    if (generation !== repoOpenGeneration) return false
    return get().switchBranch(branch, options)
  },

  dismissWorktreeBlocked: () => set({ worktreeBlocked: null }),

  // Looked up again at click time: stash@{n} indexes shift whenever another
  // stash is pushed or dropped, so a ref captured at switch time can go stale.
  restoreBranchStash: async () => {
    const { branchStashHint, currentRepoPath } = get()
    set({ branchStashHint: null })
    if (!branchStashHint || branchStashHint.repoPath !== currentRepoPath) return
    await get().refreshStashes()
    const parked = get().stashes.find((stash) => stashBranchName(stash.message) === branchStashHint.branch)
    if (parked) await get().popStash(parked.ref, parked.hash)
  },

  dismissBranchStashHint: () => set({ branchStashHint: null }),

  createBranch: async (name: string, checkout: boolean, from?: string) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    set({ isBusy: true, error: null })
    try {
      await window.api.git.createBranch(name, currentRepoPath, checkout, from)
      await get().refreshBranches()
      if (checkout) await Promise.all([get().refreshStatus(), get().refreshLog()])
    } catch (err) {
      set({ error: describeError(err) })
    } finally {
      set({ isBusy: false })
    }
  },

  mergeBranch: async (branchName, api = window.api) => {
    const { currentRepoPath, status, mergeActivity } = get()
    if (!currentRepoPath || mergeActivity?.phase === 'merging') return
    // 固定发起时的仓库和分支，切换工作区后仍能看清是哪次合并。
    const generation = repoOpenGeneration
    const task = { repoPath: currentRepoPath, target: `${branchName} → ${status?.branch || 'HEAD'}` }
    set({ isBusy: true, error: null, mergeActivity: { ...task, phase: 'merging' } })
    try {
      const result = await api.git.merge(branchName, currentRepoPath)
      if (generation === repoOpenGeneration) {
        await Promise.all([get().refreshStatus(), get().refreshLog()])
      }
      // 冲突需要用户处理，不能显示为成功，也不能读取新仓库的冲突状态。
      if (generation === repoOpenGeneration && get().status?.entries.some(isConflicted)) {
        throw new Error(getT().stores.mergeConflicts)
      }
      if (result.exitCode !== 0) {
        throw new Error(result.stderr.trim() || getT().stores.mergeFailed(branchName))
      }
      set({ mergeActivity: { ...task, phase: 'done' } })
    } catch (err) {
      const error = describeError(err)
      set({ mergeActivity: { ...task, phase: 'failed', error }, ...(generation === repoOpenGeneration ? { error } : {}) })
    } finally {
      if (generation === repoOpenGeneration) set({ isBusy: false })
    }
  },

  revertCommit: async (hash: string) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    set({ isBusy: true, error: null })
    try {
      const result = await window.api.git.revertCommit(hash, currentRepoPath)
      await Promise.all([get().refreshStatus(), get().refreshLog()])
      const hasConflicts = get().status?.entries.some(isConflicted)
      if (hasConflicts) {
        set({ view: 'changes', error: getT().stores.revertConflicts })
      } else if (result.exitCode !== 0) {
        throw new Error(result.stderr.trim() || getT().stores.revertFailed)
      }
    } catch (err) {
      set({ error: describeError(err) })
    } finally {
      set({ isBusy: false })
    }
  },

  integrateBaseIntoBranch: async (head: string, base: string) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    const generation = repoOpenGeneration
    set({ isBusy: true, error: null })
    try {
      // The merge must see what origin has now, not the last fetch.
      await window.api.git.fetch(currentRepoPath)
      set({ lastFetchedAt: Date.now() })
      await get().refreshBranches()
    } catch (err) {
      set({ error: describeError(err), isBusy: false })
      return
    }
    set({ isBusy: false })
    // Another repository opened meanwhile: the merge must not land there.
    if (generation !== repoOpenGeneration) return
    if (get().status?.branch !== head) {
      // A switch blocked by local changes opens its dialog and reports false —
      // merging anyway would land origin/<base> on the wrong branch.
      const switched = get().branches.some((b) => b.name === head)
        ? await get().switchBranch(head)
        : await get().checkoutRemoteBranch(`origin/${head}`)
      if (!switched) return
    }
    await get().mergeBranch(`origin/${base}`)
    if (generation !== repoOpenGeneration) return
    // Conflicts (the usual reason to be here) are resolved in Alterações.
    set({ view: 'changes' })
  },

  continueOperation: async (skip = false, api = window.api) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return null
    set({ isBusy: true, error: null })
    try {
      const result = await api.git.continueOperation(currentRepoPath, skip)
      set({ selectedFile: null, workingDiff: null, diffText: '', conflictContent: null })
      await Promise.all([get().refreshStatus(), get().refreshLog(), get().refreshBranches()])
      return result
    } catch (err) {
      set({ error: describeError(err) })
      return null
    } finally {
      set({ isBusy: false })
    }
  },

  abortMerge: async () => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    set({ isBusy: true, error: null })
    try {
      await window.api.git.abortOperation(currentRepoPath)
      set({ selectedFile: null, workingDiff: null, diffText: '', conflictContent: null })
      await get().refreshStatus()
    } catch (err) {
      set({ error: describeError(err) })
    } finally {
      set({ isBusy: false })
    }
  },

  sync: async () => {
    const { currentRepoPath, status } = get()
    if (!currentRepoPath || !status) return false
    const generation = repoOpenGeneration
    set({ isBusy: true, error: null })
    try {
      if (!status.upstream) {
        if (!status.branch) throw new Error(getT().stores.noBranchToPublish)
        await window.api.git.push(currentRepoPath, status.branch, true)
      } else if (status.behind > 0 && status.ahead > 0) {
        // Diverged (e.g. remote bot commit + local work): push integrates via rebase.
        await window.api.git.push(currentRepoPath, status.branch ?? '', false)
      } else if (status.behind > 0) {
        const result = await window.api.git.pull(currentRepoPath)
        await get().refreshStatus()
        const hasConflicts = get().status?.entries.some(isConflicted)
        if (result.exitCode !== 0 && !hasConflicts) {
          throw new Error(result.stderr.trim() || getT().stores.pullFailed)
        }
        if (hasConflicts) {
          set({ error: getT().stores.pullConflicts })
          return false
        }
      } else if (status.ahead > 0) {
        await window.api.git.push(currentRepoPath, status.branch ?? '', false)
      } else {
        await window.api.git.fetch(currentRepoPath)
      }
      // Every branch above talked to the remote (push fetches first).
      set({ lastFetchedAt: Date.now() })
      await Promise.all([get().refreshStatus(), get().refreshBranches(), get().refreshLog()])
      return true
    } catch (err) {
      if (isHistoryRewritten(err) && status.branch) {
        if (generation === repoOpenGeneration) set({ forcePushPrompt: { branch: status.branch }, pushPreview: null })
      }
      else set({ error: describeError(err) })
      return false
    } finally {
      set({ isBusy: false })
    }
  },

  // Returns false when git refused because the branch has unmerged commits, so
  // the caller can offer the forced delete instead of just showing an error.
  deleteBranch: async (name: string, force: boolean) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return true
    set({ isBusy: true, error: null })
    try {
      await window.api.git.deleteBranch(name, currentRepoPath, force)
      await get().refreshBranches()
      return true
    } catch (err) {
      const message = describeError(err)
      if (!force && /not fully merged/i.test(message)) return false
      set({ error: message })
      return true
    } finally {
      set({ isBusy: false })
    }
  },

  deleteCheckedBranch: async (name: string, expectedTip: string, remoteTip: string | null) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return false
    set({ isBusy: true, error: null })
    try {
      // Local first: its tip guard confirms the branch is still what the dialog checked.
      await window.api.git.deleteCheckedBranch(currentRepoPath, name, expectedTip)
      if (remoteTip) await window.api.git.deleteRemoteBranch(name, currentRepoPath, remoteTip)
      return true
    } catch (err) {
      set({ error: describeError(err) })
      return false
    } finally {
      await get().refreshBranches()
      set({ isBusy: false })
    }
  },

  renameBranch: async (oldName: string, newName: string) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    set({ isBusy: true, error: null })
    try {
      await window.api.git.renameBranch(oldName, newName, currentRepoPath)
      await Promise.all([get().refreshStatus(), get().refreshBranches()])
    } catch (err) {
      set({ error: describeError(err) })
    } finally {
      set({ isBusy: false })
    }
  },

  forcePush: async () => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    set({ isBusy: true, error: null, forcePushPrompt: null })
    try {
      await window.api.git.forcePush(currentRepoPath)
      set({ lastFetchedAt: Date.now() })
      await Promise.all([get().refreshStatus(), get().refreshBranches(), get().refreshLog()])
    } catch (err) {
      const message = describeError(err)
      // The lease did its job: someone pushed after our last fetch.
      set({
        error: /stale info|rejected/i.test(message)
          ? getT().stores.leaseRejected
          : message
      })
    } finally {
      set({ isBusy: false })
    }
  },

  dismissForcePush: () => set({ forcePushPrompt: null }),

  pushStash: async (message: string, paths?: string[]) => {
    const { currentRepoPath, selectedFile } = get()
    if (!currentRepoPath) return false
    set({ isBusy: true, error: null })
    try {
      await window.api.git.stashPush(currentRepoPath, message, paths)
      if (!paths || paths.length === 0 || (selectedFile && paths.includes(selectedFile.path))) {
        set({ selectedFile: null, workingDiff: null, diffText: '' })
      }
      await Promise.all([get().refreshStatus(), get().refreshStashes()])
      return true
    } catch (err) {
      set({ error: describeError(err) })
      return false
    } finally {
      set({ isBusy: false })
    }
  },

  applyStash: async (ref: string, hash?: string) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    set({ isBusy: true, error: null })
    try {
      await window.api.git.stashApply(currentRepoPath, ref, hash)
      await get().refreshStatus()
    } catch (err) {
      set({ error: describeError(err) })
    } finally {
      set({ isBusy: false })
    }
  },

  popStash: async (ref: string, hash?: string) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    set({ isBusy: true, error: null })
    try {
      await window.api.git.stashPop(currentRepoPath, ref, hash)
      await Promise.all([get().refreshStatus(), get().refreshStashes()])
    } catch (err) {
      set({ error: describeError(err) })
    } finally {
      set({ isBusy: false })
    }
  },

  dropStash: async (ref: string, hash?: string) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    set({ isBusy: true, error: null })
    try {
      await window.api.git.stashDrop(currentRepoPath, ref, hash)
      await get().refreshStashes()
    } catch (err) {
      set({ error: describeError(err) })
    } finally {
      set({ isBusy: false })
    }
  },

  resolveConflict: async (path: string, content: string, expected: string) => {
    const { currentRepoPath, lockedFiles } = get()
    if (!currentRepoPath) return
    if (lockedFiles.includes(path)) {
      set({ error: getT().stores.lockedFilesBlocked(path) })
      return
    }
    set({ isBusy: true, error: null })
    try {
      if ((await readConflictedFile(currentRepoPath, path)) !== expected) {
        if (get().selectedFile?.path === path) await get().selectFile(path, false)
        throw new Error(getT().stores.fileChangedSinceDiff)
      }
      invalidateWorkingDiff(currentRepoPath, path)
      await window.api.fs.writeRepoFile(currentRepoPath, path, content)
      await window.api.git.stage([path], currentRepoPath)
      invalidateWorkingDiff(currentRepoPath, path)
      // Status first: clearing the selection while the list still shows the
      // file as conflicted let the auto-select re-open it with its new content.
      await get().refreshStatus()
      set({ selectedFile: null, conflictContent: null })
    } catch (err) {
      set({ error: describeError(err) })
    } finally {
      set({ isBusy: false })
    }
  },

  resolveConflictWithSide: async (path: string, side: ConflictSide) => {
    const { currentRepoPath, lockedFiles } = get()
    if (!currentRepoPath) return
    if (lockedFiles.includes(path)) {
      set({ error: getT().stores.lockedFilesBlocked(path) })
      return
    }
    set({ isBusy: true, error: null })
    try {
      invalidateWorkingDiff(currentRepoPath, path)
      await window.api.git.resolveConflictWithSide(currentRepoPath, path, side)
      invalidateWorkingDiff(currentRepoPath, path)
      await get().refreshStatus()
      set({ selectedFile: null, conflictContent: null })
    } catch (err) {
      set({ error: describeError(err) })
    } finally {
      set({ isBusy: false })
    }
  },

  selectCommit: async (hash: string) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return
    const path = currentRepoPath
    const generation = repoOpenGeneration
    const request = ++selectCommitSeq
    try {
      const files = await window.api.git.commitFiles(hash, path)
      if (request !== selectCommitSeq || generation !== repoOpenGeneration || get().currentRepoPath !== path) return
      set({ selectedCommit: { hash, files, selectedPath: null }, commitDiffText: '' })
      // Open straight on the first file, as a PR does, instead of an empty
      // pane asking for a click. With a file filter active, that file.
      const logPath = get().logPath
      const first = files.find((f) => logPath && f.path === logPath) ?? files[0]
      if (first) void get().selectCommitFile(first.path)
    } catch (err) {
      if (request !== selectCommitSeq || generation !== repoOpenGeneration || get().currentRepoPath !== path) return
      set({ error: describeError(err) })
    }
  },

  clearSelectedCommit: () => {
    // A commitFiles still in flight must not bring the cleared commit back.
    selectCommitSeq++
    set({ selectedCommit: null, commitDiffText: '' })
  },

  selectCommitFile: async (path: string) => {
    const { currentRepoPath, selectedCommit } = get()
    if (!currentRepoPath || !selectedCommit) return
    const repoPath = currentRepoPath
    const generation = repoOpenGeneration
    const commitHash = selectedCommit.hash
    const request = ++selectCommitFileSeq
    set({ selectedCommit: { ...selectedCommit, selectedPath: path }, commitDiffText: '' })
    try {
      const commitDiffText = await window.api.git.commitDiff(commitHash, path, repoPath)
      if (request !== selectCommitFileSeq || generation !== repoOpenGeneration || get().currentRepoPath !== repoPath) return
      const current = get().selectedCommit
      if (!current || current.hash !== commitHash) return
      set({ selectedCommit: { ...current, selectedPath: path }, commitDiffText })
    } catch (err) {
      if (request !== selectCommitFileSeq || generation !== repoOpenGeneration || get().currentRepoPath !== repoPath) return
      set({ error: describeError(err) })
    }
  },

  focusCommitInHistory: async (hash: string) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return false
    const path = currentRepoPath
    const generation = repoOpenGeneration
    // Writes the log like refreshLog does, so it takes a turn in the same sequence.
    const request = ++refreshLogSeq
    const stale = (): boolean => request !== refreshLogSeq || generation !== repoOpenGeneration || get().currentRepoPath !== path
    // A file filter shows one branch's commits only; the graph needs them all.
    const hadFilter = get().logPath !== null
    if (hadFilter) set({ logPath: null })
    const allBranches = get().logScope === 'all'
    if (hadFilter || !get().log.some((c) => c.hash === hash)) {
      const log = await window.api.git.graphLog(path, GRAPH_LOG_LIMIT, undefined, allBranches)
      if (stale()) return false
      set({ log })
    }
    if (!get().log.some((c) => c.hash === hash)) {
      const deep = await window.api.git.graphLog(path, GRAPH_LOG_DEEP_LIMIT, undefined, allBranches)
      if (stale()) return false
      set({ log: deep })
    }
    // Not on the checked-out branch: widen History to every branch to show it.
    if (!get().log.some((c) => c.hash === hash) && !allBranches) {
      const everywhere = await window.api.git.graphLog(path, GRAPH_LOG_DEEP_LIMIT, undefined, true)
      if (stale()) return false
      if (everywhere.some((c) => c.hash === hash)) set({ log: everywhere, logScope: 'all' })
    }
    if (!get().log.some((c) => c.hash === hash)) return false
    set({ view: 'history', historyFocus: { hash, nonce: ++historyFocusNonce } })
    await get().selectCommit(hash)
    return true
  },

  openFileInsight: (path, line) => set({ fileInsight: { path, line, nonce: ++historyFocusNonce } }),
  closeFileInsight: () => set({ fileInsight: null }),
  setRebasePlannerOpen: (open) => set({ rebasePlannerOpen: open }),

  createTag: async (name, ref, message) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return false
    set({ isBusy: true, error: null })
    try {
      await window.api.git.createTag(currentRepoPath, name, ref, message)
      await get().refreshLog()
      return true
    } catch (err) {
      set({ error: describeError(err) })
      return false
    } finally {
      set({ isBusy: false })
    }
  },

  pushTag: async (name) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return false
    set({ isBusy: true, error: null })
    try {
      await window.api.git.pushTag(currentRepoPath, name)
      await get().refreshLog()
      return true
    } catch (err) {
      set({ error: describeError(err) })
      return false
    } finally {
      set({ isBusy: false })
    }
  },

  runLocalRebase: async (steps, expectedHead, api = window.api) => {
    const { currentRepoPath } = get()
    if (!currentRepoPath) return null
    set({ isBusy: true, error: null })
    try {
      const result = await api.git.runLocalRebase(currentRepoPath, steps, expectedHead)
      selectCommitSeq++
      set({ selectedCommit: null, commitDiffText: '' })
      await Promise.all([get().refreshStatus(), get().refreshLog()])
      return result.commitCount
    } catch (err) {
      await Promise.all([get().refreshStatus(), get().refreshLog()])
      set({ error: describeError(err) })
      return null
    } finally {
      set({ isBusy: false })
    }
  },

  clearError: () => set({ error: null }),
  setError: (message: string | null) => set({ error: message })
}))

export function splitStatus(status: RepoStatus | null): {
  staged: StatusEntry[]
  unstaged: StatusEntry[]
  conflicted: StatusEntry[]
} {
  if (!status) return { staged: [], unstaged: [], conflicted: [] }
  const staged: StatusEntry[] = []
  const unstaged: StatusEntry[] = []
  const conflicted: StatusEntry[] = []

  for (const entry of status.entries) {
    if (isConflicted(entry)) {
      conflicted.push(entry)
      continue
    }
    const isUntracked = entry.index === '?' && entry.worktree === '?'
    if (isUntracked) {
      unstaged.push(entry)
      continue
    }
    if (entry.index !== ' ') staged.push(entry)
    if (entry.worktree !== ' ') unstaged.push(entry)
  }

  return { staged, unstaged, conflicted }
}
