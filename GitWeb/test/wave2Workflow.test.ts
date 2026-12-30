import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RepoStatus } from '../src/shared/git'
import type { UiToolCall } from '../src/renderer/src/store/aiStore'
import { localCheckPaths, OFFSCREEN_RECONCILE_MS } from '../src/renderer/src/lib/recentRepoScan'

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (err: Error) => void } {
  let resolve: (value: T) => void = () => undefined
  let reject: (err: Error) => void = () => undefined
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const status = vi.fn()
vi.stubGlobal('window', {
  api: {
    git: { status },
    recentRepos: { add: async () => ({ repos: [], groups: [] }) },
    settings: { setLastRepositoryPath: async () => undefined }
  }
})
vi.stubGlobal('navigator', { languages: ['zh-CN'] })

const { useRepoStore } = await import('../src/renderer/src/store/repoStore')
const { readToolSources } = await import('../src/renderer/src/views/AiChatView')

function repoStatus(branch: string, files: string[] = []): RepoStatus {
  return {
    branch,
    upstream: null,
    ahead: 0,
    behind: 0,
    mergeInProgress: false,
    operation: null,
    entries: files.map((path) => ({ path, index: ' ', worktree: 'M' }))
  }
}

describe('Wave 2 workflow guards', () => {
  beforeEach(() => {
    status.mockReset()
    useRepoStore.setState({
      currentRepoPath: '/repo-a',
      status: null,
      error: null,
      repoViewContext: {}
    })
  })

  it('coalesces concurrent background status polls while letting explicit refreshes supersede', async () => {
    const first = deferred<RepoStatus>()
    status.mockReturnValueOnce(first.promise)

    const p1 = useRepoStore.getState().refreshStatus({ background: true })
    const p2 = useRepoStore.getState().refreshStatus({ background: true })
    const p3 = useRepoStore.getState().refreshStatus({ background: true })
    expect(status).toHaveBeenCalledTimes(1)

    const explicit = deferred<RepoStatus>()
    status.mockReturnValueOnce(explicit.promise)
    const p4 = useRepoStore.getState().refreshStatus()
    expect(status).toHaveBeenCalledTimes(2)

    explicit.resolve(repoStatus('main', ['fresh.ts']))
    await p4
    expect(useRepoStore.getState().status?.entries.map((e) => e.path)).toEqual(['fresh.ts'])

    // Older background poll finishing late must not overwrite newer post-mutation status.
    first.resolve(repoStatus('main', ['stale.ts']))
    await Promise.all([p1, p2, p3])
    expect(useRepoStore.getState().status?.entries.map((e) => e.path)).toEqual(['fresh.ts'])
  })

  it('schedules visible and top repos first and defers fresh offscreen repos', () => {
    const paths = Array.from({ length: 14 }, (_, i) => `/repo-${i}`)
    const now = 100_000
    const visible = new Set(['/repo-11'])
    const checked: Record<string, number> = {
      '/repo-8': now - 5_000,
      '/repo-9': now - OFFSCREEN_RECONCILE_MS - 1,
      '/repo-10': now - 10_000,
      '/repo-11': now - 1_000,
      '/repo-12': now - 2_000
      // /repo-13 never checked
    }

    const queued = localCheckPaths(paths, visible, checked, now)
    // Top 8 + visible /repo-11 come first, followed by overdue /repo-9 and unchecked /repo-13.
    expect(queued.slice(0, 9)).toEqual([...paths.slice(0, 8), '/repo-11'])
    expect(queued.slice(9)).toEqual(['/repo-9', '/repo-13'])
    expect(queued).not.toContain('/repo-8')
    expect(queued).not.toContain('/repo-10')
    expect(queued).not.toContain('/repo-12')
  })

  it('preserves per-repo History and Stashes context and caps stored repos at 16', () => {
    const { saveViewContext } = useRepoStore.getState()
    const historyCtx = {
      query: 'fix',
      useRegex: false,
      matchCase: true,
      authorFilter: 'alice',
      dateFilter: { kind: '7d' as const, cutoffMs: 12345 },
      requestedPage: 2,
      logPath: 'src/a.ts',
      logBranch: 'dev',
      logScope: 'all' as const,
      hash: 'abc123',
      limit: 200
    }
    const stashCtx = { openHashes: ['h1'], selectedHash: 'h1', file: { stashHash: 'h1', path: 'src/a.ts' } }
    saveViewContext('/repo-a', { history: historyCtx })
    saveViewContext('/repo-a', { stashes: stashCtx })
    expect(useRepoStore.getState().repoViewContext['/repo-a']).toEqual({ history: historyCtx, stashes: stashCtx })

    for (let i = 0; i < 16; i++) {
      saveViewContext(`/extra-${i}`, { history: { ...historyCtx, query: `q${i}` } })
    }
    const keys = Object.keys(useRepoStore.getState().repoViewContext)
    expect(keys).toHaveLength(16)
    expect(keys).not.toContain('/repo-a')
  })

  it('extracts deduplicated read-tool sources and skips pending/write calls', () => {
    const mk = (name: string, args: Record<string, string>, statusVal: UiToolCall['status'], severity?: 'read' | 'write' | 'danger'): UiToolCall => ({
      repoPath: '/repo-a',
      call: { id: `${name}-${Math.random()}`, name, arguments: args },
      resolvedArgs: args,
      status: statusVal,
      preview: { headline: name, fields: [], severity }
    })

    const sources = readToolSources([
      mk('read_file', { path: 'src/App.tsx' }, 'completed', 'read'),
      mk('read_file', { path: 'src/App.tsx' }, 'completed', 'read'),
      mk('get_commit_diff', { hash: 'abc1234', path: 'README.md' }, 'completed', 'read'),
      mk('search_history', { terms: 'auth' }, 'completed', 'read'),
      mk('read_file', { path: 'secret.txt' }, 'pending', 'read'),
      mk('commit', { summary: 'x' }, 'completed', 'write')
    ])

    expect(sources).toEqual(['src/App.tsx', 'abc1234:README.md', 'search_history · auth'])
  })
})
