export type HostingProvider = 'github' | 'gitlab' | 'git'

export interface ProjectHosting {
  provider: HostingProvider
  webUrl: string | null
  host: string | null
  commitUrl?: string
}

// Check the original path before URL normalizes away dot segments and backslashes.
function parseAddress(input: string, remote: boolean): URL | null {
  const raw = input.trim()
  if (/[\s\\\p{Cc}]/u.test(raw)) return null
  const match = /^(https?|ssh):\/\/([^/?#]+)(\/[^?#]*)/i.exec(raw)
  if (!match) return null
  const [, protocol, authority, path] = match
  if (!remote && (protocol.toLowerCase() === 'ssh' || authority.includes('@'))) return null
  if (authority.endsWith(':') || authority.split('@').length > 2) return null
  try {
    for (const part of path.split('/')) {
      const decoded = decodeURIComponent(part)
      if (decoded === '.' || decoded === '..' || /[/\\\p{Cc}]/u.test(decoded)) return null
    }
    const ssh = protocol.toLowerCase() === 'ssh'
    const url = new URL(ssh ? `https://${raw.slice(6)}` : raw)
    if (!/^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$|^\[[a-f0-9:]+\]$/i.test(url.hostname)) return null
    // SSH ports belong to the Git transport, not the web server.
    if (ssh) url.port = ''
    return url
  } catch {
    return null
  }
}

function projectAddress(input: string, remote: boolean): URL | null {
  if (!remote && /[?#]/.test(input)) return null
  const url = parseAddress(input, remote)
  if (!url) return null
  const path = url.pathname.slice(1).replace(/\/$/, '').replace(/\.git$/i, '')
  const parts = path.split('/')
  if (parts.length < 2 || parts.some((part) => !part || /^(?:\.|%2e){1,2}$/i.test(part))) return null
  return new URL(`${url.origin}/${path}`)
}

export function safeToolUrl(input: string): string | null {
  const raw = input.trim()
  return parseAddress(/^https?:\/\/[^/?#]+$/i.test(raw) ? `${raw}/` : raw, false)?.href ?? null
}

export function safeProjectUrl(input: string): string | null {
  return projectAddress(input, false)?.href ?? null
}

export function safeCommitUrl(input: string): string | null {
  const template = input.trim()
  // Keep the destination fixed. Internal viewers may take the hash in a path, query or fragment.
  if (!/^https?:\/\/[^/?#{}]+\/[^{}]*\{sha\}[^{}]*$/i.test(template)) return null
  return parseAddress(template.replace('{sha}', 'abc1234'), false) ? template : null
}

function remoteProject(input: string): URL | null {
  // SCP shorthand, including SSH aliases. Exclude Windows drive paths and URI schemes.
  const scp = /^(?:[^@/:\s]+@)?(\[[a-f0-9:]+\]|[a-z0-9._-]+):\/?([^/].*)$/i.exec(input)
  if (scp && !/^(?:[a-z]|file|javascript|data|https?|ssh|ftp|git):/i.test(input)) {
    return projectAddress(`ssh://${scp[1]}/${scp[2]}`, true)
  }
  return projectAddress(input, true)
}

export function resolveHosting(
  remoteUrl: string | null,
  override: 'auto' | HostingProvider = 'auto',
  webUrl?: string
): ProjectHosting {
  const explicit = webUrl?.trim()
  const url = explicit ? projectAddress(explicit, false) : remoteProject(remoteUrl?.trim() ?? '')
  if (!url) return { provider: 'git', webUrl: null, host: null }

  const { hostname, host } = url
  let provider: HostingProvider = 'git'
  if (override !== 'auto') provider = override
  else if (host === 'github.com') provider = 'github'
  else if (hostname === 'gitlab' || hostname.startsWith('gitlab.')) provider = 'gitlab'
  return { provider, webUrl: url.href, host }
}

const routes = {
  github: { pullRequests: 'pulls', actions: 'actions', collaborators: 'settings/access', commit: 'commit' },
  gitlab: { pullRequests: '-/merge_requests', actions: '-/pipelines', collaborators: '-/project_members', commit: '-/commit' }
}

export function projectLink(
  project: ProjectHosting,
  target: keyof typeof routes.github,
  hash?: string
): string | null {
  if (target === 'commit') {
    if (!hash || !/^[a-f0-9]{4,64}$/i.test(hash)) return null
    if (project.commitUrl) return safeCommitUrl(project.commitUrl)?.replace('{sha}', hash) ?? null
  }
  if (project.provider === 'git' || !project.webUrl) return null
  return `${project.webUrl}/${routes[project.provider][target]}${target === 'commit' ? `/${hash}` : ''}`
}
