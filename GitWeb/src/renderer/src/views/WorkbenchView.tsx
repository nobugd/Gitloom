import { useCallback, useRef } from 'react'
import {
  Archive,
  ChevronDown,
  ChevronUp,
  FileDiff,
  GitBranch,
  GitCommitHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  RotateCcw
} from 'lucide-react'
import { useRepoStore } from '../store/repoStore'
import { useWorkbenchLayoutStore, WORKBENCH_BOUNDS } from '../store/workbenchLayoutStore'
import { useT } from '../lib/i18n'
import ChangesView from './ChangesView'
import HistoryView from './HistoryView'
import StashesView from './StashesView'
import DiffViewer from '../components/DiffViewer'
import { BranchCard } from '../components/TopBar'

function fileBase(path: string): string {
  const idx = path.lastIndexOf('/')
  return idx < 0 ? path : path.slice(idx + 1)
}

function WorkbenchView(): JSX.Element {
  const status = useRepoStore((s) => s.status)
  const selectedFile = useRepoStore((s) => s.selectedFile)
  const selectedCommit = useRepoStore((s) => s.selectedCommit)
  const commitDiffText = useRepoStore((s) => s.commitDiffText)
  const log = useRepoStore((s) => s.log)
  const stashCount = useRepoStore((s) => s.stashes.length)
  const view = useRepoStore((s) => s.view)
  const setView = useRepoStore((s) => s.setView)

  const panes = useWorkbenchLayoutStore((s) => s.panes)
  const updatePanes = useWorkbenchLayoutStore((s) => s.updatePanes)
  const resetPanes = useWorkbenchLayoutStore((s) => s.resetPanes)
  const activeDiffSource = useWorkbenchLayoutStore((s) => s.activeDiffSource)
  const setActiveDiffSource = useWorkbenchLayoutStore((s) => s.setActiveDiffSource)

  const t = useT().topBar
  const leftTab: 'changes' | 'stash' = view === 'stash' ? 'stash' : 'changes'

  // Vertical resize: top half vs bottom Git dock.
  const bottomDraggingRef = useRef(false)
  const handleBottomResizeStart = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault()
      bottomDraggingRef.current = true
      const startY = e.clientY
      const startHeight = panes.bottomHeight
      document.body.style.cursor = 'row-resize'
      document.body.style.userSelect = 'none'

      function onMove(moveEvent: PointerEvent): void {
        if (!bottomDraggingRef.current) return
        const next = Math.min(
          WORKBENCH_BOUNDS.bottomHeight.max,
          Math.max(WORKBENCH_BOUNDS.bottomHeight.min, startHeight - (moveEvent.clientY - startY))
        )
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
    [panes.bottomHeight, updatePanes]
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

  const leftHeader = (
    <div className="flex h-8 shrink-0 items-center justify-between gap-1 border-b border-default-border bg-obsidian-panel px-2 select-none">
      <div className="flex items-center gap-0.5" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={leftTab === 'changes'}
          onClick={() => setView('changes')}
          className={`flex h-6 items-center gap-1 rounded-sm px-2 text-meta font-medium transition-colors ${
            leftTab === 'changes'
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
          aria-selected={leftTab === 'stash'}
          onClick={() => setView('stash')}
          className={`flex h-6 items-center gap-1 rounded-sm px-2 text-meta font-medium transition-colors ${
            leftTab === 'stash'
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
        className="rounded-sm p-1 text-tertiary-text transition-colors hover:bg-hover-overlay hover:text-primary-text"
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
            !showCommitDiff
              ? 'border border-default-border bg-active-overlay text-primary-text'
              : 'text-secondary-text hover:bg-hover-overlay hover:text-primary-text'
          }`}
          title={selectedFile?.path ?? t.workingTreeDiff}
        >
          <FileDiff size={11} className="shrink-0" aria-hidden />
          <span className="truncate">{selectedFile ? fileBase(selectedFile.path) : t.workingTreeDiff}</span>
        </button>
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

  const commitDiffNode = showCommitDiff ? (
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
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* Upper Half: Commit/Stash + Primary Diff Canvas */}
      <div className="min-h-0 flex-1 overflow-hidden">
        <ChangesView
          workbench={{
            width: panes.commitWidth,
            onWidthChange: (commitWidth) => updatePanes({ commitWidth }),
            collapsed: panes.commitCollapsed,
            leftHeader,
            leftOverride: leftTab === 'stash' ? <StashesView /> : undefined,
            rightTopBar,
            overrideDiff: commitDiffNode,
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
          aria-valuemax={WORKBENCH_BOUNDS.bottomHeight.max}
          aria-valuenow={panes.bottomHeight}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- ARIA window splitter
          tabIndex={0}
          onPointerDown={handleBottomResizeStart}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              updatePanes({ bottomHeight: Math.min(WORKBENCH_BOUNDS.bottomHeight.max, panes.bottomHeight + 16) })
            } else if (e.key === 'ArrowDown') {
              e.preventDefault()
              updatePanes({ bottomHeight: Math.max(WORKBENCH_BOUNDS.bottomHeight.min, panes.bottomHeight - 16) })
            }
          }}
          className="touch-none h-1 shrink-0 cursor-row-resize border-t border-default-border bg-transparent transition-colors hover:bg-command-blue/45 active:bg-command-blue/70 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-command-blue"
        />
      )}

      {/* Bottom Dock: Git Log Header + 3 Columns (Branches Tree | Commit Graph | Commit Details) */}
      <section
        className={`flex shrink-0 flex-col overflow-hidden bg-obsidian-panel ${panes.bottomCollapsed ? 'border-t border-default-border' : ''}`}
        style={panes.bottomCollapsed ? undefined : { height: panes.bottomHeight }}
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
