import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import {
  Archive,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Clock,
  Copy,
  DownloadCloud,
  ExternalLink,
  FileDiff,
  Folder,
  FolderGit2,
  FolderOpen,
  GitBranch,
  GitBranchPlus,
  GitMerge,
  GitPullRequest,
  Workflow,
  Inbox,
  LayoutDashboard,
  LayoutPanelTop,
  Loader2,
  MoreHorizontal,
  PanelLeft,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Star,
  Tag,
  Trash2,
  Undo2,
  UploadCloud,
  Users
} from 'lucide-react'
import { basename, displayFolder } from '../lib/path'
import { buildPathTree, type PathTreeNode } from '../lib/pathTree'
import DeleteBranchDialog from './DeleteBranchDialog'
import MergeBranchDialog from './MergeBranchDialog'
import { sanitizeBranchInput, validateBranchName } from '../lib/branchName'
import { useClickOutside } from '../lib/useClickOutside'
import { useMenuKeyboard } from '../lib/useMenuKeyboard'
import { NARROW_LAYOUT_QUERY, useMediaQuery } from '../lib/useMediaQuery'
import { updateStatusLabel, useUpdateStatus } from '../lib/useUpdateStatus'
import { useRepoStore, type ViewName } from '../store/repoStore'
import { activatePushOrSync, destination, refreshProject, useProjectHosting, usePublicGithub } from '../store/projectHostingStore'
import { projectLink } from '../lib/projectHosting'
import { hostingMessages } from '../lib/projectHostingMessages'
import { useGithubAuthStore } from '../store/githubAuthStore'
import { usePullRequestStore } from '../store/pullRequestStore'
import { useWorkbenchLayoutStore } from '../store/workbenchLayoutStore'
import { pendingMessageCount, useInboxStore } from '../store/inboxStore'
import ConfirmDialog, { PromptDialog } from './ConfirmDialog'
import Github from './icons/Github'
import { openSettings, toggleSettings } from '../lib/openAiSettings'
import { useLocale, useT } from '../lib/i18n'
import type { Messages } from '../../../shared/i18n'
import PublishRepositoryDialog from './PublishRepositoryDialog'
import RevisionDiffModal from './RevisionDiffModal'
import UpstreamSyncCard from './UpstreamSyncCard'
import CloneModal from './CloneModal'
import RepoPickerModal from './RepoPickerModal'
import { openCommandPalette } from './CommandPaletteHost'
import RollingNumber from './RollingNumber'
import DarkSurfaceButton from './DarkSurfaceButton'
import ThemeToggleButton from './ThemeToggleButton'
import WorkspaceDot from './WorkspaceDot'
import { workspaceSections } from '../lib/workspaces'
import { handleTitleBarDoubleClick } from './WindowControls'
import { LaneMark } from './RepoLane'
import { isConflicted, isValidTagName } from '../../../shared/git'

function timeAgo(t: Messages['topBar'], timestamp: number | null): string {
  if (!timestamp) return t.neverFetched
  const seconds = Math.floor((Date.now() - timestamp) / 1000)
  if (seconds < 60) return t.justNow
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return t.minutesAgo(minutes)
  const hours = Math.floor(minutes / 60)
  return t.hoursAgo(hours)
}

const STATUS_TRIGGER =
  'flex h-[38px] items-center gap-2.5 px-3 text-left transition-[background-color,transform] duration-100 hover:bg-hover-overlay active:bg-primary-text/15 disabled:opacity-40'
const COMPACT_STATUS_CARD = 'relative min-w-[60px] flex-1 max-w-max'
const COMPACT_STATUS_TRIGGER =
  'flex h-full w-full items-center gap-1.5 px-2 text-left transition-[background-color,transform] duration-100 hover:bg-hover-overlay active:bg-primary-text/15 disabled:opacity-40'
const CHEVRON = 'ml-1 shrink-0 text-tertiary-text transition-transform duration-200'
const MENU_PANEL =
  'fixed z-30 min-w-[224px] max-h-80 overflow-y-auto rounded-md border border-default-border bg-coal-raised p-1.5 shadow-floating'
const MENU_ITEM =
  'flex w-full items-center gap-2 rounded-sm px-2 py-1 text-left text-body text-primary-text transition-colors duration-100 hover:bg-hover-overlay focus-visible:bg-hover-overlay focus-visible:outline-none active:bg-primary-text/15'

interface MenuPosition {
  top: number
  left: number
}

const MIN_RAIL_WIDTH = 192
const MAX_RAIL_WIDTH = 440
const DEFAULT_RAIL_WIDTH = 236
const RAIL_WIDTH_KEY = 'gitloom:rail-width'

function readSavedRailWidth(): number {
  try {
    const raw = Number(localStorage.getItem(RAIL_WIDTH_KEY))
    if (Number.isFinite(raw) && raw >= MIN_RAIL_WIDTH && raw <= MAX_RAIL_WIDTH) return raw
  } catch {
    // ignore storage errors
  }
  return DEFAULT_RAIL_WIDTH
}

const DEFAULT_BRANCH_NAMES = new Set(['main', 'master'])

function isDefaultBranchName(name: string): boolean {
  const leaf = name.includes('/') ? name.slice(name.lastIndexOf('/') + 1) : name
  return DEFAULT_BRANCH_NAMES.has(leaf)
}

function menuPositionFromTrigger(trigger: HTMLElement): MenuPosition {
  const rect = trigger.getBoundingClientRect()
  return { top: rect.bottom + 6, left: rect.left }
}

/** Paths from the recents list and from a dialog may differ in slashes/case. */
function samePath(a: string | null, b: string | null): boolean {
  if (!a || !b) return false
  const norm = (p: string): string => p.replace(/[\\/]+/g, '/').replace(/\/$/, '').toLowerCase()
  return norm(a) === norm(b)
}

function readRecentBranches(repo: string): string[] {
  try {
    const names = JSON.parse(localStorage.getItem('gitloom:recent-branches:' + repo) ?? '[]')
    if (Array.isArray(names)) return names.filter((name): name is string => typeof name === 'string')
  } catch {
    // Storage may be unavailable.
  }
  return []
}

