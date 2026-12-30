import { beforeEach, expect, it, vi } from 'vitest'
import type { AiSettings } from '../src/shared/ai'
import { commitMessageLanguageInstruction } from '../src/shared/aiPrompts'
import { DEFAULT_APP_SETTINGS } from '../src/shared/settings'
import { buildLocalCommitContext } from '../src/shared/commitContext'
import { saveProjectCommitPreferences } from '../src/renderer/src/lib/projectCommitPreferences'

const localContext = buildLocalCommitContext({
  repoPath: 'C:/repo', status: { branch: 'feature' } as never, log: [],
  staged: [{ index: 'M', worktree: ' ', path: 'a.ts' } as never], unstaged: [], diff: 'diff'
})

const settings = {
  activeProvider: 'claude', providers: { claude: { model: 'mock', apiBaseUrl: '' } },
  samplingMode: 'none', reasoningEffort: 'off', maxDiffChars: 2000
} as AiSettings
const draft = { summary: 'Fix {{branch}}', description: 'Details' }
const send = vi.fn(async (_config: unknown, _key: string, _messages: { content: string }[]) => JSON.stringify(draft))
vi.mock('../src/renderer/src/lib/ai/providers', () => ({ sendChatRequest: send, wholeContent: (text: string) => text }))
const config = vi.fn(async () => ({ settings, apiKey: 'mock' }))
vi.mock('../src/renderer/src/lib/commitAi', () => ({ getCommitAiConfig: config }))
vi.mock('../src/renderer/src/store/aiStore', () => ({ getActiveAiConfig: async () => ({ settings, apiKey: 'mock' }) }))
vi.mock('../src/renderer/src/lib/branchProtection', () => ({ directPushBlock: async () => null }))

const git = {
  status: vi.fn(), operationInProgress: vi.fn(), log: vi.fn(), remoteUrl: async () => 'https://user:secret@gitlab.corp/team/repo.git?token=hidden',
  commitTarget: vi.fn(async () => ({ branch: 'feature', head: 'old', tree: 'tree', paths: [] as string[] })),
  scanSensitive: vi.fn(async () => ({ findings: [] as { path: string; kind: string; line: number | null }[], truncated: false })),
  diffStagedAll: vi.fn(async () => 'diff'), diffUnstagedAll: vi.fn(async () => 'diff')
}
const commitChanges = vi.fn(async () => undefined)
vi.stubGlobal('window', { assistantApi: { git }, api: { git } })
vi.stubGlobal('navigator', { languages: ['en'] })
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key)
})
const { useAppSettingsStore } = await import('../src/renderer/src/store/appSettingsStore')
const { useRepoStore } = await import('../src/renderer/src/store/repoStore')
const { generateCommitMessage } = await import('../src/renderer/src/lib/ai/commitMessage')
const { prepareToolCall, executeToolCall } = await import('../src/renderer/src/lib/ai/tools')
const call = { id: 'c', name: 'commit', arguments: {} } as const
const app = {
  ...DEFAULT_APP_SETTINGS, language: 'en' as const, sensitiveCheck: true, commitLanguage: 'ja',
  commitTemplate: 'PRIVATE [{{branch}}] {{summary}}\n\n{{description}}\n{{files}}'
}

beforeEach(() => {
  vi.clearAllMocks()
  storage.clear()
  useAppSettingsStore.setState({ settings: app })
  useRepoStore.setState({ currentRepoPath: 'C:/repo', status: { branch: 'feature' } as never, commitChanges })
})

it('keeps the PR default and raw AI draft independent of commit preferences', async () => {
  expect(await generateCommitMessage(settings, 'mock', localContext)).toEqual(draft)
  expect(send.mock.calls[0][2][1].content).toContain(commitMessageLanguageInstruction('en'))
})

it.each([
  { label: 'staged', entry: { index: 'M', worktree: ' ', path: 'a.ts' }, autoStage: false },
  { label: 'modified', entry: { index: ' ', worktree: 'M', path: 'a.ts' }, autoStage: true }
])('approves and executes the same locally rendered message for $label files', async ({ entry, autoStage }) => {
  const approved = !autoStage
  useAppSettingsStore.setState({ settings: { ...app, commitAndPush: approved } })
  git.status.mockResolvedValue({ branch: 'feature', entries: [entry] })
  const { preview, resolvedArgs } = await prepareToolCall(call)
  expect(git.scanSensitive).toHaveBeenCalledWith('C:/repo', autoStage ? 'all' : 'staged')
  const prompt = send.mock.calls[0][2][1].content
  expect(prompt).toContain('Japanese')
  expect(prompt).toContain('https://gitlab.corp/team/repo')
  expect(prompt).not.toMatch(/secret|token=hidden/)
  expect(prompt).not.toContain('PRIVATE')
  expect(resolvedArgs).toMatchObject({ summary: 'PRIVATE [feature] Fix {{branch}}', description: 'Details\na.ts' })
  expect(preview.fields.slice(-2).map((field) => field.value)).toEqual([resolvedArgs.summary, resolvedArgs.description])
  expect(resolvedArgs.commit_and_push).toBe(String(approved))
  useAppSettingsStore.setState({ settings: { ...app, commitAndPush: !approved, commitTemplate: 'Changed {{summary}}' } })
  git.log.mockResolvedValueOnce([]).mockResolvedValueOnce([{ hash: 'new' }])
  await executeToolCall({ ...call, arguments: resolvedArgs })
  expect(commitChanges).toHaveBeenCalledWith(resolvedArgs.summary, resolvedArgs.description, expect.objectContaining({ tree: 'tree' }), window.assistantApi, approved)
  expect(send).toHaveBeenCalledTimes(1)
})

