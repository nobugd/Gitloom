import { describe, expect, it } from 'vitest'
import { buildLocalCommitContext, formatLocalCommitContext } from '../src/shared/commitContext'

describe('local commit context', () => {
  it('uses repository-local git state and any remote host without GitHub APIs', () => {
    const ctx = buildLocalCommitContext({
      repoPath: 'D:\\Code\\work\\private-repo',
      status: { branch: 'fix/parser' } as never,
      log: [{ shortHash: 'abc1234', summary: 'Previous fix' }],
      staged: [{ index: 'M', worktree: ' ', path: 'src/parser.ts' } as never],
      unstaged: [],
      diff: 'diff --git a/src/parser.ts b/src/parser.ts\n@@ -1 +1 @@\n-old\n+new',
      remoteName: 'origin',
      remoteUrl: 'git@gitlab.internal:team/private-repo.git'
    })
    const prompt = formatLocalCommitContext(ctx, 6000)
    expect(prompt).toContain('D:\\Code\\work\\private-repo')
    expect(prompt).toContain('fix/parser')
    expect(prompt).toContain('M  src/parser.ts')
    expect(prompt).toContain('git@gitlab.internal:team/private-repo.git')
    expect(prompt).toContain('abc1234 Previous fix')
    expect(prompt).toContain('+new')
    expect(prompt).not.toContain('github.com')
    expect(prompt).not.toContain('GitHub')
  })

  it('truncates diffs and falls back to unstaged entries when nothing is staged', () => {
    const ctx = buildLocalCommitContext({
      repoPath: '/repo', status: null, log: [], staged: [],
      unstaged: [{ index: ' ', worktree: 'M', path: 'README.md' } as never],
      diff: 'x'.repeat(100)
    })
    const prompt = formatLocalCommitContext(ctx, 20)
    expect(prompt).toContain(' M README.md')
    expect(prompt).toContain('x'.repeat(20))
    expect(prompt).not.toContain('x'.repeat(21))
  })
})
