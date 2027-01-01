import { diffArrays } from 'diff'

export interface DiffHunk {
  header: string
  lines: string[]
  oldStart: number
  oldCount: number
  newStart: number
  newCount: number
}

export interface ParsedFileDiff {
  oldPath: string
  newPath: string
  preamble: string[]
  hunks: DiffHunk[]
}

export interface AnnotatedDiffLine {
  text: string
  kind: 'add' | 'remove' | 'hunk' | 'meta' | 'context'
  oldLine?: number
  newLine?: number
  hunkIndex?: number
}

const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/

export function parseHunkHeader(header: string): Pick<DiffHunk, 'oldStart' | 'oldCount' | 'newStart' | 'newCount'> | null {
  const match = header.match(HUNK_HEADER)
  if (!match) return null
  return {
    oldStart: Number(match[1]),
    oldCount: match[2] == null ? 1 : Number(match[2]),
    newStart: Number(match[3]),
    newCount: match[4] == null ? 1 : Number(match[4])
  }
}

/**
 * Lines of a text, with the newline that ends the last one not read as an
 * extra empty line: "x\n" is one line, "" is none. Split on LF only — a CR
 * before it is content (a CRLF file), kept so patches still apply.
 */
function splitLines(text: string): string[] {
  if (text === '') return []
  return (text.endsWith('\n') ? text.slice(0, -1) : text).split('\n')
}

