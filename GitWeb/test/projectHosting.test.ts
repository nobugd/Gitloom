import { describe, expect, it } from 'vitest'
import { projectLink, resolveHosting, safeCommitUrl, safeProjectUrl } from '../src/renderer/src/lib/projectHosting'

describe('resolveHosting', () => {
  it.each([
    'https://alice:secret@GitHub.com/team/repo.git/?token=private#main',
    'git@github.com:team/repo.git',
    'ssh://git@github.com:22/team/repo.git'
  ])('normalizes GitHub remotes without exposing transport credentials', (input) => {
    expect(resolveHosting(input)).toEqual({ provider: 'github', host: 'github.com', webUrl: 'https://github.com/team/repo' })
  })

  it('retains nested GitLab groups and web ports but drops SSH ports', () => {
    expect(resolveHosting('http://GitLab.corp:8080/org/sub/repo.git')).toEqual({
      provider: 'gitlab', host: 'gitlab.corp:8080', webUrl: 'http://gitlab.corp:8080/org/sub/repo'
    })
    expect(resolveHosting('ssh://user@gitlab.corp:2222/org/sub/repo.git')).toEqual({
      provider: 'gitlab', host: 'gitlab.corp', webUrl: 'https://gitlab.corp/org/sub/repo'
    })
  })

  it.each(['github.com.example', 'github.enterprise', 'github.com:8443', 'notgitlab.com', 'internal'])('requires opt-in for %s', (host) => {
    const remote = `https://${host}/team/repo.git`
    const project = resolveHosting(remote)
    expect(project.provider).toBe('git')
    expect(projectLink(project, 'commit', 'abcdef1')).toBeNull()
    expect(projectLink(project, 'pullRequests')).toBeNull()
    expect(resolveHosting(remote, 'github').provider).toBe('github')
  })

  it('uses the actual destination host after userinfo and respects an explicit generic provider', () => {
    expect(resolveHosting('https://github.com@other.org/a/b').provider).toBe('git')
    expect(resolveHosting('git@github.com:team/repo', 'git').provider).toBe('git')
  })

  it('lets SSH aliases refer to a web project at a different host and path', () => {
    expect(resolveHosting('git@work:team/repo.git', 'gitlab', 'https://code:9443/git/team/repo/')).toEqual({
      provider: 'gitlab', host: 'code:9443', webUrl: 'https://code:9443/git/team/repo'
    })
    expect(resolveHosting(null, 'auto', 'https://gitlab.company/team/repo').provider).toBe('gitlab')
    expect(resolveHosting('git@github.com:team/repo', 'auto', 'file:///tmp/a/b').webUrl).toBeNull()
  })

  it.each([null, '', '/tmp/path/repo', 'C:/code/repo', 'D:\\code\\repo', 'file:///tmp/team/repo', 'file:/tmp/team/repo',
    'https://github.com/team', 'git@github.com@evil.com:a/b', 'ssh://host:99999/g/r', 'https://github.com/a/../b/c',
    'https://github.com/a/%2e%2e/b/c', 'https://github.com/a/%2Fother', 'https://host\\.github.com/a/b'
  ])('does not create links from %s', (input) => {
    expect(resolveHosting(input)).toEqual({ provider: 'git', webUrl: null, host: null })
  })
})

describe('projectLink', () => {
  it.each([
    ['github.com', 'pulls', 'actions', 'settings/access', 'commit'],
    ['gitlab.com', '-/merge_requests', '-/pipelines', '-/project_members', '-/commit']
  ])('uses %s project routes', (host, requests, actions, collaborators, commit) => {
    const project = resolveHosting(`git@${host}:team/project.git`)
    const base = `https://${host}/team/project`
    expect(projectLink(project, 'pullRequests')).toBe(`${base}/${requests}`)
    expect(projectLink(project, 'actions')).toBe(`${base}/${actions}`)
    expect(projectLink(project, 'collaborators')).toBe(`${base}/${collaborators}`)
    expect(projectLink(project, 'commit', 'abc1234')).toBe(`${base}/${commit}/abc1234`)
    expect(projectLink(project, 'commit')).toBeNull()
    expect(projectLink(project, 'commit', '../other')).toBeNull()
  })

  it('supports internal commit viewers independently of provider routes', () => {
    const commitUrl = 'http://tools:9000/view?project=team&commit={sha}'
    const project = { ...resolveHosting(null), commitUrl }
    expect(projectLink(project, 'commit', 'abc1234')).toBe('http://tools:9000/view?project=team&commit=abc1234')
    expect(projectLink(project, 'actions')).toBeNull()
    expect(projectLink({ ...project, commitUrl: 'javascript:alert({sha})' }, 'commit', 'abc1234')).toBeNull()
  })
})

describe('user-provided links', () => {
  it('normalizes project URLs and rejects credentials, queries, fragments and non-web protocols', () => {
    expect(safeProjectUrl(' https://HOST/a/b.git/ ')).toBe('https://host/a/b')
    for (const input of ['https://user:pass@host/a/b', 'https://host/a/b?token=x', 'https://host/a/b#ref', 'ssh://host/a/b']) {
      expect(safeProjectUrl(input)).toBeNull()
    }
  })

  it('requires one hash placeholder outside the origin', () => {
    expect(safeCommitUrl('https://tools/changes/{sha}')).toBe('https://tools/changes/{sha}')
    for (const input of ['https://{sha}.corp/view', 'https://tools/view', 'https://tools/{sha}/{sha}', 'https://token@tools/{sha}', 'file:///tmp/{sha}']) {
      expect(safeCommitUrl(input)).toBeNull()
    }
  })
})
