import { create } from 'zustand'
import type { AiProvider } from '../../../shared/ai'
import { pathKey } from '../lib/path'
import { projectLink, resolveHosting, safeCommitUrl, safeToolUrl, type HostingProvider, type ProjectHosting } from '../lib/projectHosting'
import { useRepoStore, type ViewName } from './repoStore'

export const serviceModules = ['pullRequests', 'actions', 'collaborators'] as const
export type ServiceModule = typeof serviceModules[number]
export type OptionalModule = ServiceModule | 'dashboard' | 'messages'
export interface ProjectPreferences {
  provider: HostingProvider | 'auto'
  webUrl: string
  commitUrl: string
  links: Partial<Record<ServiceModule, string>>
  hidden: OptionalModule[]
  commitAi: AiProvider | ''
}
export const defaults: ProjectPreferences = { provider: 'auto', webUrl: '', commitUrl: '', links: {}, hidden: [], commitAi: '' }
const key = (path: string): string => `gitloom:hosting:${pathKey(path)}`

export function readProjectPreferences(path: string): ProjectPreferences {
  try {
    const json = localStorage.getItem(key(path))
    if (!json) return defaults
    const value = JSON.parse(json) as ProjectPreferences
    if (!['auto', 'git', 'github', 'gitlab'].includes(value.provider) || !Array.isArray(value.hidden) ||
        typeof value.webUrl !== 'string' || typeof value.commitUrl !== 'string' || !value.links ||
        serviceModules.some((id) => value.links[id] != null && typeof value.links[id] !== 'string')) return defaults
    return { ...defaults, ...value }
  } catch {
    return defaults
  }
}

export interface Project extends ProjectHosting {
  path: string | null
  preferences: ProjectPreferences
  hasOrigin: boolean
  originWebUrl: string | null
}
const empty: Project = { path: null, provider: 'git', webUrl: null, host: null, preferences: defaults, hasOrigin: false, originWebUrl: null }
const useHosting = create<Project>(() => empty)
let generation = 0

// 顶栏与命令面板在操作时重新确认 origin，避免外部添加或移除远程后走错流程。
export async function activatePushOrSync(): Promise<void> {
  const path = useRepoStore.getState().currentRepoPath
  if (!path) return
  const found = await refreshProject(path)
  const { currentRepoPath, status, openPushPreview, sync } = useRepoStore.getState()
  if (found === undefined || currentRepoPath !== path) return
  if (!found) {
    useRepoStore.setState({ publishPrompt: true })
  } else if (status?.branch && (!status.upstream || status.ahead > 0)) {
    openPushPreview(status.branch, !status.upstream ? 'publish' : status.behind > 0 ? 'sync' : 'push')
  } else {
    await sync()
  }
}

export async function refreshProject(path: string | null): Promise<boolean | undefined> {
  const request = ++generation
  if (useHosting.getState().path !== path) useHosting.setState(empty, true)
  if (!path) return
  const origin = await window.api.git.remoteUrl(path, 'origin', true).catch(() => undefined)
  if (request !== generation || useRepoStore.getState().currentRepoPath !== path) return
  const previous = useHosting.getState()
  const preferences = previous.path === path ? previous.preferences : readProjectPreferences(path)
  const project = resolveHosting(origin ?? null, preferences.provider, preferences.webUrl)
  const originWebUrl = preferences.webUrl ? resolveHosting(origin ?? null).webUrl : project.webUrl
  if (previous.path === path && previous.webUrl === project.webUrl && previous.provider === project.provider &&
      previous.hasOrigin === (origin !== null) && previous.originWebUrl === originWebUrl && previous.host === project.host) return origin !== null
  useHosting.setState({ ...project, path, preferences, hasOrigin: origin !== null, originWebUrl, commitUrl: safeCommitUrl(preferences.commitUrl) ?? undefined }, true)
  return origin !== null
}

export async function saveProjectPreferences(path: string, settings: ProjectPreferences): Promise<void> {
  localStorage.setItem(key(path), JSON.stringify(settings))
  const current = useHosting.getState()
  if (current.path === path && useRepoStore.getState().currentRepoPath === path) {
    const hosting = resolveHosting(current.originWebUrl, settings.provider, settings.webUrl)
    useHosting.setState({ ...hosting, preferences: settings, commitUrl: safeCommitUrl(settings.commitUrl) ?? undefined })
  }
}

export function getProjectHosting(): Project {
  return useHosting.getState()
}

export function useProjectHosting(): Project {
  const path = useRepoStore((s) => s.currentRepoPath)
  return useHosting((state) => state.path === path ? state : empty)
}

export function githubProjectUrl(path: string | null): string | null {
  return githubEnabled(path) ? useHosting.getState().webUrl : null
}

export function githubEnabled(path: string | null): boolean {
  const project = useHosting.getState()
  return !!path && project.path === path && project.provider === 'github' && !!project.webUrl
}

export function usePublicGithub(): boolean {
  const path = useRepoStore((s) => s.currentRepoPath)
  const project = useProjectHosting()
  return !path || (project.provider === 'github' && project.host === 'github.com')
}

/** null hides the entry, 'native' mounts the built-in view, otherwise open a validated web URL. */
export function destination(project: Project, id: ViewName): string | null {
  const { preferences, provider } = project
  if (preferences.hidden.some((hidden) => hidden === id)) return null
  if (id === 'messages') return provider === 'github' && project.host === 'github.com' ? 'native' : null
  if (id === 'pullRequests' || id === 'actions' || id === 'collaborators') {
    const custom = preferences.links[id]
    if (custom) return safeToolUrl(custom)
    if (provider === 'github' && project.webUrl) return 'native'
    return projectLink(project, id)
  }
  return 'native'
}
