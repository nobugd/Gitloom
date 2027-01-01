import type { AnnotatedDiffLine } from '../../../shared/patch'

export interface WordSegment {
  text: string
  changed: boolean
}

export interface DiffMatch {
  rowIndex: number
  start: number
  end: number
}

function append(parts: WordSegment[], text: string, changed: boolean): void {
  if (!text) return
  const last = parts.at(-1)
  if (last?.changed === changed) last.text += text
  else parts.push({ text, changed })
}

// 保留空白和标点的原始位置。行首的 Git 标记不参与比较，由渲染层单独显示。
const TOKEN = /[\p{L}\p{M}\p{N}_]+|\s+|[^\s]/gu

export function computePairedWordDiffs(lines: AnnotatedDiffLine[], onEdit?: (line: number, oldOffset: number, newOffset: number, removed: number, added: number) => void): Map<number, WordSegment[]> {
  const result = new Map<number, WordSegment[]>()
  // 大量小区块也可能累积成昂贵的二次计算。预算用完后仍保留公共前后缀。
  let remainingCells = 2_000_000
  for (let pos = 0; pos < lines.length;) {
    const first = pos
    const hunk = lines[first].hunkIndex
    if (lines[pos].kind !== 'remove') {
      pos++
      continue
    }
    while (lines[pos]?.kind === 'remove' && lines[pos].hunkIndex === hunk) pos++
    const added = pos
    while (lines[pos]?.kind === 'add' && lines[pos].hunkIndex === hunk) pos++
    const count = Math.min(added - first, pos - added)
    if (count > 100) continue

    for (let n = 0; n < count; n++) {
      const before = lines[first + n].text
      const after = lines[added + n].text
      if (before.length > 1000 || after.length > 1000) continue
      const a = before.slice(1).match(TOKEN) ?? []
      const b = after.slice(1).match(TOKEN) ?? []
      let i = 0
      let x = a.length
      let y = b.length
      while (i < x && i < y && a[i] === b[i]) i++
      while (x > i && y > i && a[x - 1] === b[y - 1]) { x--; y-- }
      if (i === x && i === y) continue

      const left: WordSegment[] = []
      const right: WordSegment[] = []
      let oldOffset = 0, newOffset = 0
      function shared(text: string): void {
        if (onEdit) {
          const l = left.at(-1), r = right.at(-1)
          const removed = l?.changed ? l.text.length : 0
          const inserted = r?.changed ? r.text.length : 0
          if (removed || inserted) onEdit(first + n, oldOffset, newOffset, removed, inserted)
          oldOffset += removed + text.length
          newOffset += inserted + text.length
        }
        append(left, text, false)
        append(right, text, false)
      }
      shared(a.slice(0, i).join(''))
      let j = i
      // 只为中间不同的词元构建 LCS 表，从右下角反推，随后按原文顺序输出。
      const width = y - j + 1
      const cells = (x - i + 1) * width
      if (i < x && j < y && cells <= remainingCells) {
        remainingCells -= cells
        const lengths = new Uint16Array(cells)
        const offset = i * width + j
        for (let r = x - 1; r >= i; r--) {
          for (let c = y - 1; c >= j; c--) {
            const k = r * width + c - offset
            lengths[k] = a[r] === b[c] ? 1 + lengths[k + width + 1] : Math.max(lengths[k + width], lengths[k + 1])
          }
        }
        while (i < x && j < y) {
          const k = i * width + j - offset
          if (a[i] === b[j]) { shared(a[i++]); j++ }
          else if (lengths[k + width] >= lengths[k + 1]) append(left, a[i++], true)
          else append(right, b[j++], true)
        }
      }
      append(left, a.slice(i, x).join(''), true)
      append(right, b.slice(j, y).join(''), true)
      shared(a.slice(x).join(''))
      // 只有缩进或零散标点相同的两行，不额外铺满深色背景。
      if (!left.some((part) => !part.changed && /[\p{L}\p{N}_]/u.test(part.text))) continue
      result.set(first + n, left)
      result.set(added + n, right)
    }
  }
  return result
}

export function buildLiteralSearchRegex(query: string, caseSensitive = false): RegExp {
  // 转义后按字面量匹配，直接使用原文偏移，避免 Unicode 大小写转换改变字符串长度。
  return new RegExp(query.replace(/[.*+?^$()|[\]\\]/g, '\\$&'), caseSensitive ? 'gu' : 'giu')
}

export function findDiffMatches(rows: { kind: string; text?: string }[], query: string, caseSensitive = false): DiffMatch[] {
  const matches: DiffMatch[] = []
  if (!query) return matches
  const pattern = buildLiteralSearchRegex(query, caseSensitive)
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const text = rows[rowIndex].text
    if (!text) continue
    pattern.lastIndex = 0
    let match
    while ((match = pattern.exec(text))) {
      matches.push({ rowIndex, start: match.index, end: pattern.lastIndex })
      if (matches.length === 5000) return matches
    }
  }
  return matches
}
