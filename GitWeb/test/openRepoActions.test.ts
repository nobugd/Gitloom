import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { allTranslations } from '../src/shared/i18n'

type Mocks = Record<string, ReturnType<typeof vi.fn>>
const git: Mocks = {}
const github: Mocks = {}
const fs: Mocks = {}
/** Every method answers with an empty list unless a test says otherwise. */
const auto = (mocks: Mocks): Mocks => new Proxy(mocks, { get: (target, key: string) => (target[key] ??= vi.fn(async () => [])) })
vi.stubGlobal('window', {
  api: {
    git: auto(git),
    github: auto(github),
    fs: auto(fs),
    recentRepos: { add: async () => ({ repos: [], groups: [] }) },
    settings: { setLastRepositoryPath: async () => undefined }
  }
})
vi.stubGlobal('navigator', { languages: ['pt-BR'] })
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined })
vi.mock('../src/renderer/src/lib/branchProtection', () => ({ directPushBlock: async () => null }))

const { useRepoStore } = await import('../src/renderer/src/store/repoStore')
const { usePullRequestStore } = await import('../src/renderer/src/store/pullRequestStore')
const { default: Markdown } = await import('../src/renderer/src/components/Markdown')
const repo = useRepoStore.getState
const prs = usePullRequestStore.getState

const status = (branch: string, extra: object = {}): never =>
  ({ branch, upstream: `origin/${branch}`, ahead: 0, behind: 0, operation: null, entries: [], ...extra }) as never
const pr = (extra: object = {}): object => ({
  number: 1, title: 't', state: 'open', merged: false, headRef: 'develop', headSha: 'sha1', headOwner: 'forker', baseRef: 'main', ...extra
})
const show = (shown: object): void => usePullRequestStore.setState({ detail: { pr: shown, files: [], comments: [], selectedFile: null } } as never)

/** Runs `action` in /A and opens /B before the call it waits on settles. */
async function openAnotherDuring(mocks: Mocks, name: string, settle: (done: { resolve: (v: unknown) => void; reject: (e: Error) => void }) => void, action: () => Promise<unknown>): Promise<void> {
  let done!: { resolve: (v: unknown) => void; reject: (e: Error) => void }
  mocks[name] = vi.fn(() => new Promise((resolve, reject) => (done = { resolve, reject })))
  const running = action()
  await vi.waitFor(() => expect(mocks[name]).toHaveBeenCalled())
  await repo().openRepository('/B')
  settle(done)
  await running
}

beforeEach(() => {
  for (const mocks of [git, github, fs]) for (const key of Object.keys(mocks)) delete mocks[key]
  git.repositoryRoot = vi.fn(async (path: string) => path)
  git.status = vi.fn(async (path: string) => status(path === '/B' ? 'b-main' : 'a-main'))
  git.remoteUrl = vi.fn(async () => 'https://github.com/me/r.git')
  github.getSession = vi.fn(async () => null)
  useRepoStore.setState({
    currentRepoPath: '/A', status: status('a-main'), branches: [], isBusy: false, error: null,
    switchBlocked: null, forcePushPrompt: null, pushActivity: null, mergeActivity: null, pushPreview: null, view: 'changes', leaveViewGuard: null, selectedFile: null
  })
  usePullRequestStore.setState({
    remote: { host: 'github.com', owner: 'me', repo: 'r' } as never, user: { login: 'me' } as never, pullRequests: [], detail: null, lastMerged: null, error: null
  })
})

describe('后台合并', () => {
  it('合并期间锁定分支方向，重复确认不会再次调用 Git', async () => {
    git.merge = vi.fn(async () => ({ exitCode: 0 }))
    const task = repo().mergeBranch('dev')
    expect(repo().mergeActivity).toEqual({ repoPath: '/A', target: 'dev → a-main', phase: 'merging' })
    await repo().mergeBranch('dev')
    await task
    expect(git.merge).toHaveBeenCalledTimes(1)
    expect(repo().mergeActivity?.phase).toBe('done')
    expect(repo().isBusy).toBe(false)
  })

  it('发生冲突时保留解决提示，不误报完成', async () => {
    git.merge = vi.fn(async () => ({ exitCode: 1, stderr: '' }))
    git.status = vi.fn(async () => status('a-main', { entries: [{ path: 'a', index: 'U', worktree: 'U' }] }))
    await repo().mergeBranch('dev')
    expect(repo().mergeActivity).toMatchObject({ phase: 'failed', error: repo().error })
    expect(repo().error).toBeTruthy()
  })

  it('跨仓库失败只保留原任务的错误', async () => {
    await openAnotherDuring(git, 'merge', ({ reject }) => reject(new Error('合并失败')), () => repo().mergeBranch('dev'))
    expect(repo().mergeActivity).toMatchObject({ repoPath: '/A', phase: 'failed', error: '合并失败' })
    expect(repo().error).toBeNull()
  })
})

