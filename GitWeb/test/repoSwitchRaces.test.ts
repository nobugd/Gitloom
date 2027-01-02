import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_APP_SETTINGS } from '../src/shared/settings'
import type { GraphCommit, RepoStatus } from '../src/shared/git'

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (err: Error) => void } {
  let resolve: (value: T) => void = () => undefined
  let reject: (err: Error) => void = () => undefined
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const readRepoFile = vi.fn()
const writeRepoFile = vi.fn()
const status = vi.fn()
const stage = vi.fn()
const unstage = vi.fn()
const graphLog = vi.fn()
const commit = vi.fn()
const push = vi.fn()
const init = vi.fn()
const initialCommit = vi.fn()
const branches = vi.fn()
const stashList = vi.fn()
const commitFiles = vi.fn()
const commitDiff = vi.fn()
const diff = vi.fn()
const applyPatch = vi.fn()
const remoteUrl = vi.fn()
const listPullRequests = vi.fn()
const listPullRequestFiles = vi.fn()
const listPullRequestComments = vi.fn()
const postComment = vi.fn()
const getSession = vi.fn()
const deviceFlowStart = vi.fn()
const deviceFlowPoll = vi.fn()
vi.stubGlobal('window', {
  api: {
    fs: { readRepoFile, writeRepoFile },
    git: {
      repositoryRoot: async (path: string) => path,
      status,
      stage,
      unstage,
      branches,
      remoteBranches: async () => [],
      graphLog,
      commit,
      push,
      init,
      initialCommit,
      stashList,
      commitFiles,
      commitDiff,
      diff,
      workingDiff: async () => ({ diffText: '', contents: null, version: null }),
      applyPatch,
      remoteUrl
    },
    github: {
      listPullRequests,
      listPullRequestFiles,
      listPullRequestComments,
      addPullRequestComment: postComment,
      addPullRequestReviewComment: postComment,
      getPullRequest: async () => ({}),
      getSession,
      deviceFlowStart,
      deviceFlowPoll
    },
    recentRepos: { add: async () => ({ repos: [], groups: [] }) },
    settings: { setLastRepositoryPath: async () => undefined }
  }
})
vi.stubGlobal('navigator', { languages: ['pt-BR'] })
vi.mock('../src/renderer/src/lib/branchProtection', () => ({ directPushBlock: async () => null }))

const { useRepoStore } = await import('../src/renderer/src/store/repoStore')
const { useAppSettingsStore } = await import('../src/renderer/src/store/appSettingsStore')
const { usePullRequestStore } = await import('../src/renderer/src/store/pullRequestStore')
const { useGithubAuthStore } = await import('../src/renderer/src/store/githubAuthStore')

function repoStatus(branch: string, upstream: string | null, paths: string[] = []): RepoStatus {
  return { branch, upstream, ahead: 0, behind: 0, mergeInProgress: false, operation: null, entries: paths.map((path) => ({ path, index: '?', worktree: '?' })) }
}

beforeEach(() => {
  for (const fn of [readRepoFile, writeRepoFile, status, stage, unstage, graphLog, commit, push, init, initialCommit, branches, stashList, commitFiles, commitDiff, diff, applyPatch, remoteUrl]) fn.mockReset()
  for (const fn of [listPullRequests, listPullRequestFiles, listPullRequestComments, getSession, deviceFlowStart, deviceFlowPoll]) fn.mockReset()
  status.mockResolvedValue(repoStatus('main', 'origin/main'))
  graphLog.mockResolvedValue([])
  branches.mockResolvedValue([])
  commitDiff.mockResolvedValue('')
  diff.mockResolvedValue('')
  useRepoStore.setState({
    currentRepoPath: null,
    status: null,
    isBusy: false,
    error: null,
    log: [],
    logScope: 'branch',
    logPath: null,
    selectedCommit: null,
    selectedFile: null
  })
})

it('启动语言包加载失败时保留其他设置并回退英语', async () => {
  const catalog = await import('../src/renderer/src/lib/catalog')
  const load = vi.spyOn(catalog, 'loadLocale').mockRejectedValueOnce(new Error('语言包不可用'))
  const original = useAppSettingsStore.getState()
  const settings = window.api.settings
  window.api.settings = {
    ...settings,
    get: async () => ({ ...DEFAULT_APP_SETTINGS, language: 'es', commitAndPush: true }),
    getSystemLocale: async () => 'pt-BR'
  }
  try {
    useAppSettingsStore.setState({ settings: null })
    await original.loadSettings()
    expect(load.mock.calls).toEqual([['es'], ['en']])
    expect(useAppSettingsStore.getState().settings).toMatchObject({ language: 'en', commitAndPush: true })
  } finally {
    load.mockRestore()
    useAppSettingsStore.setState(original)
    window.api.settings = settings
  }
})

describe('openRepository', () => {
  it('leaves the start screen usable when closed while still loading', async () => {
    const slow = deferred<RepoStatus>()
    status.mockReturnValueOnce(slow.promise)
    const opening = useRepoStore.getState().openRepository('/big')
    await vi.waitFor(() => expect(useRepoStore.getState().currentRepoPath).toBe('/big'))
    useRepoStore.getState().closeRepository()
    slow.resolve(repoStatus('main', null))
    await opening
    expect(useRepoStore.getState().isBusy).toBe(false)
  })

  it('drops the previous repo status as soon as another repo opens', async () => {
    useRepoStore.setState({ currentRepoPath: '/A', status: repoStatus('main', null, ['only-in-a.txt']) })
    const slow = deferred<RepoStatus>()
    status.mockReturnValueOnce(slow.promise)
    const opening = useRepoStore.getState().openRepository('/B')
    await vi.waitFor(() => expect(useRepoStore.getState().currentRepoPath).toBe('/B'))
    expect(useRepoStore.getState().status).toBeNull()
    slow.resolve(repoStatus('main', null))
    await opening
  })
})

describe('createRepository', () => {
  it('keeps the reason the first commit failed after opening the repo', async () => {
    init.mockResolvedValue(undefined)
    initialCommit.mockRejectedValue(new Error('sensitive file blocked'))
    await useRepoStore.getState().createRepository('/new', { initialCommit: true })
    expect(useRepoStore.getState().currentRepoPath).toBe('/new')
    expect(useRepoStore.getState().error).toContain('sensitive file blocked')
  })
})

describe('commitChanges with commit-and-push', () => {
  it.each([false, true])('honors explicit push=%s without changing the saved preference', async (requested) => {
    useAppSettingsStore.setState({ settings: { commitAndPush: !requested } as never })
    status.mockResolvedValue(repoStatus('main', 'origin/main'))
    useRepoStore.setState({ currentRepoPath: '/A', status: repoStatus('main', 'origin/main', ['x']) })
    commit.mockResolvedValue(undefined)
    push.mockResolvedValue(undefined)
    await useRepoStore.getState().commitChanges('msg', '', undefined, undefined, requested)
    expect(commit).toHaveBeenCalledTimes(1)
    expect(push).toHaveBeenCalledTimes(requested ? 1 : 0)
    expect(useAppSettingsStore.getState().settings?.commitAndPush).toBe(!requested)
  })

  it('pushes the branch of the repo committed to, even after switching repos', async () => {
    useAppSettingsStore.setState({ settings: { commitAndPush: true } as never })
    status.mockImplementation(async (path: string) => (path === '/A' ? repoStatus('main', 'origin/main') : repoStatus('experiment', null)))
    useRepoStore.setState({ currentRepoPath: '/A', status: repoStatus('main', 'origin/main', ['x']) })
    const committing = deferred<void>()
    commit.mockReturnValue(committing.promise)
    push.mockResolvedValue(undefined)

    const done = useRepoStore.getState().commitChanges('msg', '')
    await vi.waitFor(() => expect(commit).toHaveBeenCalled())
    await useRepoStore.getState().openRepository('/B')
    committing.resolve()
    await done

    expect(push).toHaveBeenCalledWith('/A', 'main', false)
  })
})

describe('refreshLog', () => {
  it('keeps the newest request when an older one answers last', async () => {
    useRepoStore.setState({ currentRepoPath: '/repo' })
    const older = deferred<GraphCommit[]>()
    const newer = deferred<GraphCommit[]>()
    graphLog.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise)

    const first = useRepoStore.getState().refreshLog()
    const second = useRepoStore.getState().refreshLog()
    newer.resolve([{ hash: 'new' } as GraphCommit])
    await second
    older.resolve([{ hash: 'old' } as GraphCommit])
    await first

    expect(useRepoStore.getState().log.map((c) => c.hash)).toEqual(['new'])
  })
})

