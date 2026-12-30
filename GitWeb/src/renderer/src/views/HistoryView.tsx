import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useVirtualizer } from '@tanstack/react-virtual'
import {
  ArrowLeft,
  Bug,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileClock,
  FileDiff,
  GitBranch,
  GitBranchPlus,
  GitCommitHorizontal,
  History,
  ListOrdered,
  Loader2,
  RotateCcw,
  Search,
  Tag,
  Undo2,
  Upload,
  X
} from 'lucide-react'
import { useRepoStore } from '../store/repoStore'
import { aiNotConfiguredMessage } from '../../../shared/aiPrompts'
import { isAiConfigured, useAiStore } from '../store/aiStore'
import { useAiUi } from '../lib/useAiUi'
import { NARROW_LAYOUT_QUERY, useMediaQuery } from '../lib/useMediaQuery'
import DiffViewer from '../components/DiffViewer'
import RevisionDiffModal from '../components/RevisionDiffModal'
import ConfirmDialog, { PromptDialog } from '../components/ConfirmDialog'
import { sanitizeBranchInput, validateBranchName } from '../lib/branchName'
import Pagination from '../components/Pagination'
import CommitGraphCell, { graphColumnWidth } from '../components/CommitGraphCell'
import RefChips from '../components/RefChips'
import EmptyState from '../components/EmptyState'
import FileContextMenu, { type FileContextMenuTarget } from '../components/FileContextMenu'
import { useWorkbenchLayoutStore } from '../store/workbenchLayoutStore'
import { canUndoCommit, computeGraphLayout, computeLocalOnly, isHeadCommit, type GraphRow } from '../lib/commitGraph'
import { useElementWidth } from '../lib/useElementWidth'
import { commitTimestamp } from '../lib/commitTimestamp'
import { useFormatters, useLocale, useT } from '../lib/i18n'
import type { Formatters } from '../../../shared/i18n'
import { isValidTagName, type CommitRef, type GraphCommit } from '../../../shared/git'

const MIN_FILES_WIDTH = 172
const MAX_FILES_WIDTH = 560
const DEFAULT_FILES_WIDTH = 236
const LOG_FILTER_KINDS = ['branch', 'user', 'date', 'paths'] as const
type LogFilterKind = (typeof LOG_FILTER_KINDS)[number]
const LOG_ROW_HEIGHT = 26
const HISTORY_PAGE_SIZE = 18
const MAX_GRAPH_LANES_SHOWN = 10

function formatDate(fmt: Formatters, iso: string): string {
  try {
    return fmt.dateTime(iso)
  } catch {
    return iso
  }
}

