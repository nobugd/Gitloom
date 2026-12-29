import { beforeEach, expect, it, vi } from 'vitest'
import type { AiSettings } from '../src/shared/ai'
import { useRepoStore } from '../src/renderer/src/store/repoStore'
import { useAiStore } from '../src/renderer/src/store/aiStore'
import { usePullRequestStore } from '../src/renderer/src/store/pullRequestStore'
import { getCommitAiConfig } from '../src/renderer/src/lib/commitAi'
import { defaults, destination, githubEnabled, readProjectPreferences, refreshProject, saveProjectPreferences, type Project } from '../src/renderer/src/store/projectHostingStore'
import { resolveHosting } from '../src/renderer/src/lib/projectHosting'

const { storage, remoteUrl, getSession, getSecret } = vi.hoisted(() => {
  const storage = new Map<string, string>()
  const remoteUrl = vi.fn<() => Promise<string | null>>()
  const getSession = vi.fn(async () => null)
  const getSecret = vi.fn(async () => null)
  vi.stubGlobal('navigator', { languages: ['en'] })
  vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) })
  vi.stubGlobal('window', { api: { git: { remoteUrl }, github: { getSession }, secrets: { get: getSecret } } })
  return { storage, remoteUrl, getSession, getSecret }
})

beforeEach(async () => {
  storage.clear()
  vi.clearAllMocks()
  await refreshProject(null)
  useRepoStore.setState({ currentRepoPath: '/a' })
})

it('discards late GitHub detection and never starts a GitHub session for an internal project', async () => {
  let resolveRemote!: (url: string | null) => void
  remoteUrl.mockReturnValueOnce(new Promise((resolve) => { resolveRemote = resolve }))
  const old = refreshProject('/a')
  useRepoStore.setState({ currentRepoPath: '/b' })
  remoteUrl.mockResolvedValueOnce('git@code.corp:group/repo.git')
  await refreshProject('/b')
  resolveRemote('https://github.com/org/a.git')
  await old
  await usePullRequestStore.getState().detectRemote()
  expect(getSession).not.toHaveBeenCalled()
  expect(githubEnabled('/a')).toBe(false)
  expect(githubEnabled('/b')).toBe(false)
  await saveProjectPreferences('/b', { ...defaults, provider: 'github' })
  await usePullRequestStore.getState().detectRemote()
  expect(getSession).toHaveBeenCalledWith('code.corp')
  expect(usePullRequestStore.getState().remote?.apiBase).toBe('https://code.corp/api/v3')
  await saveProjectPreferences('/b', { ...defaults, provider: 'gitlab' })
  await usePullRequestStore.getState().detectRemote()
  expect(usePullRequestStore.getState().remote).toBeNull()
  expect(getSession).toHaveBeenCalledTimes(1)
})

it('keeps local Git views, honors hidden modules and routes CI to the configured tool', () => {
  const project: Project = { ...resolveHosting('git@gitlab.corp:team/repo'), path: '/a', hasOrigin: true, originWebUrl: null,
    preferences: { ...defaults, hidden: ['collaborators'], links: { actions: 'https://ci.corp/job' } } }
  expect(destination(project, 'actions')).toBe('https://ci.corp/job')
  expect(destination(project, 'pullRequests')).toBe('https://gitlab.corp/team/repo/-/merge_requests')
  expect(destination(project, 'collaborators')).toBeNull()
  expect(destination(project, 'messages')).toBeNull()
  expect(destination(project, 'history')).toBe('native')
  project.preferences.links.actions = 'javascript:alert(1)'
  expect(destination(project, 'actions')).toBeNull()
})

it('uses a separate local commit model without reusing a cloud key or falling back on missing settings', async () => {
  const settings = { activeProvider: 'claude', samplingMode: 'none', reasoningEffort: 'off', providers: {
    claude: { model: 'cloud', apiBaseUrl: '' }, local: { model: 'company', apiBaseUrl: 'https://ai.internal/v1' }
  } } as AiSettings
  useAiStore.setState({ settings, apiKey: 'cloud-key' })
  await saveProjectPreferences('C:/work/project', { ...defaults, commitAi: 'local', hidden: ['dashboard'] })
  expect(readProjectPreferences('c:\\work\\project').hidden).toEqual(['dashboard'])
  expect((await getCommitAiConfig('C:/work/project'))).toMatchObject({ apiKey: '', config: { provider: 'local', apiBaseUrl: 'https://ai.internal/v1' } })
  expect(getSecret).toHaveBeenCalledWith('Gitloom/AI/local')
  expect((await getCommitAiConfig('/b')).config.provider).toBe('claude')
  await saveProjectPreferences('/a', { ...defaults, commitAi: 'ollama' })
  await expect(getCommitAiConfig('/a')).rejects.toThrow()
})