describe('refreshBranches and refreshStashes', () => {
  it('keep the newest branch list when an older one answers last', async () => {
    useRepoStore.setState({ currentRepoPath: '/repo' })
    const older = deferred<unknown[]>()
    const newer = deferred<unknown[]>()
    branches.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise)

    const first = useRepoStore.getState().refreshBranches()
    const second = useRepoStore.getState().refreshBranches()
    newer.resolve([{ name: 'new', isCurrent: true }])
    await second
    older.resolve([{ name: 'old', isCurrent: true }])
    await first

    expect(useRepoStore.getState().branches.map((b) => b.name)).toEqual(['new'])
  })

  it('keep the newest stash list when an older one answers last', async () => {
    useRepoStore.setState({ currentRepoPath: '/repo', stashes: [] })
    const older = deferred<unknown[]>()
    const newer = deferred<unknown[]>()
    stashList.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise)

    const first = useRepoStore.getState().refreshStashes()
    const second = useRepoStore.getState().refreshStashes()
    newer.resolve([])
    await second
    older.resolve([{ index: 0, message: 'old' }])
    await first

    expect(useRepoStore.getState().stashes).toEqual([])
  })
})

describe('focusCommitInHistory', () => {
  it('does not overwrite the log of a scope chosen while it was loading', async () => {
    useRepoStore.setState({ currentRepoPath: '/repo' })
    const focusing = deferred<GraphCommit[]>()
    graphLog.mockReturnValueOnce(focusing.promise).mockResolvedValueOnce([{ hash: 'every-branch' } as GraphCommit])

    const shown = useRepoStore.getState().focusCommitInHistory('target')
    await vi.waitFor(() => expect(graphLog).toHaveBeenCalledTimes(1))
    await useRepoStore.getState().setLogScope('all')
    focusing.resolve([{ hash: 'target' } as GraphCommit])

    expect(await shown).toBe(false)
    expect(useRepoStore.getState().log.map((c) => c.hash)).toEqual(['every-branch'])
  })
})