describe('后台推送', () => {
  it('确认立即释放预览，重复操作只发送一次，完成后显示原推送目标', async () => {
    let finish!: () => void
    git.push = vi.fn(() => new Promise<void>((resolve) => { finish = resolve }))
    repo().openPushPreview('a-main', 'sync')
    const task = repo().pushBranch('a-main', 'origin/a-main')
    expect(repo().pushPreview).toBeNull()
    expect(repo().pushActivity?.phase).toBe('pushing')
    repo().openPushPreview('a-main', 'push')
    expect(await repo().pushBranch('a-main', 'origin/a-main')).toBe(false)
    expect(git.push).toHaveBeenCalledTimes(1)
    expect(git.push).toHaveBeenCalledWith('/A', 'a-main', false)
    finish()
    expect(await task).toBe(true)
    expect(repo().pushActivity).toEqual({ repoPath: '/A', target: 'origin/a-main', phase: 'done' })
    expect(repo().isBusy).toBe(false)
  })

  it('遇到已推送历史改写时交还原来的强推确认，不自动强推', async () => {
    const rewritten = allTranslations((messages) => messages.main.git.historyRewritten)[0]
    git.push = vi.fn().mockRejectedValue(new Error(rewritten))
    repo().openPushPreview('a-main', 'push')
    expect(await repo().pushBranch('a-main', 'origin/a-main')).toBe(false)
    expect(repo()).toMatchObject({ pushActivity: null, pushPreview: null, forcePushPrompt: { branch: 'a-main' } })
    expect(git.push).toHaveBeenCalledTimes(1)
  })

  it('旧仓库推送失败时不覆盖新仓库的错误或忙碌状态', async () => {
    repo().openPushPreview('a-main', 'push')
    await openAnotherDuring(git, 'push', (d) => {
      useRepoStore.setState({ isBusy: true, error: 'B' })
      d.reject(new Error('推送失败'))
    }, () => repo().pushBranch('a-main', 'origin/a-main'))
    expect(repo()).toMatchObject({ currentRepoPath: '/B', error: 'B', isBusy: true,
      pushActivity: { phase: 'failed', repoPath: '/A', error: '推送失败' } })
  })
})

describe('another repository opened while an action runs', () => {
  it('gets no dialog about a switch that was not its own', async () => {
    await openAnotherDuring(git, 'switchBranch', (d) => d.resolve({ switched: false, blockingFiles: ['f'] }), () => repo().switchBranch('x'))
    expect(repo().currentRepoPath).toBe('/B')
    expect(repo().switchBlocked).toBeNull()
  })

  it('gets no force push question about a branch that is not its own', async () => {
    const rewritten = allTranslations((messages) => messages.main.git.historyRewritten)[0]
    useRepoStore.setState({ status: status('a-main', { ahead: 1 }) })
    await openAnotherDuring(git, 'push', (d) => d.reject(new Error(rewritten)), () => repo().sync())
    expect(repo().forcePushPrompt).toBeNull()
  })

  it('never receives the merge', async () => {
    git.merge = vi.fn()
    git.checkoutRemoteBranch = vi.fn()
    await openAnotherDuring(git, 'fetch', (d) => d.resolve(undefined), () => repo().integrateBaseIntoBranch('feat', 'main'))
    expect(git.checkoutRemoteBranch).not.toHaveBeenCalled()
    expect(git.merge).not.toHaveBeenCalled()
  })

  it('does not offer to delete the branch merged in the previous one', async () => {
    usePullRequestStore.setState({ lastMerged: { number: 1, headRef: 'f', baseRef: 'main', headSha: 's', fromFork: false }, isMerging: true })
    await prs().detectRemote()
    expect(prs().lastMerged).toBeNull()
    expect(prs().isMerging).toBe(false)
  })
})

