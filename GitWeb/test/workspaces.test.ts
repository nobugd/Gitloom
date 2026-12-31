import { describe, expect, it, vi } from 'vitest'
import type { RecentRepository, RepoGroup, RepoGroupPatch, RepoStatus } from '../src/shared/git'
import {
  isCustomWorkspaceColor, nextWorkspaceColor, normalizeWorkspaceColor, orderedGroupRepos, pickWorkspaceTargetRepo, workspaceColorVar, workspaceSections, WORKSPACE_COLORS
} from '../src/renderer/src/lib/workspaces'

const repo = (name: string, groupId: string | null = 'g'): RecentRepository =>
  ({ name, path: 'C:/' + name, missing: false, groupId })
const a = repo('a')
const b = repo('b')
const other = repo('other', 'h')
const group: RepoGroup = {
  id: 'g', name: 'G', collapsed: false, color: 'viz-1', repoOrder: [a.path, b.path], lastRepoPath: b.path
}

describe('workspace membership', () => {
  it('resolves Windows aliases once, skips outsiders and appends unindexed members in MRU order', () => {
    const repos = [a, other, b, repo('c')]
    const g = { ...group, repoOrder: ['c:\\B', b.path, other.path, 'gone'] }
    expect(orderedGroupRepos(g, repos)).toEqual([b, a, repos[3]])
    const h = { ...group, id: 'h' }
    expect(workspaceSections([h, g], repos, a.path).map((s) => s.group)).toEqual([g, h, null])
  })

  it('uses the last available member, then the first available member in tab order', () => {
    expect(pickWorkspaceTargetRepo({ ...group, lastRepoPath: 'c:\\B' }, [a, b])).toBe(b)
    expect(pickWorkspaceTargetRepo(group, [{ ...b, missing: true }, a])).toBe(a)
    expect(pickWorkspaceTargetRepo(group, [{ ...b, missing: true }, other])).toBeNull()
  })

  it('allows theme tokens and custom #rrggbb, and breaks usage ties in palette order', () => {
    for (const color of WORKSPACE_COLORS) expect(workspaceColorVar(color)).toBe('var(--' + color + ')')
    for (const color of [null, undefined, 'viz-0', 'viz-9', 'viz-1)', '#12345', '#GGGGGG', 'red']) expect(workspaceColorVar(color)).toBeNull()
    expect(workspaceColorVar('#A1B2C3')).toBe('#a1b2c3')
    expect(normalizeWorkspaceColor(' viz-1 ')).toBe('viz-1')
    expect(isCustomWorkspaceColor('#a1b2c3')).toBe(true)
    expect(isCustomWorkspaceColor('viz-1')).toBe(false)
    expect(nextWorkspaceColor([])).toBe('viz-1')
    expect(nextWorkspaceColor([group])).toBe('viz-2')
    expect(nextWorkspaceColor([group, ...WORKSPACE_COLORS.map((color) => ({ ...group, color }))])).toBe('viz-2')
  })
})

it('keeps drafts, view, badges and tab order independent of the most recent repository', async () => {
  let workspace = { ...group }
  let repos = [a, b]
  const status: RepoStatus = {
    branch: 'main', upstream: null, ahead: 2, behind: 1, operation: null, mergeInProgress: false, entries: []
  }
  const data = () => ({ groups: [workspace], repos })
  vi.stubGlobal('navigator', { languages: ['zh-CN'] })
  vi.stubGlobal('window', { api: {
    settings: { setLastRepositoryPath: async () => undefined },
    git: {
      repositoryRoot: async (path: string) => path,
      status: async () => structuredClone(status),
      branches: async () => [], remoteBranches: async () => [], graphLog: async () => []
    },
    recentRepos: {
      add: async (path: string) => {
        repos = [...repos].sort((x, y) => Number(y.path === path) - Number(x.path === path))
        workspace = { ...workspace, lastRepoPath: path }
        return data()
      },
      setGroupRepos: async (id: string, paths: string[]) => {
        workspace = { ...workspace, repoOrder: paths }
        repos = paths.map((path) => repos.find((r) => r.path === path) ?? repo(path.slice(3), id))
        return data()
      },
      updateGroup: async (_id: string, patch: RepoGroupPatch) => {
        workspace = { ...workspace, ...patch }
        return data()
      }
    }
  } })
  try {
    const { useRepoStore } = await import('../src/renderer/src/store/repoStore')
    const get = useRepoStore.getState
    useRepoStore.setState({
      repoGroups: [workspace], recentRepos: repos.map((r) => ({ ...r, missing: true })), view: 'history'
    })
    expect(await get().openWorkspace('g')).toBe(false)
    expect(get().currentRepoPath).toBeNull()
    useRepoStore.setState({ recentRepos: repos })
    expect(await get().openWorkspace('g')).toBe(true)
    expect(get().currentRepoPath).toBe(b.path)
    expect(get().view).toBe('changes')
    expect(get().recentRepos[0]).toBe(b)
    expect(get().repoTabBadges[b.path].localChanges).toBe(0)
    status.entries = [{ path: 'file', index: '?', worktree: '?' }]
    await get().refreshStatus()
    expect(get().repoTabBadges[b.path]).toEqual({ branch: 'main', ahead: 2, behind: 1, localChanges: 1 })
    get().setCommitDraft({ summary: 'B', description: 'body' })
    get().setView('history')
    await get().openRepository(a.path)
    // Each repository restores its own last view; a has none yet, so changes.
    expect(get().view).toBe('changes')
    expect(get().commitSummary).toBe('')
    get().setCommitDraft({ summary: 'A' })
    get().setView('stash')
    await get().openRepository(b.path)
    // b saved 'history' when we left it above.
    expect(get().view).toBe('history')
    expect(get().commitSummary).toBe('B')
    expect(get().commitDescription).toBe('body')
    expect(orderedGroupRepos(get().repoGroups[0], get().recentRepos)).toEqual([a, b])
    await get().reorderGroupRepo('g', b.path, a.path)
    expect(get().repoGroups[0].repoOrder).toEqual([b.path, a.path])
    get().setCommitDraft({ summary: '', description: '' })
    get().closeRepository()
    await get().openRepository(a.path)
    expect(get().commitSummary).toBe('A')
    await get().openRepository(b.path)
    expect(get().commitSummary).toBe('')
    await get().openRepository('C:/new', 'g')
    expect(get().repoGroups[0].repoOrder).toEqual([b.path, a.path, 'C:/new'])
    expect(get().repoGroups[0].lastRepoPath).toBe('C:/new')
    expect(get().error).toBeNull()
  } finally {
    vi.unstubAllGlobals()
  }
})