describe('selectCommit', () => {
  it('does not bring back a commit cleared while its files were loading', async () => {
    useRepoStore.setState({ currentRepoPath: '/repo' })
    const files = deferred<unknown[]>()
    commitFiles.mockReturnValueOnce(files.promise)

    const selecting = useRepoStore.getState().selectCommit('abc')
    useRepoStore.getState().clearSelectedCommit()
    files.resolve([{ path: 'a.txt' }])
    await selecting

    expect(useRepoStore.getState().selectedCommit).toBeNull()
    expect(commitDiff).not.toHaveBeenCalled()
  })
})

it('较早的状态轮询失败不能覆盖最新成功结果', async () => {
  useRepoStore.setState({ currentRepoPath: '/repo' })
  const pending = deferred<RepoStatus>()
  status.mockReturnValueOnce(pending.promise)
  const first = useRepoStore.getState().refreshStatus()
  await useRepoStore.getState().refreshStatus()
  pending.reject(new Error('旧请求失败'))
  await first
  expect(useRepoStore.getState().error).toBeNull()
})

describe('refreshStatus default staging', () => {
  it('stages tracked edits but leaves untracked files unstaged', async () => {
    const before: RepoStatus = {
      ...repoStatus('main', null),
      entries: [
        { path: 'edit.ts', index: ' ', worktree: 'M' },
        { path: 'new.ts', index: '?', worktree: '?' }
      ]
    }
    const after: RepoStatus = {
      ...repoStatus('main', null),
      entries: [
        { path: 'edit.ts', index: 'M', worktree: ' ' },
        { path: 'new.ts', index: '?', worktree: '?' }
      ]
    }
    status.mockResolvedValueOnce(before).mockResolvedValueOnce(after)
    useRepoStore.setState({ currentRepoPath: '/repo-auto-stage', status: null, error: null })

    await useRepoStore.getState().refreshStatus()

    expect(stage).toHaveBeenCalledWith(['edit.ts'], '/repo-auto-stage')
    expect(useRepoStore.getState().status?.entries).toEqual(after.entries)
    expect(useRepoStore.getState().error).toBeNull()
  })

  it('stages a second edit after the file was already auto-staged (MM -> M )', async () => {
    const reedited: RepoStatus = {
      ...repoStatus('main', null),
      entries: [{ path: 'edit.ts', index: 'M', worktree: 'M' }]
    }
    const restaged: RepoStatus = {
      ...repoStatus('main', null),
      entries: [{ path: 'edit.ts', index: 'M', worktree: ' ' }]
    }
    status.mockResolvedValueOnce(reedited).mockResolvedValueOnce(restaged)
    useRepoStore.setState({ currentRepoPath: '/repo-auto-reedit', status: null, error: null })

    await useRepoStore.getState().refreshStatus()

    expect(stage).toHaveBeenCalledWith(['edit.ts'], '/repo-auto-reedit')
    expect(status).toHaveBeenCalledTimes(2)
    expect(useRepoStore.getState().status?.entries).toEqual(restaged.entries)
    expect(useRepoStore.getState().error).toBeNull()
  })

  it('does not restage a file the user unstaged by hand', async () => {
    const unstaged: RepoStatus = {
      ...repoStatus('main', null),
      entries: [{ path: 'manual.ts', index: ' ', worktree: 'M' }]
    }
    status.mockResolvedValue(unstaged)
    useRepoStore.setState({
      currentRepoPath: '/repo-auto-skip',
      status: { ...repoStatus('main', null), entries: [{ path: 'manual.ts', index: 'M', worktree: ' ' }] },
      error: null
    })

    await useRepoStore.getState().unstagePaths(['manual.ts'])
    await useRepoStore.getState().refreshStatus()

    expect(unstage).toHaveBeenCalledWith(['manual.ts'], '/repo-auto-skip')
    expect(stage).not.toHaveBeenCalled()
    expect(useRepoStore.getState().status?.entries).toEqual(unstaged.entries)
  })
})

