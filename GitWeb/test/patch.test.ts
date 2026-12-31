import { execFileSync } from 'child_process'
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { changeBlocks, extractHunkPatch, parseFileDiff, changedLineNumbers, splitPatchByFile, unifiedPreview } from '../src/shared/patch'

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

describe('splitPatchByFile', () => {
  it('reads a name holding " b/" whole and still follows renames', () => {
    const patch = [
      'diff --git a/my b/file.txt b/my b/file.txt',
      '@@ -1 +1 @@',
      '-x',
      '+y',
      'diff --git a/old.txt b/new.txt',
      'similarity index 100%'
    ].join('\n')
    expect(splitPatchByFile(patch).map((f) => f.path)).toEqual(['my b/file.txt', 'new.txt'])
  })
})

describe('unifiedPreview', () => {
  let repo: string

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), 'ogd-preview-'))
    git(repo, 'init', '-q', '-b', 'main')
  })

  afterEach(() => rmSync(repo, { recursive: true, force: true }))

  it('同一 Git 区块的三段改动分别暂存、取消暂存、丢弃，保留 CRLF 和末行无换行', () => {
    git(repo, 'config', 'core.autocrlf', 'false')
    const original = 'a\r\nb\r\nc\r\nd\r\ne'
    const edited = 'a\r\nadd\r\nb\r\nd\r\nend'
    const file = join(repo, 'f.txt')
    writeFileSync(file, original)
    git(repo, 'add', 'f.txt')
    writeFileSync(file, edited)
    const parsed = parseFileDiff(git(repo, 'diff', '--', 'f.txt'))!
    expect(parsed.hunks).toHaveLength(1)
    expect(changeBlocks(parsed.hunks)).toHaveLength(3)
    function apply(index: number, reverse: boolean, cached: boolean): void {
      writeFileSync(join(repo, 'one.patch'), extractHunkPatch(parsed, index, reverse))
      git(repo, 'apply', ...(cached ? ['--cached'] : []), ...(reverse ? ['--reverse'] : []), 'one.patch')
    }
    apply(1, false, true)
    expect(git(repo, 'show', ':f.txt')).toBe(original.replace('c\r\n', ''))
    expect(readFileSync(file, 'utf8')).toBe(edited)
    git(repo, 'add', 'f.txt')
    apply(0, true, true)
    expect(git(repo, 'show', ':f.txt')).toBe(edited.replace('add\r\n', ''))
    apply(2, true, false)
    expect(readFileSync(file, 'utf8')).toBe(edited.replace('end', 'e'))
    expect(git(repo, 'show', ':f.txt')).toBe(edited.replace('add\r\n', ''))
  })

  it('ends at the last line of the file, so git applies the patch', () => {
    const before = 'one\ntwo\nthree\nfour\nfive\n'
    const after = 'one\ntwo\nthree\nfour\nFIVE\n'
    const patch = unifiedPreview('f.txt', before, after)
    expect(patch).toBe(['--- a/f.txt', '+++ b/f.txt', '@@ -2,4 +2,4 @@', ' two', ' three', ' four', '-five', '+FIVE'].join('\n'))

    writeFileSync(join(repo, 'f.txt'), before)
    writeFileSync(join(repo, 'fix.patch'), `${patch}\n`)
    // Throws on a corrupt or non-applying patch.
    git(repo, 'apply', '--check', 'fix.patch')
  })
})

describe('changedLineNumbers', () => {
  it('numbers the new and changed lines of the new text, not the removed ones', () => {
    expect(changedLineNumbers('a\nb\nc\n', 'a\nB\nc\nd\n')).toEqual([2, 4])
    expect(changedLineNumbers('a\nb\nc\n', 'a\nc\n')).toEqual([])
    expect(changedLineNumbers('a\n', 'x\na\n')).toEqual([1])
    expect(changedLineNumbers('same\n', 'same\n')).toEqual([])
  })
})
