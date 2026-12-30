import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RepoStatus } from '../src/shared/git'

const REPO = 'C:/work/demo-repo'

const stage = vi.fn(async () => undefined)
const unstage = vi.fn(async () => undefined)
const commit = vi.fn(async () => undefined)
const statusApi = vi.fn()
const lockedFilesApi = vi.fn(async () => [] as string[])
const setLockedFilesApi = vi.fn(async (paths: string[]) => paths)
const addToGitIgnore = vi.fn(async () => ({ success: true, message: '' }))
const stopTracking = vi.fn(async () => ({ success: true, message: '' }))
const resolveCaseCollisionApi = vi.fn(async () => undefined)

const memoryStorage = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (key: string) => memoryStorage.get(key) ?? null,
  setItem: (key: string, value: string) => {
    memoryStorage.set(key, value)
  },
  removeItem: (key: string) => {
    memoryStorage.delete(key)
  },
  clear: () => {
    memoryStorage.clear()
  }
})
vi.stubGlobal('window', {
  api: {
    git: {
      stage,
      unstage,
      commit,
      status: statusApi,
      branches: vi.fn(async () => []),
      log: vi.fn(async () => []),
      lockedFiles: lockedFilesApi,
      setLockedFiles: setLockedFilesApi,
      addToGitIgnore,
      stopTracking,
      resolveCaseCollision: resolveCaseCollisionApi
    }
  }
})

const { useRepoStore } = await import('../src/renderer/src/store/repoStore')
const { loadLockedFiles, clearLockedFiles } = await import('../src/renderer/src/lib/lockedFiles')

function makeStatus(entries: RepoStatus['entries'], caseCollisions?: RepoStatus['caseCollisions']): RepoStatus {
  return {
    branch: 'dev',
    upstream: 'origin/dev',
    ahead: 0,
    behind: 0,
    mergeInProgress: false,
    operation: null,
    entries,
    caseCollisions
  }
}