describe('a pull request on screen', () => {
  it('remembers whether its branch lives in a fork, and the commit merged', async () => {
    for (const [headOwner, fromFork] of [['forker', true], [null, true], ['Me', false]]) {
      github.getPullRequest = vi.fn(async () => pr({ headOwner }))
      show(pr({ headOwner }))
      await prs().merge('merge')
      expect(prs().lastMerged).toMatchObject({ headSha: 'sha1', fromFork })
    }
  })

  it('is not approved over commits nobody saw', async () => {
    github.getPullRequest = vi.fn(async () => pr({ headSha: 'sha2' }))
    show(pr())
    await prs().submitReview('APPROVE', 'ok')
    expect(github.submitPullRequestReview).toBeUndefined()
    expect(prs().error).toContain('#1')
  })

  it('reads the files again when the list was behind, and can then be reviewed', async () => {
    github.getPullRequest = vi.fn(async () => pr({ headSha: 'sha2', mergeable: true }))
    github.listPullRequestFiles = vi.fn(async () => [{ filename: 'new' }]).mockResolvedValueOnce([{ filename: 'old' }])
    usePullRequestStore.setState({ pullRequests: [pr()] as never })
    await prs().selectPullRequest(1)
    await vi.waitFor(() => expect(prs().detail?.pr.headSha).toBe('sha2'))
    expect(prs().detail?.files.map((f) => f.filename)).toEqual(['new'])
    expect(prs().detail?.selectedFile).toBe('new')
    expect(await prs().submitReview('REQUEST_CHANGES', 'ok')).toBe(true)
  })

  it('reloads a moved head even when the list on screen does not have the PR', async () => {
    github.getPullRequest = vi.fn(async () => pr({ headSha: 'sha2' }))
    show(pr())
    expect(await prs().submitReview('REQUEST_CHANGES', 'text')).toBe(false)
    expect(prs().detail?.pr.headSha).toBe('sha2')
    expect(await prs().submitReview('REQUEST_CHANGES', 'text')).toBe(true)
  })

  it('says when a comment was not published', async () => {
    show(pr())
    github.addPullRequestComment = vi.fn(async () => Promise.reject(new Error('offline')))
    expect(await prs().addComment('long text')).toBe(false)
    github.addPullRequestComment = vi.fn(async () => ({ id: 9 }))
    expect(await prs().addComment('long text')).toBe(true)
    // Published, whatever happens to the list read afterwards: sent again it would be there twice.
    github.listPullRequestComments = vi.fn(async () => Promise.reject(new Error('offline')))
    expect(await prs().addComment('long text')).toBe(true)
  })
})

describe('resolving a conflict', () => {
  it('refuses when the file changed since it was shown', async () => {
    fs.readRepoFile = vi.fn(async () => 'edited in another program')
    await repo().resolveConflict('a.ts', 'resolved', 'as shown')
    expect(fs.writeRepoFile).toBeUndefined()
    expect(repo().error).toBeTruthy()
    fs.readRepoFile = vi.fn(async () => 'as shown')
    await repo().resolveConflict('a.ts', 'resolved', 'as shown')
    expect(fs.writeRepoFile).toHaveBeenCalledWith('/A', 'a.ts', 'resolved')
  })
})

describe('leaving a view with unsaved work', () => {
  it('asks before another repository opens', () => {
    let agree: () => void = () => undefined
    const leave = vi.fn()
    useRepoStore.setState({ leaveViewGuard: (go) => { agree = go; return true } })
    repo().leaveView(leave)
    expect(leave).not.toHaveBeenCalled()
    agree()
    expect(leave).toHaveBeenCalledTimes(1)
  })
})

it('没有 origin 时请求发布仓库，添加 origin 后预览发布分支', async () => {
  const { activatePushOrSync } = await import('../src/renderer/src/store/projectHostingStore')
  useRepoStore.setState({ status: status('main', { upstream: null }), publishPrompt: false, pushPreview: null })
  git.remoteUrl.mockResolvedValueOnce(null)
  await activatePushOrSync()
  expect(repo()).toMatchObject({ publishPrompt: true, pushPreview: null })
  repo().clearPublishPrompt()
  await activatePushOrSync()
  expect(repo()).toMatchObject({ publishPrompt: false, pushPreview: { branch: 'main', mode: 'publish' } })
  repo().closePushPreview()
})

describe('Markdown', () => {
  const html = (images: boolean, host = 'evil.example'): string =>
    renderToStaticMarkup(
      createElement(Markdown, { text: '![a](https://evil.example/?q=secret)\n\n<img src="https://evil.example/2">\n\n<picture><source srcset="https://evil.example/3"></picture>'.replaceAll('evil.example', host), images })
    )

  it('loads no image from text the AI wrote, only links to it', () => {
    expect(html(false)).not.toMatch(/<img/)
    expect(html(false)).toContain('href="https://evil.example/?q=secret"')
  })

  it('keeps the images of what is published on GitHub', () => {
    expect(html(true, 'user-images.githubusercontent.com').match(/<img/g)).toHaveLength(2)
    expect(html(true)).not.toContain('<img')
    expect(html(true).match(/<button/g)).toHaveLength(2)
  })
})