// 菜单会在选择目录前关闭，弹窗状态必须保留在始终挂载的顶栏中。
export function useProjectMenu(close: () => void, resetFilter?: () => void) {
  const openRepository = useRepoStore((s) => s.openRepository)
  const closeRepository = useRepoStore((s) => s.closeRepository)
  const leaveView = useRepoStore((s) => s.leaveView)
  const addRecentRepositories = useRepoStore((s) => s.addRecentRepositories)
  const setError = useRepoStore((s) => s.setError)
  const messages = useT()
  const t = messages.topBar
  const [showClone, setShowClone] = useState(false)
  const [foundRepoPaths, setFoundRepoPaths] = useState<string[] | null>(null)

  async function handleOpenProject(): Promise<void> {
    close()
    resetFilter?.()
    try {
      const path = await window.api.dialogs.openDirectory()
      if (!path) return
      if (await window.api.git.repositoryRoot(path)) {
        leaveView(() => void openRepository(path))
        return
      }
      const found = await window.api.git.scanForRepositories(path)
      if (found.length === 0) setError(messages.initial.noRepoFound(path))
      else if (found.length === 1) leaveView(() => void openRepository(found[0]))
      else setFoundRepoPaths(found)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  async function handleConfirmRepoPicker(selectedPaths: string[]): Promise<void> {
    setFoundRepoPaths(null)
    if (selectedPaths.length === 1) leaveView(() => void openRepository(selectedPaths[0]))
    else if (selectedPaths.length > 1) {
      await addRecentRepositories(selectedPaths)
      leaveView(closeRepository)
    }
  }

  const items = (
    <>
      <button type="button" role="menuitem" className={MENU_ITEM} onClick={() => void handleOpenProject()}>
        <FolderOpen size={13} className="shrink-0 text-tertiary-text" aria-hidden />
        <span>{t.openProject}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className={MENU_ITEM}
        onClick={() => {
          close()
          setShowClone(true)
        }}
      >
        <DownloadCloud size={13} className="shrink-0 text-tertiary-text" aria-hidden />
        <span>{t.cloneProject}</span>
      </button>
      <hr className="my-1 h-px border-0 bg-default-border" />
    </>
  )
  const dialogs = (
    <>
      <RepoPickerModal
        open={foundRepoPaths !== null}
        repoPaths={foundRepoPaths ?? []}
        onConfirm={(paths) => void handleConfirmRepoPicker(paths)}
        onCancel={() => setFoundRepoPaths(null)}
      />
      <CloneModal open={showClone} onClose={() => setShowClone(false)} />
    </>
  )
  return { items, dialogs }
}

function RepoCard({ compact, rail = false }: { compact: boolean; rail?: boolean }): JSX.Element {
  const repoPath = useRepoStore((s) => s.currentRepoPath)
  const groups = useRepoStore((s) => s.repoGroups)
  const recentRepos = useRepoStore((s) => s.recentRepos)
  const openRepository = useRepoStore((s) => s.openRepository)
  const closeRepository = useRepoStore((s) => s.closeRepository)
  const leaveView = useRepoStore((s) => s.leaveView)
  const messages = useT()
  const t = messages.topBar
  const [repoFilter, setRepoFilter] = useState('')
  const [open, setOpen] = useState(false)
  const projects = useProjectMenu(() => setOpen(false), () => setRepoFilter(''))
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => {
    setOpen(false)
    triggerRef.current?.focus()
  }, [])
  useClickOutside([ref, menuRef], () => { if (open) close() })
  useMenuKeyboard(menuRef, open, close)

  const name = repoPath ? basename(repoPath) : ''

  function toggle(): void {
    if (!open && triggerRef.current) setMenuPos(menuPositionFromTrigger(triggerRef.current))
    setOpen((v) => !v)
  }

  return (
    <div className={rail ? 'relative min-w-0 flex-1' : compact ? COMPACT_STATUS_CARD : 'relative shrink-0'} ref={ref}>
      <button
        ref={triggerRef}
        type="button"
        className={
          rail
            ? 'flex h-9 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left transition-colors duration-100 hover:bg-hover-overlay active:bg-primary-text/10'
            : compact
              ? COMPACT_STATUS_TRIGGER
              : STATUS_TRIGGER
        }
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={compact || rail ? t.currentRepoAria(name) : undefined}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault()
            toggle()
          }
        }}
      >
        {rail ? (
          <>
            <LaneMark size={22} />
            <span title={name} className="min-w-0 flex-1 truncate text-body font-semibold text-primary-text">
              {name}
            </span>
            <ChevronsUpDown size={13} className="shrink-0 text-tertiary-text" aria-hidden />
          </>
        ) : (
          <>
            <FolderGit2 size={15} className="shrink-0 text-secondary-text" aria-hidden />
            {compact ? (
              <span title={name} className="truncate text-body font-medium text-primary-text">{name}</span>
            ) : (
              <span className="flex flex-col gap-0.5 leading-tight">
                <span className="text-label uppercase tracking-wide text-tertiary-text">{t.currentRepo}</span>
                <span title={name} className="max-w-48 truncate text-body font-medium text-primary-text">{name}</span>
              </span>
            )}
            <ChevronDown size={13} className={`${CHEVRON} ${open ? 'rotate-180' : ''}`} aria-hidden />
          </>
        )}
      </button>
      {open &&
        menuPos &&
        createPortal(
          <div ref={menuRef} role="menu" style={{ top: menuPos.top, left: menuPos.left }} className={`${MENU_PANEL} max-w-[340px]`}>
            {projects.items}
            {rail && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  className={`${MENU_ITEM} text-secondary-text`}
                  onClick={() => {
                    setOpen(false)
                    leaveView(closeRepository)
                  }}
                >
                  <ArrowLeft size={13} className="shrink-0" aria-hidden />
                  <span>{t.backToRecents}</span>
                </button>
                <hr className="my-1 h-px border-0 bg-default-border" />
              </>
            )}
            {(recentRepos.length > 8 || groups.length > 0) && (
              <input
                type="search"
                value={repoFilter}
                onChange={(e) => setRepoFilter(e.target.value)}
                placeholder={t.filterReposPlaceholder}
                aria-label={t.filterRepos}
                className="field mb-1.5 w-full py-1"
              />
            )}
            {(() => {
              const query = repoFilter.trim().toLowerCase()
              const sections = workspaceSections(groups, recentRepos, repoPath)
                .map(({ group, members }) => {
                  const label = group?.name ?? messages.initial.noFolder
                  const matching = members.filter((repo) => (repo.name + ' ' + label).toLowerCase().includes(query))
                  return { group, label, matching }
                })
                .filter(({ matching }) => matching.length > 0)
              const nameCounts = new Map<string, number>()
              for (const { matching } of sections) {
                for (const repo of matching) {
                  const key = repo.name.toLowerCase()
                  nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1)
                }
              }
              return sections.map(({ group, label, matching }, index) => (
                <div
                  key={group?.id ?? ''}
                  className={index > 0 ? 'mt-2 border-t border-default-border/70 pt-2' : 'pt-0.5'}
                >
                  <div className="flex select-none items-center gap-1.5 px-2 pb-1 text-[11px] font-semibold tracking-[0.02em] text-tertiary-text">
                    <WorkspaceDot color={group?.color} />
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    <span className="shrink-0 font-normal tabular-nums opacity-70">{matching.length}</span>
                  </div>
                  <div className="ml-2.5 flex flex-col gap-0.5 border-l border-default-border/75 pl-2">
                    {matching.map((repo) => {
                      const isCurrent = samePath(repo.path, repoPath)
                      const isDuplicate = (nameCounts.get(repo.name.toLowerCase()) ?? 0) > 1
                      const parentName = isDuplicate ? basename(repo.path.replace(/[\\/]+[^\\/]+[\\/]?$/, '')) : ''
                      return (
                        <button
                          key={repo.path}
                          type="button"
                          role="menuitem"
                          className={`${MENU_ITEM} py-1.5 ${isCurrent ? 'bg-active-overlay' : ''}`}
                          title={repo.missing ? t.folderMissing(repo.path) : repo.path}
                          disabled={repo.missing}
                          onClick={() => {
                            setOpen(false)
                            if (!isCurrent) leaveView(() => void openRepository(repo.path))
                          }}
                        >
                          <FolderGit2
                            size={13}
                            className={`shrink-0 ${isCurrent ? 'text-command-blue' : 'text-tertiary-text'}`}
                            aria-hidden
                          />
                          <span className={`truncate ${isCurrent ? 'font-medium text-primary-text' : 'text-primary-text/90'} ${repo.missing ? 'opacity-50' : ''}`}>
                            {repo.name}
                          </span>
                          {parentName && (
                            <span className="ml-auto max-w-[96px] truncate font-mono text-[10.5px] text-tertiary-text">
                              {parentName}
                            </span>
                          )}
                          {isCurrent && (
                            <Check
                              size={13}
                              className={`${parentName ? 'shrink-0' : 'ml-auto shrink-0'} text-command-blue`}
                              aria-label={t.currentMarker}
                            />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))
            })()}
          </div>,
          document.body
        )}
      {projects.dialogs}
    </div>
  )
}

export function BranchCard({ compact, rail = false }: { compact: boolean; rail?: boolean }): JSX.Element {
  const branches = useRepoStore((s) => s.branches)
  const remoteBranches = useRepoStore((s) => s.remoteBranches)
  const status = useRepoStore((s) => s.status)
  const isBusy = useRepoStore((s) => s.isBusy)
  const switchBranch = useRepoStore((s) => s.switchBranch)
  const createBranch = useRepoStore((s) => s.createBranch)
  const mergeBranch = useRepoStore((s) => s.mergeBranch)
  const checkoutRemoteBranch = useRepoStore((s) => s.checkoutRemoteBranch)
  const deleteBranch = useRepoStore((s) => s.deleteBranch)
  const deleteCheckedBranch = useRepoStore((s) => s.deleteCheckedBranch)
  const repoPath = useRepoStore((s) => s.currentRepoPath)
  const renameBranch = useRepoStore((s) => s.renameBranch)
  const openWorktree = useRepoStore((s) => s.openWorktree)
  const logBranch = useRepoStore((s) => s.logBranch)
  const setLogBranch = useRepoStore((s) => s.setLogBranch)
  const updateBranch = useRepoStore((s) => s.updateBranch)
  const openPushPreview = useRepoStore((s) => s.openPushPreview)
  const createTag = useRepoStore((s) => s.createTag)
  const revertCommit = useRepoStore((s) => s.revertCommit)
  const setError = useRepoStore((s) => s.setError)
  const log = useRepoStore((s) => s.log)
  const hosting = useProjectHosting()
  const [open, setOpen] = useState(false)
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null)
  const { topBar: t, initial, history: h, graph: g } = useT()
  const [mergeTarget, setMergeTarget] = useState<string | null>(null)
  const [newBranchOpen, setNewBranchOpen] = useState(false)
  const [newBranchFrom, setNewBranchFrom] = useState<string | null>(null)
  const [diffBranchTarget, setDiffBranchTarget] = useState<string | null>(null)
  const [renameTarget, setRenameTarget] = useState<string | null>(null)
  const [commitAction, setCommitAction] = useState<{
    kind: 'branch' | 'tag' | 'revert'
    hash: string
    shortHash: string
    summary: string
  } | null>(null)
  const tagNames = useMemo(
    () => new Set(log.flatMap((c) => c.refs.filter((r) => r.kind === 'tag').map((r) => r.name))),
    [log]
  )
  const canOpenCommit = Boolean(hosting.commitUrl || (hosting.provider !== 'git' && hosting.webUrl))
  // The checked delete (compared with main) comes first; deleteTarget is git's
  // own -d / -D flow, kept as the fallback when that comparison cannot run.
  const [checkTarget, setCheckTarget] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<{ name: string; force: boolean } | null>(null)
  const [filter, setFilter] = useState('')
  const [recentOpen, setRecentOpen] = useState(true)
  const [localOpen, setLocalOpen] = useState<boolean | null>(null)
  const [upstreams, setUpstreams] = useState<Map<string, string> | null>(null)
  const [remoteOpen, setRemoteOpen] = useState(true)
  // Stores folder keys whose expand state was toggled from their default.
  const [toggledFolders, setToggledFolders] = useState<Set<string>>(() => new Set())
  const [rowMenu, setRowMenu] = useState<
    | { kind: 'local'; branch: (typeof branches)[number]; top: number; left: number }
    | { kind: 'remote'; remote: string; top: number; left: number }
    | null
  >(null)
  const ref = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const branchListRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => {
    setOpen(false)
    triggerRef.current?.focus()
  }, [])
  useClickOutside([ref, menuRef], () => { if (open) close() })
  useMenuKeyboard(menuRef, open, close)

  const checkedOut = branches.find((b) => b.isCurrent)?.name
  const currentBranch = checkedOut ?? status?.branch ?? '—'
  useEffect(() => {
    if (!repoPath || !checkedOut) return
    const names = readRecentBranches(repoPath)
    if (names[0] === checkedOut) return
    try {
      localStorage.setItem('gitloom:recent-branches:' + repoPath, JSON.stringify([checkedOut, ...names.filter((n) => n !== checkedOut)].slice(0, 5)))
    } catch {
      // The current branch remains available without storage.
    }
  }, [repoPath, checkedOut])

  useEffect(() => {
    if (!open || !repoPath) return
    let active = true
    window.api.git.branchOverview(repoPath).then((rows) => {
      if (!active) return
      const names = new Map<string, string>()
      for (const row of rows) if (row.upstream && !row.gone) names.set(row.name, row.upstream)
      setUpstreams(names)
    }, () => { /* Upstream labels are optional. */ })
    return () => { active = false }
  }, [open, repoPath])

  const recentBranches = useMemo(() => {
    if (!open) return []
    const names = repoPath ? readRecentBranches(repoPath) : []
    const recent = names.flatMap((name) => branches.find((b) => b.name === name) ?? [])
    return recent.length ? recent : branches.filter((b) => b.isCurrent)
  }, [open, repoPath, branches])
  const recentTree = useMemo(() => {
    const tree = buildPathTree(recentBranches, (b) => b.name)
    function rank(node: (typeof tree)[number]): number {
      if (node.kind === 'leaf') return recentBranches.indexOf(node.item)
      const prefix = node.path + '/'
      return recentBranches.findIndex((branch) => branch.name.startsWith(prefix))
    }
    function order(nodes: typeof tree): void {
      nodes.sort((a, b) => rank(a) - rank(b))
      for (const node of nodes) if (node.kind === 'folder') order(node.children)
    }
    order(tree)
    return tree
  }, [recentBranches])
  const query = filter.trim().toLowerCase()
  const visibleLocal = useMemo(
    () => (query ? branches.filter((b) => b.name.toLowerCase().includes(query)) : branches),
    [branches, query]
  )
  const visibleRemote = useMemo(
    () => (query ? remoteBranches.filter((b) => b.toLowerCase().includes(query)) : remoteBranches),
    [remoteBranches, query]
  )
  const localTree = useMemo(
    () => buildPathTree(visibleLocal, (b) => b.name, { isPinned: (b) => b.isCurrent || isDefaultBranchName(b.name) }),
    [visibleLocal]
  )
  const remoteTree = useMemo(
    () => buildPathTree(visibleRemote, (r) => r, { isPinned: (r) => isDefaultBranchName(r) }),
    [visibleRemote]
  )
  const singleRemoteRoot = remoteTree.length === 1 && remoteTree[0].kind === 'folder' ? remoteTree[0].path : null
  const showFilter = branches.length + remoteBranches.length > 6

  function isFolderExpanded(key: string, defaultExpanded: boolean): boolean {
    if (query) return true
    return toggledFolders.has(key) ? !defaultExpanded : defaultExpanded
  }

  function toggleFolder(key: string): void {
    setToggledFolders((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function toggle(): void {
    if (!open && triggerRef.current) {
      setMenuPos(menuPositionFromTrigger(triggerRef.current))
      setUpstreams(null)
    }
    setFilter('')
    setOpen((v) => !v)
  }

  function handleNewBranch(from?: string): void {
    setOpen(false)
    setRowMenu(null)
    setNewBranchFrom(from ?? null)
    setNewBranchOpen(true)
  }

  function checkoutLocalBranch(branch: (typeof branches)[number]): void {
    setOpen(false)
    setRowMenu(null)
    if (branch.isCurrent) return
    if (branch.worktreePath && !branch.worktreeMissing) void openWorktree(branch.worktreePath)
    else void switchBranch(branch.name)
  }

  function checkoutRemoteRow(remote: string): void {
    const slash = remote.indexOf('/')
    const short = slash >= 0 ? remote.slice(slash + 1) : remote
    const local = branches.find((b) => b.name === remote || (remote.startsWith('origin/') && b.name === short))
    if (local) {
      checkoutLocalBranch(local)
      return
    }
    setOpen(false)
    setRowMenu(null)
    void checkoutRemoteBranch(remote)
  }

  function requestMerge(name: string): void {
    setOpen(false)
    setRowMenu(null)
    setMergeTarget(name)
  }

  function requestRename(name: string): void {
    setOpen(false)
    setRowMenu(null)
    setRenameTarget(name)
  }

  function requestDelete(name: string): void {
    setOpen(false)
    setRowMenu(null)
    setCheckTarget(name)
  }

  function requestUpdate(name: string): void {
    setOpen(false)
    setRowMenu(null)
    void updateBranch(name)
  }

  function requestPush(branch: { name: string }): void {
    const name = branch.name
    const needsUpstream =
      status?.branch === name
        ? !status.upstream
        : !remoteBranches.some((r) => r.endsWith(`/${name}`))
    setOpen(false)
    setRowMenu(null)
    openPushPreview(name, needsUpstream ? 'publish' : 'push')
  }

  async function resolveBranchTip(refName: string): Promise<{ hash: string; shortHash: string; summary: string } | null> {
    if (!repoPath) return null
    try {
      const details = await window.api.git.commitDetails(repoPath, refName)
      return details ? { hash: details.hash, shortHash: details.shortHash, summary: details.summary } : null
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      return null
    }
  }

  async function runCommitAction(kind: 'copy' | 'open' | 'branch' | 'tag' | 'revert', refName: string): Promise<void> {
    setOpen(false)
    setRowMenu(null)
    const details = await resolveBranchTip(refName)
    if (!details) return
    if (kind === 'copy') {
      try {
        await navigator.clipboard.writeText(details.hash)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      }
      return
    }
    if (kind === 'open') {
      const url = projectLink(hosting, 'commit', details.hash)
      if (url) window.open(url, '_blank', 'noopener,noreferrer')
      return
    }
    setCommitAction({ kind, ...details })
  }

  function renderCommitActions(refName: string): JSX.Element {
    const itemClass = `${MENU_ITEM} cursor-pointer outline-none data-[highlighted]:bg-hover-overlay data-[disabled]:pointer-events-none data-[disabled]:opacity-40`
    const run = (kind: 'copy' | 'open' | 'branch' | 'tag' | 'revert'): void => {
      void runCommitAction(kind, refName)
    }
    return (
      <>
        <DropdownMenu.Separator className="my-1 h-px bg-default-border" />
        <DropdownMenu.Item disabled={isBusy} className={itemClass} onSelect={() => run('copy')}>
          <Copy size={13} className="shrink-0 text-tertiary-text" aria-hidden />
          <span className="truncate">{h.copyHash}</span>
        </DropdownMenu.Item>
        <DropdownMenu.Item disabled={isBusy || !canOpenCommit} className={itemClass} onSelect={() => run('open')}>
          <ExternalLink size={13} className="shrink-0 text-tertiary-text" aria-hidden />
          <span className="truncate">{h.openCommit}</span>
        </DropdownMenu.Item>
        <DropdownMenu.Item disabled={isBusy} className={itemClass} onSelect={() => run('branch')}>
          <GitBranchPlus size={13} className="shrink-0 text-tertiary-text" aria-hidden />
          <span className="truncate">{h.branchHere}</span>
        </DropdownMenu.Item>
        <DropdownMenu.Item disabled={isBusy} className={itemClass} onSelect={() => run('tag')}>
          <Tag size={13} className="shrink-0 text-tertiary-text" aria-hidden />
          <span className="truncate">{h.createTagMenu}</span>
        </DropdownMenu.Item>
        <DropdownMenu.Item disabled={isBusy} className={itemClass} onSelect={() => run('revert')}>
          <Undo2 size={13} className="shrink-0 text-tertiary-text" aria-hidden />
          <span className="truncate">{h.revert}</span>
        </DropdownMenu.Item>
      </>
    )
  }

  function clampBranchMenu(x: number, y: number, estimatedHeight: number): { top: number; left: number } {
    const menuWidth = 248
    return {
      left: Math.min(Math.max(8, x), window.innerWidth - menuWidth - 8),
      top: Math.min(Math.max(8, y), window.innerHeight - estimatedHeight - 8)
    }
  }

  function openRowActions(branch: (typeof branches)[number], buttonEl: HTMLElement): void {
    if (rowMenu?.kind === 'local' && rowMenu.branch.name === branch.name) {
      setRowMenu(null)
      return
    }
    const rect = buttonEl.getBoundingClientRect()
    const pos = rail
      ? clampBranchMenu(rect.right - 248, rect.bottom + 4, 460)
      : clampBranchMenu(rect.right + 256 <= window.innerWidth ? rect.right + 6 : rect.left - 254, rect.top, 460)
    setRowMenu({ kind: 'local', branch, ...pos })
  }

  function openLocalContextMenu(e: React.MouseEvent, branch: (typeof branches)[number]): void {
    e.preventDefault()
    e.stopPropagation()
    const pos = clampBranchMenu(e.clientX, e.clientY, 460)
    setRowMenu({ kind: 'local', branch, ...pos })
  }

  function openRemoteContextMenu(e: React.MouseEvent, remote: string): void {
    e.preventDefault()
    e.stopPropagation()
    const pos = clampBranchMenu(e.clientX, e.clientY, 340)
    setRowMenu({ kind: 'remote', remote, ...pos })
  }

  const DEPTH_STEP = 18
  const BASE_PAD = 8

  function renderLocalNodes(nodes: PathTreeNode<(typeof branches)[number]>[], depth: number, recent = false): JSX.Element[] {
    return nodes.map((node) => {
      const padLeft = BASE_PAD + depth * DEPTH_STEP
      if (node.kind === 'folder') {
        const key = `${recent ? 'recent' : 'local'}:${node.path}`
        const hasCurrent = node.children.some((c) => (c.kind === 'leaf' ? c.item.isCurrent : c.containsPinned))
        const expanded = isFolderExpanded(key, recent || hasCurrent)
        return (
          <li key={key}>
            <button
              type="button"
              role={rail ? undefined : 'menuitem'}
              disabled={!rail && !!query}
              onClick={() => toggleFolder(key)}
              aria-expanded={expanded}
              style={{ paddingLeft: padLeft }}
              className="nl-tree-row w-full text-left text-[12.5px] text-secondary-text hover:text-primary-text"
            >
              <span className="flex items-center justify-center text-tertiary-text">
                {expanded ? <ChevronDown size={13} aria-hidden /> : <ChevronRight size={13} aria-hidden />}
              </span>
              <span className="flex items-center justify-center text-tertiary-text">
                {expanded ? <FolderOpen size={14} strokeWidth={1.6} aria-hidden /> : <Folder size={14} strokeWidth={1.6} aria-hidden />}
              </span>
              <span className="truncate font-normal text-primary-text/90">{node.name}</span>
              <span className="col-span-2 justify-self-end pr-1.5 text-[10.5px] tabular-nums text-tertiary-text/75">
                {node.count}
              </span>
            </button>
            {expanded && (
              <div className="nl-tree-group">
                <span className="nl-tree-guide" style={{ left: padLeft + 7 }} aria-hidden />
                <ul className="flex flex-col">{renderLocalNodes(node.children, depth + 1, recent)}</ul>
              </div>
            )}
          </li>
        )
      }

      const branch = node.item
      const isDefault = isDefaultBranchName(branch.name)
      const menuOpen = rowMenu?.kind === 'local' && rowMenu.branch.name === branch.name
      const inspected = rail && logBranch === branch.name
      const upstream = upstreams?.get(branch.name) ?? (branch.isCurrent ? status?.upstream : null)
      // Only the checked-out branch is pulled; other rows update by fetching remote refs.
      const updateLabel = branch.isCurrent ? t.pullBranchAria(branch.name) : t.updateBranchAria(branch.name)
      return (
        <li
          key={branch.name}
          style={{ paddingLeft: padLeft }}
          className={`nl-tree-row group/branch ${inspected ? 'is-inspected' : rail && branch.isCurrent ? 'is-active' : ''}`}
        >
          {/* Reserved 16px chevron column keeps branch icons aligned with sibling folder icons */}
          <span aria-hidden />
          <span className="flex items-center justify-center">
            {branch.isCurrent ? (
              <Tag size={13} strokeWidth={1.8} className="text-warning-amber" aria-hidden />
            ) : isDefault ? (
              <Star size={12} strokeWidth={1.7} className="fill-warning-amber/80 text-warning-amber" aria-hidden />
            ) : (
              <GitBranch size={13} strokeWidth={1.6} className="text-tertiary-text" aria-hidden />
            )}
          </span>
          <button
            type="button"
            disabled={isBusy}
            role={rail ? undefined : 'menuitem'}
            data-branch={rail ? undefined : branch.name}
            aria-current={branch.isCurrent || undefined}
            title={
              branch.worktreePath
                ? branch.worktreeMissing
                  ? t.worktreeGoneTitle(branch.name, displayFolder(branch.worktreePath))
                  : t.openWorktreeTitle(branch.name, displayFolder(branch.worktreePath))
                : rail ? t.branchInspectHint(branch.name) : branch.name
            }
            onClick={() => rail ? void setLogBranch(branch.name) : checkoutLocalBranch(branch)}
            onDoubleClick={rail ? () => checkoutLocalBranch(branch) : undefined}
            onKeyDown={(e) => {
              if (!rail && e.key === 'ArrowRight') openRowActions(branch, e.currentTarget.parentElement!)
            }}
            onContextMenu={(e) => openLocalContextMenu(e, branch)}
            className={`flex min-w-0 items-center gap-2 text-left text-[12.5px] leading-6 ${
              branch.isCurrent || inspected ? 'font-medium text-primary-text' : 'text-secondary-text hover:text-primary-text'
            }`}
          >
            <span className="truncate">{node.name}</span>
            {!rail && upstream && (
              <span title={upstream} className="max-w-[50%] truncate text-[11.5px] font-normal text-tertiary-text">{upstream}</span>
            )}
          </button>
          <span className="flex shrink-0 items-center gap-1 pr-0.5">
            {branch.isCurrent && status && status.ahead > 0 && (
              <span className="font-mono text-[10px] font-medium tabular-nums text-success-green" title={t.commitsAhead(status.ahead)}>
                ↑{status.ahead}
              </span>
            )}
            {branch.isCurrent && status && status.behind > 0 && (
              <span className="font-mono text-[10px] font-medium tabular-nums text-warning-amber" title={t.commitsBehind(status.behind)}>
                ↓{status.behind}
              </span>
            )}
            {branch.isCurrent ? rail && (
              <span className="rounded-[4px] bg-warning-amber-soft px-1 py-px text-[9.5px] font-semibold tracking-wide text-warning-amber" aria-label={t.currentMarker}>
                HEAD
              </span>
            ) : branch.worktreePath ? (
              <span
                className={`rounded-[4px] px-1 py-px text-[9.5px] font-medium ${
                  branch.worktreeMissing
                    ? 'bg-warning-amber-soft text-warning-amber'
                    : 'bg-command-blue-soft text-command-blue'
                }`}
              >
                {rail ? 'wt' : branch.worktreeMissing ? t.worktreeFolderGone : t.worktreeBadge}
              </span>
            ) : null}
            {rail && (
              <span className="branch-quick-actions items-center gap-0.5">
                <button
                  type="button"
                  disabled={isBusy}
                  aria-label={updateLabel}
                  title={updateLabel}
                  onClick={(e) => {
                    e.stopPropagation()
                    requestUpdate(branch.name)
                  }}
                  className="flex size-[20px] items-center justify-center rounded-sm text-tertiary-text transition-colors hover:bg-hover-overlay hover:text-primary-text disabled:opacity-40"
                >
                  <ArrowDownToLine size={13} strokeWidth={1.7} aria-hidden />
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  aria-label={t.pushBranchAria(branch.name)}
                  title={t.pushBranchAria(branch.name)}
                  onClick={(e) => {
                    e.stopPropagation()
                    requestPush(branch)
                  }}
                  className="flex size-[20px] items-center justify-center rounded-sm text-tertiary-text transition-colors hover:bg-hover-overlay hover:text-primary-text disabled:opacity-40"
                >
                  <ArrowUpFromLine size={13} strokeWidth={1.7} aria-hidden />
                </button>
              </span>
            )}
          </span>
          <button
            type="button"
            aria-haspopup="menu"
            role={rail ? undefined : 'menuitem'}
            aria-expanded={menuOpen}
            aria-label={rail ? t.branchActions : branch.name + ' · ' + t.branchActions}
            title={t.branchActions}
            onClick={(e) => {
              e.stopPropagation()
              openRowActions(branch, e.currentTarget)
            }}
            className={`flex size-[20px] items-center justify-center rounded-sm text-tertiary-text transition-opacity hover:bg-hover-overlay hover:text-primary-text ${
              menuOpen ? 'opacity-100 bg-hover-overlay text-primary-text' : !rail ? '' : 'opacity-0 group-focus-within/branch:opacity-100 group-hover/branch:opacity-100'
            }`}
          >
            {rail ? <MoreHorizontal size={12} aria-hidden /> : <ChevronRight size={13} aria-hidden />}
          </button>
        </li>
      )
    })
  }

  function renderRemoteNodes(nodes: PathTreeNode<string>[], depth: number): JSX.Element[] {
    return nodes.map((node) => {
      const padLeft = BASE_PAD + depth * DEPTH_STEP
      if (node.kind === 'folder') {
        const key = `remote:${node.path}`
        const expanded = isFolderExpanded(key, node.path === singleRemoteRoot)
        return (
          <li key={key}>
            <button
              type="button"
              role={rail ? undefined : 'menuitem'}
              disabled={!rail && !!query}
              onClick={() => toggleFolder(key)}
              aria-expanded={expanded}
              style={{ paddingLeft: padLeft }}
              className="nl-tree-row w-full text-left text-[12.5px] text-secondary-text hover:text-primary-text"
            >
              <span className="flex items-center justify-center text-tertiary-text">
                {expanded ? <ChevronDown size={13} aria-hidden /> : <ChevronRight size={13} aria-hidden />}
              </span>
              <span className="flex items-center justify-center text-tertiary-text">
                {expanded ? <FolderOpen size={14} strokeWidth={1.6} aria-hidden /> : <Folder size={14} strokeWidth={1.6} aria-hidden />}
              </span>
              <span className="truncate text-primary-text/90">{node.name}</span>
              <span className="col-span-2 justify-self-end pr-1.5 text-[10.5px] tabular-nums text-tertiary-text/75">
                {node.count}
              </span>
            </button>
            {expanded && (
              <div className="nl-tree-group">
                <span className="nl-tree-guide" style={{ left: padLeft + 7 }} aria-hidden />
                <ul className="flex flex-col">{renderRemoteNodes(node.children, depth + 1)}</ul>
              </div>
            )}
          </li>
        )
      }

      const remote = node.item
      const isDefault = isDefaultBranchName(remote)
      const inspected = rail && logBranch === remote
      return (
        <li key={remote}>
          <button
            type="button"
            disabled={isBusy}
            style={{ paddingLeft: padLeft }}
            role={rail ? undefined : 'menuitem'}
            data-branch={rail ? undefined : remote}
            title={rail ? t.branchInspectHint(remote) : t.checkoutRemoteTitle(remote.slice(remote.indexOf('/') + 1), remote)}
            onClick={() => {
              if (rail) return void setLogBranch(remote)
              checkoutRemoteRow(remote)
            }}
            onDoubleClick={rail ? () => checkoutRemoteRow(remote) : undefined}
            onContextMenu={rail ? (e) => openRemoteContextMenu(e, remote) : undefined}
            className={`nl-tree-row w-full text-left text-[12.5px] disabled:opacity-40 ${
              inspected ? 'is-inspected font-medium text-primary-text' : 'text-secondary-text hover:text-primary-text'
            }`}
          >
            <span aria-hidden />
            <span className="flex items-center justify-center">
              {isDefault ? (
                <Star size={12} strokeWidth={1.7} className="fill-warning-amber/75 text-warning-amber" aria-hidden />
              ) : (
                <GitBranch size={13} strokeWidth={1.6} className="text-tertiary-text" aria-hidden />
              )}
            </span>
            <span className="truncate">{node.name}</span>
            <span aria-hidden />
            <span aria-hidden />
          </button>
        </li>
      )
    })
  }

  function renderSection(label: string, count: number, expanded: boolean, toggle: () => void, rows: () => JSX.Element[]): JSX.Element | null {
    if (!count) return null
    const visible = !!query || expanded
    return (
      <div>
        <button
          type="button"
          role={rail ? undefined : 'menuitem'}
          disabled={!rail && !!query}
          onClick={toggle}
          aria-expanded={visible}
          className="flex h-6 w-full items-center gap-1.5 rounded-sm px-1 text-left text-[12px] font-semibold text-primary-text/90 transition-colors hover:bg-hover-overlay"
        >
          {visible ? (
            <ChevronDown size={13} className="shrink-0 text-tertiary-text" aria-hidden />
          ) : (
            <ChevronRight size={13} className="shrink-0 text-tertiary-text" aria-hidden />
          )}
          <span className="min-w-0 flex-1 truncate">{label}</span>
          <span className="shrink-0 pr-1 text-[10.5px] font-normal tabular-nums text-tertiary-text">{count}</span>
        </button>
        {visible && (
          <div className="nl-tree-group mt-0.5">
            <span className="nl-tree-guide" style={{ left: 9 }} aria-hidden />
            <ul className="flex flex-col">{rows()}</ul>
          </div>
        )}
      </div>
    )
  }

  const localExpanded = localOpen ?? (rail || recentBranches.length === 0)
  const sections = (rail || open) && (
    <div className="flex flex-col gap-1">
      {!rail && !query && renderSection(initial.recents, recentBranches.length, recentOpen, () => setRecentOpen(!recentOpen),
        () => renderLocalNodes(recentTree, 1, true))}
      {renderSection(t.localBranches, visibleLocal.length, localExpanded,
        () => setLocalOpen(!localExpanded), () => renderLocalNodes(localTree, 1))}
      {renderSection(t.remotes, visibleRemote.length, remoteOpen, () => setRemoteOpen(!remoteOpen),
        () => renderRemoteNodes(remoteTree, 1))}
    </div>
  )

  return (
    <div className={rail ? 'relative flex min-h-0 flex-1 flex-col' : compact ? COMPACT_STATUS_CARD : 'relative shrink-0'} ref={ref}>
      {rail ? (
        <>
          {/* Persistent slim search + new branch header (matches IDEA branch tree) */}
          <div className="branch-search mb-1.5 flex shrink-0 items-center gap-1 px-1">
            <label className="field flex h-[26px] min-w-0 flex-1 items-center gap-1.5 px-2 py-0">
              <Search size={12} className="shrink-0 text-tertiary-text" aria-hidden />
              <input
                type="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder={t.filterBranchesPlaceholder}
                aria-label={t.filterBranches}
                className="min-w-0 flex-1 bg-transparent text-caption text-primary-text outline-none placeholder:text-tertiary-text"
              />
            </label>
            <button
              type="button"
              className="flex size-[26px] shrink-0 items-center justify-center rounded-sm border border-default-border bg-coal-raised/70 text-secondary-text transition-colors hover:bg-hover-overlay hover:text-primary-text disabled:opacity-40"
              onClick={() => handleNewBranch()}
              disabled={isBusy}
              title={t.newBranch}
              aria-label={t.newBranch}
            >
              <Plus size={13} aria-hidden />
            </button>
          </div>
          <div className="branch-list min-h-0 flex-1 overflow-y-auto pr-0.5">
            {visibleLocal.length === 0 && visibleRemote.length === 0 ? (
              <p className="px-2 py-3 text-caption text-tertiary-text">{t.noBranchFound}</p>
            ) : (
              sections
            )}
          </div>
        </>
      ) : (
      <button
        ref={triggerRef}
        type="button"
        className={compact ? COMPACT_STATUS_TRIGGER : STATUS_TRIGGER}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={compact ? t.currentBranchAria(currentBranch) : undefined}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault()
            toggle()
          }
        }}
        disabled={isBusy}
      >
        <GitBranch size={15} className="shrink-0 text-secondary-text" aria-hidden />
        {compact ? (
          <span title={currentBranch} className="branch-label truncate text-body font-medium text-primary-text">
            {currentBranch}
          </span>
        ) : (
          <span className="flex flex-col gap-0.5 leading-tight">
            <span className="text-label uppercase tracking-wide text-tertiary-text">{t.currentBranch}</span>
            <span title={currentBranch} className="max-w-60 truncate text-body font-medium text-primary-text">
              {currentBranch}
            </span>
          </span>
        )}
        <ChevronDown size={13} className={`${CHEVRON} ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      )}
      {rowMenu && (
        <DropdownMenu.Root
          open
          onOpenChange={(next) => {
            if (!next) setRowMenu(null)
          }}
        >
          <DropdownMenu.Trigger asChild>
            <span
              aria-hidden
              style={{ position: 'fixed', left: rowMenu.left, top: rowMenu.top, width: 1, height: 1, pointerEvents: 'none' }}
            />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="start"
              side="bottom"
              sideOffset={2}
              collisionPadding={8}
              aria-label={t.branchActions}
              className="z-50 min-w-[232px] max-w-[288px] rounded-md border border-default-border bg-coal-raised p-1 shadow-floating outline-none"
            >
              {rowMenu.kind === 'local' ? (
                <>
                  {!rowMenu.branch.isCurrent && (
                    <DropdownMenu.Item
                      disabled={isBusy}
                      className={`${MENU_ITEM} cursor-pointer outline-none data-[highlighted]:bg-hover-overlay data-[disabled]:pointer-events-none data-[disabled]:opacity-40`}
                      onSelect={() => {
                        setOpen(false)
                        checkoutLocalBranch(rowMenu.branch)
                      }}
                    >
                      <GitBranch size={13} className="shrink-0 text-tertiary-text" aria-hidden />
                      <span className="truncate">{t.checkoutBranch(rowMenu.branch.name)}</span>
                    </DropdownMenu.Item>
                  )}
                  <DropdownMenu.Item
                    disabled={isBusy}
                    className={`${MENU_ITEM} cursor-pointer outline-none data-[highlighted]:bg-hover-overlay data-[disabled]:pointer-events-none data-[disabled]:opacity-40`}
                    onSelect={() => {
                      setOpen(false)
                      handleNewBranch(rowMenu.branch.name)
                    }}
                  >
                    <GitBranchPlus size={13} className="shrink-0 text-tertiary-text" aria-hidden />
                    <span className="truncate">{t.newBranchFrom(rowMenu.branch.name)}</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    className={`${MENU_ITEM} cursor-pointer outline-none data-[highlighted]:bg-hover-overlay`}
                    onSelect={() => {
                      const target = rowMenu.branch.name
                      setOpen(false)
                      setRowMenu(null)
                      setDiffBranchTarget(target)
                    }}
                  >
                    <FileDiff size={13} className="shrink-0 text-tertiary-text" aria-hidden />
                    <span className="truncate">{t.diffWithWorkingTree}</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="my-1 h-px bg-default-border" />
                  <DropdownMenu.Item
                    disabled={isBusy}
                    className={`${MENU_ITEM} cursor-pointer outline-none data-[highlighted]:bg-hover-overlay data-[disabled]:pointer-events-none data-[disabled]:opacity-40`}
                    onSelect={() => requestUpdate(rowMenu.branch.name)}
                  >
                    <ArrowDownToLine size={14} className="shrink-0 text-tertiary-text" aria-hidden />
                    <span className="truncate">{t.updateBranch}</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    disabled={isBusy}
                    className={`${MENU_ITEM} cursor-pointer outline-none data-[highlighted]:bg-hover-overlay data-[disabled]:pointer-events-none data-[disabled]:opacity-40`}
                    onSelect={() => requestPush(rowMenu.branch)}
                  >
                    <ArrowUpFromLine size={14} className="shrink-0 text-tertiary-text" aria-hidden />
                    <span className="truncate">{t.pushBranch}</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="my-1 h-px bg-default-border" />
                  <DropdownMenu.Item
                    disabled={isBusy}
                    className={`${MENU_ITEM} cursor-pointer outline-none data-[highlighted]:bg-hover-overlay data-[disabled]:pointer-events-none data-[disabled]:opacity-40`}
                    onSelect={() => {
                      setOpen(false)
                      requestRename(rowMenu.branch.name)
                    }}
                  >
                    <Pencil size={13} className="shrink-0 text-tertiary-text" aria-hidden />
                    <span className="truncate">{t.renameBranchMenu}</span>
                  </DropdownMenu.Item>
                  {!rowMenu.branch.isCurrent && (
                    <>
                      <DropdownMenu.Item
                        disabled={isBusy}
                        title={t.mergeFromTo(rowMenu.branch.name, currentBranch)}
                        className={`${MENU_ITEM} cursor-pointer outline-none data-[highlighted]:bg-hover-overlay data-[disabled]:pointer-events-none data-[disabled]:opacity-40`}
                        onSelect={() => {
                          setOpen(false)
                          requestMerge(rowMenu.branch.name)
                        }}
                      >
                        <GitMerge size={13} className="shrink-0 text-tertiary-text" aria-hidden />
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate">{t.mergeConfirm}</span>
                          <span className="truncate text-[10.5px] font-normal text-tertiary-text">
                            {t.mergeFromTo(rowMenu.branch.name, currentBranch)}
                          </span>
                        </span>
                      </DropdownMenu.Item>
                      {!rowMenu.branch.worktreePath && (
                        <DropdownMenu.Item
                          disabled={isBusy}
                          className={`${MENU_ITEM} cursor-pointer text-danger-red outline-none data-[highlighted]:bg-danger-red-soft data-[disabled]:pointer-events-none data-[disabled]:opacity-40`}
                          onSelect={() => {
                            setOpen(false)
                            requestDelete(rowMenu.branch.name)
                          }}
                        >
                          <Trash2 size={13} className="shrink-0" aria-hidden />
                          <span className="truncate">{t.deleteConfirm}</span>
                        </DropdownMenu.Item>
                      )}
                    </>
                  )}
                  {renderCommitActions(`refs/heads/${rowMenu.branch.name}`)}
                </>
              ) : (
                <>
                  <DropdownMenu.Item
                    disabled={isBusy}
                    className={`${MENU_ITEM} cursor-pointer outline-none data-[highlighted]:bg-hover-overlay data-[disabled]:pointer-events-none data-[disabled]:opacity-40`}
                    onSelect={() => {
                      const target = rowMenu.remote
                      setOpen(false)
                      setRowMenu(null)
                      void checkoutRemoteBranch(target)
                    }}
                  >
                    <DownloadCloud size={13} className="shrink-0 text-tertiary-text" aria-hidden />
                    <span className="truncate">{t.checkoutBranch(rowMenu.remote)}</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    disabled={isBusy}
                    className={`${MENU_ITEM} cursor-pointer outline-none data-[highlighted]:bg-hover-overlay data-[disabled]:pointer-events-none data-[disabled]:opacity-40`}
                    onSelect={() => {
                      setOpen(false)
                      handleNewBranch(rowMenu.remote)
                    }}
                  >
                    <GitBranchPlus size={13} className="shrink-0 text-tertiary-text" aria-hidden />
                    <span className="truncate">{t.newBranchFrom(rowMenu.remote)}</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    className={`${MENU_ITEM} cursor-pointer outline-none data-[highlighted]:bg-hover-overlay`}
                    onSelect={() => {
                      const target = rowMenu.remote
                      setOpen(false)
                      setRowMenu(null)
                      setDiffBranchTarget(target)
                    }}
                  >
                    <FileDiff size={13} className="shrink-0 text-tertiary-text" aria-hidden />
                    <span className="truncate">{t.diffWithWorkingTree}</span>
                  </DropdownMenu.Item>
                  {renderCommitActions(`refs/remotes/${rowMenu.remote}`)}
                </>
              )}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      )}
      {open &&
        menuPos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              top: menuPos.top,
              left: `clamp(8px, ${menuPos.left}px, 100vw - 368px)`,
              maxHeight: `min(420px, 100vh - ${menuPos.top + 8}px)`
            }}
            className={`${MENU_PANEL} flex w-[min(360px,100vw-16px)] flex-col`}
          >
            <button type="button" role="menuitem" className={`${MENU_ITEM} text-command-blue`} onClick={() => handleNewBranch()}>
              <Plus size={14} aria-hidden /> {t.newBranch}
            </button>
            {showFilter && (
              <input
                type="search"
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value)
                  if (branchListRef.current) branchListRef.current.scrollTop = 0
                }}
                onKeyDownCapture={(e) => {
                  if (!query || e.key !== 'ArrowDown' || e.nativeEvent.isComposing) return
                  e.preventDefault()
                  e.stopPropagation()
                  branchListRef.current?.querySelector<HTMLButtonElement>('[data-branch]:enabled')?.focus()
                }}
                placeholder={t.filterBranchesPlaceholder}
                aria-label={t.filterBranches}
                className="field mt-1.5 w-full shrink-0 py-1.5"
              />
            )}
            <hr className="my-1.5 h-px shrink-0 border-0 bg-default-border" />
            <div ref={branchListRef} className="min-h-0 overflow-y-auto">
              {visibleLocal.length === 0 && visibleRemote.length === 0 && (
                <p className="px-2.5 py-1.5 text-caption text-tertiary-text">{t.noBranchFound}</p>
              )}
              {sections}
            </div>
          </div>,
          document.body
        )}
      <MergeBranchDialog
        source={mergeTarget}
        currentBranch={currentBranch}
        repoPath={repoPath}
        onCancel={() => setMergeTarget(null)}
        onConfirm={(name) => {
          setMergeTarget(null)
          void mergeBranch(name)
        }}
      />
      <DeleteBranchDialog
        name={checkTarget}
        repoPath={repoPath}
        onCancel={() => setCheckTarget(null)}
        onDelete={(name, tip, remoteTip) => {
          setCheckTarget(null)
          void deleteCheckedBranch(name, tip, remoteTip)
        }}
        onFallback={(name) => {
          setCheckTarget(null)
          setDeleteTarget({ name, force: false })
        }}
      />
      <ConfirmDialog
        open={deleteTarget !== null}
        danger
        title={deleteTarget?.force ? t.deleteForceTitle : t.deleteTitle}
        message={
          !deleteTarget
            ? ''
            : deleteTarget.force
              ? t.deleteForceMessage(deleteTarget.name)
              : t.deleteMessage(deleteTarget.name)
        }
        confirmLabel={deleteTarget?.force ? t.deleteForceConfirm : t.deleteConfirm}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          const target = deleteTarget
          setDeleteTarget(null)
          if (!target) return
          void deleteBranch(target.name, target.force).then((done) => {
            // git refused the safe delete: ask once more, now spelling out the loss.
            if (!done) setDeleteTarget({ name: target.name, force: true })
          })
        }}
      />
      <PromptDialog
        open={newBranchOpen}
        title={newBranchFrom ? t.newBranchFrom(newBranchFrom) : t.newBranch}
        label={t.branchName}
        placeholder="feature/…"
        confirmLabel={t.createBranch}
        transform={sanitizeBranchInput}
        validate={(name) => validateBranchName(name, branches.map((b) => b.name))}
        onCancel={() => {
          setNewBranchOpen(false)
          setNewBranchFrom(null)
          triggerRef.current?.focus()
        }}
        onConfirm={(name) => {
          const from = newBranchFrom ?? undefined
          setNewBranchOpen(false)
          setNewBranchFrom(null)
          void createBranch(name, true, from)
        }}
      />
      <RevisionDiffModal
        repoPath={repoPath}
        revision={diffBranchTarget}
        onClose={() => setDiffBranchTarget(null)}
      />
      <PromptDialog
        open={renameTarget !== null}
        title={t.renameTitle}
        message={renameTarget ? t.renameMessage(renameTarget) : undefined}
        label={t.newName}
        initialValue={renameTarget ?? ''}
        confirmLabel={t.renameConfirm}
        transform={sanitizeBranchInput}
        validate={(name) =>
          name === renameTarget
            ? t.renameSameName
            : validateBranchName(
                name,
                branches.map((b) => b.name).filter((b) => b !== renameTarget)
              )
        }
        onCancel={() => setRenameTarget(null)}
        onConfirm={(name) => {
          const oldName = renameTarget
          setRenameTarget(null)
          if (oldName) void renameBranch(oldName, name)
        }}
      />
      <PromptDialog
        open={commitAction?.kind === 'branch'}
        title={h.branchFromTitle}
        message={commitAction ? h.branchFromMessage(commitAction.shortHash) : undefined}
        label={h.branchName}
        placeholder="feature/…"
        confirmLabel={h.createBranch}
        transform={sanitizeBranchInput}
        validate={(name) => validateBranchName(name, branches.map((b) => b.name))}
        onCancel={() => setCommitAction(null)}
        onConfirm={(name) => {
          const target = commitAction
          setCommitAction(null)
          if (target) void createBranch(name, true, target.hash)
        }}
      />
      <PromptDialog
        open={commitAction?.kind === 'tag'}
        title={g.tagDialogTitle}
        message={commitAction ? g.tagDialogMessage(commitAction.shortHash) : undefined}
        label={g.tagName}
        placeholder="v1.0.0"
        confirmLabel={g.createTag}
        transform={(value) => value.replace(/\s+/g, '-')}
        validate={(name) =>
          tagNames.has(name) ? g.tagNameTaken : isValidTagName(name) ? null : g.tagNameInvalid
        }
        onCancel={() => setCommitAction(null)}
        onConfirm={(name) => {
          const target = commitAction
          setCommitAction(null)
          if (target) void createTag(name, target.hash)
        }}
      />
      <ConfirmDialog
        open={commitAction?.kind === 'revert'}
        title={h.revertDialogTitle}
        message={commitAction ? h.revertDialogMessage(commitAction.summary, commitAction.shortHash) : ''}
        confirmLabel={h.revertConfirm}
        onCancel={() => setCommitAction(null)}
        onConfirm={() => {
          const target = commitAction
          setCommitAction(null)
          if (target) void revertCommit(target.hash)
        }}
      />
    </div>
  )
}

function SyncCard({ compact, rail = false, inlineLabel = false }: { compact: boolean; rail?: boolean; inlineLabel?: boolean }): JSX.Element {
  const status = useRepoStore((s) => s.status)
  const isBusy = useRepoStore((s) => s.isBusy)
  const lastFetchedAt = useRepoStore((s) => s.lastFetchedAt)
  const forcePushPrompt = useRepoStore((s) => s.forcePushPrompt)
  const forcePush = useRepoStore((s) => s.forcePush)
  const dismissForcePush = useRepoStore((s) => s.dismissForcePush)
  const currentRepoPath = useRepoStore((s) => s.currentRepoPath)
  const t = useT().topBar
  const tp = useT().publish
  const [publishOpen, setPublishOpen] = useState(false)
  const project = useProjectHosting()
  const needsRepository = !!status && !!project.path && !project.hasOrigin
  // "Create and publish" from the start screen lands here with the repo open.
  const publishPrompt = useRepoStore((s) => s.publishPrompt)
  const clearPublishPrompt = useRepoStore((s) => s.clearPublishPrompt)
  useEffect(() => {
    if (!publishPrompt || !currentRepoPath) return
    clearPublishPrompt()
    // oxlint-disable-next-line react/set-state-in-effect -- opens the publish dialog the start screen asked for, then clears the request
    setPublishOpen(true)
  }, [publishPrompt, currentRepoPath, clearPublishPrompt])
  function closePublish(): void {
    setPublishOpen(false)
    void refreshProject(currentRepoPath)
  }

  const forcePushDialog = (
    <ConfirmDialog
      open={forcePushPrompt !== null}
      danger
      title={t.forcePushTitle}
      message={forcePushPrompt ? t.forcePushMessage(forcePushPrompt.branch) : ''}
      confirmLabel={t.forcePushConfirm}
      onCancel={dismissForcePush}
      onConfirm={() => void forcePush()}
    />
  )

  let icon = <RefreshCw size={16} className="text-secondary-text" aria-hidden />
  let label = t.fetchOrigin
  let subtitle = timeAgo(t, lastFetchedAt)
  // The segment takes the tint of a pending step, so it reads from any tab.
  let tone: 'idle' | 'command' | 'warning' = 'idle'

  if (needsRepository && !publishOpen && (project.preferences.provider === 'git' || project.preferences.provider === 'gitlab' || project.webUrl)) return forcePushDialog

  if (needsRepository) {
    icon = <Github size={16} className="text-command-blue" />
    label = tp.topBarLabel
    subtitle = tp.topBarHint
    tone = 'command'
  } else if (status && !status.upstream) {
    icon = <UploadCloud size={16} className="text-command-blue" aria-hidden />
    label = t.publishBranch
    subtitle = t.notPublished
    tone = 'command'
  } else if (status && status.behind > 0 && status.ahead > 0) {
    icon = <RefreshCw size={16} className="text-warning-amber" aria-hidden />
    label = t.syncDiverged(status.behind, status.ahead)
    subtitle = t.divergedFromRemote
    tone = 'warning'
  } else if (status && status.behind > 0) {
    icon = <DownloadCloud size={16} className="text-warning-amber" aria-hidden />
    label = t.pullOrigin(status.behind)
    subtitle = t.commitsBehind(status.behind)
    tone = 'warning'
  } else if (status && status.ahead > 0) {
    icon = <UploadCloud size={16} className="text-command-blue" aria-hidden />
    label = t.pushOrigin(status.ahead)
    subtitle = t.commitsAhead(status.ahead)
    tone = 'command'
  }

  if (isBusy) icon = <Loader2 size={16} className="animate-spin text-secondary-text" aria-hidden />

  if (rail) {
    return (
      <>
        {forcePushDialog}
        <PublishRepositoryDialog open={publishOpen} onClose={closePublish} />
        <button
          type="button"
          className="nl-sync-card flex w-full flex-col items-start gap-0.5 px-2.5 py-2 text-left disabled:opacity-40"
          data-tone={tone}
          onClick={() => void activatePushOrSync()}
          disabled={isBusy}
          title={`${label} — ${subtitle}`}
        >
          <span className="flex w-full items-center justify-between gap-2 text-meta text-tertiary-text">
            <span className="truncate">{subtitle}</span>
            <span className="shrink-0">{icon}</span>
          </span>
          <span className="w-full truncate text-caption font-semibold text-primary-text">{label}</span>
        </button>
      </>
    )
  }

  if (compact) {
    return (
      <>
      {forcePushDialog}
      <PublishRepositoryDialog open={publishOpen} onClose={closePublish} />
      <button
        type="button"
        className={`sync-trigger flex h-full ${inlineLabel ? 'gap-1.5 px-2 text-caption' : 'w-7'} items-center justify-center ${inlineLabel && tone !== 'idle' ? 'font-medium text-primary-text' : 'text-secondary-text'} transition-[background-color,transform] duration-100 hover:bg-hover-overlay hover:text-primary-text disabled:opacity-40`}
        data-tone={tone}
        onClick={() => void activatePushOrSync()}
        disabled={isBusy}
        title={`${label} — ${subtitle}`}
        aria-label={`${label}. ${subtitle}`}
      >
        {icon}
        {inlineLabel && <span className="max-w-48 truncate">{label}</span>}
      </button>
      </>
    )
  }

  return (
    <>
    {forcePushDialog}
    <PublishRepositoryDialog open={publishOpen} onClose={closePublish} />
    <button type="button" className={`${STATUS_TRIGGER} sync-trigger`} data-tone={tone} onClick={() => void activatePushOrSync()} disabled={isBusy}>
      {icon}
      <span className="flex flex-col items-start gap-0.5 leading-tight">
        <span className="text-body font-medium text-primary-text">{label}</span>
        <span className="text-label font-normal text-tertiary-text">{subtitle}</span>
      </span>
    </button>
    </>
  )
}

function GithubUserCard({ compact, rail = false }: { compact: boolean; rail?: boolean }): JSX.Element | null {
  const user = useGithubAuthStore((s) => s.user)
  const loadCurrentUser = useGithubAuthStore((s) => s.loadCurrentUser)
  const t = useT().topBar

  useEffect(() => {
    void loadCurrentUser('github.com')
  }, [loadCurrentUser])

  if (!user) return null

  const displayName = user.name?.trim() || user.login

  if (rail) {
    return (
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-2 rounded-sm px-1 py-1 text-left transition-colors hover:bg-hover-overlay"
        onClick={() => openSettings('general')}
        title={t.githubAccountTitle(displayName, user.login)}
        aria-label={t.githubAccountAria(displayName)}
      >
        <img
          src={user.avatarUrl}
          alt=""
          className="size-6 shrink-0 rounded-full border border-default-border bg-coal-raised object-cover"
        />
        <span className="min-w-0 flex-1 truncate text-caption font-medium text-primary-text">{displayName}</span>
      </button>
    )
  }

  const avatar = (
    <span className="relative z-10 size-8 shrink-0">
      <img
        src={user.avatarUrl}
        alt=""
        className="size-8 rounded-full border border-default-border bg-coal-raised object-cover"
      />
    </span>
  )

  if (compact) {
    return (
      <button
        type="button"
        className="group/account flex h-7 shrink-0 items-center rounded-pill transition-transform duration-100 active:scale-[0.96]"
        onClick={() => openSettings('general')}
        title={t.githubAccountTitle(displayName, user.login)}
        aria-label={t.githubAccountAria(displayName)}
      >
        <img
          src={user.avatarUrl}
          alt=""
          className="size-6 rounded-full border border-default-border bg-coal-raised object-cover"
        />
      </button>
    )
  }

  return (
    <button
      type="button"
      className="group/account flex h-[38px] shrink-0 items-center gap-2 rounded-pill border border-default-border bg-coal-raised/70 pl-1 pr-3 text-left transition-[background-color,color,scale] hover:bg-hover-overlay active:scale-[0.98]"
      onClick={() => openSettings('general')}
      title={t.githubAccountTitle(displayName, user.login)}
      aria-label={t.githubAccountAria(displayName)}
    >
      {avatar}
      <span className="max-w-32 truncate text-caption font-medium text-primary-text">{displayName}</span>
    </button>
  )
}

// Only rendered — right after "Sobre" — while there's actually an update
// to report; idle/checking/not-available/disabled/error stay invisible.
function UpdateIconButton(): JSX.Element | null {
  const status = useUpdateStatus()
  const setView = useRepoStore((s) => s.setView)

  const label = updateStatusLabel(useT().about, status)
  if (!label) return null

  const ready = status.state === 'downloaded'

  return (
    <button
      type="button"
      className={`relative ${ready ? 'flex size-7 items-center justify-center rounded-sm border border-warning-amber/50 bg-warning-amber-soft text-warning-amber transition-transform duration-100 active:scale-[0.96]' : iconBtn(false)} shrink-0`}
      onClick={() => setView('about')}
      title={label}
      aria-label={label}
    >
      <DownloadCloud size={14} className={status.state === 'downloading' ? 'animate-pulse' : undefined} />
      {ready && <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-warning-amber" aria-hidden />}
    </button>
  )
}

const MAX_BLOCKING_FILES_SHOWN = 8

// Mounted once for the whole repo screen: any switch (menu, PR flow, post-merge
// action) can be refused by git because of local changes.
function SwitchBlockedDialog(): JSX.Element {
  const switchBlocked = useRepoStore((s) => s.switchBlocked)
  const changeCount = useRepoStore((s) => s.status?.entries.length ?? 0)
  const stashAndSwitch = useRepoStore((s) => s.stashAndSwitch)
  const cancelBlockedSwitch = useRepoStore((s) => s.cancelBlockedSwitch)
  const t = useT().topBar
  const files = switchBlocked?.files ?? []
  const shown = files.slice(0, MAX_BLOCKING_FILES_SHOWN)

  return (
    <ConfirmDialog
      open={switchBlocked !== null}
      title={t.switchBlockedTitle}
      message={switchBlocked ? t.switchBlockedMessage(switchBlocked.from, switchBlocked.target) : ''}
      // Fixed and short: a long branch name would wrap inside the 34px button.
      confirmLabel={t.stashAndSwitch}
      onCancel={cancelBlockedSwitch}
      onConfirm={() => void stashAndSwitch()}
    >
      <ul className="mt-3 max-h-48 overflow-y-auto rounded-md border border-default-border bg-midnight-base px-3 py-2 font-mono text-caption text-secondary-text">
        {shown.map((file) => (
          <li key={file} className="truncate" title={file}>
            {file}
          </li>
        ))}
        {files.length > shown.length && (
          <li className="font-sans text-tertiary-text">{t.switchBlockedMore(files.length - shown.length)}</li>
        )}
      </ul>
      {switchBlocked && (
        <p className="mt-3 text-caption text-tertiary-text">
          {t.switchBlockedNote(switchBlocked.from, Math.max(changeCount, files.length))}
        </p>
      )}
    </ConfirmDialog>
  )
}

// Mounted next to SwitchBlockedDialog: any switch can also be refused because
// the branch is checked out in another worktree of the same repository.
function WorktreeBlockedDialog(): JSX.Element {
  const blocked = useRepoStore((s) => s.worktreeBlocked)
  const openWorktree = useRepoStore((s) => s.openWorktree)
  const pruneWorktreesAndSwitch = useRepoStore((s) => s.pruneWorktreesAndSwitch)
  const dismiss = useRepoStore((s) => s.dismissWorktreeBlocked)
  const t = useT().topBar

  return (
    <ConfirmDialog
      open={blocked !== null}
      title={blocked?.missing ? t.worktreeGoneDialogTitle : t.worktreeDialogTitle}
      message={
        !blocked ? '' : blocked.missing ? t.worktreeGoneDialogMessage(blocked.target) : t.worktreeDialogMessage(blocked.target)
      }
      confirmLabel={blocked?.missing ? t.pruneAndSwitch : t.openWorktree}
      onCancel={dismiss}
      onConfirm={() => {
        if (!blocked) return
        if (blocked.missing) void pruneWorktreesAndSwitch(blocked.target)
        else void openWorktree(blocked.path)
      }}
    >
      {blocked && (
        <>
          <p
            className="mt-3 flex items-center gap-2 rounded-md border border-default-border bg-midnight-base px-3 py-2 font-mono text-caption text-secondary-text"
            title={displayFolder(blocked.path)}
          >
            <FolderGit2 size={14} className="shrink-0 text-tertiary-text" aria-hidden />
            <span className={`truncate ${blocked.missing ? 'line-through decoration-tertiary-text' : ''}`}>
              {displayFolder(blocked.path)}
            </span>
          </p>
          <p className="mt-3 text-caption text-tertiary-text">
            {blocked.missing ? t.worktreeGoneDialogNote : t.worktreeDialogNote}
          </p>
        </>
      )}
    </ConfirmDialog>
  )
}

interface RepoTab {
  id: ViewName
  label: string
  icon: typeof Inbox
  count?: number
  attention?: boolean
  href?: string
}

function useProjectTabs(): RepoTab[] {
  const project = useProjectHosting()
  const { topBar: { tabs }, inbox } = useT()
  const labels = hostingMessages[useLocale()]
  const github = project.provider === 'github'
  const openPrCount = usePullRequestStore((s) => s.pullRequests.filter((p) => p.state === 'open').length)
  const pending = useInboxStore(pendingMessageCount)
  const items: RepoTab[] = [
    { id: 'pullRequests', label: github ? tabs.pullRequests : labels.review, icon: GitPullRequest, count: openPrCount },
    { id: 'actions', label: github ? tabs.actions : labels.ci, icon: Workflow },
    { id: 'collaborators', label: github ? tabs.collaborators : labels.members, icon: Users },
    { id: 'dashboard', label: tabs.dashboard, icon: LayoutDashboard },
    { id: 'messages', label: inbox.title, icon: Inbox, count: pending, attention: pending > 0 }
  ]
  return items.flatMap((item) => {
    const target = destination(project, item.id)
    if (!target) return []
    return target === 'native' ? item : { ...item, href: target, count: undefined, label: item.label + ' ↗' }
  })
}

function activateTab(tab: RepoTab): void {
  if (tab.href) window.open(tab.href, '_blank', 'noopener,noreferrer')
  else if (tab.id === 'settings') toggleSettings()
  else useRepoStore.getState().setView(tab.id)
}

function ProjectAccount({ compact, rail = false }: { compact: boolean; rail?: boolean }): JSX.Element | null {
  const project = useProjectHosting()
  const title = hostingMessages[useLocale()].open
  if (usePublicGithub()) return <GithubUserCard compact={compact} rail={rail} />
  if (!project.webUrl) return null
  return (
    <a href={project.webUrl} target="_blank" rel="noreferrer" title={project.webUrl} aria-label={title}
      className="inline-flex min-w-0 items-center gap-1.5 rounded-sm px-1.5 py-1 text-caption text-secondary-text hover:bg-hover-overlay hover:text-primary-text">
      <ExternalLink size={14} className="shrink-0" />
      {!compact && <span className="truncate">{project.host}</span>}
    </a>
  )
}

const iconBtn = (active: boolean): string =>
  active
    ? 'flex size-7 items-center justify-center rounded-sm border border-default-border bg-active-overlay text-primary-text transition-transform duration-100 active:scale-[0.96]'
    : 'flex size-7 items-center justify-center rounded-sm text-secondary-text transition-[background-color,color,scale] duration-100 hover:bg-hover-overlay hover:text-primary-text active:scale-[0.96]'

export function WorkbenchRepoContext({ inlineLabel }: { inlineLabel: boolean }): JSX.Element {
  return (
    <div className="wb-switchers flex h-[28px] shrink-0 items-stretch">
      <BranchCard compact />
      <span className="w-px self-center bg-default-border" aria-hidden />
      <SyncCard compact inlineLabel={inlineLabel} />
      <UpstreamSyncCard compact />
    </div>
  )
}

export function WorkbenchRightControls(): JSX.Element {
  const t = useT().topBar
  return (
    <div className="flex shrink-0 items-center gap-2">
      <button
        type="button"
        onClick={openCommandPalette}
        title={`${t.commandPalette.trigger} (Ctrl+K)`}
        aria-label={t.commandPalette.trigger}
        className="inline-flex h-[26px] shrink-0 items-center gap-1.5 rounded-[6px] border border-[var(--wb-island-border)] bg-[var(--wb-island-bg)]/80 px-2 text-[11.5px] text-secondary-text transition-[background-color,color,scale] hover:bg-hover-overlay hover:text-primary-text active:scale-[0.98]"
      >
        <Search size={12} className="shrink-0 text-tertiary-text" aria-hidden />
        <span className="hidden xl:inline">{t.commandPalette.trigger}</span>
        <kbd className="rounded bg-[var(--wb-surface-elevated)] px-1 py-px font-mono text-[10px] text-tertiary-text">
          Ctrl K
        </kbd>
      </button>

      <ProjectAccount compact />
      <UpdateIconButton />
    </div>
  )
}

export function BranchDialogs(): JSX.Element {
  return (
    <>
      <SwitchBlockedDialog />
      <WorktreeBlockedDialog />
    </>
  )
}

function TopBar(): JSX.Element {
  const view = useRepoStore((s) => s.view)
  const closeRepository = useRepoStore((s) => s.closeRepository)
  const leaveView = useRepoStore((s) => s.leaveView)
  const status = useRepoStore((s) => s.status)
  const stashCount = useRepoStore((s) => s.stashes.length)
  const t = useT().topBar
  const projectTabs = useProjectTabs()
  const narrow = useMediaQuery(NARROW_LAYOUT_QUERY)
  const toggleLayoutMode = useWorkbenchLayoutStore((s) => s.toggleMode)
  const [railWidth, setRailWidth] = useState(readSavedRailWidth)
  const railDraggingRef = useRef(false)

  const handleRailResizeStart = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault()
      railDraggingRef.current = true
      const startX = e.clientX
      const startWidth = railWidth
      let latest = startWidth
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'

      function onMove(moveEvent: PointerEvent): void {
        if (!railDraggingRef.current) return
        latest = Math.min(MAX_RAIL_WIDTH, Math.max(MIN_RAIL_WIDTH, startWidth + (moveEvent.clientX - startX)))
        setRailWidth(latest)
      }
      function onUp(): void {
        railDraggingRef.current = false
        document.body.style.cursor = ''
        document.body.style.userSelect = ''
        try {
          localStorage.setItem(RAIL_WIDTH_KEY, String(Math.round(latest)))
        } catch {
          // ignore storage errors
        }
        document.removeEventListener('pointermove', onMove)
        document.removeEventListener('pointerup', onUp)
        document.removeEventListener('pointercancel', onUp)
      }
      document.addEventListener('pointermove', onMove)
      document.addEventListener('pointerup', onUp)
      document.addEventListener('pointercancel', onUp)
    },
    [railWidth]
  )

  const changeEntries = status?.entries ?? []
  const changeCount = changeEntries.length
  const hasConflicts = changeEntries.some(isConflicted)

  const railTabs: RepoTab[] = [
    { id: 'changes', label: t.tabs.changes, icon: FileDiff, count: changeCount, attention: hasConflicts },
    { id: 'history', label: t.tabs.history, icon: Clock },
    { id: 'stash', label: t.tabs.stash, icon: Archive, count: stashCount },
    ...projectTabs
  ]
  const narrowTabs: RepoTab[] = [...railTabs, { id: 'settings', label: t.tabs.settings, icon: Settings2 }]

  if (!narrow) {
    return (
      <>
        <aside
          className="nl-sidebar flex h-full shrink-0 flex-col select-none"
          style={{ width: railWidth }}
          aria-label={t.repoViews}
        >
          {/* Top repo switcher — Northline brand/workspace selector */}
          <header className="flex items-center gap-1 px-2 pt-2.5 pb-2" aria-label={t.repoBranchSync}>
            <RepoCard compact={false} rail />
            <button
              type="button"
              onClick={openCommandPalette}
              title={`${t.commandPalette.trigger} (Ctrl+K)`}
              aria-label={t.commandPalette.trigger}
              className="flex size-7 shrink-0 items-center justify-center rounded-[6px] text-secondary-text transition-[background-color,color,scale] hover:bg-hover-overlay hover:text-primary-text active:scale-[0.96]"
            >
              <Search size={14} aria-hidden />
            </button>
          </header>

          {/* Primary navigation items with live counts */}
          <nav className="flex flex-col gap-0.5 px-2 pb-2.5" aria-label={t.repoViews}>
            {railTabs.map((tab, index) => {
              const Icon = tab.icon
              const active = view === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => activateTab(tab)}
                  onKeyDown={(event) => {
                    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
                    const last = railTabs.length - 1
                    const destinations: Record<string, number> = {
                      ArrowUp: index === 0 ? last : index - 1,
                      ArrowDown: index === last ? 0 : index + 1,
                      Home: 0,
                      End: last
                    }
                    const next = destinations[event.key]
                    if (typeof next !== 'number') return
                    event.preventDefault()
                    event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus()
                  }}
                  title={tab.label}
                  aria-label={tab.count ? `${tab.label} (${tab.count})` : tab.label}
                  aria-current={active ? 'page' : undefined}
                  className={`nl-nav-item ${active ? 'is-active' : ''}`}
                >
                  <Icon size={14} className={active ? 'shrink-0 text-primary-text' : 'shrink-0 text-tertiary-text'} aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{tab.label}</span>
                  {Boolean(tab.count) && (
                    <span
                      className={`inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-[5px] px-1 text-meta font-semibold tabular-nums ${
                        tab.attention
                          ? 'bg-warning-amber-soft text-warning-amber'
                          : active
                            ? 'bg-primary-text/12 text-primary-text'
                            : 'bg-hover-overlay text-secondary-text'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>

          {/* Live branch list — mirrors Northline's Rotations list */}
          <section className="flex min-h-0 flex-1 flex-col border-t border-default-border px-2 pt-2.5 pb-2">
            <BranchCard compact={false} rail />
          </section>

          {/* Pinned bottom sync status card — mirrors Northline's "Your next shift" */}
          <div className="px-2.5 pb-2">
            <SyncCard compact={false} rail />
            <UpstreamSyncCard compact={false} variant="rail" />
          </div>

          {/* Account + back + layout toggle + settings footer — mirrors Northline's bottom bar */}
          <footer className="flex flex-wrap items-center gap-1 border-t border-default-border px-2 py-2 [&>*]:min-w-8">
            <ProjectAccount compact={false} rail />
            <div className="ml-auto flex max-w-full flex-wrap items-center gap-0.5">
              <button
                type="button"
                className={iconBtn(false)}
                onClick={() => leaveView(closeRepository)}
                title={t.backToRecents}
                aria-label={t.backToRecents}
              >
                <ArrowLeft size={14} aria-hidden />
              </button>
              <UpdateIconButton />
              <ThemeToggleButton className={iconBtn(false)} size={14} />
              <DarkSurfaceButton className={iconBtn(false)} size={14} />
              <button
                type="button"
                className={iconBtn(false)}
                onClick={toggleLayoutMode}
                title={t.switchToWorkbench}
                aria-label={t.switchToWorkbench}
              >
                <LayoutPanelTop size={14} aria-hidden />
              </button>
              <button
                type="button"
                data-settings-trigger="true"
                className={iconBtn(view === 'settings')}
                onClick={toggleSettings}
                title={t.tabs.settings}
                aria-label={t.tabs.settings}
                aria-pressed={view === 'settings'}
                aria-current={view === 'settings' ? 'page' : undefined}
              >
                <Settings2 size={14} aria-hidden />
              </button>
            </div>
          </footer>
        </aside>
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={t.resizeSidebar}
          aria-valuemin={MIN_RAIL_WIDTH}
          aria-valuemax={MAX_RAIL_WIDTH}
          aria-valuenow={railWidth}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- an ARIA window splitter (separator with a value): focusable on purpose
          tabIndex={0}
          onPointerDown={handleRailResizeStart}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault()
              setRailWidth((w) => {
                const next = Math.max(MIN_RAIL_WIDTH, w - 16)
                try { localStorage.setItem(RAIL_WIDTH_KEY, String(next)) } catch { /* ignore */ }
                return next
              })
            } else if (e.key === 'ArrowRight') {
              e.preventDefault()
              setRailWidth((w) => {
                const next = Math.min(MAX_RAIL_WIDTH, w + 16)
                try { localStorage.setItem(RAIL_WIDTH_KEY, String(next)) } catch { /* ignore */ }
                return next
              })
            }
          }}
          className="touch-none w-1 shrink-0 cursor-col-resize border-r border-default-border bg-transparent transition-colors hover:bg-command-blue/45 active:bg-command-blue/70 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-command-blue"
        />
      </>
    )
  }

  return (
    <>
      <header
        data-tauri-drag-region
        onDoubleClick={handleTitleBarDoubleClick}
        className="flex h-[48px] items-center gap-2 overflow-hidden border-b border-default-border bg-obsidian-panel pl-2.5"
      >
        <div
          className="flex h-[36px] min-w-0 items-stretch overflow-hidden rounded-md border border-default-border bg-coal-raised shadow-[var(--shadow-raised)] [&>button]:shrink-0"
          aria-label={t.repoBranchSync}
        >
          <RepoCard compact={narrow} />
          <span className="w-px shrink-0 self-stretch bg-default-border" aria-hidden />
          <BranchCard compact={narrow} />
          <span className="w-px shrink-0 self-stretch bg-default-border" aria-hidden />
          <SyncCard compact={narrow} />
          <UpstreamSyncCard compact={narrow} />
        </div>
        <span data-tauri-drag-region className="min-w-2 flex-1 self-stretch" />
        <div className="flex shrink-0 items-center gap-1.5 pr-1">
          <ProjectAccount compact={narrow} />
          <UpdateIconButton />
        </div>
      </header>

      <nav
        className="repo-tabs flex gap-0.5 overflow-x-auto border-b border-default-border bg-obsidian-panel px-2"
        aria-label={t.repoViews}
      >
        {narrowTabs.map((tab, index) => {
          const Icon = tab.icon
          const active = view === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              data-settings-trigger={tab.id === 'settings' ? 'true' : undefined}
              onClick={() => activateTab(tab)}
              onKeyDown={(event) => {
                if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
                const last = narrowTabs.length - 1
                const destinations: Record<string, number> = {
                  ArrowLeft: index === 0 ? last : index - 1,
                  ArrowRight: index === last ? 0 : index + 1,
                  Home: 0,
                  End: last
                }
                const next = destinations[event.key]
                if (typeof next !== 'number') return
                event.preventDefault()
                event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus()
              }}
              title={tab.label}
              aria-label={tab.count ? `${tab.label} (${tab.count})` : tab.label}
              aria-current={active ? 'page' : undefined}
              className={
                active
                  ? 'tab-indicator flex shrink-0 items-center gap-1 px-2.5 py-2 text-caption font-medium text-primary-text'
                  : 'tab-indicator group/tab flex shrink-0 items-center gap-1 px-2.5 py-2 text-caption text-secondary-text transition-colors duration-150 hover:text-primary-text'
              }
            >
              <Icon size={14} aria-hidden />
              {Boolean(tab.count) && <span className="count-badge is-attention">{tab.count}</span>}
            </button>
          )
        })}
      </nav>
    </>
  )
}