describe('local file commit locking', () => {
  beforeEach(() => {
    memoryStorage.clear()
    stage.mockClear()
    unstage.mockClear()
    commit.mockClear()
    addToGitIgnore.mockClear()
    stopTracking.mockClear()
    resolveCaseCollisionApi.mockClear()
    lockedFilesApi.mockReset().mockResolvedValue([])
    setLockedFilesApi.mockReset().mockImplementation(async (paths: string[]) => paths)
    statusApi.mockReset().mockResolvedValue(makeStatus([]))
    useRepoStore.setState({
      currentRepoPath: REPO,
      lockedFiles: [],
      status: makeStatus([
        { path: 'config.local.json', index: 'M', worktree: ' ' },
        { path: 'src/app.ts', index: ' ', worktree: 'M' }
      ]),
      error: null,
      isBusy: false
    })
  })

  it('persists locked paths through the main process and unstages already-staged files when locked', async () => {
    await useRepoStore.getState().lockFiles(['config.local.json'])
    expect(setLockedFilesApi).toHaveBeenCalledWith(['config.local.json'], REPO)
    expect(useRepoStore.getState().lockedFiles).toEqual(['config.local.json'])
    expect(unstage).toHaveBeenCalledWith(['config.local.json'], REPO)
  })

  it('reads and clears the legacy localStorage list for migration', () => {
    memoryStorage.set('gitloom.lockedFiles.v1', JSON.stringify({ 'c:/work/demo-repo': ['legacy.txt'] }))
    expect(loadLockedFiles(REPO)).toEqual(['legacy.txt'])
    clearLockedFiles(REPO)
    expect(loadLockedFiles(REPO)).toEqual([])
  })

  it('skips locked paths when staging', async () => {
    useRepoStore.setState({ lockedFiles: ['config.local.json'] })
    await useRepoStore.getState().stagePaths(['config.local.json', 'src/app.ts'])
    expect(stage).toHaveBeenCalledWith(['src/app.ts'], REPO)

    stage.mockClear()
    await useRepoStore.getState().stagePaths(['config.local.json'])
    expect(stage).not.toHaveBeenCalled()
  })

  it('blocks committing if a locked file is present in the staged set', async () => {
    useRepoStore.setState({ lockedFiles: ['config.local.json'] })
    await useRepoStore.getState().commitChanges('feat: test', '')
    expect(commit).not.toHaveBeenCalled()
    expect(useRepoStore.getState().error).toContain('config.local.json')
  })

  it('blocks an approved commit whose expected paths are empty while a locked file is staged', async () => {
    const status = makeStatus([{ path: 'config.local.json', index: 'M', worktree: ' ' }])
    useRepoStore.setState({ lockedFiles: ['config.local.json'], status })
    statusApi.mockResolvedValue(status)
    await useRepoStore
      .getState()
      .commitChanges('feat: test', '', { branch: 'dev', head: 'abc', tree: 'tree', paths: [] })
    expect(commit).not.toHaveBeenCalled()
    expect(useRepoStore.getState().error).toContain('config.local.json')
  })

  it('blocks an approved commit whose auto-stage paths include a locked file', async () => {
    const status = makeStatus([{ path: 'src/app.ts', index: ' ', worktree: 'M' }])
    useRepoStore.setState({ lockedFiles: ['src/app.ts'], status })
    statusApi.mockResolvedValue(status)
    await useRepoStore
      .getState()
      .commitChanges('feat: test', '', { branch: 'dev', head: 'abc', tree: 'tree', paths: ['src/app.ts'] })
    expect(commit).not.toHaveBeenCalled()
    expect(useRepoStore.getState().error).toContain('src/app.ts')
  })

  it('blocks ignoring, resolving or re-casing a locked path before touching the repository', async () => {
    const status = makeStatus(
      [{ path: 'config.local.json', index: 'M', worktree: ' ' }],
      [{ versions: [{ path: 'config.local.json', blob: 'a', mode: '100644', lines: 1, onDisk: true }], diskPath: 'config.local.json', diskEdited: false, diskLines: 1 }]
    )
    useRepoStore.setState({ lockedFiles: ['config.local.json'], status })

    await useRepoStore.getState().ignorePatterns(['*.json'], ['config.local.json'], true)
    expect(addToGitIgnore).not.toHaveBeenCalled()
    expect(stopTracking).not.toHaveBeenCalled()
    expect(useRepoStore.getState().error).toContain('config.local.json')

    useRepoStore.setState({ error: null })
    expect(await useRepoStore.getState().resolveCaseCollision('config.local.json', 'config.local.json')).toBe(false)
    expect(resolveCaseCollisionApi).not.toHaveBeenCalled()
    expect(useRepoStore.getState().error).toContain('config.local.json')

    useRepoStore.setState({ error: null })
    await useRepoStore.getState().resolveConflict('config.local.json', 'resolved', 'original')
    expect(useRepoStore.getState().error).toContain('config.local.json')
  })

  it('stages app-edited tracked files by default and leaves new files unstaged', async () => {
    statusApi.mockResolvedValue(
      makeStatus([
        { path: 'src/app.ts', index: ' ', worktree: 'M' },
        { path: 'new.ts', index: '?', worktree: '?' }
      ])
    )
    expect(await useRepoStore.getState().stageEditedFile(REPO, 'src/app.ts')).toBe(true)
    expect(stage).toHaveBeenCalledWith(['src/app.ts'], REPO)
    stage.mockClear()
    expect(await useRepoStore.getState().stageEditedFile(REPO, 'new.ts')).toBe(false)
    expect(stage).not.toHaveBeenCalled()
    useRepoStore.setState({ lockedFiles: ['src/app.ts'] })
    expect(await useRepoStore.getState().stageEditedFile(REPO, 'src/app.ts')).toBe(false)
    expect(stage).not.toHaveBeenCalled()
  })

  it('removes paths cleanly on unlock', async () => {
    useRepoStore.setState({ lockedFiles: ['config.local.json', 'src/app.ts'] })
    await useRepoStore.getState().unlockFiles(['config.local.json'])
    expect(setLockedFilesApi).toHaveBeenCalledWith(['src/app.ts'], REPO)
    expect(useRepoStore.getState().lockedFiles).toEqual(['src/app.ts'])
  })
})
