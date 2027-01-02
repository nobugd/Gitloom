import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RepoStatus } from '../src/shared/git'
import { invalidateWorkingDiff, readWorkingDiff } from '../src/renderer/src/lib/workingDiff'

const diff = vi.fn()
const commitDiff = vi.fn()
const readRepoFile = vi.fn()
const workingDiff = vi.fn()
vi.stubGlobal('window', { api: { git: { diff, workingDiff, commitDiff }, fs: { readRepoFile } } })
vi.stubGlobal('navigator', { languages: ['pt-BR'] })

const { useRepoStore } = await import('../src/renderer/src/store/repoStore')

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

const status: RepoStatus = {
  entries: [
    { path: 'a.ts', index: ' ', worktree: 'M' },
    { path: 'b.ts', index: ' ', worktree: 'M' }
  ],
  branch: 'main',
  ahead: 0,
  behind: 0,
  upstream: 'origin/main',
  mergeInProgress: false,
  operation: null
}

beforeEach(() => {
  diff.mockReset()
  invalidateWorkingDiff()
  workingDiff.mockReset().mockImplementation(async (_repo: string, path: string) => ({ diffText: await diff(path), contents: null, version: null }))
  commitDiff.mockReset()
  useRepoStore.setState({
    currentRepoPath: '/repo',
    status,
    selectedFile: null,
    diffText: '',
    conflictContent: null,
    error: null,
    selectedCommit: { hash: 'abc', files: [{ path: 'a.ts', status: 'M' }, { path: 'b.ts', status: 'M' }], selectedPath: null },
    commitDiffText: ''
  })
})

describe('selection races', () => {
  it('keeps the diff of the file clicked last', async () => {
    const first = deferred<string>()
    const second = deferred<string>()
    diff.mockImplementation((path: string) => (path === 'a.ts' ? first.promise : second.promise))

    const selectA = useRepoStore.getState().selectFile('a.ts', false)
    const selectB = useRepoStore.getState().selectFile('b.ts', false)
    second.resolve('diff-b')
    await selectB
    first.resolve('diff-a')
    await selectA

    expect(useRepoStore.getState().selectedFile).toMatchObject({ path: 'b.ts', staged: false })
    expect(useRepoStore.getState().diffText).toBe('diff-b')
  })

  it('revalidates warm selections, separates the index and refreshes unchanged patches with new context', async () => {
    const first = { diffText: 'patch', contents: { newContent: 'before' }, version: 'one' }
    const updated = { ...first, contents: { newContent: 'after' }, version: 'two' }
    workingDiff.mockResolvedValueOnce(first).mockResolvedValueOnce(null).mockResolvedValueOnce(updated)
    const store = useRepoStore.getState()
    await readWorkingDiff('/repo', 'a.ts', false, true)
    await store.selectFile('a.ts', false)
    expect(workingDiff).toHaveBeenLastCalledWith('/repo', 'a.ts', false, 'one')
    expect(useRepoStore.getState().workingDiff).toBe(first)
    await store.refreshSelectedFile()
    expect(useRepoStore.getState().workingDiff?.contents?.newContent).toBe('after')
    await store.selectFile('a.ts', true)
    expect(workingDiff).toHaveBeenLastCalledWith('/repo', 'a.ts', true, null)
  })

  it('shares preloads, starts clicks ahead of preloads and keeps only the latest queued click', async () => {
    const pending = new Map<string, ReturnType<typeof deferred<{ diffText: string; contents: null; version: string }>>>()
    workingDiff.mockImplementation((_repo: string, path: string) => {
      const next = deferred<{ diffText: string; contents: null; version: string }>()
      pending.set(path, next)
      return next.promise
    })
    const preloadP = readWorkingDiff('/repo', 'p.ts', false, true)
    const select = useRepoStore.getState().selectFile
    const clickB = select('b.ts', false)
    const clickC = select('c.ts', false)
    const clickD = select('d.ts', false)
    const clickE = select('e.ts', false)
    await Promise.resolve()
    expect([...pending.keys()].sort()).toEqual(['b.ts', 'c.ts', 'p.ts'])
    pending.get('p.ts')!.resolve({ diffText: 'p', contents: null, version: 'p' })
    await preloadP
    expect(pending.has('d.ts')).toBe(false)
    pending.get('b.ts')!.resolve({ diffText: 'b', contents: null, version: 'b' })
    await clickB
    for (let i = 0; i < 4; i++) await Promise.resolve()
    expect(pending.has('d.ts')).toBe(false)
    expect(pending.has('e.ts')).toBe(true)
    pending.get('c.ts')!.resolve({ diffText: 'c', contents: null, version: 'c' })
    pending.get('e.ts')!.resolve({ diffText: 'e', contents: null, version: 'e' })
    await Promise.all([clickC, clickD, clickE])
    expect(useRepoStore.getState().diffText).toBe('e')
  })

  it('does not let an invalidated request refill the cache after a write', async () => {
    const old = deferred<{ diffText: string; contents: null; version: string }>()
    workingDiff.mockReturnValueOnce(old.promise)
    const preload = readWorkingDiff('/repo', 'a.ts', false, true)
    invalidateWorkingDiff('/repo', 'a.ts')
    workingDiff.mockResolvedValueOnce({ diffText: 'new', contents: null, version: 'new' })
    const selected = useRepoStore.getState().selectFile('a.ts', false)
    expect(workingDiff).toHaveBeenLastCalledWith('/repo', 'a.ts', false, null)
    old.resolve({ diffText: 'old', contents: null, version: 'stale' })
    await Promise.all([preload, selected])
    expect(useRepoStore.getState().diffText).toBe('new')
    workingDiff.mockResolvedValueOnce({ diffText: 'fresh', contents: null, version: 'fresh' })
    await useRepoStore.getState().refreshSelectedFile()
    expect(workingDiff).toHaveBeenLastCalledWith('/repo', 'a.ts', false, 'new')
    expect(useRepoStore.getState().diffText).toBe('fresh')
  })

  it('keeps the commit diff of the file clicked last', async () => {
    const first = deferred<string>()
    const second = deferred<string>()
    commitDiff.mockImplementation((_hash: string, path: string) => (path === 'a.ts' ? first.promise : second.promise))

    const selectA = useRepoStore.getState().selectCommitFile('a.ts')
    const selectB = useRepoStore.getState().selectCommitFile('b.ts')
    second.resolve('diff-b')
    await selectB
    first.resolve('diff-a')
    await selectA

    expect(useRepoStore.getState().selectedCommit?.selectedPath).toBe('b.ts')
    expect(useRepoStore.getState().commitDiffText).toBe('diff-b')
  })
})
