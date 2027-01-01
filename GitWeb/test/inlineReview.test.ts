import { Text } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { compareChange, inlineRestore } from '../src/renderer/src/lib/inlineReview'
import { inlineChangeAt, inlineFileDiff } from '../src/shared/patch'

function restore(before: string, current: string, index = 0): string {
  const change = inlineFileDiff(before, current)!.changes[index]
  const doc = Text.of(current.split('\n'))
  const { from, to, insert } = inlineRestore(doc, change, before)
  return doc.replace(from, to, Text.of(insert.split('\n'))).toString()
}

describe('inline restore', () => {
  it.each([
    ['', 'first\nsecond\n'], ['first\nsecond\n', ''], ['', 'a'], ['a', ''], ['\n', ''], ['', '\n'],
    ['a\nb', 'a'], ['a\nb\n', 'a'], ['a\nb', 'a\n'], ['a', 'a\nb'], ['a', 'a\nb\n'], ['a\n', 'a\nb'],
    ['a\n\n', 'a\n'], ['a\n', 'a\n\n'], ['a\n\nb', 'a\nb'], ['a\nb', 'a\n\nb'],
    ['a\nend', 'b\nc\nend'], ['a\nb\nc\n', 'a\nx'], ['a\nb\nc', 'a\nx\n'],
    ['first\nlast', 'last'], ['last', 'first\nlast'], ['a\n', 'b\n'], ['a\nb', 'a\nb\nc']
  ])('restores %j from %j without an extra empty line', (before, current) => {
    expect(restore(before, current)).toBe(before)
  })

  it('keeps independent edits and the untouched final newline', () => {
    const before = 'one\ntwo\nthree\nfour\nfive\nsix\nseven\n'
    const current = 'ONE\ntwo\nX\nfive\nsix\nSEVEN'
    expect(restore(before, current, 1)).toBe('ONE\ntwo\nthree\nfour\nfive\nsix\nSEVEN')
    expect(restore(before, current, 2)).toBe('ONE\ntwo\nX\nfive\nsix\nseven\n')
  })

  it('can restore either deletion around a single remaining line independently', () => {
    const base = 'above\nkeep\nbelow'
    const diff = inlineFileDiff(base, 'keep')!
    expect(inlineChangeAt(diff, 0)?.deleted[0].text).toBe('above')
    expect(restore(base, 'keep', 0)).toBe('above\nkeep')
    expect(restore(base, 'keep', 1)).toBe('keep\nbelow')
  })
  it('locates modified ranges, deletions and additions with unchanged gaps', () => {
    const diff = inlineFileDiff('0\nold\n2\ngone\n4\n5\n6', '0\na\nb\n2\n4\n5\nnew\n6')!
    expect(diff.statuses.map((_, row) => inlineChangeAt(diff, row)?.oldStart)).toEqual([
      undefined, 2, 2, 4, undefined, undefined, 7, undefined
    ])
  })
})

function fragments(before: string, after: string) {
  const block = inlineFileDiff(before, after)!.changes[0]
  const lines = after.split('\n')
  return compareChange(block, lines).locations.map((item) => [
    block.deleted[item.line].text.slice(item.before.from, item.before.to),
    lines[block.startRow + item.line].slice(item.after.from, item.after.to)
  ])
}

describe('inline comparisons', () => {
  it('locates both distant fragments in a long policy', () => {
    const prefix = `Content-Security-Policy: ${'https://example.org '.repeat(90)}`
    const middle = ' https://assets.example.org '.repeat(60)
    expect(fragments(prefix + '12' + middle + '44;', prefix + '89' + middle + '77;')).toEqual([['12', '89'], ['44', '77']])
  })
  it('keeps offsets in sync across inserted and removed words, identifiers and multiple lines', () => {
    expect(fragments('  let versionA = fn(x, y)\n  return user', '  let versionB = fn(x)\n  return new user'))
      .toEqual([['A', 'B'], [', y', ''], ['', 'new ']])
  })
  it('keeps surrogate pairs intact at a shared prefix and after an insertion', () => {
    const prefix = 'x'.repeat(1500)
    expect(fragments(prefix + '\u{20000}z', prefix + '\u{20001}z')).toEqual([['\u{20000}', '\u{20001}']])
    expect(fragments('value = 1', 'value = 10')).toEqual([['', '0']])
  })
})