export function parseFileDiff(diffText: string): ParsedFileDiff | null {
  // Split on LF only. git terminates every diff line with LF, and a CR before it
  // is file content (a CRLF file committed as-is). Dropping it made every hunk
  // extracted from such a file fail `git apply` with "patch does not apply".
  const lines = splitLines(diffText)
  if (lines.length === 0 || (lines.length === 1 && !lines[0])) return null

  let oldPath = ''
  let newPath = ''
  const preamble: string[] = []
  const hunks: DiffHunk[] = []
  let current: DiffHunk | null = null

  // Remaining pre-/post-image lines declared by the current hunk header. A hunk
  // body ends when both are consumed — without this, a removed line whose text
  // starts with "-- " (a SQL/Lua comment, say) reads as a "--- " file header and
  // gets stolen from the hunk, leaving a body that contradicts its own @@ counts.
  let remainingOld = 0
  let remainingNew = 0

  for (const rawLine of lines) {
    // Headers and metadata never carry content bytes, so they are compared
    // without a stray CR; hunk body lines below keep theirs.
    const line: string = rawLine.startsWith('@@') || !current ? rawLine.replace(/\r$/, '') : rawLine
    if (line.startsWith('@@')) {
      const parsed = parseHunkHeader(line)
      if (!parsed) continue
      current = { header: line, lines: [], ...parsed }
      remainingOld = parsed.oldCount
      remainingNew = parsed.newCount
      hunks.push(current)
      continue
    }
    if (current) {
      // "\ No newline at end of file" belongs to the hunk but counts for neither side.
      if (line.startsWith('\\')) {
        current.lines.push(line)
        continue
      }
      const consumesOld = line.startsWith('-') || line.startsWith(' ') || line === ''
      const consumesNew = line.startsWith('+') || line.startsWith(' ') || line === ''
      if ((consumesOld && remainingOld > 0) || (consumesNew && remainingNew > 0)) {
        current.lines.push(line)
        if (consumesOld) remainingOld--
        if (consumesNew) remainingNew--
        continue
      }
      // Counts exhausted and this line is not a "\ No newline" trailer, so the hunk
      // is over: fall through and let the line be read as the next file's header.
      current = null
    }
    if (line.startsWith('--- ')) {
      oldPath = line.slice(4).replace(/^[ab]\//, '').trim()
      preamble.push(line)
      continue
    }
    if (line.startsWith('+++ ')) {
      newPath = line.slice(4).replace(/^[ab]\//, '').trim()
      preamble.push(line)
      continue
    }
    preamble.push(line)
    const gitMatch = line.match(/^diff --git a\/(.+) b\/(.+)$/)
    if (gitMatch) {
      oldPath = oldPath || gitMatch[1]
      newPath = newPath || gitMatch[2]
    }
  }

  if (hunks.length === 0) return null
  return { oldPath: oldPath || newPath, newPath: newPath || oldPath, preamble, hunks }
}

/** Splits a multi-file patch (git show / stash show -p) into one diff per file. */
export function splitPatchByFile(patch: string): { path: string; diff: string }[] {
  const files: { path: string; diff: string }[] = []
  const lines = patch.split('\n')
  let current: string[] | null = null
  let path = ''
  const flush = (): void => {
    if (current) files.push({ path, diff: current.join('\n') })
  }
  for (const line of lines) {
    // Same path on both sides first, so a name containing " b/" is read whole;
    // the lazy form is only for renames.
    const header = line.match(/^diff --git a\/(.+) b\/\1$/) ?? line.match(/^diff --git a\/(.+?) b\/(.+)$/)
    if (header) {
      flush()
      current = [line]
      path = header[2] ?? header[1]
      continue
    }
    current?.push(line)
  }
  flush()
  return files
}

// Git 会把相距很近的改动合在同一个 @@ 区块中。界面和写入共用原始补丁的
// 连续增删行边界，避免按界面序号操作时连带改动相邻的另一段。
export function changeBlocks(hunks: DiffHunk[]) {
  const blocks: { hunk: DiffHunk; start: number; end: number; side: 'old' | 'new'; line: number }[] = []
  for (const hunk of hunks) {
    let oldLine = hunk.oldStart
    let newLine = hunk.newStart
    for (let i = 0; i < hunk.lines.length;) {
      const start = i
      const before = newLine
      // 无换行标记附属于上一行，不占行号，也不能单独形成可操作区块。
      if (!/^[+-]/.test(hunk.lines[i])) {
        if (!hunk.lines[i].startsWith('\\')) {
          oldLine++
          newLine++
        }
        i++
        continue
      }
      while (i < hunk.lines.length && /^[+\\-]/.test(hunk.lines[i])) {
        if (hunk.lines[i][0] === '-') oldLine++
        if (hunk.lines[i][0] === '+') newLine++
        i++
      }
      // 操作条跟在本段最后一行。纯删除只能锚定左侧的旧行号。
      const added = newLine > before
      blocks.push({ hunk, start, end: i, side: added ? 'new' : 'old', line: (added ? newLine : oldLine) - 1 })
    }
  }
  return blocks
}

export function extractHunkPatch(file: ParsedFileDiff, blockIndex: number, reverse: boolean): string {
  const block = changeBlocks(file.hunks)[blockIndex]
  if (!block) return ''
  const { hunk, start, end } = block
  const preamble = ensureDiffPreamble(file)
  if (file.oldPath === '/dev/null' || file.newPath === '/dev/null') {
    // 新增、删除带有文件级元数据，不能把它们混入局部补丁。
    if (file.hunks.length !== 1 || start !== 0 || end !== hunk.lines.length) return ''
    return [...preamble, hunk.header, ...hunk.lines, ''].join('\n')
  }

  // 正向暂存以索引为基准，反向丢弃/取消暂存以新版本为基准。
  // 未选中的段只保留基准侧作为上下文，包含对应的「末尾无换行」标记。
  const lines: string[] = []
  let omitted = false
  let delta = 0
  for (const [i, line] of hunk.lines.entries()) {
    if (line.startsWith('\\')) {
      if (!omitted) lines.push(line)
      continue
    }
    const selected = i >= start && i < end
    omitted = !selected && line[0] === (reverse ? '-' : '+')
    if (omitted) continue
    if (selected) delta += line[0] === '+' ? 1 : -1
    lines.push(selected ? line : ' ' + line.slice(1))
  }
  const base = reverse ? hunk.newStart : hunk.oldStart
  const oldCount = reverse ? hunk.newCount - delta : hunk.oldCount
  const newCount = oldCount + delta
  const header = !oldCount || !newCount ? hunk.header : `@@ -${base},${oldCount} +${base},${newCount} @@`
  const headers = preamble.filter((line) => !/^(old mode|new mode|index) /.test(line))
  return [...headers, header, ...lines, ''].join('\n')
}

function ensureDiffPreamble(file: ParsedFileDiff): string[] {
  const hasGitHeader = file.preamble.some((line) => line.startsWith('diff --git '))
  const hasMinus = file.preamble.some((line) => line.startsWith('--- '))
  const hasPlus = file.preamble.some((line) => line.startsWith('+++ '))
  if (hasGitHeader && hasMinus && hasPlus) return file.preamble.filter((line) => !line.startsWith('@@'))

  const path = file.newPath || file.oldPath
  const next = file.preamble.filter((line) => !line.startsWith('@@'))
  if (!hasGitHeader) next.unshift(`diff --git a/${path} b/${path}`)
  if (!hasMinus) next.push(`--- a/${file.oldPath || path}`)
  if (!hasPlus) next.push(`+++ b/${file.newPath || path}`)
  return next
}

export function annotateDiff(diffText: string): AnnotatedDiffLine[] {
  const parsed = parseFileDiff(diffText)
  if (!parsed) {
    return diffText.split('\n').map((text) => ({
      text,
      kind: classifyLoose(text)
    }))
  }

  const rows: AnnotatedDiffLine[] = parsed.preamble.map((text) => ({ text, kind: 'meta' as const }))
  parsed.hunks.forEach((hunk, hunkIndex) => {
    rows.push({ text: hunk.header, kind: 'hunk', hunkIndex })
    let oldLine = hunk.oldStart
    let newLine = hunk.newStart
    for (const line of hunk.lines) {
      if (line.startsWith('\\')) {
        // "\ No newline at end of file" — a marker, not a line of either image.
        rows.push({ text: line, kind: 'meta', hunkIndex })
      } else if (line.startsWith('+')) {
        rows.push({ text: line, kind: 'add', newLine, hunkIndex })
        newLine++
      } else if (line.startsWith('-')) {
        rows.push({ text: line, kind: 'remove', oldLine, hunkIndex })
        oldLine++
      } else {
        rows.push({ text: line, kind: 'context', oldLine, newLine, hunkIndex })
        oldLine++
        newLine++
      }
    }
  })
  // Display only: the CR of a CRLF file is kept by the parser for patching.
  for (const row of rows) row.text = row.text.replace(/\r$/, '')
  return rows
}

function classifyLoose(line: string): AnnotatedDiffLine['kind'] {
  if (line.startsWith('@@')) return 'hunk'
  if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff ') || line.startsWith('index ')) return 'meta'
  if (line.startsWith('+')) return 'add'
  if (line.startsWith('-')) return 'remove'
  return 'context'
}

type LineEdit = { kind: 'eq' | 'del' | 'add'; text: string }

export type InlineLineStatus = 'unchanged' | 'added' | 'modified'

export interface InlineDeletedLine {
  number: number
  text: string
}

export interface InlineDeletedBlock {
  /** 0-based current line index after which the original lines are shown; -1 before the first line. */
  afterRow: number
  lines: InlineDeletedLine[]
  /** Index into `changes` for linking a deleted block back to its insertion/replacement change. */
  change: number
}

export interface InlineChange {
  /** 0-based first row in the current content changed by this group. */
  startRow: number
  /** Number of current rows added or replaced; 0 for a pure deletion. */
  added: number
  /** Removed original lines, in their original order. */
  deleted: InlineDeletedLine[]
  /** 1-based line number in the original text where this change starts. */
  oldStart: number
}

export interface InlineFileDiff {
  statuses: InlineLineStatus[]
  blocks: InlineDeletedBlock[]
  changes: InlineChange[]
  changeCount: number
}

/**
 * Line-level edits of `after` against `before` for an inline source view.
 * `statuses` is indexed by the lines of `after.split('\n')`; removed lines keep
 * their original 1-based numbers in `blocks` so they can be rendered as the
 * original content next to the current file.
 */
export function inlineFileDiff(before: string | null, after: string): InlineFileDiff | null {
  const oldLines = before === null ? [] : splitLines(before)
  const newLines = splitLines(after)
  const statuses: InlineLineStatus[] = Array.from({ length: after.split('\n').length }, () => 'unchanged')
  const blocks: InlineDeletedBlock[] = []
  const changes: InlineChange[] = []
  let changeCount = 0
  let oldLine = 1
  let newRow = 0

  const edits = diffLines(oldLines, newLines)
  for (let i = 0; i < edits.length;) {
    // `diffLines` 返回连续编辑；同一组里的删除与新增合成一个修改块。
    const edit = edits[i]
    if (edit.kind === 'eq') {
      oldLine++
      newRow++
      i++
      continue
    }
    changeCount++
    const startRow = newRow
    const oldStart = oldLine
    const deleted: InlineDeletedLine[] = []
    while (i < edits.length && edits[i].kind !== 'eq') {
      const current = edits[i]
      if (current.kind === 'del') {
        deleted.push({ number: oldLine, text: current.text })
        oldLine++
      } else {
        newRow++
      }
      i++
    }
    const added = newRow - startRow
    const changeIndex = changes.length
    changes.push({ startRow, added, deleted, oldStart })
    if (deleted.length > 0) {
      blocks.push({ afterRow: added > 0 ? startRow + added - 1 : startRow - 1, lines: deleted, change: changeIndex })
    }
    if (added > 0) {
      const status: InlineLineStatus = deleted.length > 0 ? 'modified' : 'added'
      for (let row = startRow; row < startRow + added && row < statuses.length; row++) statuses[row] = status
    }
  }

  if (changeCount === 0) return null
  return { statuses, blocks, changes, changeCount }
}

/** The change block a gutter/hover target at this 0-based current row belongs to. */
export function inlineChangeAt(diff: InlineFileDiff, row: number): InlineChange | null {
  if (row === 0 && diff.changes[0]?.startRow === 0) return diff.changes[0]
  let low = 0, high = diff.changes.length
  while (low < high) {
    const mid = (low + high) >>> 1
    const change = diff.changes[mid]
    const first = change.added ? change.startRow : Math.max(0, change.startRow - 1)
    if (row < first) high = mid
    else if (row >= first + Math.max(1, change.added)) low = mid + 1
    else return change
  }
  return null
}

export function unifiedPreview(path: string, before: string, after: string): string {
  if (before === after) return `--- a/${path}\n+++ b/${path}\n@@ arquivo inalterado @@\n`
  const oldLines = splitLines(before)
  const newLines = splitLines(after)
  const edits = diffLines(oldLines, newLines)
  return formatUnified(path, edits)
}

/** 1-based numbers of the lines in `after` that are new or changed since `before`. */
export function changedLineNumbers(before: string, after: string): number[] {
  const numbers: number[] = []
  let line = 0
  for (const edit of diffLines(splitLines(before), splitLines(after))) {
    if (edit.kind === 'del') continue
    line++
    if (edit.kind === 'add') numbers.push(line)
  }
  return numbers
}

function diffLines(a: string[], b: string[]): LineEdit[] {
  if (a.length === 0) return b.map((text) => ({ kind: 'add' as const, text }))
  if (b.length === 0) return a.map((text) => ({ kind: 'del' as const, text }))
  // 线性空间 Myers（diffArrays）：远距离少量修改仍是局部改动，超时只作为
  // 极端完全重写文件的保护，不再按中间段大小把所有行当作替换。
  const changes = diffArrays(a, b, { timeout: 1_000 })
  if (!changes) return [...a.map((text) => ({ kind: 'del' as const, text })), ...b.map((text) => ({ kind: 'add' as const, text }))]
  const edits: LineEdit[] = []
  for (const change of changes) {
    const kind = change.added ? 'add' : change.removed ? 'del' : 'eq'
    for (const text of change.value) edits.push({ kind, text })
  }
  return edits
}

function formatUnified(path: string, edits: LineEdit[]): string {
  const hunks: string[] = [`--- a/${path}`, `+++ b/${path}`]
  const context = 3
  let oldLine = 1
  let newLine = 1
  let i = 0

  while (i < edits.length) {
    while (i < edits.length && edits[i].kind === 'eq') {
      oldLine++
      newLine++
      i++
    }
    if (i >= edits.length) break

    let start = i
    let scan = i
    let eqRun = 0
    while (scan < edits.length) {
      if (edits[scan].kind === 'eq') {
        eqRun++
        if (eqRun > context * 2) break
      } else {
        eqRun = 0
      }
      scan++
    }
    const end = eqRun > context * 2 ? scan - eqRun + context + 1 : edits.length
    start = Math.max(0, start - context)

    let oldCount = 0
    let newCount = 0
    for (let j = start; j < end; j++) {
      if (edits[j].kind !== 'add') oldCount++
      if (edits[j].kind !== 'del') newCount++
    }
    const hunkOld = oldLine - (i - start)
    const hunkNew = newLine - (i - start)
    const body = [`@@ -${hunkOld}${oldCount === 1 ? '' : `,${oldCount}`} +${hunkNew}${newCount === 1 ? '' : `,${newCount}`} @@`]
    for (let j = start; j < end; j++) {
      const edit = edits[j]
      body.push(edit.kind === 'eq' ? ` ${edit.text}` : edit.kind === 'del' ? `-${edit.text}` : `+${edit.text}`)
    }
    hunks.push(body.join('\n'))
    for (let j = i; j < end; j++) {
      if (edits[j].kind !== 'add') oldLine++
      if (edits[j].kind !== 'del') newLine++
    }
    i = end
  }

  return hunks.join('\n')
}
