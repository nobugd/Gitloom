import type { RecentRepository, RepoGroup } from '../../../shared/git'
import { pathKey } from './path'

export const WORKSPACE_COLORS = ['viz-1', 'viz-2', 'viz-3', 'viz-4', 'viz-5', 'viz-6', 'viz-7', 'viz-8'] as const
export type WorkspaceColor = typeof WORKSPACE_COLORS[number]
/** Extra swatches for the custom-colour palette; any #rrggbb is also accepted. */
export const CUSTOM_WORKSPACE_COLORS = [
  '#3b82f6', '#0ea5e9', '#06b6d4', '#14b8a6',
  '#10b981', '#22c55e', '#84cc16', '#eab308',
  '#f59e0b', '#f97316', '#ef4444', '#ec4899',
  '#d946ef', '#a855f7', '#8b5cf6', '#6366f1'
] as const

/** Preset keys and lowercase #rrggbb share one stored `color` field. */
export function normalizeWorkspaceColor(color?: string | null): string | null {
  if (!color) return null
  const value = color.trim().toLowerCase()
  if (WORKSPACE_COLORS.some((key) => key === value)) return value
  return /^#[0-9a-f]{6}$/.test(value) ? value : null
}

export function workspaceColorVar(color?: string | null): string | null {
  const normalized = normalizeWorkspaceColor(color)
  if (!normalized) return null
  return normalized.startsWith('#') ? normalized : 'var(--' + normalized + ')'
}

export function isCustomWorkspaceColor(color?: string | null): boolean {
  return Boolean(normalizeWorkspaceColor(color)?.startsWith('#'))
}

export function nextWorkspaceColor(groups: RepoGroup[]): WorkspaceColor {
  const counts = WORKSPACE_COLORS.map((key) => groups.filter((g) => g.color === key).length)
  return WORKSPACE_COLORS[counts.indexOf(Math.min(...counts))]
}

// 取出后删除，忽略重复、失效或已移到其他工作区的路径，剩余成员沿用最近列表顺序。
export function orderedGroupRepos(group: RepoGroup, repos: RecentRepository[]): RecentRepository[] {
  const members = new Map(repos.filter((r) => r.groupId === group.id).map((r) => [pathKey(r.path), r]))
  const ordered: RecentRepository[] = []
  for (const path of group.repoOrder) {
    const key = pathKey(path)
    const repo = members.get(key)
    if (repo) {
      ordered.push(repo)
      members.delete(key)
    }
  }
  return ordered.concat([...members.values()])
}

export function pickWorkspaceTargetRepo(group: RepoGroup, repos: RecentRepository[]): RecentRepository | null {
  const available = orderedGroupRepos(group, repos).filter((r) => !r.missing)
  const last = group.lastRepoPath && pathKey(group.lastRepoPath)
  return available.find((r) => pathKey(r.path) === last) ?? available[0] ?? null
}

// 仓库菜单和命令面板共享分区顺序，未分组仓库始终放在最后。
export function workspaceSections(groups: RepoGroup[], repos: RecentRepository[], path: string | null) {
  const active = path && repos.find((r) => pathKey(r.path) === pathKey(path))?.groupId
  const sorted = [...groups].sort((a, b) => Number(b.id === active) - Number(a.id === active))
  return [
    ...sorted.map((group) => ({ group, members: orderedGroupRepos(group, repos) })),
    { group: null, members: repos.filter((r) => !r.groupId) }
  ]
}
