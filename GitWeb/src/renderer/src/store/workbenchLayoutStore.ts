import { create } from 'zustand'

export type WorkbenchHeaderStyle = 'unified' | 'stacked'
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
const HEADER_STYLE_KEY = 'gitloom:workbench-header-style'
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

// 仅识别明确保存的非默认选项，配置无效或存储不可用时沿用默认值。
function loadChoice<T extends string>(key: string, alternate: T, fallback: T): T {
  try {
    return localStorage.getItem(key) === alternate ? alternate : fallback
  } catch {
    return fallback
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

function persistChoice(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // 存储受限时，当前窗口仍可切换样式。
  }
}

function persistPanes(panes: WorkbenchPaneSizes): void {
  try {
    localStorage.setItem(WORKBENCH_PANES_KEY, JSON.stringify(panes))
  } catch {
    // ignore storage errors
  }
}

interface WorkbenchRepoTools {
  activeTool: WorkbenchLeftTool
  activeDiffSource: WorkbenchDiffSource
  selectedProjectFile: string | null
  selectedStashDiff: WorkbenchStashDiff | null
}

const MAX_REPO_SESSIONS = 24

const DEFAULT_REPO_TOOLS: WorkbenchRepoTools = {
  activeTool: 'changes',
  activeDiffSource: 'working',
  selectedProjectFile: null,
  selectedStashDiff: null
}

// Per-repository tool/diff-tab state, so several workspace tabs keep their own panel.
const repoSessions = new Map<string, WorkbenchRepoTools>()

interface WorkbenchLayoutState {
  headerStyle: WorkbenchHeaderStyle
  setHeaderStyle: (style: WorkbenchHeaderStyle) => void
  mode: ShellLayoutMode
  panes: WorkbenchPaneSizes
  repoPath: string | null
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
  /** Saves the current repository's tool/diff tab and restores the next one's. */
  switchRepo: (path: string | null) => void
  moveRepo: (from: string, to: string) => void
}

export const useWorkbenchLayoutStore = create<WorkbenchLayoutState>((set, get) => ({
  mode: loadChoice(LAYOUT_MODE_KEY, 'workbench', 'standard'),
  headerStyle: loadChoice(HEADER_STYLE_KEY, 'stacked', 'unified'),
  panes: loadPaneSizes(),
  repoPath: null,
  activeTool: 'changes',
  activeDiffSource: 'working',
  selectedProjectFile: null,
  selectedStashDiff: null,

  setMode: (mode) => {
    persistChoice(LAYOUT_MODE_KEY, mode)
    set({ mode })
  },

  setHeaderStyle: (headerStyle) => {
    persistChoice(HEADER_STYLE_KEY, headerStyle)
    set({ headerStyle })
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
    })),

  switchRepo: (path) => {
    const state = get()
    if (state.repoPath === path) return
    if (state.repoPath) {
      repoSessions.delete(state.repoPath)
      repoSessions.set(state.repoPath, {
        activeTool: state.activeTool,
        activeDiffSource: state.activeDiffSource,
        selectedProjectFile: state.selectedProjectFile,
        selectedStashDiff: state.selectedStashDiff
      })
      if (repoSessions.size > MAX_REPO_SESSIONS) {
        const oldest = repoSessions.keys().next().value
        if (oldest !== undefined) repoSessions.delete(oldest)
      }
    }
    const next = path ? repoSessions.get(path) : undefined
    set({
      repoPath: path,
      activeTool: next?.activeTool ?? DEFAULT_REPO_TOOLS.activeTool,
      activeDiffSource: next?.activeDiffSource ?? DEFAULT_REPO_TOOLS.activeDiffSource,
      selectedProjectFile: next?.selectedProjectFile ?? DEFAULT_REPO_TOOLS.selectedProjectFile,
      selectedStashDiff: next?.selectedStashDiff ?? DEFAULT_REPO_TOOLS.selectedStashDiff
    })
  },

  moveRepo: (from, to) => {
    if (from === to) return
    const session = repoSessions.get(from)
    if (session) {
      repoSessions.delete(from)
      repoSessions.set(to, session)
    }
    if (get().repoPath === from) set({ repoPath: to })
  }
}))
