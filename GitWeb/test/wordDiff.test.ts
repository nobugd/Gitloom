import { describe, expect, it } from 'vitest'
import { computePairedWordDiffs, findDiffMatches } from '../src/renderer/src/lib/wordDiff'
import type { AnnotatedDiffLine } from '../src/shared/patch'

function line(text: string, hunkIndex = 0): AnnotatedDiffLine {
  return { text, hunkIndex, kind: text.startsWith('-') ? 'remove' : 'add' }
}

describe('computePairedWordDiffs', () => {
  it('保留公共前后缀，只标记变化的标识符', () => {
    const parts = computePairedWordDiffs([line('-const old = 1'), line('+const next = 1')])
    for (const [index, name] of ['old', 'next'].entries()) {
      expect(parts.get(index)).toEqual([
        { text: 'const ', changed: false },
        { text: name, changed: true },
        { text: ' = 1', changed: false }
      ])
    }
  })

  it('按顺序配对并保留中间公共词、标点和空白', () => {
    const rows = ['-a(名称, x)', '-foo bar', '+b(名称; y)', '+foo\tbar', '+extra'].map((s) => line(s))
    const parts = computePairedWordDiffs(rows)
    expect([...parts.keys()].sort()).toEqual([0, 1, 2, 3])
    for (const [index, segments] of parts) {
      expect(segments.map((s) => s.text).join('')).toBe(rows[index].text.slice(1))
    }
    expect(parts.get(0)?.filter((s) => s.changed).map((s) => s.text)).toEqual(['a', ',', 'x'])
    expect(parts.get(3)).toContainEqual({ text: '\t', changed: true })
  })

  it('跳过无关行、相同行和跨区块配对', () => {
    expect(computePairedWordDiffs([line('-  alpha()'), line('+  bravo()')]).size).toBe(0)
    expect(computePairedWordDiffs([line('-same'), line('+same')]).size).toBe(0)
    expect(computePairedWordDiffs([line('-same a'), line('+same b', 1)]).size).toBe(0)
  })

  it('限制行长和配对数量，保留边界值', () => {
    const block = (n: number) => [...Array(n).fill(line('-let a')), ...Array(n).fill(line('+let b'))]
    expect(computePairedWordDiffs(block(100)).size).toBe(200)
    expect(computePairedWordDiffs(block(2500)).size).toBe(0)
    expect(computePairedWordDiffs([line('-let ' + 'x'.repeat(996)), line('+let b')]).size).toBe(0)
    expect(computePairedWordDiffs([line('-let ' + 'x'.repeat(995)), line('+let b')]).size).toBe(2)
  })
})

describe('findDiffMatches', () => {
  it('忽略大小写，按原文位置查找同一行和屏幕外的字面量', () => {
    const rows = [...Array.from({ length: 4999 }, () => ({ kind: 'meta' })), line('+İ A.b a.B axb')]
    expect(findDiffMatches(rows, 'a.b')).toEqual([
      { rowIndex: 4999, start: 3, end: 6 },
      { rowIndex: 4999, start: 7, end: 10 }
    ])
    expect(findDiffMatches(rows, '')).toEqual([])
  })

  it('全局最多返回 5000 处匹配', () => {
    const matches = findDiffMatches([line('-x'), line('+' + 'x'.repeat(6000))], 'x')
    expect(matches).toHaveLength(5000)
    expect(matches.at(-1)).toEqual({ rowIndex: 1, start: 4999, end: 5000 })
  })

  it('支持区分大小写匹配', () => {
    const rows = [line('+Alpha alpha ALPHA')]
    expect(findDiffMatches(rows, 'Alpha', false)).toHaveLength(3)
    expect(findDiffMatches(rows, 'Alpha', true)).toEqual([{ rowIndex: 0, start: 1, end: 6 }])
  })
})
