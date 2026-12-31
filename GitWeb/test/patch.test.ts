import { execFileSync } from 'child_process'
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { changeBlocks, extractHunkPatch, parseFileDiff, changedLineNumbers, inlineChangeAt, inlineFileDiff, splitPatchByFile, unifiedPreview } from '../src/shared/patch'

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

  it('keeps distant line changes in a large file local too', () => {
    const before = Array.from({ length: 2400 }, (_, index) => `line ${index + 1}`).join('\n') + '\n'
    const after = before.replace('line 10', 'line 10 changed').replace('line 2390', 'line 2390 changed')
    expect(changedLineNumbers(before, after)).toEqual([10, 2390])
  })
})

describe('inlineFileDiff', () => {
  it('marks added and modified lines and keeps the original text beside them', () => {
    const diff = inlineFileDiff('a\nold\nc\nd\n', 'a\nnew\nc\nadded\nd\n')
    expect(diff?.changeCount).toBe(2)
    expect(diff?.statuses).toEqual(['unchanged', 'modified', 'unchanged', 'added', 'unchanged', 'unchanged'])
    expect(diff?.blocks).toEqual([{ afterRow: 1, lines: [{ number: 2, text: 'old' }], change: 0 }])
    expect(diff && inlineChangeAt(diff, 1)).toMatchObject({ startRow: 1, added: 1, oldStart: 2 })
  })

  it('shows pure deletions at their original position and treats a missing base as a new file', () => {
    const diff = inlineFileDiff('a\nb\nc\n', 'a\nc\n')
    expect(diff?.statuses).toEqual(['unchanged', 'unchanged', 'unchanged'])
    expect(diff?.blocks).toEqual([{ afterRow: 0, lines: [{ number: 2, text: 'b' }], change: 0 }])
    expect(diff && inlineChangeAt(diff, 0)).toMatchObject({ added: 0, oldStart: 2 })

    const added = inlineFileDiff(null, 'one\ntwo\n')
    expect(added?.statuses).toEqual(['added', 'added', 'unchanged'])
    expect(added?.blocks).toEqual([])
    expect(added && inlineChangeAt(added, 0)).toMatchObject({ startRow: 0, added: 2, oldStart: 1 })
  })

  it('returns null when nothing changed', () => {
    expect(inlineFileDiff('same\n', 'same\n')).toBeNull()
    expect(inlineFileDiff(null, '')).toBeNull()
  })

  it('keeps two distant edits in a 2400-line file local', () => {
    const before = Array.from({ length: 2400 }, (_, index) => `line ${index + 1}`).join('\n') + '\n'
    const after = before.replace('line 10', 'line 10 changed').replace('line 2390', 'line 2390 changed')
    const diff = inlineFileDiff(before, after)
    expect(diff?.statuses.filter((status) => status !== 'unchanged')).toEqual(['modified', 'modified'])
    expect(diff?.statuses.indexOf('modified')).toBe(9)
    expect(diff?.statuses.lastIndexOf('modified')).toBe(2389)
    expect(diff?.blocks.map((block) => block.lines.map((line) => line.number))).toEqual([[10], [2390]])
  })
})
