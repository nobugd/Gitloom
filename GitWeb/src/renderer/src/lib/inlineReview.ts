import type { Text } from '@codemirror/state'
import { diffChars } from 'diff'
import type { InlineChange } from '../../../shared/patch'
import { computePairedWordDiffs } from './wordDiff'

export interface TextSpan { from: number; to: number }
export interface InlineComparison {
  before: TextSpan[][]
  after: TextSpan[][]
  locations: { line: number; before: TextSpan; after: TextSpan }[]
}

// Offsets are UTF-16, as in CodeMirror. Do not split a surrogate pair at a clipping boundary.
export function textBoundary(text: string, index: number): number {
  const code = text.charCodeAt(index)
  return code >= 0xdc00 && code <= 0xdfff ? index - 1 : index
}

// Only compare the active block. A word can itself be a long URL or identifier.
export function compareChange(change: InlineChange, lines: string[]): InlineComparison {
  const result: InlineComparison = { before: [], after: [], locations: [] }
  const count = Math.min(change.added, change.deleted.length)
  if (!count || count > 100) return result
  const current = lines.slice(change.startRow, change.startRow + count)
  function record(line: number, a: number, b: number, n: number, m: number): void {
    const oldSpan = { from: a, to: a + n }
    const newSpan = { from: b, to: b + m }
    if (n) (result.before[line] ??= []).push(oldSpan)
    if (m) (result.after[line] ??= []).push(newSpan)
    result.locations.push({ line, before: oldSpan, after: newSpan })
  }
  function compare(line: number, a: number, b: number, n: number, m: number): void {
    const before = change.deleted[line].text
    const after = current[line]
    let common = 0
    while (common < Math.min(n, m) && before[a + common] === after[b + common]) common++
    common = textBoundary(before, a + common) - a
    while (Math.min(n, m) > common && before[a + n - 1] === after[b + m - 1]) { n--; m-- }
    if (textBoundary(before, a + n) !== a + n) { n++; m++ }
    a += common
    b += common
    n -= common
    m -= common
    // Bound the character comparison by edit distance. Small replacements read better as a unit.
    const parts = Math.min(n, m) > 8 && diffChars(before.slice(a, a + n), after.slice(b, b + m), { maxEditLength: 128 })
    if (!parts) {
      record(line, a, b, n, m)
      return
    }
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]
      if (!part.added && !part.removed) {
        a += part.value.length
        b += part.value.length
        continue
      }
      const removed = part.removed ? part.value.length : 0
      const inserted = part.added ? part.value.length : parts[i + 1]?.added ? parts[++i].value.length : 0
      record(line, a, b, removed, inserted)
      a += removed
      b += inserted
    }
  }
  computePairedWordDiffs([
    ...current.map((_, i) => ({ kind: 'remove' as const, hunkIndex: 0, text: '-' + change.deleted[i].text })),
    ...current.map((text) => ({ kind: 'add' as const, hunkIndex: 0, text: '+' + text }))
  ], compare)
  // The word diff skips very long lines.
  for (const [line, after] of current.entries()) {
    const before = change.deleted[line].text
    if (!result.before[line] && !result.after[line] && before !== after) compare(line, 0, 0, before.length, after.length)
  }
  result.locations.sort((a, b) => a.line - b.line)
  return result
}

export function inlineRestore(doc: Text, change: InlineChange, base: string) {
  const { startRow, added, deleted } = change
  const old = deleted.map((line) => line.text).join('\n')
  const end = startRow + added
  // A final empty line in CodeMirror represents the trailing LF, not another Git line.
  if (end < doc.lines && (end < doc.lines - 1 || doc.line(doc.lines).length)) {
    return { from: doc.line(startRow + 1).from, to: doc.line(end + 1).from, insert: deleted.length ? old + '\n' : '' }
  }
  const from = startRow ? doc.line(startRow).to : 0
  const insert = (startRow && deleted.length ? '\n' : '') + old + (base.endsWith('\n') ? '\n' : '')
  return { from, to: doc.length, insert }
}
