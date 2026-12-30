import { execFileSync } from 'child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toIgnorePattern } from '../src/renderer/src/lib/path'

const github = { getPullRequest: vi.fn(), mergePullRequest: vi.fn(async () => undefined), listPullRequests: vi.fn(async () => []) }
vi.stubGlobal('window', { api: { github, git: {} } })
vi.stubGlobal('navigator', { languages: ['pt-BR'] })
const { usePullRequestStore } = await import('../src/renderer/src/store/pullRequestStore')

describe('toIgnorePattern', () => {
  let repo: string

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), 'ogd-leftover-'))
    // 只检查忽略规则，无需提交文件或配置作者、换行符。
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo })
  })

  afterEach(() => {
    rmSync(repo, { recursive: true, force: true })
  })

  // check-ignore matches names, existing or not: * and ? cannot even be file names on Windows.
  it('ignores exactly the named file, glob characters and all', () => {
    writeFileSync(join(repo, '.gitignore'), ['file[1].txt', 'a*b.txt', '#notes.txt', 'q?.txt'].map(toIgnorePattern).join('\n') + '\n')
    // Git 只输出命中的文件，逐项检查正反例，命令失败时直接抛错。
    const paths = ['file[1].txt', 'file1.txt', 'a*b.txt', 'aXb.txt', '#notes.txt', 'q?.txt', 'qq.txt']
    const ignored = execFileSync('git', ['check-ignore', '--stdin'], {
      cwd: repo, encoding: 'utf8', input: paths.join('\n') + '\n'
    }).split(/\r?\n/)
    expect(ignored.includes('file[1].txt')).toBe(true)
    expect(ignored.includes('file1.txt')).toBe(false)
    expect(ignored.includes('a*b.txt')).toBe(true)
    expect(ignored.includes('aXb.txt')).toBe(false)
    expect(ignored.includes('#notes.txt')).toBe(true)
    expect(ignored.includes('q?.txt')).toBe(true)
    expect(ignored.includes('qq.txt')).toBe(false)
  })
})

describe('merging from the Pull Requests screen', () => {
  const pr = { number: 7, title: 'x', state: 'open', merged: false, headSha: 'aaa', headRef: 'f', baseRef: 'main' }

  beforeEach(() => {
    vi.clearAllMocks()
    usePullRequestStore.setState({
      remote: { host: 'github.com', owner: 'acme', repo: 'site' },
      user: { login: 'me' },
      pullRequests: [pr],
      detail: { pr, files: [], comments: [], selectedFile: null }
    } as never)
  })

  it('pins the head the screen showed', async () => {
    github.getPullRequest.mockResolvedValue(pr)
    await usePullRequestStore.getState().merge('merge', undefined, undefined)
    expect(github.mergePullRequest).toHaveBeenCalledWith('github.com', 'acme', 'site', 7, 'merge', undefined, undefined, 'aaa')
  })

  it('stops when the PR got new commits since it was opened', async () => {
    github.getPullRequest.mockResolvedValue({ ...pr, headSha: 'bbb' })
    await usePullRequestStore.getState().merge('merge', undefined, undefined)
    expect(github.mergePullRequest).not.toHaveBeenCalled()
    expect(usePullRequestStore.getState().error).toContain('#7')
  })
})
