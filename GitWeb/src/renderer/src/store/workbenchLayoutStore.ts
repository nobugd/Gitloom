import { create } from 'zustand'

export type ShellLayoutMode = 'standard' | 'workbench'
export type WorkbenchLeftTool = 'project' | 'changes' | 'stash'
export type WorkbenchDiffSource = 'working' | 'commit' | 'file' | 'stash'

export interface WorkbenchStashDiff {
  stashHash: string
  stashRef: string
  title: string
  path: string
  diff: string
}

export interface WorkbenchPaneSizes {
  commitWidth: number
  bottomHeight: number
  branchesWidth: number
  detailWidth: number
  /** Height share (%) of the changed-files list inside the commit detail pane. */
  detailFilesPercent: number
  commitCollapsed: boolean
  bottomCollapsed: boolean
  branchesCollapsed: boolean
  detailCollapsed: boolean
}

export const WORKBENCH_BOUNDS = {
  commitWidth: { min: 220, max: 560, fallback: 308 },
  bottomHeight: { min: 150, max: 560, fallback: 300 },
  branchesWidth: { min: 160, max: 400, fallback: 220 },
  detailWidth: { min: 210, max: 520, fallback: 300 },
  detailFilesPercent: { min: 25, max: 80, fallback: 62 }
} as const

/** Keep the commit list usable no matter how far its neighbours are dragged. */
export const WORKBENCH_MIN_COMMIT_LIST_WIDTH = 400

const LAYOUT_MODE_KEY = 'gitloom:layout-mode'
const WORKBENCH_PANES_KEY = 'gitloom:workbench-panes'

const DEFAULT_PANES: WorkbenchPaneSizes = {
  commitWidth: WORKBENCH_BOUNDS.commitWidth.fallback,
  bottomHeight: WORKBENCH_BOUNDS.bottomHeight.fallback,
  branchesWidth: WORKBENCH_BOUNDS.branchesWidth.fallback,
  detailWidth: WORKBENCH_BOUNDS.detailWidth.fallback,
  detailFilesPercent: WORKBENCH_BOUNDS.detailFilesPercent.fallback,
  commitCollapsed: false,
  bottomCollapsed: false,
  branchesCollapsed: false,
  detailCollapsed: false
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.round(n)))
}

function loadLayoutMode(): ShellLayoutMode {
  try {
    return localStorage.getItem(LAYOUT_MODE_KEY) === 'workbench' ? 'workbench' : 'standard'
  } catch {
    return 'standard'
  }
}

function loadPaneSizes(): WorkbenchPaneSizes {
  try {
    const raw = localStorage.getItem(WORKBENCH_PANES_KEY)
    if (!raw) return DEFAULT_PANES
    const parsed = JSON.parse(raw) as Partial<WorkbenchPaneSizes>
    return {
      commitWidth: clamp(parsed.commitWidth, WORKBENCH_BOUNDS.commitWidth.min, WORKBENCH_BOUNDS.commitWidth.max, DEFAULT_PANES.commitWidth),
      bottomHeight: clamp(parsed.bottomHeight, WORKBENCH_BOUNDS.bottomHeight.min, WORKBENCH_BOUNDS.bottomHeight.max, DEFAULT_PANES.bottomHeight),
      branchesWidth: clamp(parsed.branchesWidth, WORKBENCH_BOUNDS.branchesWidth.min, WORKBENCH_BOUNDS.branchesWidth.max, DEFAULT_PANES.branchesWidth),
      detailWidth: clamp(parsed.detailWidth, WORKBENCH_BOUNDS.detailWidth.min, WORKBENCH_BOUNDS.detailWidth.max, DEFAULT_PANES.detailWidth),
      detailFilesPercent: clamp(
        parsed.detailFilesPercent,
        WORKBENCH_BOUNDS.detailFilesPercent.min,
        WORKBENCH_BOUNDS.detailFilesPercent.max,
        DEFAULT_PANES.detailFilesPercent
      ),
      commitCollapsed: Boolean(parsed.commitCollapsed),
      bottomCollapsed: Boolean(parsed.bottomCollapsed),
      branchesCollapsed: Boolean(parsed.branchesCollapsed),
      detailCollapsed: Boolean(parsed.detailCollapsed)
    }
  } catch {
    return DEFAULT_PANES
  }
}

function persistPanes(panes: WorkbenchPaneSizes): void {
  try {
    localStorage.setItem(WORKBENCH_PANES_KEY, JSON.stringify(panes))
  } catch {
    // ignore storage errors
  }
}

interface WorkbenchLayoutState {
  mode: ShellLayoutMode
  panes: WorkbenchPaneSizes
  activeTool: WorkbenchLeftTool
  activeDiffSource: WorkbenchDiffSource
  selectedProjectFile: string | null
  selectedStashDiff: WorkbenchStashDiff | null
  setMode: (mode: ShellLayoutMode) => void
  toggleMode: () => void
  updatePanes: (patch: Partial<WorkbenchPaneSizes>) => void
  resetPanes: () => void
  setActiveTool: (tool: WorkbenchLeftTool) => void
  toggleLeftTool: (tool: WorkbenchLeftTool) => void
  setActiveDiffSource: (source: WorkbenchDiffSource) => void
  setSelectedProjectFile: (path: string | null) => void
  setSelectedStashDiff: (stashDiff: WorkbenchStashDiff | null) => void
}

export const useWorkbenchLayoutStore = create<WorkbenchLayoutState>((set, get) => ({
  mode: loadLayoutMode(),
  panes: loadPaneSizes(),
  activeTool: 'changes',
  activeDiffSource: 'working',
  selectedProjectFile: null,
  selectedStashDiff: null,

  setMode: (mode) => {
    try {
      localStorage.setItem(LAYOUT_MODE_KEY, mode)
    } catch {
      // ignore storage errors
    }
    set({ mode })
  },

  toggleMode: () => {
    const next: ShellLayoutMode = get().mode === 'workbench' ? 'standard' : 'workbench'
    get().setMode(next)
  },

  updatePanes: (patch) => {
    const next = { ...get().panes, ...patch }
    persistPanes(next)
    set({ panes: next })
  },

  resetPanes: () => {
    persistPanes(DEFAULT_PANES)
    set({ panes: DEFAULT_PANES })
  },

  setActiveTool: (activeTool) => {
    if (get().panes.commitCollapsed) {
      get().updatePanes({ commitCollapsed: false })
    }
    set({ activeTool })
  },

  toggleLeftTool: (tool) => {
    const { activeTool, panes, updatePanes } = get()
    if (activeTool === tool && !panes.commitCollapsed) {
      updatePanes({ commitCollapsed: true })
    } else {
      updatePanes({ commitCollapsed: false })
      set({ activeTool: tool })
    }
  },

  setActiveDiffSource: (activeDiffSource) => set({ activeDiffSource }),

  setSelectedProjectFile: (selectedProjectFile) =>
    set((state) => ({
      selectedProjectFile,
      activeDiffSource: selectedProjectFile ? 'file' : state.activeDiffSource === 'file' ? 'working' : state.activeDiffSource
    })),

  setSelectedStashDiff: (selectedStashDiff) =>
    set((state) => ({
      selectedStashDiff,
      activeDiffSource: selectedStashDiff ? 'stash' : state.activeDiffSource === 'stash' ? 'working' : state.activeDiffSource
    }))
}))