describe('工作区文本保存', () => {
  it('切换仓库时同名文件的草稿互不覆盖，清除一份不影响另一份', async () => {
    const { setFileDraft, useFileDrafts } = await import('../src/renderer/src/components/preview/FileDraftGuard')
    const a = '/first\0README.md'
    const b = '/second\0README.md'
    setFileDraft(a, { original: 'one', value: 'first draft' })
    setFileDraft(b, { original: 'two', value: 'second draft' })
    setFileDraft(a)
    expect(useFileDrafts.getState().has(a)).toBe(false)
    expect(useFileDrafts.getState().get(b)?.value).toBe('second draft')
    setFileDraft(b)
  })

  it('外部已修改时拒绝写入，成功保存时不自动暂存整份文件', async () => {
    useRepoStore.setState({ currentRepoPath: '/edit' })
    const save = useRepoStore.getState().saveWorkingFile
    readRepoFile.mockResolvedValueOnce('changed').mockResolvedValueOnce('old')
    await expect(save('/edit', 'a.txt', 'old', 'new')).rejects.toThrow()
    expect(writeRepoFile).not.toHaveBeenCalled()
    status.mockResolvedValue({ ...repoStatus('main', null), entries: [{ path: 'a.txt', index: 'M', worktree: 'M' }] })
    await save('/edit', 'a.txt', 'old', 'new')
    expect(writeRepoFile).toHaveBeenCalledWith('/edit', 'a.txt', 'new')
    expect(stage).not.toHaveBeenCalled()
  })
})

