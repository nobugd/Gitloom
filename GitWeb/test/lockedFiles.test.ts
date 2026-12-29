import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RepoStatus } from '../src/shared/git'

const REPO = 'C:/work/demo-repo'

const stage = vi.fn(async () => undefined)
const unstage = vi.fn(async () => undefined)
const commit = vi.fn(async () => undefined)
const statusApi = vi.fn()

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
      log: vi.fn(async () => [])
    }
  }
})

const { useRepoStore } = await import('../src/renderer/src/store/repoStore')
const { loadLockedFiles } = await import('../src/renderer/src/lib/lockedFiles')

function makeStatus(entries: RepoStatus['entries']): RepoStatus {
  return {
    branch: 'dev',
    upstream: 'origin/dev',
    ahead: 0,
    behind: 0,
    mergeInProgress: false,
    operation: null,
    entries,
    caseCollisions: []
  }
}

describe('local file commit locking', () => {
  beforeEach(() => {
    memoryStorage.clear()
    stage.mockClear()
    unstage.mockClear()
    commit.mockClear()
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

  it('persists locked paths per repo and unstages already-staged files when locked', async () => {
    await useRepoStore.getState().lockFiles(['config.local.json'])
    expect(useRepoStore.getState().lockedFiles).toEqual(['config.local.json'])
    expect(loadLockedFiles(REPO)).toEqual(['config.local.json'])
    expect(unstage).toHaveBeenCalledWith(['config.local.json'], REPO)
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

  it('removes paths cleanly on unlock', () => {
    useRepoStore.setState({ lockedFiles: ['config.local.json', 'src/app.ts'] })
    useRepoStore.getState().unlockFiles(['config.local.json'])
    expect(useRepoStore.getState().lockedFiles).toEqual(['src/app.ts'])
    expect(loadLockedFiles(REPO)).toEqual(['src/app.ts'])
  })
})