function RailBadge({ count = 0, attention = false }: { count?: number; attention?: boolean }): JSX.Element | null {
  if (!count) return null
  return (
    <span
      aria-hidden
      className={`absolute -right-1 -top-1 flex h-[14px] min-w-[14px] items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none tabular-nums ring-2 ring-obsidian-panel ${
        attention ? 'bg-warning-amber text-action-ink' : 'bg-command-blue text-on-command'
      }`}
    >
      {count > 99 ? '•' : <RollingNumber value={count} />}
    </span>
  )
}

export function WorkbenchIconRail(): JSX.Element {
  const view = useRepoStore((s) => s.view)
  const setView = useRepoStore((s) => s.setView)
  const status = useRepoStore((s) => s.status)
  const stashCount = useRepoStore((s) => s.stashes.length)
  const secondaryItems = useProjectTabs()
  const activeTool = useWorkbenchLayoutStore((s) => s.activeTool)
  const commitCollapsed = useWorkbenchLayoutStore((s) => s.panes.commitCollapsed)
  const setActiveTool = useWorkbenchLayoutStore((s) => s.setActiveTool)
  const toggleLeftTool = useWorkbenchLayoutStore((s) => s.toggleLeftTool)
  const toggleLayoutMode = useWorkbenchLayoutStore((s) => s.toggleMode)
  const t = useT().topBar

  const changeCount = status?.entries.length ?? 0
  const hasConflicts = (status?.entries ?? []).some(isConflicted)
  const isCoreWorkbench = view === 'changes' || view === 'history' || view === 'stash'
  const tools = [
    { id: 'project', label: t.projectFiles, icon: Folder, count: 0 },
    { id: 'changes', label: t.tabs.changes, icon: FileDiff, count: changeCount },
    { id: 'stash', label: t.tabs.stash, icon: Archive, count: stashCount }
  ] as const

  function activateTool(tool: (typeof tools)[number]['id']): void {
    if (isCoreWorkbench) {
      toggleLeftTool(tool)
      if (activeTool === tool && !commitCollapsed) return
    } else {
      setActiveTool(tool)
    }
    setView(tool === 'stash' ? 'stash' : 'changes')
  }



  const railBtn = (active: boolean): string =>
    `relative flex size-[30px] shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
      active
        ? 'border-primary-text/15 bg-active-overlay text-primary-text shadow-[var(--shadow-raised)]'
        : 'border-transparent text-secondary-text hover:bg-hover-overlay hover:text-primary-text'
    }`

  return (
    <aside
      className="wb-rail flex h-full w-[38px] [scrollbar-width:none] shrink-0 flex-col items-center gap-1 overflow-y-auto pt-0 pb-1.5 select-none"
      aria-label={t.repoViews}
    >
      <nav className="flex shrink-0 flex-col items-center gap-2.5" aria-label={t.repoViews}>
        {tools.map(({ id, label, icon: Icon, count }) => {
          const active = isCoreWorkbench && !commitCollapsed && activeTool === id
          const name = count ? `${label} (${count})` : label
          return (
            <button
              key={id}
              type="button"
              onClick={() => activateTool(id)}
              title={id === 'project' ? name + ' (Alt+1)' : name}
              aria-label={name}
              aria-pressed={active}
              className={railBtn(active)}
            >
              <Icon size={18} strokeWidth={1.65} aria-hidden />
              <RailBadge count={count} attention={id === 'changes' && hasConflicts} />
            </button>
          )
        })}

        <span className="my-1 h-px w-5 bg-default-border" aria-hidden />

        {secondaryItems.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => activateTab(item)}
              title={item.count ? `${item.label} (${item.count})` : item.label}
              aria-label={item.count ? `${item.label} (${item.count})` : item.label}
              aria-current={view === item.id ? 'page' : undefined}
              className={railBtn(view === item.id)}
            >
              <Icon size={18} strokeWidth={1.65} aria-hidden />
              <RailBadge count={item.count} attention={item.attention} />
            </button>
          )
        })}
      </nav>
      <div className="mt-auto flex flex-col items-center gap-1">
        <ThemeToggleButton className={railBtn(false)} size={17} />
        <DarkSurfaceButton className={railBtn(false)} size={17} />
        <button
          type="button"
          onClick={toggleLayoutMode}
          title={t.switchToStandard}
          aria-label={t.switchToStandard}
          className={railBtn(false)}
        >
          <PanelLeft size={18} strokeWidth={1.65} aria-hidden />
        </button>
        <button
          type="button"
          data-settings-trigger="true"
          onClick={toggleSettings}
          title={t.tabs.settings}
          aria-label={t.tabs.settings}
          aria-pressed={view === 'settings'}
          aria-current={view === 'settings' ? 'page' : undefined}
          className={railBtn(view === 'settings')}
        >
          <Settings2 size={18} strokeWidth={1.65} aria-hidden />
        </button>
      </div>
    </aside>
  )
}

export default TopBar