describe('applyHunk', () => {
  const shownDiff = ['diff --git a/a.txt b/a.txt', 'index 1111111..2222222 100644', '--- a/a.txt', '+++ b/a.txt', '@@ -1 +1 @@', '-old', '+new', ''].join('\n')

  it('切换选择后仍拒绝磁盘上已经变化的差异块', async () => {
    const reading = deferred<string>()
    diff.mockReturnValueOnce(reading.promise)
    useRepoStore.setState({
      currentRepoPath: '/repo', selectedFile: { path: 'a.txt', staged: false, conflicted: false }, diffText: shownDiff
    })
    const staging = useRepoStore.getState().applyHunk('a.txt', 0, 'stage')
    await useRepoStore.getState().selectFile('b.txt', false)
    const { getT } = await import('../src/renderer/src/lib/i18n')
    reading.resolve(shownDiff.replace('+new', '+changed'))
    await expect(staging).rejects.toThrow(getT().stores.fileChangedSinceDiff)
    expect(applyPatch).not.toHaveBeenCalled()
    expect(useRepoStore.getState().selectedFile?.path).toBe('b.txt')
  })

  it('leaves alone a file clicked while the hunk was being applied', async () => {
    const modified = (path: string) => ({ path, index: ' ', worktree: 'M' })
    status.mockResolvedValue({ ...repoStatus('main', null), entries: [modified('a.txt'), modified('b.txt')] })
    useRepoStore.setState({
      currentRepoPath: '/repo',
      status: { ...repoStatus('main', null), entries: [modified('a.txt'), modified('b.txt')] },
      selectedFile: { path: 'a.txt', staged: false, conflicted: false },
      diffText: shownDiff,
      isHunkBusy: false
    })
    diff.mockResolvedValueOnce(shownDiff)
    const applying = deferred<void>()
    applyPatch.mockReturnValueOnce(applying.promise)

    const staging = useRepoStore.getState().applyHunk('a.txt', 0, 'stage')
    await vi.waitFor(() => expect(applyPatch).toHaveBeenCalled())
    await useRepoStore.getState().selectFile('b.txt', false)
    applying.resolve()
    await staging

    expect(useRepoStore.getState().error).toBeNull()
    expect(useRepoStore.getState().selectedFile?.path).toBe('b.txt')
  })
})

