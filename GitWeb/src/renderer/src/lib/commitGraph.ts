/**
 * Lane layout for the History graph. Commits arrive newest first with every
 * parent listed after all of its children (`git log --date-order`). Each lane
 * remembers the hash it is waiting for; a commit takes the lane that waited
 * for it, its first parent inherits that lane and colour, and any other parent
 * opens (or joins) another one. Lanes freed by a converging branch are reused,
 * so the graph stays narrow.
 *
 * Every row is drawn on its own, as two half-height bands around the commit's
 * node: `top` edges come in from the row above, `bottom` edges leave towards
 * the row below, and `full` edges pass straight through. That makes each row
 * independent — fine for a virtualized list that only renders what is on screen.
 */

import type { GraphCommit } from '../../../shared/git'

export interface GraphEdge {
  from: number
  to: number
  color: number
  part: 'top' | 'bottom' | 'full'
  /** Connects an unpushed (local-only) commit to its parent. */
  local?: boolean
}

export interface GraphRow {
  hash: string
  lane: number
  color: number
  isMerge: boolean
  edges: GraphEdge[]
  /** Lanes in use on this row (for its own width). */
  width: number
}

export interface GraphLayout {
  rows: GraphRow[]
  /** Widest row, in lanes. */
  maxLanes: number
}

export const GRAPH_COLORS = 8

export function computeGraphLayout(
  commits: { hash: string; parents: string[] }[],
  localOnly?: ReadonlySet<string>
): GraphLayout {
  const lanes: (string | null)[] = []
  const laneColors: number[] = []
  const laneLocal: boolean[] = []
  let nextColor = 0
  const rows: GraphRow[] = []
  let maxLanes = 0

  const freeLane = (): number => {
    const index = lanes.indexOf(null)
    return index === -1 ? lanes.length : index
  }

  for (const commit of commits) {
    const before = [...lanes]
    const beforeColors = [...laneColors]
    const beforeLocal = [...laneLocal]
    const isLocal = Boolean(localOnly?.has(commit.hash))

    let lane = lanes.indexOf(commit.hash)
    if (lane === -1) {
      // A branch tip nobody pointed at yet: it opens a lane of its own.
      lane = freeLane()
      lanes[lane] = commit.hash
      laneColors[lane] = nextColor++ % GRAPH_COLORS
      laneLocal[lane] = isLocal
    }
    const color = laneColors[lane]

    const edges: GraphEdge[] = []
    for (let j = 0; j < before.length; j++) {
      if (before[j] === null || before[j] === undefined) continue
      const edgeLocal = beforeLocal[j] || undefined
      if (before[j] === commit.hash) edges.push({ from: j, to: lane, color: beforeColors[j], part: 'top', local: edgeLocal })
      else edges.push({ from: j, to: j, color: beforeColors[j], part: 'full', local: edgeLocal })
    }

    // Every lane that waited for this commit ends here.
    for (let j = 0; j < lanes.length; j++) {
      if (j !== lane && lanes[j] === commit.hash) {
        lanes[j] = null
        laneLocal[j] = false
      }
    }

    const [first, ...others] = commit.parents
    lanes[lane] = first ?? null
    laneLocal[lane] = first ? isLocal : false
    if (first) edges.push({ from: lane, to: lane, color, part: 'bottom', local: isLocal || undefined })

    for (const parent of others) {
      let target = lanes.indexOf(parent)
      if (target === -1) {
        target = freeLane()
        lanes[target] = parent
        laneColors[target] = nextColor++ % GRAPH_COLORS
        laneLocal[target] = isLocal
      } else if (isLocal) {
        laneLocal[target] = true
      }
      edges.push({ from: lane, to: target, color: laneColors[target], part: 'bottom', local: isLocal || undefined })
    }

    while (lanes.length > 0 && lanes[lanes.length - 1] === null) {
      lanes.pop()
      laneColors.pop()
      laneLocal.pop()
    }

    const width = Math.max(lane + 1, ...edges.map((e) => Math.max(e.from, e.to) + 1))
    maxLanes = Math.max(maxLanes, width)
    rows.push({ hash: commit.hash, lane, color, isMerge: commit.parents.length > 1, edges, width })
  }

  return { rows, maxLanes }
}

export function isHeadCommit(commit: Pick<GraphCommit, 'refs'>): boolean {
  return commit.refs.some((r) => r.current || r.kind === 'head')
}

/**
 * Commits no remote-tracking ref reaches: walk parents from every commit that
 * carries a remote ref; whatever is left was never pushed.
 */
export function computeLocalOnly(commits: GraphCommit[]): Set<string> {
  // The main process asked git directly; the walk below is only a fallback.
  if (commits.some((c) => c.unpublished !== undefined)) {
    return new Set(commits.filter((c) => c.unpublished).map((c) => c.hash))
  }
  const byHash = new Map(commits.map((c) => [c.hash, c]))
  const published = new Set<string>()
  const stack = commits.filter((c) => c.refs.some((r) => r.kind === 'remote')).map((c) => c.hash)
  while (stack.length > 0) {
    const hash = stack.pop() as string
    if (published.has(hash)) continue
    published.add(hash)
    for (const parent of byHash.get(hash)?.parents ?? []) if (!published.has(parent)) stack.push(parent)
  }
  // With no remote at all, "local only" would paint everything — say nothing then.
  if (published.size === 0) return new Set()
  return new Set(commits.filter((c) => !published.has(c.hash)).map((c) => c.hash))
}

/**
 * Whether a commit in History can be undone back into uncommitted local changes:
 * only the current HEAD commit, when no merge/rebase/revert/cherry-pick is in
 * progress, and it has not been pushed to any remote.
 */
export function canUndoCommit(
  commit: GraphCommit,
  commits: GraphCommit[],
  hasRemoteBranches: boolean,
  operationInProgress?: string | null
): boolean {
  if (operationInProgress || !isHeadCommit(commit)) return false
  if (commit.unpublished !== undefined) return commit.unpublished
  const localOnly = computeLocalOnly(commits)
  if (localOnly.size > 0) return localOnly.has(commit.hash)
  // Repo with no remote refs at all has never pushed HEAD.
  return !hasRemoteBranches && !commits.some((c) => c.refs.some((r) => r.kind === 'remote'))
}
