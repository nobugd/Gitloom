import { describe, expect, it } from 'vitest'
import { canUndoCommit, computeGraphLayout } from '../src/renderer/src/lib/commitGraph'
import type { GraphCommit } from '../src/shared/git'

const c = (hash: string, ...parents: string[]): { hash: string; parents: string[] } => ({ hash, parents })

describe('computeGraphLayout', () => {
  it('keeps a linear history on one lane', () => {
    const layout = computeGraphLayout([c('c', 'b'), c('b', 'a'), c('a')])
    expect(layout.rows.map((r) => r.lane)).toEqual([0, 0, 0])
    expect(layout.maxLanes).toBe(1)
  })

  it('opens a lane for a merged branch and closes it at the fork point', () => {
    // m merges f into main; both come from base.
    const layout = computeGraphLayout([c('m', 'x', 'f'), c('x', 'base'), c('f', 'base'), c('base')])
    const [m, x, f, base] = layout.rows
    expect(m.isMerge).toBe(true)
    expect(m.edges.filter((e) => e.part === 'bottom').map((e) => e.to)).toEqual([0, 1])
    expect(x.lane).toBe(0)
    expect(f.lane).toBe(1)
    // At the fork point the side lane converges back into lane 0.
    expect(base.lane).toBe(0)
    expect(base.edges.some((e) => e.part === 'top' && e.from === 1 && e.to === 0)).toBe(true)
    expect(layout.maxLanes).toBe(2)
  })

  it('gives an unmerged branch tip its own lane and reuses freed lanes', () => {
    const layout = computeGraphLayout([c('t1', 'a'), c('t2', 'a'), c('a', 'r'), c('t3', 'r'), c('r')])
    expect(layout.rows.map((r) => r.lane)).toEqual([0, 1, 0, 1, 0])
    expect(layout.maxLanes).toBe(2)
  })

  it('marks edges leaving unpushed commits as local until they meet a pushed parent', () => {
    const layout = computeGraphLayout([c('u2', 'u1'), c('u1', 'p1'), c('p1', 'p0'), c('p0')], new Set(['u2', 'u1']))
    const [u2, u1, p1, p0] = layout.rows
    expect(u2.edges).toEqual([expect.objectContaining({ part: 'bottom', local: true })])
    expect(u1.edges).toEqual([
      expect.objectContaining({ part: 'top', local: true }),
      expect.objectContaining({ part: 'bottom', local: true })
    ])
    expect(p1.edges).toEqual([
      expect.objectContaining({ part: 'top', local: true }),
      expect.objectContaining({ part: 'bottom', local: undefined })
    ])
    expect(p0.edges).toEqual([expect.objectContaining({ part: 'top', local: undefined })])
  })
})

function graphCommit(overrides: Partial<GraphCommit> & Pick<GraphCommit, 'hash'>): GraphCommit {
  return {
    shortHash: overrides.hash.slice(0, 7),
    summary: 'commit',
    body: '',
    authorName: 'Dev',
    authorEmail: 'dev@example.com',
    date: '2026-12-30T12:00:00Z',
    parents: [],
    refs: [],
    ...overrides
  }
}

describe('canUndoCommit', () => {
  it('allows undoing only an unpushed HEAD commit when no operation is in progress', () => {
    const head = graphCommit({
      hash: 'cccc',
      parents: ['bbbb'],
      refs: [{ name: 'main', kind: 'local', current: true }],
      unpublished: true
    })
    const olderLocal = graphCommit({
      hash: 'bbbb',
      parents: ['aaaa'],
      unpublished: true
    })
    const pushed = graphCommit({
      hash: 'aaaa',
      refs: [{ name: 'origin/main', kind: 'remote' }],
      unpublished: false
    })
    const log = [head, olderLocal, pushed]

    expect(canUndoCommit(head, log, true, null)).toBe(true)
    expect(canUndoCommit(olderLocal, log, true, null)).toBe(false)
    expect(canUndoCommit(pushed, log, true, null)).toBe(false)
    expect(canUndoCommit(head, log, true, 'rebase')).toBe(false)
  })

  it('refuses pushed HEAD and allows HEAD in a local-only repository without remotes', () => {
    const pushedHead = graphCommit({
      hash: 'aaaa',
      refs: [
        { name: 'main', kind: 'local', current: true },
        { name: 'origin/main', kind: 'remote' }
      ],
      unpublished: false
    })
    expect(canUndoCommit(pushedHead, [pushedHead], true, null)).toBe(false)

    const localOnlyHead = graphCommit({
      hash: '1111',
      refs: [{ name: 'main', kind: 'local', current: true }]
    })
    expect(canUndoCommit(localOnlyHead, [localOnlyHead], false, null)).toBe(true)
  })

  it('falls back to graph remote-ref walk when unpublished flag is absent', () => {
    const head = graphCommit({
      hash: '2222',
      parents: ['1111'],
      refs: [{ name: 'main', kind: 'local', current: true }]
    })
    const remoteTip = graphCommit({
      hash: '1111',
      refs: [{ name: 'origin/main', kind: 'remote' }]
    })
    expect(canUndoCommit(head, [head, remoteTip], true, null)).toBe(true)
    expect(canUndoCommit(remoteTip, [head, remoteTip], true, null)).toBe(false)
  })
})