describe('pull request store', () => {
  const remote = { host: 'github.com', owner: 'acme', repo: 'site' }

  it.each([false, true])('仓库 A 的迟到评论不能写入仓库 B 的同号 PR，行评论 %s', async (line) => {
    const detail = { pr: { number: 1, headSha: 'abc' }, comments: [] }
    usePullRequestStore.setState({ remote, user: { login: 'me' }, detail } as never)
    const pending = deferred<unknown>()
    postComment.mockReturnValueOnce(pending.promise)
    const store = usePullRequestStore.getState()
    const sending = line ? store.addLineComment('a', 1, 'A') : store.addComment('A')
    useRepoStore.setState({ currentRepoPath: '/B' })
    remoteUrl.mockResolvedValueOnce(null)
    await store.detectRemote()
    usePullRequestStore.setState({ remote: { ...remote, repo: 'B' }, detail: { ...detail }, isBusy: true, error: 'B' } as never)
    pending.resolve({ id: 1, body: 'A' })
    await sending
    expect(listPullRequestComments).not.toHaveBeenCalled()
    expect(usePullRequestStore.getState()).toMatchObject({ detail: { comments: [] }, isBusy: true, error: 'B' })
  })

  it('keeps the newest list, and no stale error, when an older load answers last', async () => {
    usePullRequestStore.setState({ remote, user: { login: 'me' }, pullRequests: [], error: null, isBusy: false } as never)
    const older = deferred<unknown[]>()
    const newer = deferred<unknown[]>()
    listPullRequests.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise)

    const first = usePullRequestStore.getState().refreshPullRequests()
    const second = usePullRequestStore.getState().refreshPullRequests()
    newer.resolve([{ number: 2 }])
    await second
    expect(usePullRequestStore.getState().isBusy).toBe(false)
    older.reject(new Error('old failure'))
    await first

    expect(usePullRequestStore.getState().pullRequests.map((p) => p.number)).toEqual([2])
    expect(usePullRequestStore.getState().error).toBeNull()
  })

  it('does not show the previous repository PR once another repository is detected', async () => {
    const pr = { number: 1, state: 'closed', merged: true }
    usePullRequestStore.setState({ remote, user: { login: 'me' }, pullRequests: [pr], detail: null, isBusy: false } as never)
    const files = deferred<unknown[]>()
    listPullRequestFiles.mockReturnValueOnce(files.promise)
    listPullRequestComments.mockResolvedValueOnce([])

    const selecting = usePullRequestStore.getState().selectPullRequest(1)
    await vi.waitFor(() => expect(listPullRequestFiles).toHaveBeenCalled())
    useRepoStore.setState({ currentRepoPath: '/B' })
    remoteUrl.mockResolvedValueOnce(null)
    await usePullRequestStore.getState().detectRemote()
    files.resolve([{ filename: 'a.txt' }])
    await selecting

    expect(usePullRequestStore.getState().detail).toBeNull()
    expect(usePullRequestStore.getState().isBusy).toBe(false)
  })
})

describe('github sign-in', () => {
  it('does not let a closed device flow settle onto the one opened after it', async () => {
    useGithubAuthStore.setState({ deviceFlow: null })
    const first = deferred<unknown>()
    deviceFlowStart
      .mockResolvedValueOnce({ flowId: 'A', userCode: 'AAAA', verificationUri: 'u' })
      .mockResolvedValueOnce({ flowId: 'B', userCode: 'BBBB', verificationUri: 'u' })
    deviceFlowPoll.mockReturnValueOnce(first.promise).mockReturnValueOnce(new Promise(() => undefined))

    const closed = useGithubAuthStore.getState().startDeviceFlowLogin('github.com')
    await vi.waitFor(() => expect(deviceFlowPoll).toHaveBeenCalledTimes(1))
    useGithubAuthStore.getState().clearDeviceFlow()
    void useGithubAuthStore.getState().startDeviceFlowLogin('github.com')
    await vi.waitFor(() => expect(deviceFlowPoll).toHaveBeenCalledTimes(2))
    first.resolve({ status: 'cancelled' })

    expect(await closed).toBeNull()
    expect(useGithubAuthStore.getState().deviceFlow).toMatchObject({ flowId: 'B', status: 'polling' })
  })

  it('does not let a session read started before a sign-in undo it', async () => {
    useGithubAuthStore.setState({ user: null, userHost: null, userLoading: false })
    const session = deferred<unknown>()
    getSession.mockReturnValueOnce(session.promise)

    const loading = useGithubAuthStore.getState().loadCurrentUser('github.com')
    useGithubAuthStore.getState().setCurrentUser({ login: 'me' } as never, 'github.com')
    session.resolve(null)
    await loading

    expect(useGithubAuthStore.getState().user?.login).toBe('me')
    expect(useGithubAuthStore.getState().userLoading).toBe(false)
  })
})
