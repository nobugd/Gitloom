import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Archive,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileClock,
  FileCode2,
  FileDiff,
  Folder,
  FolderOpen,
  GitBranch,
  GitCommitHorizontal,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  RotateCcw,
  X
} from 'lucide-react'
import { useRepoStore } from '../store/repoStore'
import { useWorkbenchLayoutStore, WORKBENCH_BOUNDS } from '../store/workbenchLayoutStore'
import { useT } from '../lib/i18n'
import ChangesView from './ChangesView'
import HistoryView from './HistoryView'
import StashesView from './StashesView'
import DiffViewer from '../components/DiffViewer'
import EmptyState from '../components/EmptyState'
import ProjectExplorer from '../components/ProjectExplorer'
import { BranchCard } from '../components/TopBar'

const MAX_PREVIEW_BYTES = 256 * 1024
const MIN_UPPER_HEIGHT = 220

function fileBase(path: string): string {
  const idx = path.lastIndexOf('/')
  return idx < 0 ? path : path.slice(idx + 1)
}

function isLikelyBinary(text: string): boolean {
  const sample = text.slice(0, 4096)
  return sample.includes('\u0000')
}

interface PreviewState {
  path: string
  loading: boolean
  content: string
  binary: boolean
  truncated: boolean
  error: string | null
}

function ProjectFilePreview({ repoPath, filePath }: { repoPath: string; filePath: string }): JSX.Element {
  const openFileInsight = useRepoStore((s) => s.openFileInsight)
  const t = useT().topBar
  const reqRef = useRef(0)
  const [state, setState] = useState<PreviewState>({
    path: filePath,
    loading: true,
    content: '',
    binary: false,
    truncated: false,
    error: null
  })

  useEffect(() => {
    const reqId = ++reqRef.current
    let active = true
    window.api.fs
      .readRepoFile(repoPath, filePath, MAX_PREVIEW_BYTES)
      .then((content) => {
        if (!active || reqId !== reqRef.current) return
        const binary = isLikelyBinary(content)
        const truncated = new TextEncoder().encode(content).length >= MAX_PREVIEW_BYTES - 16
        setState({
          path: filePath,
          loading: false,
          content: binary ? '' : content,
          binary,
          truncated,
          error: null
        })
      })
      .catch((err) => {
        if (!active || reqId !== reqRef.current) return
        setState({
          path: filePath,
          loading: false,
          content: '',
          binary: false,
          truncated: false,
          error: err instanceof Error ? err.message : String(err)
        })
      })
    return () => {
      active = false
    }
  }, [repoPath, filePath])

  const loading = state.loading || state.path !== filePath

  return (
    <>
      <div className="diff-file-head flex shrink-0 items-center gap-2 border-b border-default-border px-3 py-1.5">
        <FileCode2 size={13} className="shrink-0 text-tertiary-text" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-caption font-medium text-primary-text" title={filePath}>
          {filePath}
        </span>
        {!loading && state.truncated && (
          <span className="shrink-0 rounded-pill bg-warning-amber-soft px-2 py-px text-meta text-warning-amber">
            {t.truncatedFileNote}
          </span>
        )}
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => openFileInsight(filePath)}
            title={t.fileTimeline}
            aria-label={t.fileTimeline}
            className="rounded-sm p-1 text-tertiary-text transition-colors hover:bg-hover-overlay hover:text-primary-text"
          >
            <FileClock size={13} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => void window.api.shell.showItemInFolder(repoPath, filePath)}
            title={t.showInExplorer}
            aria-label={t.showInExplorer}
            className="rounded-sm p-1 text-tertiary-text transition-colors hover:bg-hover-overlay hover:text-primary-text"
          >
            <FolderOpen size={13} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => void window.api.shell.openPath(repoPath, filePath)}
            title={t.openFileDefault}
            aria-label={t.openFileDefault}
            className="rounded-sm p-1 text-tertiary-text transition-colors hover:bg-hover-overlay hover:text-primary-text"
          >
            <ExternalLink size={13} aria-hidden />
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {loading ? (
          <div className="flex h-full items-center justify-center gap-2 text-caption text-tertiary-text">
            <Loader2 size={14} className="animate-spin" aria-hidden />
            {t.loadingFile}
          </div>
        ) : state.error ? (
          <EmptyState icon={FileCode2} tone="danger" title={fileBase(filePath)} hint={state.error} className="h-full justify-center" />
        ) : state.binary ? (
          <EmptyState icon={FileCode2} title={fileBase(filePath)} hint={t.binaryFilePreview} className="h-full justify-center" />
        ) : (
          <DiffViewer diffText={state.content} raw />
        )}
      </div>
    </>
  )
}