function CommitList({
  commits,
  graph,
  onSelect,
  onMenu
}: {
  commits: GraphCommit[]
  graph: { rows: Map<string, GraphRow>; width: number; localOnly: Set<string> } | null
  onSelect: (hash: string) => void
  onMenu: (event: React.MouseEvent, commit: GraphCommit) => void
}): JSX.Element {
  const selectedCommit = useRepoStore((s) => s.selectedCommit)
  const historyFocus = useRepoStore((s) => s.historyFocus)
  const status = useRepoStore((s) => s.status)
  const [parentRef, width] = useElementWidth<HTMLDivElement>()
  const textWidth = width - Math.min(graph?.width ?? 0, graphColumnWidth(3))
  // Rows stay on one line at every width: the summary truncates first while
  // author and date stay visible — never a two-line stacked row, and the
  // date never suddenly drops out when the pane narrows.
  const compactSingleLine = textWidth > 0 && textWidth < 440
  const authorColumn = compactSingleLine
    ? Math.min(84, Math.max(48, Math.round(textWidth * 0.22)))
    : Math.min(140, Math.max(76, Math.round(width * 0.15)))
  const dateColumn = compactSingleLine ? 88 : 106
  const rowHeight = LOG_ROW_HEIGHT
  const t = useT().history
  const g = useT().graph
  const fmt = useFormatters()
  const days = useT().inbox.buckets
  const locale = useLocale()
  const calendar = useMemo(() => new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: '2-digit', day: '2-digit'
  }), [locale])
  const now = new Date()
  const [flashHash, setFlashHash] = useState<string | null>(null)

  const virtualizer = useVirtualizer({
    count: commits.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => rowHeight,
    getItemKey: (index) => commits[index]?.hash ?? index,
    overscan: 12
  })

  // The agent (show_in_history) or a card asked to see a commit: bring it to
  // the middle of the list and let it glow for a moment.
  // Once handled, the request is dropped: kept, every new log, search keystroke
  // or return to this tab would scroll back to that old commit.
  useEffect(() => {
    if (!historyFocus) return
    const index = commits.findIndex((c) => c.hash === historyFocus.hash)
    if (index === -1) return
    virtualizer.scrollToIndex(index, { align: 'center' })
    setFlashHash(historyFocus.hash)
    useRepoStore.setState({ historyFocus: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyFocus?.nonce, commits])

  useEffect(() => {
    if (!flashHash) return
    const timer = window.setTimeout(() => setFlashHash(null), 2600)
    return () => window.clearTimeout(timer)
  }, [flashHash])

  return (
    <div ref={parentRef} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
      {commits.length === 0 && <div className="px-3 py-4 text-center text-caption text-tertiary-text">{t.noCommits}</div>}
      <ul className="relative m-0 list-none p-0" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((row) => {
          const commit = commits[row.index]
          const graphRow = graph?.rows.get(commit.hash)
          const head = isHeadCommit(commit)
          const localOnly = graph?.localOnly.has(commit.hash) ?? false
          const flashing = flashHash === commit.hash
          const selected = selectedCommit?.hash === commit.hash
          return (
            <li
              key={commit.hash}
              data-index={row.index}
              className="absolute top-0 left-0 w-full"
              style={{ transform: `translateY(${row.start}px)`, height: rowHeight }}
            >
              <button
                type="button"
                onClick={() => onSelect(commit.hash)}
                aria-current={selected ? 'true' : undefined}
                title={`${commit.summary} · ${commit.shortHash}`}
                onContextMenu={(event) => onMenu(event, commit)}
                className={`history-row flex h-full w-full items-center pr-2.5 text-left transition-colors duration-100 ${
                  selected ? 'bg-active-overlay' : 'hover:bg-hover-overlay'
                } ${compactSingleLine ? 'is-compact' : ''} ${flashing ? 'graph-focus' : ''}`}
              >
                {graph && graphRow ? (
                  <CommitGraphCell
                    row={graphRow}
                    width={graphColumnWidth(Math.min(graphRow.width, MAX_GRAPH_LANES_SHOWN))}
                    height={rowHeight}
                    isHead={head}
                    localOnly={localOnly}
                    focused={flashing}
                  />
                ) : <span className="w-2 shrink-0" />}
                <span className={`flex min-w-0 flex-1 pl-1 ${compactSingleLine ? 'items-center gap-2' : 'items-center gap-3'}`}>
                  <span className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span className={`min-w-0 flex-1 truncate text-[12px] leading-5 text-primary-text ${head ? 'font-medium' : ''}`}>
                      {commit.summary}
                    </span>
                    {localOnly && <span title={g.localOnly} className="shrink-0 text-meta text-warning-amber">●</span>}
                    {commit.refs.length > 0 && (
                      <span className="history-refs" title={commit.refs.map((ref) => ref.name).join(', ')}>
                        <RefChips refs={commit.refs} ahead={status?.ahead ?? 0} behind={status?.behind ?? 0} max={textWidth >= 850 ? 2 : 1} />
                      </span>
                    )}
                  </span>
                  <span className={`flex shrink-0 items-center text-caption leading-5 ${compactSingleLine ? 'gap-2 text-primary-text' : 'gap-3 text-primary-text'}`}>
                    <span className="min-w-0 truncate font-semibold" style={{ width: authorColumn }} title={commit.authorName}>
                      {commit.authorName}
                    </span>
                    <time
                      className="shrink-0 tabular-nums text-secondary-text"
                      style={{ width: dateColumn }}
                      dateTime={commit.date}
                      title={formatDate(fmt, commit.date)}
                    >
                      {commitTimestamp(commit.date, now, days, calendar)}
                    </time>
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Where a commit already is — answers "is this fix in the release yet?" at a glance. */
function ContainedIn({ hash }: { hash: string }): JSX.Element {
  const currentRepoPath = useRepoStore((s) => s.currentRepoPath)
  const t = useT().graph
  const [refs, setRefs] = useState<CommitRef[] | null>(null)

  useEffect(() => {
    if (!currentRepoPath) return
    let cancelled = false
    // oxlint-disable-next-line react/set-state-in-effect -- drops the previous commit's refs while the new ones load over IPC
    setRefs(null)
    window.api.git
      .refsContaining(currentRepoPath, hash)
      .then((result) => !cancelled && setRefs(result))
      .catch(() => !cancelled && setRefs([]))
    return () => {
      cancelled = true
    }
  }, [currentRepoPath, hash])

  return (
    <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-1.5">
      <span className="text-label uppercase tracking-wide text-tertiary-text">{t.containedIn}</span>
      {refs === null ? (
        <span className="flex items-center gap-1 text-caption text-tertiary-text">
          <Loader2 size={11} className="animate-spin" aria-hidden /> {t.containedInLoading}
        </span>
      ) : refs.length === 0 ? (
        <span className="text-caption text-tertiary-text">{t.containedInNone}</span>
      ) : (
        <RefChips refs={refs} max={8} />
      )}
    </div>
  )
}

export interface HistoryWorkbenchProps {
  detailWidth: number
  detailMaxWidth?: number
  onDetailWidthChange: (width: number) => void
  detailFilesPercent?: number
  onDetailFilesPercentChange?: (percent: number) => void
  detailCollapsed: boolean
  onOpenCommitFile?: () => void
}

function HistoryView({ workbench }: { workbench?: HistoryWorkbenchProps } = {}): JSX.Element {
  const selectedCommit = useRepoStore((s) => s.selectedCommit)
  const commitDiffText = useRepoStore((s) => s.commitDiffText)
  const selectCommit = useRepoStore((s) => s.selectCommit)
  const clearSelectedCommit = useRepoStore((s) => s.clearSelectedCommit)
  const selectCommitFile = useRepoStore((s) => s.selectCommitFile)
  const log = useRepoStore((s) => s.log)
  const logPath = useRepoStore((s) => s.logPath)
  const setLogPath = useRepoStore((s) => s.setLogPath)
  const logBranch = useRepoStore((s) => s.logBranch)
  const setLogBranch = useRepoStore((s) => s.setLogBranch)
  const logScope = useRepoStore((s) => s.logScope)
  const status = useRepoStore((s) => s.status)
  const setLogScope = useRepoStore((s) => s.setLogScope)
  const historyFocus = useRepoStore((s) => s.historyFocus)
  const openFileInsight = useRepoStore((s) => s.openFileInsight)
  const setRebasePlannerOpen = useRepoStore((s) => s.setRebasePlannerOpen)
  const createTag = useRepoStore((s) => s.createTag)
  const pushTag = useRepoStore((s) => s.pushTag)
  const narrow = useMediaQuery(NARROW_LAYOUT_QUERY)
  const [saved] = useState(() => {
    const { currentRepoPath, repoViewContext } = useRepoStore.getState()
    return currentRepoPath ? repoViewContext[currentRepoPath]?.history : undefined
  })
  const [query, setQuery] = useState(saved?.query ?? '')
  const [useRegex, setUseRegex] = useState(saved?.useRegex ?? false)
  const [matchCase, setMatchCase] = useState(saved?.matchCase ?? false)
  const [authorFilter, setAuthorFilter] = useState(saved?.authorFilter ?? null)
  const [dateFilter, setDateFilter] = useState(saved?.dateFilter ?? { kind: 'all' as const, cutoffMs: null })
  const [pathDraft, setPathDraft] = useState('')
  const [openFilterMenu, setOpenFilterMenu] = useState<{
    kind: 'branch' | 'user' | 'date' | 'paths' | 'overflow'
    left: number
    top: number
  } | null>(null)
  const [filterBarRef, filterBarWidth] = useElementWidth<HTMLDivElement>()
  const filterMenuRef = useRef<HTMLDivElement>(null)
  const t = useT().history
  const g = useT().graph
  const fmt = useFormatters()

  const selectedCommitInfo = selectedCommit ? log.find((c) => c.hash === selectedCommit.hash) : undefined

  const aiSettings = useAiStore((s) => s.settings)
  const aiApiKey = useAiStore((s) => s.apiKey)
  const loadAiSettings = useAiStore((s) => s.loadSettings)
  const investigateCommit = useAiStore((s) => s.investigateCommit)
  const clearChat = useAiStore((s) => s.clearChat)
  const aiBusy = useAiStore((s) => s.isBusy)
  const aiReady = isAiConfigured(aiSettings, aiApiKey)
  const aiNotConfigured = aiNotConfiguredMessage(useLocale())
  const ui = useAiUi()
  const branches = useRepoStore((s) => s.branches)
  const remoteBranches = useRepoStore((s) => s.remoteBranches)
  const createBranch = useRepoStore((s) => s.createBranch)
  const revertCommit = useRepoStore((s) => s.revertCommit)
  const undoLastCommit = useRepoStore((s) => s.undoLastCommit)
  const repoBusy = useRepoStore((s) => s.isBusy)
  const [branchFrom, setBranchFrom] = useState<{ hash: string; shortHash: string } | null>(null)
  const [revertTarget, setRevertTarget] = useState<{ hash: string; shortHash: string; summary: string } | null>(null)
  const [undoTarget, setUndoTarget] = useState<{ hash: string; shortHash: string; summary: string; body: string } | null>(null)
  const [tagTarget, setTagTarget] = useState<{ hash: string; shortHash: string } | null>(null)
  const [pushTagTarget, setPushTagTarget] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; commit: GraphCommit } | null>(null)
  const [fileMenu, setFileMenu] = useState<{
    x: number
    y: number
    target: FileContextMenuTarget
    fullPath: string | null
    fileExists: boolean
  } | null>(null)
  const [diffWithWorking, setDiffWithWorking] = useState<GraphCommit | null>(null)
  const currentRepoPath = useRepoStore((s) => s.currentRepoPath)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!openFilterMenu) return
    function close(event: PointerEvent): void {
      if (!filterMenuRef.current?.contains(event.target as Node)) setOpenFilterMenu(null)
    }
    function keydown(event: KeyboardEvent): void {
      if (event.key === 'Escape') setOpenFilterMenu(null)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', keydown)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', keydown)
    }
  }, [openFilterMenu])

  function toggleFilterMenu(kind: 'branch' | 'user' | 'date' | 'paths' | 'overflow', trigger: HTMLElement): void {
    if (openFilterMenu?.kind === kind) {
      setOpenFilterMenu(null)
      return
    }
    if (kind === 'paths') setPathDraft(logPath ?? '')
    const rect = trigger.getBoundingClientRect()
    const width = kind === 'paths' ? 260 : 220
    setOpenFilterMenu({
      kind,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
      top: Math.min(rect.bottom + 4, window.innerHeight - 260)
    })
  }

  useEffect(() => {
    if (!menu) return
    function close(event: PointerEvent): void {
      if (!menuRef.current?.contains(event.target as Node)) setMenu(null)
    }
    function keydown(event: KeyboardEvent): void {
      if (event.key === 'Escape') setMenu(null)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', keydown)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', keydown)
    }
  }, [menu])

  function openCommitMenu(event: React.MouseEvent, commit: GraphCommit): void {
    event.preventDefault()
    event.stopPropagation()
    setMenu({ x: Math.max(8, Math.min(event.clientX, window.innerWidth - 264)), y: Math.max(8, Math.min(event.clientY, window.innerHeight - 340)), commit })
  }

  async function openCommitFileMenu(event: React.MouseEvent, path: string): Promise<void> {
    event.preventDefault()
    event.stopPropagation()
    const x = event.clientX
    const y = event.clientY
    let fullPath: string | null = null
    let fileExists = false
    if (currentRepoPath) {
      try {
        fullPath = await window.api.fs.resolveRepoPath(currentRepoPath, path)
        fileExists = await window.api.fs.pathExists(fullPath)
      } catch {
        fullPath = null
        fileExists = false
      }
    }
    setFileMenu({ x, y, target: { path }, fullPath, fileExists })
  }

  async function createPatch(commit: GraphCommit): Promise<void> {
    if (!currentRepoPath) return
    try {
      const patch = await window.api.git.commitPatch(currentRepoPath, commit.hash)
      const name = `${commit.shortHash || commit.hash.slice(0, 7)}.patch`
      await window.api.dialogs.savePatch(name, patch)
    } catch (err) {
      useRepoStore.getState().setError(err instanceof Error ? err.message : String(err))
    }
  }

  async function copyText(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // clipboard unavailable: nothing useful to report
    }
  }

  const [pendingExplore, setPendingExplore] = useState<{
    hash: string
    shortHash: string
    summary: string
  } | null>(null)

  function startExplore(commit: { hash: string; shortHash: string; summary: string }): void {
    clearChat()
    void investigateCommit(commit)
  }

  useEffect(() => {
    if (!aiSettings) void loadAiSettings()
  }, [aiSettings, loadAiSettings])

  // A focus request means "show me this commit in the graph": a search would hide it.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- a focus request clears the search so the focused commit shows in the graph
    if (historyFocus) setQuery('')
  }, [historyFocus])

  const [filesWidth, setFilesWidth] = useState(DEFAULT_FILES_WIDTH)
  const draggingRef = useRef(false)

  const handleResizeStart = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault()
      draggingRef.current = true
      const startX = e.clientX
      const startWidth = filesWidth
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'

      function onMouseMove(moveEvent: MouseEvent): void {
        if (!draggingRef.current) return
        const next = startWidth + (moveEvent.clientX - startX)
        setFilesWidth(Math.min(MAX_FILES_WIDTH, Math.max(MIN_FILES_WIDTH, next)))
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
    [filesWidth]
  )

  const authors = useMemo(() => {
    const names = new Set<string>()
    for (const commit of log) {
      if (commit.authorName) names.add(commit.authorName)
    }
    return [...names].sort((a, b) => a.localeCompare(b))
  }, [log])

  const compiledQuery = useMemo(() => {
    const raw = query.trim()
    if (!raw) return { regex: null as RegExp | null, invalid: false, needle: '' }
    if (!useRegex) return { regex: null as RegExp | null, invalid: false, needle: matchCase ? raw : raw.toLowerCase() }
    try {
      return { regex: new RegExp(raw, matchCase ? '' : 'i'), invalid: false, needle: raw }
    } catch {
      return { regex: null as RegExp | null, invalid: true, needle: '' }
    }
  }, [query, useRegex, matchCase])

  const filteredLog = useMemo(() => {
    const cutoffMs = dateFilter.cutoffMs

    return log.filter((commit) => {
      if (authorFilter && commit.authorName !== authorFilter) return false
      if (cutoffMs !== null) {
        const ts = Date.parse(commit.date)
        if (!Number.isNaN(ts) && ts < cutoffMs) return false
      }
      if (!query.trim() || compiledQuery.invalid) return true
      const fields = [commit.summary, commit.body, commit.authorName, commit.shortHash, commit.hash, ...commit.refs.map((r) => r.name)]
      if (compiledQuery.regex) {
        return fields.some((f) => compiledQuery.regex!.test(f))
      }
      return fields.some((f) => (matchCase ? f : f.toLowerCase()).includes(compiledQuery.needle))
    })
  }, [log, authorFilter, dateFilter.cutoffMs, query, compiledQuery, matchCase])

  // Lanes only mean something over the unfiltered history: a search or a file
  // filter drops the commits that connect them.
  const graphMode = !query.trim() && !authorFilter && dateFilter.kind === 'all' && !logPath
  const graph = useMemo(() => {
    if (!graphMode) return null
    const localOnly = computeLocalOnly(log)
    const layout = computeGraphLayout(log, localOnly)
    return {
      rows: new Map(layout.rows.map((row) => [row.hash, row])),
      width: graphColumnWidth(Math.min(layout.maxLanes, MAX_GRAPH_LANES_SHOWN)),
      localOnly
    }
  }, [graphMode, log])

  // Enough commits that were never pushed, on the current branch, to reorganize.
  const localOnHead = useMemo(() => {
    if (!graph) return 0
    const head = log.find(isHeadCommit)
    if (!head) return 0
    const byHash = new Map(log.map((c) => [c.hash, c]))
    let count = 0
    let cursor: GraphCommit | undefined = head
    while (cursor && graph.localOnly.has(cursor.hash)) {
      count++
      cursor = byHash.get(cursor.parents[0])
    }
    return count
  }, [graph, log])

  const [requestedPage, setPage] = useState(saved?.requestedPage ?? 1)
  const restoreHash = useRef(saved?.hash)
  const hash = selectedCommit?.hash ?? null
  useEffect(() => {
    // 显式跳转优先，只恢复当前日志仍包含的提交，避免清空选择后再次自动打开。
    if (hash || historyFocus) restoreHash.current = null
    if (!restoreHash.current || !log.length) return
    const target = restoreHash.current
    restoreHash.current = null
    if (log.some((entry) => entry.hash === target)) void selectCommit(target)
  }, [hash, historyFocus, log, selectCommit])

  useEffect(() => {
    if (!currentRepoPath) return
    useRepoStore.getState().saveViewContext(currentRepoPath, {
      history: { query, useRegex, matchCase, authorFilter, dateFilter, requestedPage, logPath, logBranch, logScope, hash, limit: log.length }
    })
  }, [currentRepoPath, query, useRegex, matchCase, authorFilter, dateFilter, requestedPage, logPath, logBranch, logScope, hash, log.length])
  const pageKey = `${query}\0${useRegex}\0${matchCase}\0${authorFilter ?? ''}\0${dateFilter.kind}\0${logPath ?? ''}\0${logBranch ?? ''}`
  const [pageKeyShown, setPageKeyShown] = useState(pageKey)
  if (pageKeyShown !== pageKey) {
    setPageKeyShown(pageKey)
    setPage(1)
  }
  const pageCount = Math.max(1, Math.ceil(filteredLog.length / HISTORY_PAGE_SIZE))
  const page = Math.min(requestedPage, pageCount)
  // The graph is one continuous, virtualized canvas; paging would cut its lanes.
  const visibleLog = graphMode ? filteredLog : filteredLog.slice((page - 1) * HISTORY_PAGE_SIZE, page * HISTORY_PAGE_SIZE)

  const detailDraggingRef = useRef(false)
  const detailMaxWidth = Math.max(210, Math.min(520, workbench?.detailMaxWidth ?? 520))
  const handleWorkbenchDetailResize = useCallback(
    (e: React.PointerEvent) => {
      if (!workbench) return
      e.preventDefault()
      detailDraggingRef.current = true
      const startX = e.clientX
      const startWidth = workbench.detailWidth
      const maxWidth = detailMaxWidth
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'

      function onMove(moveEvent: PointerEvent): void {
        if (!detailDraggingRef.current || !workbench) return
        // Dragging the left edge of the right detail pane: moving left grows it.
        const next = Math.min(maxWidth, Math.max(210, startWidth - (moveEvent.clientX - startX)))
        workbench.onDetailWidthChange(next)
      }
      function onUp(): void {
        detailDraggingRef.current = false
        document.body.style.cursor = ''
        document.body.style.userSelect = ''
        document.removeEventListener('pointermove', onMove)
        document.removeEventListener('pointerup', onUp)
        document.removeEventListener('pointercancel', onUp)
      }
      document.addEventListener('pointermove', onMove)
      document.addEventListener('pointerup', onUp)
      document.addEventListener('pointercancel', onUp)
    },
    [workbench, detailMaxWidth]
  )

  const [localDetailFilesPercent, setLocalDetailFilesPercent] = useState(62)
  const detailFilesPercent = Math.min(80, Math.max(25, Math.round(workbench?.detailFilesPercent ?? localDetailFilesPercent)))
  const setDetailFilesPercent = useCallback(
    (percent: number) => {
      const next = Math.min(80, Math.max(25, Math.round(percent)))
      setLocalDetailFilesPercent(next)
      workbench?.onDetailFilesPercentChange?.(next)
    },
    [workbench]
  )
  const detailFilesDraggingRef = useRef(false)
  const detailPaneRef = useRef<HTMLDivElement>(null)
  const detailInfoRef = useRef<HTMLDivElement>(null)
  // On a new selection, give the commit info enough height to show in full
  // when the pane allows it; manual divider drags stand until the next click.
  useLayoutEffect(() => {
    if (!workbench || !selectedCommitInfo) return
    const container = detailPaneRef.current
    const info = detailInfoRef.current
    if (!container || !info || container.clientHeight <= 0) return
    info.scrollTop = 0
    if (info.scrollHeight <= info.clientHeight) return
    const separatorHeight = container.querySelector<HTMLElement>('[role="separator"]')?.getBoundingClientRect().height ?? 6
    const desired = Math.min(
      80,
      Math.max(25, Math.floor(((container.clientHeight - info.scrollHeight - separatorHeight) / container.clientHeight) * 100))
    )
    if (desired !== detailFilesPercent) setDetailFilesPercent(desired)
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- fit once per selected commit, not on every percent change
  }, [selectedCommitInfo?.hash])
  const handleDetailFilesResizeStart = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault()
      const containerHeight = e.currentTarget.parentElement?.clientHeight ?? 0
      if (!containerHeight) return
      detailFilesDraggingRef.current = true
      const startY = e.clientY
      const startPercent = detailFilesPercent
      document.body.style.cursor = 'row-resize'
      document.body.style.userSelect = 'none'

      function onMove(moveEvent: PointerEvent): void {
        if (!detailFilesDraggingRef.current) return
        setDetailFilesPercent(startPercent + ((moveEvent.clientY - startY) / containerHeight) * 100)
      }
      function onUp(): void {
        detailFilesDraggingRef.current = false
        document.body.style.cursor = ''
        document.body.style.userSelect = ''
        document.removeEventListener('pointermove', onMove)
        document.removeEventListener('pointerup', onUp)
        document.removeEventListener('pointercancel', onUp)
      }
      document.addEventListener('pointermove', onMove)
      document.addEventListener('pointerup', onUp)
      document.addEventListener('pointercancel', onUp)
    },
    [detailFilesPercent, setDetailFilesPercent]
  )

  const listWidth = workbench || narrow ? undefined : Math.min(580, Math.max(380, 290 + (graph?.width ?? 0)))

  const activeBranchDisplay = logBranch ?? (logScope === 'branch' ? (status?.branch ?? 'HEAD') : null)
  const dateFilterLabel =
    dateFilter.kind === '1d'
      ? t.filterDateDay
      : dateFilter.kind === '7d'
        ? t.filterDateWeek
        : dateFilter.kind === '30d'
          ? t.filterDateMonth
          : dateFilter.kind === '90d'
            ? t.filterDateQuarter
            : null
  const logPathShort = logPath ? logPath.split('/').pop() ?? logPath : null
  const { visibleFilters, overflowFilters } = useMemo(() => {
    if (!workbench || filterBarWidth <= 0) {
      return { visibleFilters: [...LOG_FILTER_KINDS] as LogFilterKind[], overflowFilters: [] as LogFilterKind[] }
    }
    const chipWidths: Record<LogFilterKind, number> = {
      branch: activeBranchDisplay ? Math.min(180, 68 + activeBranchDisplay.length * 6.5) : 76,
      user: authorFilter ? Math.min(148, 56 + authorFilter.length * 6.5) : 64,
      date: dateFilterLabel ? Math.min(148, 56 + dateFilterLabel.length * 6.5) : 62,
      paths: logPathShort ? Math.min(156, 62 + logPathShort.length * 6.5) : 66
    }
    const searchAllowance = filterBarWidth < 380 ? 184 : 236
    const rightAllowance = localOnHead >= 2 ? 52 : 16
    const totalNeeded = LOG_FILTER_KINDS.reduce((sum, k) => sum + chipWidths[k] + 4, 0)
    const available = filterBarWidth - searchAllowance - rightAllowance
    if (totalNeeded <= available) {
      return { visibleFilters: [...LOG_FILTER_KINDS] as LogFilterKind[], overflowFilters: [] as LogFilterKind[] }
    }
    let budget = available - 28
    const visible: LogFilterKind[] = []
    const overflow: LogFilterKind[] = []
    for (const kind of LOG_FILTER_KINDS) {
      if (overflow.length === 0 && chipWidths[kind] <= budget) {
        visible.push(kind)
        budget -= chipWidths[kind] + 4
      } else {
        overflow.push(kind)
      }
    }
    return { visibleFilters: visible, overflowFilters: overflow }
  }, [workbench, filterBarWidth, localOnHead, activeBranchDisplay, authorFilter, dateFilterLabel, logPathShort])

  const hasActiveOverflow = overflowFilters.some(
    (k) =>
      (k === 'branch' && Boolean(activeBranchDisplay)) ||
      (k === 'user' && Boolean(authorFilter)) ||
      (k === 'date' && Boolean(dateFilterLabel)) ||
      (k === 'paths' && Boolean(logPath))
  )

  function renderFilterChip(kind: LogFilterKind): JSX.Element {
    if (kind === 'branch') {
      return (
        <div key="branch" className={`wb-filter-chip ${activeBranchDisplay ? 'is-active' : ''}`}>
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={openFilterMenu?.kind === 'branch'}
            onClick={(e) => toggleFilterMenu('branch', e.currentTarget)}
            className="wb-filter-trigger"
            title={activeBranchDisplay ? `${t.filterBranchLabel}: ${activeBranchDisplay}` : t.filterAllBranches}
          >
            <span className="text-tertiary-text">{t.filterBranchLabel}{activeBranchDisplay ? ':' : ''}</span>
            {activeBranchDisplay && <span className="max-w-[140px] truncate text-primary-text">{activeBranchDisplay}</span>}
            {!activeBranchDisplay && <ChevronDown size={11} className="shrink-0 text-tertiary-text" aria-hidden />}
          </button>
          {activeBranchDisplay && (
            <button
              type="button"
              aria-label={t.filterClear}
              title={t.filterAllBranches}
              onClick={() => void setLogScope('all')}
              className="wb-filter-clear"
            >
              <X size={11} aria-hidden />
            </button>
          )}
        </div>
      )
    }
    if (kind === 'user') {
      return (
        <div key="user" className={`wb-filter-chip ${authorFilter ? 'is-active' : ''}`}>
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={openFilterMenu?.kind === 'user'}
            onClick={(e) => toggleFilterMenu('user', e.currentTarget)}
            className="wb-filter-trigger"
            title={authorFilter ?? t.filterAllUsers}
          >
            <span className="text-tertiary-text">{t.filterUserLabel}{authorFilter ? ':' : ''}</span>
            {authorFilter ? (
              <span className="max-w-[110px] truncate text-primary-text">{authorFilter}</span>
            ) : (
              <ChevronDown size={11} className="shrink-0 text-tertiary-text" aria-hidden />
            )}
          </button>
          {authorFilter && (
            <button
              type="button"
              aria-label={t.filterClear}
              title={t.filterAllUsers}
              onClick={() => setAuthorFilter(null)}
              className="wb-filter-clear"
            >
              <X size={11} aria-hidden />
            </button>
          )}
        </div>
      )
    }
    if (kind === 'date') {
      return (
        <div key="date" className={`wb-filter-chip ${dateFilterLabel ? 'is-active' : ''}`}>
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={openFilterMenu?.kind === 'date'}
            onClick={(e) => toggleFilterMenu('date', e.currentTarget)}
            className="wb-filter-trigger"
            title={dateFilterLabel ?? t.filterAllDates}
          >
            <span className="text-tertiary-text">{t.filterDateLabel}{dateFilterLabel ? ':' : ''}</span>
            {dateFilterLabel ? (
              <span className="max-w-[110px] truncate text-primary-text">{dateFilterLabel}</span>
            ) : (
              <ChevronDown size={11} className="shrink-0 text-tertiary-text" aria-hidden />
            )}
          </button>
          {dateFilterLabel && (
            <button
              type="button"
              aria-label={t.filterClear}
              title={t.filterAllDates}
              onClick={() => setDateFilter({ kind: 'all', cutoffMs: null })}
              className="wb-filter-clear"
            >
              <X size={11} aria-hidden />
            </button>
          )}
        </div>
      )
    }
    return (
      <div key="paths" className={`wb-filter-chip ${logPath ? 'is-active' : ''}`}>
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={openFilterMenu?.kind === 'paths'}
          onClick={(e) => toggleFilterMenu('paths', e.currentTarget)}
          className="wb-filter-trigger"
          title={logPath ?? t.filterPathsLabel}
        >
          <span className="text-tertiary-text">{t.filterPathsLabel}{logPathShort ? ':' : ''}</span>
          {logPathShort ? (
            <span className="max-w-[120px] truncate text-primary-text">{logPathShort}</span>
          ) : (
            <ChevronDown size={11} className="shrink-0 text-tertiary-text" aria-hidden />
          )}
        </button>
        {logPath && (
          <button
            type="button"
            aria-label={t.filterClear}
            title={t.filterClear}
            onClick={() => void setLogPath(null)}
            className="wb-filter-clear"
          >
            <X size={11} aria-hidden />
          </button>
        )}
      </div>
    )
  }

  const commitList = (
    <div
      className={`${workbench ? 'min-w-[240px] flex-1' : narrow ? 'w-full' : 'shrink-0 border-r border-default-border'} flex flex-col`}
      style={listWidth ? { width: listWidth } : undefined}
    >
      <div
        ref={filterBarRef}
        className={`flex shrink-0 ${workbench ? 'wb-log-filter items-center gap-1.5 overflow-hidden border-b border-default-border px-2' : 'flex-wrap items-center gap-1.5 border-b border-default-border p-2'}`}
      >
        {/* IDEA-style search field with inline .* (Regex) and Cc (Match Case) toggles */}
        <div
          className={`wb-log-search field flex min-w-0 items-center gap-1 py-0 ${
            workbench ? 'h-[26px] min-w-[128px] max-w-[228px] flex-1 px-2' : 'h-[30px] min-w-[160px] flex-1 px-2'
          } ${compiledQuery.invalid ? 'border-danger-red/70' : ''}`}
        >
          <Search size={13} className="shrink-0 text-tertiary-text" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.filterTextPlaceholder}
            aria-label={t.search}
            className="min-w-0 flex-1 bg-transparent text-caption text-primary-text outline-none placeholder:text-tertiary-text"
          />
          <button
            type="button"
            onClick={() => setUseRegex((v) => !v)}
            aria-pressed={useRegex}
            title={t.filterRegex}
            aria-label={t.filterRegex}
            className={`wb-search-flag ${useRegex ? 'is-active' : ''}`}
          >
            .*
          </button>
          <button
            type="button"
            onClick={() => setMatchCase((v) => !v)}
            aria-pressed={matchCase}
            title={t.filterMatchCase}
            aria-label={t.filterMatchCase}
            className={`wb-search-flag ${matchCase ? 'is-active' : ''}`}
          >
            Cc
          </button>
        </div>

        {/* Inline IDEA filter chips: Branch · User · Date · Paths, overflowing cleanly into `>` */}
        <div className={`flex min-w-0 items-center gap-1 ${workbench ? 'shrink-0' : 'flex-wrap'}`}>
          {visibleFilters.map(renderFilterChip)}
          {overflowFilters.length > 0 && (
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={openFilterMenu?.kind === 'overflow'}
              title={overflowFilters.map((k) => (k === 'branch' ? t.filterBranchLabel : k === 'user' ? t.filterUserLabel : k === 'date' ? t.filterDateLabel : t.filterPathsLabel)).join(' · ')}
              onClick={(e) => toggleFilterMenu('overflow', e.currentTarget)}
              className="wb-filter-overflow relative"
            >
              <ChevronRight size={13} aria-hidden />
              {hasActiveOverflow && <span className="absolute right-0.5 top-0.5 size-1.5 rounded-full bg-command-blue" aria-hidden />}
            </button>
          )}
        </div>

        {localOnHead >= 2 && (
          <button
            type="button"
            onClick={() => setRebasePlannerOpen(true)}
            disabled={repoBusy}
            title={g.reorganizeTitle}
            className="btn-ghost ml-auto h-[24px] shrink-0 gap-1 px-1.5 text-caption"
          >
            <ListOrdered size={13} aria-hidden />
            <span className="rounded-pill bg-attention-orange-soft px-1 text-label text-attention-orange">{localOnHead}</span>
          </button>
        )}
      </div>
      {openFilterMenu &&
        createPortal(
          <div
            ref={filterMenuRef}
            role="menu"
            style={{ left: openFilterMenu.left, top: openFilterMenu.top }}
            className="fixed z-50 max-h-72 min-w-[210px] max-w-[280px] overflow-y-auto rounded-md border border-default-border bg-coal-raised p-1 shadow-floating"
          >
            {openFilterMenu.kind === 'overflow' && (
              <div className="flex flex-col gap-0.5">
                {overflowFilters.map((kind) => {
                  const label =
                    kind === 'branch'
                      ? t.filterBranchLabel
                      : kind === 'user'
                        ? t.filterUserLabel
                        : kind === 'date'
                          ? t.filterDateLabel
                          : t.filterPathsLabel
                  const value =
                    kind === 'branch'
                      ? activeBranchDisplay
                      : kind === 'user'
                        ? authorFilter
                        : kind === 'date'
                          ? dateFilterLabel
                          : logPathShort
                  return (
                    <div key={kind} className="flex items-center gap-0.5">
                      <button
                        type="button"
                        role="menuitem"
                        className="wb-history-menu-item min-w-0 flex-1 justify-between"
                        onClick={() => {
                          if (kind === 'paths') setPathDraft(logPath ?? '')
                          setOpenFilterMenu({ ...openFilterMenu, kind })
                        }}
                      >
                        <span className="truncate">
                          <span className="text-tertiary-text">{label}{value ? ': ' : ''}</span>
                          {value && <span className="text-primary-text">{value}</span>}
                        </span>
                        <ChevronRight size={12} className="shrink-0 text-tertiary-text" aria-hidden />
                      </button>
                      {value && (
                        <button
                          type="button"
                          aria-label={t.filterClear}
                          title={t.filterClear}
                          className="wb-filter-clear shrink-0"
                          onClick={() => {
                            if (kind === 'branch') void setLogScope('all')
                            else if (kind === 'user') setAuthorFilter(null)
                            else if (kind === 'date') setDateFilter({ kind: 'all', cutoffMs: null })
                            else void setLogPath(null)
                          }}
                        >
                          <X size={11} aria-hidden />
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {openFilterMenu.kind === 'branch' && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  className="wb-history-menu-item justify-between"
                  onClick={() => {
                    setOpenFilterMenu(null)
                    void setLogScope('all')
                  }}
                >
                  <span className="truncate">{t.filterAllBranches}</span>
                  {!activeBranchDisplay && <Check size={12} className="shrink-0 text-command-blue" aria-hidden />}
                </button>
                {status?.branch && (
                  <button
                    type="button"
                    role="menuitem"
                    className="wb-history-menu-item justify-between"
                    onClick={() => {
                      setOpenFilterMenu(null)
                      void setLogScope('branch')
                    }}
                  >
                    <span className="truncate">HEAD ({status.branch})</span>
                    {!logBranch && logScope === 'branch' && <Check size={12} className="shrink-0 text-command-blue" aria-hidden />}
                  </button>
                )}
                {branches.length > 0 && <hr className="my-1 h-px border-0 bg-default-border" />}
                {branches.map((b) => (
                  <button
                    key={b.name}
                    type="button"
                    role="menuitem"
                    className="wb-history-menu-item justify-between"
                    onClick={() => {
                      setOpenFilterMenu(null)
                      void setLogBranch(b.name)
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-1.5 truncate">
                      <GitBranch size={12} className="shrink-0 text-tertiary-text" aria-hidden />
                      <span className="truncate">{b.name}</span>
                    </span>
                    {logBranch === b.name && <Check size={12} className="shrink-0 text-command-blue" aria-hidden />}
                  </button>
                ))}
                {remoteBranches.length > 0 && <hr className="my-1 h-px border-0 bg-default-border" />}
                {remoteBranches.map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="menuitem"
                    className="wb-history-menu-item justify-between"
                    onClick={() => {
                      setOpenFilterMenu(null)
                      void setLogBranch(r)
                    }}
                  >
                    <span className="truncate text-secondary-text">{r}</span>
                    {logBranch === r && <Check size={12} className="shrink-0 text-command-blue" aria-hidden />}
                  </button>
                ))}
              </>
            )}

            {openFilterMenu.kind === 'user' && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  className="wb-history-menu-item justify-between"
                  onClick={() => {
                    setAuthorFilter(null)
                    setOpenFilterMenu(null)
                  }}
                >
                  <span>{t.filterAllUsers}</span>
                  {!authorFilter && <Check size={12} className="shrink-0 text-command-blue" aria-hidden />}
                </button>
                {authors.length > 0 && <hr className="my-1 h-px border-0 bg-default-border" />}
                {authors.map((name) => (
                  <button
                    key={name}
                    type="button"
                    role="menuitem"
                    className="wb-history-menu-item justify-between"
                    onClick={() => {
                      setAuthorFilter(name)
                      setOpenFilterMenu(null)
                    }}
                  >
                    <span className="truncate">{name}</span>
                    {authorFilter === name && <Check size={12} className="shrink-0 text-command-blue" aria-hidden />}
                  </button>
                ))}
              </>
            )}

            {openFilterMenu.kind === 'date' && (
              <>
                {(
                  [
                    ['all', t.filterAllDates, null],
                    ['1d', t.filterDateDay, 1],
                    ['7d', t.filterDateWeek, 7],
                    ['30d', t.filterDateMonth, 30],
                    ['90d', t.filterDateQuarter, 90]
                  ] as const
                ).map(([value, label, days]) => (
                  <button
                    key={value}
                    type="button"
                    role="menuitem"
                    className="wb-history-menu-item justify-between"
                    onClick={() => {
                      setDateFilter({ kind: value, cutoffMs: days === null ? null : Date.now() - days * 86400_000 })
                      setOpenFilterMenu(null)
                    }}
                  >
                    <span>{label}</span>
                    {dateFilter.kind === value && <Check size={12} className="shrink-0 text-command-blue" aria-hidden />}
                  </button>
                ))}
              </>
            )}

            {openFilterMenu.kind === 'paths' && (
              <form
                className="flex flex-col gap-1.5 p-1.5"
                onSubmit={(e) => {
                  e.preventDefault()
                  const next = pathDraft.trim() || null
                  setOpenFilterMenu(null)
                  void setLogPath(next)
                }}
              >
                <input
                  type="text"
                  ref={(el) => {
                    el?.focus()
                  }}
                  value={pathDraft}
                  onChange={(e) => setPathDraft(e.target.value)}
                  placeholder={t.filterPathsPlaceholder}
                  aria-label={t.filterPathsLabel}
                  className="field h-7 w-full px-2 py-0 text-caption"
                />
                <div className="flex items-center justify-end gap-1">
                  {logPath && (
                    <button
                      type="button"
                      className="btn-ghost h-6 px-2 text-meta"
                      onClick={() => {
                        setPathDraft('')
                        setOpenFilterMenu(null)
                        void setLogPath(null)
                      }}
                    >
                      {t.filterClear}
                    </button>
                  )}
                  <button type="submit" className="btn-primary h-6 px-2.5 text-meta">
                    {t.filterApply}
                  </button>
                </div>
              </form>
            )}
          </div>,
          document.body
        )}
      <CommitList commits={visibleLog} graph={graph} onSelect={(hash) => void selectCommit(hash)} onMenu={openCommitMenu} />
      {!graphMode && <Pagination page={page} pageCount={pageCount} onChange={setPage} />}
    </div>
  )

  const commitTags = selectedCommitInfo?.refs.filter((r) => r.kind === 'tag') ?? []

  const detail = selectedCommit && selectedCommitInfo && (
    <div className="flex min-w-0 flex-1 flex-col">
      {narrow && (
        <button
          type="button"
          onClick={() => clearSelectedCommit()}
          className="flex h-10 shrink-0 items-center gap-2 border-b border-default-border px-3 text-body text-secondary-text hover:bg-hover-overlay hover:text-primary-text"
          aria-label={t.backToCommits}
        >
          <ArrowLeft size={16} aria-hidden /> {t.commits}
        </button>
      )}
      <div className="max-h-[42%] shrink-0 overflow-y-auto border-b border-default-border bg-obsidian-panel/50 px-3.5 py-2.5">
        <div className="flex items-start gap-2.5">
          <h2 className="min-w-0 flex-1 text-title font-semibold text-primary-text">{selectedCommitInfo.summary}</h2>
          <button
            type="button"
            onClick={() => {
              if (!aiReady) return
              const commit = {
                hash: selectedCommitInfo.hash,
                shortHash: selectedCommitInfo.shortHash,
                summary: selectedCommitInfo.summary
              }
              if (aiBusy) setPendingExplore(commit)
              else startExplore(commit)
            }}
            disabled={!aiReady}
            aria-label={ui.exploreBugAria(selectedCommitInfo.shortHash)}
            title={aiReady ? ui.exploreBugTitle : aiNotConfigured}
            className="chip-command shrink-0 cursor-pointer transition-colors duration-100 hover:bg-command-blue/15 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-command-blue"
          >
            <Bug size={11} aria-hidden />
            <span className={narrow ? 'sr-only' : undefined}>{ui.exploreBug}</span>
          </button>
        </div>
        <p className="mt-0.5 text-meta tabular-nums text-tertiary-text">
          {selectedCommitInfo.authorName} · {formatDate(fmt, selectedCommitInfo.date)} · <span className="font-mono">{selectedCommitInfo.shortHash}</span>
          {selectedCommitInfo.parents.length > 1 && <> · {g.mergeCommit}</>}
        </p>
        <ContainedIn hash={selectedCommitInfo.hash} />
        {commitTags.length > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {commitTags.map((tag) => (
              <button
                key={tag.name}
                type="button"
                className="btn-ghost h-6 gap-1 px-2 text-meta"
                disabled={repoBusy}
                onClick={() => setPushTagTarget(tag.name)}
                title={g.pushTagTitle}
              >
                <Upload size={12} aria-hidden /> {g.pushTag(tag.name)}
              </button>
            ))}
          </div>
        )}
        {selectedCommitInfo.body && <p className="mt-1.5 whitespace-pre-wrap text-caption text-secondary-text">{selectedCommitInfo.body}</p>}
      </div>

      <div className={`flex min-h-0 flex-1 ${narrow ? 'flex-col' : ''}`}>
        <div
          className={`shrink-0 overflow-y-auto p-2 ${narrow ? 'max-h-40 border-b border-default-border' : ''}`}
          style={narrow ? undefined : { width: filesWidth }}
        >
          <h3 className="mb-1.5 px-1 text-label uppercase tracking-wide text-tertiary-text">
            {t.changedFiles} <span className="tabular-nums opacity-70">{selectedCommit.files.length}</span>
          </h3>
          {selectedCommit.files.length === 0 && <p className="px-1 text-caption text-tertiary-text">{t.noChangedFiles}</p>}
          <ul className="flex flex-col gap-0.5">
            {selectedCommit.files.map((file) => {
              const filePath = file.path
              const shownPath = file.oldPath ? `${file.oldPath} → ${file.path}` : file.path
              return (
                // Right-click anywhere on the row opens the file menu.
                // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
                <li key={file.path} className="group/file flex items-center gap-0.5" onContextMenu={(e) => void openCommitFileMenu(e, filePath)}>
                  <button
                    type="button"
                    onClick={() => selectCommitFile(file.path)}
                    title={shownPath}
                    className={`list-row min-w-0 flex-1 py-1 text-left ${selectedCommit.selectedPath === file.path ? 'is-selected' : ''}`}
                  >
                    <span className={`file-status is-${file.status[0] ?? 'M'}`}>{file.status}</span>
                    <span className="truncate text-caption text-primary-text">{shownPath}</span>
                  </button>
                  <button
                    type="button"
                    title={g.fileInsightTitle(filePath)}
                    aria-label={g.fileInsightTitle(filePath)}
                    onClick={() => openFileInsight(filePath)}
                    className="shrink-0 rounded-sm p-1 text-tertiary-text opacity-60 hover:bg-hover-overlay hover:text-primary-text hover:opacity-100"
                  >
                    <FileClock size={12} aria-hidden />
                  </button>
                  <button
                    type="button"
                    title={t.fileHistoryTitle(file.path)}
                    aria-label={t.fileHistoryAria(file.path)}
                    onClick={() => void setLogPath(filePath)}
                    className="shrink-0 rounded-sm p-1 text-tertiary-text opacity-60 hover:bg-hover-overlay hover:text-primary-text hover:opacity-100"
                  >
                    <History size={12} aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        </div>

        {!narrow && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={t.resizeFiles}
            aria-valuemin={MIN_FILES_WIDTH}
            aria-valuemax={MAX_FILES_WIDTH}
            aria-valuenow={filesWidth}
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- an ARIA window splitter (separator with a value): focusable on purpose
            tabIndex={0}
            onPointerDown={handleResizeStart}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault()
                setFilesWidth((w) => Math.max(MIN_FILES_WIDTH, w - 16))
              } else if (e.key === 'ArrowRight') {
                e.preventDefault()
                setFilesWidth((w) => Math.min(MAX_FILES_WIDTH, w + 16))
              }
            }}
            className="touch-none w-1 shrink-0 cursor-col-resize border-r border-default-border bg-transparent transition-colors hover:bg-command-blue/40 active:bg-command-blue/60 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-command-blue"
          />
        )}

        <div className="min-w-0 flex-1 overflow-auto">
          <DiffViewer diffText={commitDiffText} />
        </div>
      </div>
    </div>
  )

  const tagNames = useMemo(() => new Set(log.flatMap((c) => c.refs.filter((r) => r.kind === 'tag').map((r) => r.name))), [log])

  const dialogs = (
    <>
      <PromptDialog
        open={branchFrom !== null}
        title={t.branchFromTitle}
        message={branchFrom ? t.branchFromMessage(branchFrom.shortHash) : undefined}
        label={t.branchName}
        placeholder="feature/…"
        confirmLabel={t.createBranch}
        transform={sanitizeBranchInput}
        validate={(name) => validateBranchName(name, branches.map((b) => b.name))}
        onCancel={() => setBranchFrom(null)}
        onConfirm={(name) => {
          const from = branchFrom
          setBranchFrom(null)
          if (from) void createBranch(name, true, from.hash)
        }}
      />
      <PromptDialog
        open={tagTarget !== null}
        title={g.tagDialogTitle}
        message={tagTarget ? g.tagDialogMessage(tagTarget.shortHash) : undefined}
        label={g.tagName}
        placeholder="v1.0.0"
        confirmLabel={g.createTag}
        transform={(value) => value.replace(/\s+/g, '-')}
        validate={(name) =>
          tagNames.has(name)
            ? g.tagNameTaken
            : isValidTagName(name)
              ? null
              : g.tagNameInvalid
        }
        onCancel={() => setTagTarget(null)}
        onConfirm={(name) => {
          const target = tagTarget
          setTagTarget(null)
          if (target) void createTag(name, target.hash)
        }}
      />
      <ConfirmDialog
        open={pushTagTarget !== null}
        title={g.pushTagConfirmTitle}
        message={pushTagTarget ? g.pushTagConfirmMessage(pushTagTarget) : ''}
        confirmLabel={g.pushTagConfirm}
        onCancel={() => setPushTagTarget(null)}
        onConfirm={() => {
          const name = pushTagTarget
          setPushTagTarget(null)
          if (name) void pushTag(name)
        }}
      />
      <ConfirmDialog
        open={revertTarget !== null}
        title={t.revertDialogTitle}
        message={revertTarget ? t.revertDialogMessage(revertTarget.summary, revertTarget.shortHash) : ''}
        confirmLabel={t.revertConfirm}
        onCancel={() => setRevertTarget(null)}
        onConfirm={() => {
          const target = revertTarget
          setRevertTarget(null)
          if (target) void revertCommit(target.hash)
        }}
      />
      <ConfirmDialog
        open={undoTarget !== null}
        title={t.undoCommitDialogTitle}
        message={undoTarget ? t.undoCommitDialogMessage(undoTarget.summary, undoTarget.shortHash) : ''}
        confirmLabel={t.undoCommitConfirm}
        onCancel={() => setUndoTarget(null)}
        onConfirm={() => {
          const target = undoTarget
          setUndoTarget(null)
          if (!target) return
          void undoLastCommit(target.hash).then((ok) => {
            if (!ok) return
            const { commitSummary, commitDescription, setCommitDraft } = useRepoStore.getState()
            if (!commitSummary.trim() && !commitDescription.trim()) {
              setCommitDraft({ summary: target.summary, description: target.body })
            }
          })
        }}
      />
      {menu && createPortal(
        <div ref={menuRef} role="menu" aria-label={t.commitMenu} className="fixed z-50 min-w-[236px] rounded-md border border-default-border bg-coal-raised p-1 shadow-floating" style={{ left: menu.x, top: menu.y }}>
          <button type="button" role="menuitem" className="wb-history-menu-item" onClick={() => { void copyText(menu.commit.hash); setMenu(null) }}><Copy size={13} aria-hidden />{t.copyHash}</button>
          <button
            type="button"
            role="menuitem"
            className="wb-history-menu-item"
            onClick={() => {
              const commit = menu.commit
              setDiffWithWorking(commit)
              setMenu(null)
            }}
          >
            <FileDiff size={13} aria-hidden />{t.compareWithWorking}
          </button>
          <button type="button" role="menuitem" className="wb-history-menu-item" onClick={() => { void createPatch(menu.commit); setMenu(null) }}><FileDiff size={13} aria-hidden />{t.createPatch}</button>
          <hr className="my-1 h-px border-0 bg-default-border" />
          <button type="button" role="menuitem" className="wb-history-menu-item" disabled={repoBusy} onClick={() => { const commit = menu.commit; setMenu(null); setBranchFrom({ hash: commit.hash, shortHash: commit.shortHash }) }}><GitBranchPlus size={13} aria-hidden />{t.branchHere}</button>
          <button type="button" role="menuitem" className="wb-history-menu-item" disabled={repoBusy} onClick={() => { const commit = menu.commit; setMenu(null); setTagTarget({ hash: commit.hash, shortHash: commit.shortHash }) }}><Tag size={13} aria-hidden />{t.createTagMenu}</button>
          {canUndoCommit(menu.commit, log, remoteBranches.length > 0, status?.operation ?? (status?.mergeInProgress ? 'merge' : null)) && (
            <button
              type="button"
              role="menuitem"
              className="wb-history-menu-item"
              disabled={repoBusy}
              onClick={() => {
                const commit = menu.commit
                setMenu(null)
                setUndoTarget({ hash: commit.hash, shortHash: commit.shortHash, summary: commit.summary, body: commit.body })
              }}
            >
              <RotateCcw size={13} aria-hidden />{t.undoCommit}
            </button>
          )}
          <button type="button" role="menuitem" className="wb-history-menu-item" disabled={repoBusy} onClick={() => { setRevertTarget(menu.commit); setMenu(null) }}><Undo2 size={13} aria-hidden />{t.revert}</button>
        </div>, document.body)}
      <RevisionDiffModal
        repoPath={currentRepoPath}
        revision={diffWithWorking?.hash ?? null}
        subtitle={diffWithWorking ? `${diffWithWorking.shortHash} · ${diffWithWorking.summary}` : undefined}
        onClose={() => setDiffWithWorking(null)}
      />
      <FileContextMenu
        open={fileMenu !== null}
        x={fileMenu?.x ?? 0}
        y={fileMenu?.y ?? 0}
        target={fileMenu?.target ?? null}
        fullPath={fileMenu?.fullPath ?? null}
        fileExists={fileMenu?.fileExists ?? false}
        onClose={() => setFileMenu(null)}
        onCopy={(text) => void copyText(text)}
        onShowInExplorer={(path) => {
          if (currentRepoPath) void window.api.shell.showItemInFolder(currentRepoPath, path).catch(() => undefined)
        }}
        onOpenDefault={(path) => {
          if (currentRepoPath) void window.api.shell.openPath(currentRepoPath, path).catch(() => undefined)
        }}
        onOpenSource={workbench ? (path) => useWorkbenchLayoutStore.getState().setSelectedProjectFile(path) : undefined}
        onShowTimeline={(path) => openFileInsight(path)}
      />
      <ConfirmDialog
        open={pendingExplore !== null}
        title={t.stopWorkTitle}
        message={t.stopWorkMessage}
        confirmLabel={t.stopAndStart}
        cancelLabel={t.letFinish}
        onCancel={() => setPendingExplore(null)}
        onConfirm={() => {
          const commit = pendingExplore
          setPendingExplore(null)
          if (commit) startExplore(commit)
        }}
      />
    </>
  )

  if (workbench) {
    return (
      <div className="flex h-full min-w-0 flex-1">
        {commitList}
        {!workbench.detailCollapsed && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label={t.resizeFiles}
              aria-valuemin={210}
              aria-valuemax={detailMaxWidth}
              aria-valuenow={workbench.detailWidth}
              // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- ARIA window splitter
              tabIndex={0}
              onPointerDown={handleWorkbenchDetailResize}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') {
                  e.preventDefault()
                  workbench.onDetailWidthChange(Math.min(detailMaxWidth, workbench.detailWidth + 16))
                } else if (e.key === 'ArrowRight') {
                  e.preventDefault()
                  workbench.onDetailWidthChange(Math.max(210, workbench.detailWidth - 16))
                }
              }}
              className="wb-detail-grip touch-none w-1 shrink-0 cursor-col-resize border-l border-default-border bg-transparent transition-colors hover:bg-command-blue/45 active:bg-command-blue/70 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-command-blue"
            />
            <div
              ref={detailPaneRef}
              className="wb-details flex h-full shrink-0 flex-col overflow-hidden bg-obsidian-panel/60"
              style={{ width: workbench.detailWidth }}
            >
              {selectedCommit && selectedCommitInfo ? (
                <>
                  {/* Upper: changed files in selected commit (clicking opens diff in top preview) */}
                  <div className="min-h-0 shrink-0 overflow-y-auto p-2" style={{ height: `${detailFilesPercent}%` }}>
                    <h3 className="mb-1 px-1 text-label uppercase tracking-wide text-tertiary-text">
                      {t.changedFiles} <span className="tabular-nums opacity-75">{selectedCommit.files.length}</span>
                    </h3>
                    {selectedCommit.files.length === 0 && (
                      <p className="px-1 text-caption text-tertiary-text">{t.noChangedFiles}</p>
                    )}
                    <ul className="flex flex-col gap-0.5">
                      {selectedCommit.files.map((file) => {
                        const filePath = file.path
                        const shownPath = file.oldPath ? `${file.oldPath} → ${file.path}` : file.path
                        return (
                          // Right-click anywhere on the row opens the file menu.
                          // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
                          <li key={file.path} className="group/file flex items-center gap-0.5" onContextMenu={(e) => void openCommitFileMenu(e, filePath)}>
                            <button
                              type="button"
                              onClick={() => {
                                selectCommitFile(file.path)
                                workbench.onOpenCommitFile?.()
                              }}
                              title={shownPath}
                              className={`list-row min-w-0 flex-1 py-1 text-left ${selectedCommit.selectedPath === file.path ? 'is-selected' : ''}`}
                            >
                              <span className={`file-status is-${file.status[0] ?? 'M'}`}>{file.status}</span>
                              <span className="truncate text-caption text-primary-text">{shownPath}</span>
                            </button>
                            <button
                              type="button"
                              title={g.fileInsightTitle(filePath)}
                              aria-label={g.fileInsightTitle(filePath)}
                              onClick={() => openFileInsight(filePath)}
                              className="shrink-0 rounded-sm p-1 text-tertiary-text opacity-0 transition-opacity hover:bg-hover-overlay hover:text-primary-text group-hover/file:opacity-100 focus-visible:opacity-100"
                            >
                              <FileClock size={11} aria-hidden />
                            </button>
                            <button
                              type="button"
                              title={t.fileHistoryTitle(file.path)}
                              aria-label={t.fileHistoryAria(file.path)}
                              onClick={() => void setLogPath(filePath)}
                              className="shrink-0 rounded-sm p-1 text-tertiary-text opacity-0 transition-opacity hover:bg-hover-overlay hover:text-primary-text group-hover/file:opacity-100 focus-visible:opacity-100"
                            >
                              <History size={11} aria-hidden />
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>

                  <div
                    role="separator"
                    aria-orientation="horizontal"
                    aria-label={t.resizeFiles}
                    aria-valuemin={25}
                    aria-valuemax={80}
                    aria-valuenow={detailFilesPercent}
                    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- an ARIA window splitter (separator with a value): focusable on purpose
                    tabIndex={0}
                    onPointerDown={handleDetailFilesResizeStart}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault()
                        setDetailFilesPercent(detailFilesPercent + 2)
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault()
                        setDetailFilesPercent(detailFilesPercent - 2)
                      }
                    }}
                    className="wb-row-grip touch-none h-1.5 shrink-0 cursor-row-resize bg-transparent transition-colors hover:bg-command-blue/40 active:bg-command-blue/60 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-command-blue"
                  />

                  {/* Lower: commit summary, metadata, body & quick actions */}
                  <div ref={detailInfoRef} className="min-h-0 flex-1 overflow-y-auto bg-obsidian-panel px-2.5 py-2">
                    <div className="flex items-start gap-1.5">
                      <h2 className="min-w-0 flex-1 text-caption font-semibold leading-snug text-primary-text [overflow-wrap:anywhere]">
                        {selectedCommitInfo.summary}
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          if (!aiReady) return
                          const commit = {
                            hash: selectedCommitInfo.hash,
                            shortHash: selectedCommitInfo.shortHash,
                            summary: selectedCommitInfo.summary
                          }
                          if (aiBusy) setPendingExplore(commit)
                          else startExplore(commit)
                        }}
                        disabled={!aiReady}
                        aria-label={ui.exploreBugAria(selectedCommitInfo.shortHash)}
                        title={aiReady ? ui.exploreBugTitle : aiNotConfigured}
                        className="hit-area shrink-0 rounded-sm p-1 text-command-blue hover:bg-command-blue-soft disabled:opacity-40"
                      >
                        <Bug size={12} aria-hidden />
                      </button>
                    </div>
                    <p className="mt-0.5 text-meta tabular-nums text-tertiary-text">
                      {selectedCommitInfo.authorName} · {formatDate(fmt, selectedCommitInfo.date)} ·{' '}
                      <span className="font-mono">{selectedCommitInfo.shortHash}</span>
                    </p>
                    {selectedCommitInfo.body && (
                      <p className="mt-1.5 whitespace-pre-wrap text-meta leading-relaxed text-secondary-text">
                        {selectedCommitInfo.body}
                      </p>
                    )}
                    <ContainedIn hash={selectedCommitInfo.hash} />
                    {commitTags.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-0.5">
                        {commitTags.map((tag) => (
                          <button
                            key={tag.name}
                            type="button"
                            className="btn-ghost h-6 gap-1 px-1.5 text-meta"
                            disabled={repoBusy}
                            onClick={() => setPushTagTarget(tag.name)}
                            title={g.pushTagTitle}
                          >
                            <Upload size={11} aria-hidden /> {g.pushTag(tag.name)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <EmptyState icon={GitCommitHorizontal} title={t.selectCommit} className="h-full justify-center px-3" />
              )}
            </div>
          </>
        )}
        {dialogs}
      </div>
    )
  }

  if (narrow) {
    return (
      <div className="flex h-full">
        <h1 className="sr-only">{t.title}</h1>
        {selectedCommit ? detail : commitList}
        {dialogs}
      </div>
    )
  }

  return (
    <div className="flex h-full">
      <h1 className="sr-only">{t.title}</h1>
      {commitList}
      {detail ?? (
        <EmptyState icon={GitCommitHorizontal} title={t.selectCommit} className="h-full min-w-0 flex-1 justify-center" />
      )}
      {dialogs}
    </div>
  )
}

export default HistoryView