it('auto-stages tracked modifications but leaves new untracked files unstaged', async () => {
  git.status.mockResolvedValue({
    branch: 'feature',
    entries: [
      { index: ' ', worktree: 'M', path: 'a.ts' },
      { index: '?', worktree: '?', path: 'new.ts' }
    ]
  })
  git.commitTarget.mockResolvedValueOnce({ branch: 'feature', head: 'old', tree: 'tree', paths: ['a.ts'] })
  // A secret in a new file is not committed, so it must not warn or block this commit.
  git.scanSensitive.mockResolvedValueOnce({
    findings: [{ path: 'new.ts', kind: 'envFile', line: null }],
    truncated: true
  })
  const { preview, resolvedArgs } = await prepareToolCall(call)
  expect(git.commitTarget).toHaveBeenCalledWith('C:/repo', ['a.ts'])
  expect(git.scanSensitive).toHaveBeenCalledWith('C:/repo', 'all')
  expect(resolvedArgs.paths).toBe('["a.ts"]')
  expect(preview.fields.map((field) => field.value)).toContain('• a.ts')
  expect(preview.warning ?? '').not.toMatch(/new\.ts|secret|private|partial/i)
})

it('does not commit when only new untracked files are pending', async () => {
  git.status.mockResolvedValue({ branch: 'feature', entries: [{ index: '?', worktree: '?', path: 'new.ts' }] })
  await expect(prepareToolCall(call)).rejects.toThrow(/untracked/i)
  expect(git.commitTarget).toHaveBeenCalledWith('C:/repo', [])
  expect(git.scanSensitive).not.toHaveBeenCalled()
})

it('审批字段完整保留超过二十个文件和 Markdown 特殊字符', async () => {
  const paths = [...Array.from({ length: 20 }, (_, i) => String(i)), '[notes](other).txt']
  git.status.mockResolvedValue({ branch: 'feature', entries: paths.map((path) => ({ index: 'M', worktree: ' ', path })) })
  const { preview } = await prepareToolCall(call)
  expect(preview.fields.map((field) => field.value)).toContain(paths.map((path) => `• ${path}`).join('\n'))
})

it('uses the repository provider and local preferences until global inheritance is restored', async () => {
  git.status.mockResolvedValue({ branch: 'feature', entries: [{ index: 'M', worktree: ' ', path: 'a.ts' }] })
  saveProjectCommitPreferences('C:/repo', { commitLanguage: 'es', commitTemplate: 'LOCAL {{summary}}', commitMaxLength: 160 })
  const local = await prepareToolCall(call)
  expect(config).toHaveBeenCalledWith('C:/repo')
  expect(send.mock.calls[0][2][1].content).toContain('Spanish')
  expect(send.mock.calls[0][2][1].content).toContain('within 160 characters')
  expect(send.mock.calls[0][2][1].content).not.toContain('LOCAL')
  expect(local.resolvedArgs.summary).toBe('LOCAL Fix {{branch}}')
  saveProjectCommitPreferences('C:/repo', null)
  const inherited = await prepareToolCall(call)
  expect(inherited.resolvedArgs.summary).toBe('PRIVATE [feature] Fix {{branch}}')
  expect(send.mock.calls[1][2][1].content).toContain('Japanese')
})

it('does not send a diff when the selected commit provider is unavailable', async () => {
  git.status.mockResolvedValue({ branch: 'feature', entries: [{ index: 'M', worktree: ' ', path: 'a.ts' }] })
  config.mockRejectedValueOnce(new Error('Provider unavailable'))
  await expect(prepareToolCall(call)).rejects.toThrow('Provider unavailable')
  expect(send).not.toHaveBeenCalled()
})

it('honors the configured generated commit length limit', async () => {
  send.mockResolvedValueOnce(JSON.stringify({
    summary: 'feat: 长标题',
    description: '- 第一条描述\n- 第二条描述很长很长'
  }))
  const result = await generateCommitMessage(settings, 'mock', localContext, '', 24)
  expect(send.mock.calls[0][2][1].content).toContain('within 24 characters')
  expect(result.summary).toBe('feat: 长标题')
  expect(Array.from(`${result.summary}\n\n${result.description}`).length).toBeLessThanOrEqual(24)
  expect(result.description).not.toContain('第二条')
})

it('leaves an empty merge conclusion to Git without generating a message', async () => {
  git.status.mockResolvedValue({ branch: 'feature', entries: [], mergeInProgress: true })
  git.operationInProgress.mockResolvedValue('merge')
  expect((await prepareToolCall(call)).resolvedArgs).toMatchObject({ summary: '', description: '' })
  expect(send).not.toHaveBeenCalled()
})