function WorkbenchView(): JSX.Element {
  const currentRepoPath = useRepoStore((s) => s.currentRepoPath)
  const status = useRepoStore((s) => s.status)
  const selectedFile = useRepoStore((s) => s.selectedFile)
  const selectedCommit = useRepoStore((s) => s.selectedCommit)
  const commitDiffText = useRepoStore((s) => s.commitDiffText)
  const log = useRepoStore((s) => s.log)
  const stashCount = useRepoStore((s) => s.stashes.length)
  const setView = useRepoStore((s) => s.setView)

  const panes = useWorkbenchLayoutStore((s) => s.panes)
  const activeTool = useWorkbenchLayoutStore((s) => s.activeTool)
  const setActiveTool = useWorkbenchLayoutStore((s) => s.setActiveTool)
  const toggleLeftTool = useWorkbenchLayoutStore((s) => s.toggleLeftTool)
  const updatePanes = useWorkbenchLayoutStore((s) => s.updatePanes)
  const resetPanes = useWorkbenchLayoutStore((s) => s.resetPanes)
  const activeDiffSource = useWorkbenchLayoutStore((s) => s.activeDiffSource)
  const setActiveDiffSource = useWorkbenchLayoutStore((s) => s.setActiveDiffSource)
  const selectedProjectFile = useWorkbenchLayoutStore((s) => s.selectedProjectFile)
  const setSelectedProjectFile = useWorkbenchLayoutStore((s) => s.setSelectedProjectFile)

  const t = useT().topBar
  const containerRef = useRef<HTMLDivElement>(null)
  const [maxBottomHeight, setMaxBottomHeight] = useState<number>(WORKBENCH_BOUNDS.bottomHeight.max)

  // Clear project file selection when switching repositories.
  const prevRepoRef = useRef(currentRepoPath)
  useEffect(() => {
    if (prevRepoRef.current !== currentRepoPath) {
      prevRepoRef.current = currentRepoPath
      setSelectedProjectFile(null)
    }
  }, [currentRepoPath, setSelectedProjectFile])

  // Keep bottom dock height safely bounded relative to the actual window height
  // so dragging or resizing the window can never collapse the upper workspace.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    function syncBounds(): void {
      const h = el?.clientHeight ?? 0
      if (h <= 0) return
      const allowed = Math.min(WORKBENCH_BOUNDS.bottomHeight.max, Math.max(WORKBENCH_BOUNDS.bottomHeight.min, h - MIN_UPPER_HEIGHT))
      setMaxBottomHeight(allowed)
    }
    syncBounds()
    const observer = new ResizeObserver(syncBounds)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Alt+1 toggles the Project file explorer, matching IDEA's shortcut.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key === '1') {
        e.preventDefault()
        toggleLeftTool('project')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggleLeftTool])

  const effectiveBottomHeight = Math.min(panes.bottomHeight, maxBottomHeight)

  // Vertical resize: top half vs bottom Git dock.
  const bottomDraggingRef = useRef(false)
  const handleBottomResizeStart = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault()
      bottomDraggingRef.current = true
      const startY = e.clientY
      const startHeight = effectiveBottomHeight
      const maxAllowed = Math.min(
        WORKBENCH_BOUNDS.bottomHeight.max,
        Math.max(WORKBENCH_BOUNDS.bottomHeight.min, (containerRef.current?.clientHeight ?? 760) - MIN_UPPER_HEIGHT)
      )
      document.body.style.cursor = 'row-resize'
      document.body.style.userSelect = 'none'

      function onMove(moveEvent: PointerEvent): void {
        if (!bottomDraggingRef.current) return
        const next = Math.min(maxAllowed, Math.max(WORKBENCH_BOUNDS.bottomHeight.min, startHeight - (moveEvent.clientY - startY)))
        updatePanes({ bottomHeight: next })
      }
      function onUp(): void {
        bottomDraggingRef.current = false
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
    [effectiveBottomHeight, updatePanes]
  )

  // Horizontal resize: bottom-left branches tree width.
  const branchesDraggingRef = useRef(false)
  const handleBranchesResizeStart = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault()
      branchesDraggingRef.current = true
      const startX = e.clientX
      const startWidth = panes.branchesWidth
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'

      function onMove(moveEvent: PointerEvent): void {
        if (!branchesDraggingRef.current) return
        const next = Math.min(
          WORKBENCH_BOUNDS.branchesWidth.max,
          Math.max(WORKBENCH_BOUNDS.branchesWidth.min, startWidth + (moveEvent.clientX - startX))
        )
        updatePanes({ branchesWidth: next })
      }
      function onUp(): void {
        branchesDraggingRef.current = false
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
    [panes.branchesWidth, updatePanes]
  )

  const changeCount = status?.entries.length ?? 0
  const currentBranch = status?.branch ?? 'HEAD'
  const selectedCommitInfo = selectedCommit ? log.find((c) => c.hash === selectedCommit.hash) : undefined
  const showCommitDiff = activeDiffSource === 'commit' && selectedCommit !== null
  const showProjectFile = activeDiffSource === 'file' && selectedProjectFile !== null && currentRepoPath !== null

  const leftHeader = (
    <div className="flex h-8 shrink-0 items-center justify-between gap-1 border-b border-default-border bg-obsidian-panel px-2 select-none">
      <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTool === 'project'}
          onClick={() => setActiveTool('project')}
          title={`${t.projectFiles} (Alt+1)`}
          className={`flex h-6 shrink-0 items-center gap-1 rounded-sm px-2 text-meta font-medium transition-colors ${
            activeTool === 'project'
              ? 'bg-active-overlay text-primary-text'
              : 'text-secondary-text hover:bg-hover-overlay hover:text-primary-text'
          }`}
        >
          <Folder size={11.5} aria-hidden />
          {t.projectFiles}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTool === 'changes'}
          onClick={() => {
            setActiveTool('changes')
            setView('changes')
          }}
          className={`flex h-6 shrink-0 items-center gap-1 rounded-sm px-2 text-meta font-medium transition-colors ${
            activeTool === 'changes'
              ? 'bg-active-overlay text-primary-text'
              : 'text-secondary-text hover:bg-hover-overlay hover:text-primary-text'
          }`}
        >
          <FileDiff size={11.5} aria-hidden />
          {t.tabs.changes}
          {changeCount > 0 && <span className="tabular-nums opacity-75">{changeCount}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTool === 'stash'}
          onClick={() => setActiveTool('stash')}
          className={`flex h-6 shrink-0 items-center gap-1 rounded-sm px-2 text-meta font-medium transition-colors ${
            activeTool === 'stash'
              ? 'bg-active-overlay text-primary-text'
              : 'text-secondary-text hover:bg-hover-overlay hover:text-primary-text'
          }`}
        >
          <Archive size={11.5} aria-hidden />
          {t.tabs.stash}
          {stashCount > 0 && <span className="tabular-nums opacity-75">{stashCount}</span>}
        </button>
      </div>
      <button
        type="button"
        onClick={() => updatePanes({ commitCollapsed: true })}
        title={t.toggleCommitPane}
        aria-label={t.toggleCommitPane}
        className="shrink-0 rounded-sm p-1 text-tertiary-text transition-colors hover:bg-hover-overlay hover:text-primary-text"
      >
        <PanelLeftClose size={13} aria-hidden />
      </button>
    </div>
  )

  const rightTopBar = (
    <div className="flex h-8 shrink-0 items-center gap-1 border-b border-default-border bg-obsidian-panel/70 px-2 select-none">
      {panes.commitCollapsed && (
        <button
          type="button"
          onClick={() => updatePanes({ commitCollapsed: false })}
          title={t.toggleCommitPane}
          aria-label={t.toggleCommitPane}
          className="mr-1 rounded-sm p-1 text-secondary-text transition-colors hover:bg-hover-overlay hover:text-primary-text"
        >
          <PanelLeftOpen size={13} aria-hidden />
        </button>
      )}
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveDiffSource('working')}
          className={`flex h-6 max-w-[220px] shrink-0 items-center gap-1.5 rounded-sm px-2 text-meta font-medium transition-colors ${
            !showCommitDiff && !showProjectFile
              ? 'border border-default-border bg-active-overlay text-primary-text'
              : 'text-secondary-text hover:bg-hover-overlay hover:text-primary-text'
          }`}
          title={selectedFile?.path ?? t.workingTreeDiff}
        >
          <FileDiff size={11} className="shrink-0" aria-hidden />
          <span className="truncate">{selectedFile ? fileBase(selectedFile.path) : t.workingTreeDiff}</span>
        </button>
        {selectedProjectFile && (
          <div
            className={`flex h-6 max-w-[240px] shrink-0 items-center rounded-sm transition-colors ${
              showProjectFile
                ? 'border border-default-border bg-active-overlay text-primary-text'
                : 'text-secondary-text hover:bg-hover-overlay hover:text-primary-text'
            }`}
          >
            <button
              type="button"
              onClick={() => setActiveDiffSource('file')}
              className="flex h-full min-w-0 items-center gap-1.5 pl-2 pr-1 text-meta font-medium"
              title={selectedProjectFile}
            >
              <FileCode2 size={11} className="shrink-0 text-command-blue" aria-hidden />
              <span className="truncate">{fileBase(selectedProjectFile)}</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedProjectFile(null)}
              aria-label={t.projectFilePreview}
              className="flex size-5 shrink-0 items-center justify-center rounded-sm text-tertiary-text hover:text-primary-text"
            >
              <X size={10} aria-hidden />
            </button>
          </div>
        )}
        {selectedCommit && (
          <button
            type="button"
            onClick={() => setActiveDiffSource('commit')}
            className={`flex h-6 max-w-[240px] shrink-0 items-center gap-1.5 rounded-sm px-2 text-meta font-medium transition-colors ${
              showCommitDiff
                ? 'border border-default-border bg-active-overlay text-primary-text'
                : 'text-secondary-text hover:bg-hover-overlay hover:text-primary-text'
            }`}
            title={selectedCommit.selectedPath ?? selectedCommitInfo?.summary ?? t.commitDiff}
          >
            <GitCommitHorizontal size={11} className="shrink-0 text-warning-amber" aria-hidden />
            <span className="font-mono text-tertiary-text">{selectedCommitInfo?.shortHash ?? selectedCommit.hash.slice(0, 7)}</span>
            {selectedCommit.selectedPath && <span className="truncate">{fileBase(selectedCommit.selectedPath)}</span>}
          </button>
        )}
      </div>
      <span className="min-w-1 flex-1" />
      <button
        type="button"
        onClick={resetPanes}
        title={t.resetWorkbenchLayout}
        aria-label={t.resetWorkbenchLayout}
        className="rounded-sm p-1 text-tertiary-text transition-colors hover:bg-hover-overlay hover:text-primary-text"
      >
        <RotateCcw size={12} aria-hidden />
      </button>
    </div>
  )

  const leftOverrideNode =
    activeTool === 'project' ? (
      <ProjectExplorer key={currentRepoPath ?? ''} />
    ) : activeTool === 'stash' ? (
      <StashesView />
    ) : undefined

  const overrideDiffNode = showProjectFile ? (
    <ProjectFilePreview repoPath={currentRepoPath} filePath={selectedProjectFile} />
  ) : showCommitDiff ? (
    <>
      {selectedCommit?.selectedPath && (
        <div className="diff-file-head flex shrink-0 items-center gap-2 border-b border-default-border px-3 py-1.5">
          <span className="rounded-pill bg-warning-amber-soft px-2 py-px font-mono text-meta font-medium text-warning-amber">
            {selectedCommitInfo?.shortHash ?? selectedCommit.hash.slice(0, 7)}
          </span>
          <span className="min-w-0 flex-1 truncate text-caption font-medium text-primary-text" title={selectedCommit.selectedPath}>
            {selectedCommit.selectedPath}
          </span>
          {selectedCommitInfo?.summary && (
            <span className="hidden max-w-[320px] truncate text-meta text-tertiary-text xl:inline" title={selectedCommitInfo.summary}>
              {selectedCommitInfo.summary}
            </span>
          )}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        <DiffViewer diffText={commitDiffText} />
      </div>
    </>
  ) : undefined

  return (
    <div ref={containerRef} className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* Upper Half: Project / Changes / Stash + Shared Primary Diff/Code Canvas */}
      <div className="min-h-0 flex-1 overflow-hidden">
        <ChangesView
          workbench={{
            width: panes.commitWidth,
            onWidthChange: (commitWidth) => updatePanes({ commitWidth }),
            collapsed: panes.commitCollapsed,
            leftHeader,
            leftOverride: leftOverrideNode,
            rightTopBar,
            overrideDiff: overrideDiffNode,
            onSelectFile: () => setActiveDiffSource('working')
          }}
        />
      </div>

      {/* Horizontal Resizer between Top Half and Bottom Git Dock */}
      {!panes.bottomCollapsed && (
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label={t.toggleBottomDock}
          aria-valuemin={WORKBENCH_BOUNDS.bottomHeight.min}
          aria-valuemax={maxBottomHeight}
          aria-valuenow={effectiveBottomHeight}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- ARIA window splitter
          tabIndex={0}
          onPointerDown={handleBottomResizeStart}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              updatePanes({ bottomHeight: Math.min(maxBottomHeight, effectiveBottomHeight + 16) })
            } else if (e.key === 'ArrowDown') {
              e.preventDefault()
              updatePanes({ bottomHeight: Math.max(WORKBENCH_BOUNDS.bottomHeight.min, effectiveBottomHeight - 16) })
            }
          }}
          className="touch-none h-1 shrink-0 cursor-row-resize border-t border-default-border bg-transparent transition-colors hover:bg-command-blue/45 active:bg-command-blue/70 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-command-blue"
        />
      )}

      {/* Bottom Dock: Git Log Header + 3 Columns (Branches Tree | Commit Graph | Commit Details) */}
      <section
        className={`flex shrink-0 flex-col overflow-hidden bg-obsidian-panel ${panes.bottomCollapsed ? 'border-t border-default-border' : ''}`}
        style={panes.bottomCollapsed ? undefined : { height: effectiveBottomHeight }}
        aria-label="Git"
      >
        <header className="flex h-7 shrink-0 items-center justify-between gap-2 border-b border-default-border bg-obsidian-panel px-2.5 select-none">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-caption font-semibold text-primary-text">Git</span>
            <span className="inline-flex min-w-0 items-center gap-1 rounded-sm bg-active-overlay px-2 py-0.5 text-meta font-medium text-primary-text">
              <GitBranch size={10.5} className="shrink-0 text-warning-amber" aria-hidden />
              <span className="truncate">{currentBranch}</span>
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            {!panes.bottomCollapsed && (
              <>
                <button
                  type="button"
                  onClick={() => updatePanes({ branchesCollapsed: !panes.branchesCollapsed })}
                  title={t.toggleBranchesPane}
                  aria-label={t.toggleBranchesPane}
                  aria-pressed={!panes.branchesCollapsed}
                  className={`rounded-sm p-1 transition-colors ${
                    !panes.branchesCollapsed
                      ? 'bg-active-overlay text-primary-text'
                      : 'text-tertiary-text hover:bg-hover-overlay hover:text-primary-text'
                  }`}
                >
                  <GitBranch size={12} aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => updatePanes({ detailCollapsed: !panes.detailCollapsed })}
                  title={t.toggleDetailPane}
                  aria-label={t.toggleDetailPane}
                  aria-pressed={!panes.detailCollapsed}
                  className={`rounded-sm p-1 transition-colors ${
                    !panes.detailCollapsed
                      ? 'bg-active-overlay text-primary-text'
                      : 'text-tertiary-text hover:bg-hover-overlay hover:text-primary-text'
                  }`}
                >
                  <PanelRight size={12} aria-hidden />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => updatePanes({ bottomCollapsed: !panes.bottomCollapsed })}
              title={t.toggleBottomDock}
              aria-label={t.toggleBottomDock}
              aria-expanded={!panes.bottomCollapsed}
              className="rounded-sm p-1 text-secondary-text transition-colors hover:bg-hover-overlay hover:text-primary-text"
            >
              {panes.bottomCollapsed ? <ChevronUp size={13} aria-hidden /> : <ChevronDown size={13} aria-hidden />}
            </button>
          </div>
        </header>

        {!panes.bottomCollapsed && (
          <div className="flex min-h-0 flex-1 overflow-hidden">
            {/* Bottom-Left: Local & Remote Branch Directory Tree */}
            {!panes.branchesCollapsed && (
              <>
                <div
                  className="nl-sidebar flex h-full shrink-0 flex-col overflow-hidden px-1.5 py-1.5"
                  style={{ width: panes.branchesWidth }}
                >
                  <BranchCard compact={false} rail />
                </div>
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label={t.toggleBranchesPane}
                  aria-valuemin={WORKBENCH_BOUNDS.branchesWidth.min}
                  aria-valuemax={WORKBENCH_BOUNDS.branchesWidth.max}
                  aria-valuenow={panes.branchesWidth}
                  // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- ARIA window splitter
                  tabIndex={0}
                  onPointerDown={handleBranchesResizeStart}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft') {
                      e.preventDefault()
                      updatePanes({ branchesWidth: Math.max(WORKBENCH_BOUNDS.branchesWidth.min, panes.branchesWidth - 16) })
                    } else if (e.key === 'ArrowRight') {
                      e.preventDefault()
                      updatePanes({ branchesWidth: Math.min(WORKBENCH_BOUNDS.branchesWidth.max, panes.branchesWidth + 16) })
                    }
                  }}
                  className="touch-none w-1 shrink-0 cursor-col-resize border-r border-default-border bg-transparent transition-colors hover:bg-command-blue/45 active:bg-command-blue/70 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-command-blue"
                />
              </>
            )}

            {/* Bottom-Center + Bottom-Right: Commit Log/Graph + Selected Commit Details */}
            <HistoryView
              workbench={{
                detailWidth: panes.detailWidth,
                onDetailWidthChange: (detailWidth) => updatePanes({ detailWidth }),
                detailCollapsed: panes.detailCollapsed,
                onOpenCommitFile: () => setActiveDiffSource('commit')
              }}
            />
          </div>
        )}
      </section>
    </div>
  )
}

export default WorkbenchView
