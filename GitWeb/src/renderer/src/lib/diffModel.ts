import { DiffFile, DiffLineType, generateDiffFile } from '@git-diff-view/file'
import { changeBlocks, parseFileDiff, splitPatchByFile, type DiffHunk } from '../../../shared/patch'
import { detectLanguageFromPath, diffHighlighter } from './syntaxHighlight'

// GitHub 只返回 @@ 开头的片段，当前版本的解析器还要求有文件头。
// 只有补丁时没有完整原文，只能比较同一替换块中成对的增删行。
function patchText(path: string, hunks: DiffHunk[], ignoreWhitespace: boolean): string {
  if (!hunks.length) return ''
  const header = '--- a/' + path + '\n+++ b/' + path + '\n'
  return header + hunks.map(({ header, lines }) => {
    if (!ignoreWhitespace) return [header, ...lines].join('\n') + '\n'
    const result = [header]
    for (let i = 0; i < lines.length;) {
      if (!lines[i].startsWith('-')) {
        result.push(lines[i++])
        continue
      }
      const start = i
      while (lines[i]?.startsWith('-')) i++
      const added = i
      while (lines[i]?.startsWith('+')) i++
      const paired = added - start === i - added
      for (let j = start; j < added; j++) {
        const next = lines[added + j - start]
        if (!paired) result.push(lines[j])
        else if (lines[j].slice(1).trim() === next.slice(1).trim()) result.push(' ' + next.slice(1))
        else result.push(lines[j], next)
      }
      if (!paired) for (let j = added; j < i; j++) result.push(lines[j])
    }
    return result.join('\n') + '\n'
  }).join('')
}

function changes(file: DiffFile, hunks: DiffHunk[]) {
  const targets: { side: 'old' | 'new'; line: number; hunk: number }[] = []
  let inChange = false
  // 统一视图和并排视图共用原文件行号。重新生成的差异块可能合并多个 Git 区块，
  // 暂存和丢弃必须始终使用原始补丁的索引，不能使用界面中的差异序号。
  for (let i = 0; i < file.unifiedLineLength; i++) {
    const row = file.getUnifiedLine(i)
    const type = row?.diff?.type
    if (type !== DiffLineType.Add && type !== DiffLineType.Delete) {
      inChange = false
      continue
    }
    const side = type === DiffLineType.Add ? 'new' : 'old'
    const line = side === 'new' ? row.newLineNumber : row.oldLineNumber
    if (!line) continue
    const hunk = hunks.findIndex((h) => side === 'new'
      ? line >= h.newStart && line < h.newStart + h.newCount
      : line >= h.oldStart && line < h.oldStart + h.oldCount)
    if (!inChange || targets.at(-1)?.hunk !== hunk) targets.push({ side, line, hunk })
    inChange = true
  }
  return targets
}

// 只渲染完整差异中的一段行，其余交给虚拟滚动；保留全文行号宽度与语法模板。
export function sliceDiffRows(file: DiffFile, split: boolean, start: number, end: number): DiffFile {
  const bundle = file.getBundle()
  if (split) {
    return DiffFile.createInstance({}, {
      ...bundle,
      splitLeftLines: bundle.splitLeftLines.slice(start, end),
      splitRightLines: bundle.splitRightLines.slice(start, end),
      splitLineLength: end - start,
      splitHunkLines: {},
      unifiedLines: [],
      unifiedLineLength: 0,
      unifiedHunkLines: {}
    })
  }
  return DiffFile.createInstance({}, {
    ...bundle,
    unifiedLines: bundle.unifiedLines.slice(start, end),
    unifiedLineLength: end - start,
    unifiedHunkLines: {},
    splitLeftLines: [],
    splitRightLines: [],
    splitLineLength: 0,
    splitHunkLines: {}
  })
}

export function buildDiff(
  diffText: string, filePath: string | undefined, oldContent: string | null | undefined,
  newContent: string | null | undefined, fullContext: boolean, ignoreWhitespace: boolean, actionable = false
) {
  const full = oldContent != null || newContent != null
  const parts = full ? [] : splitPatchByFile(diffText)
  const sections = parts.length > 1 ? parts : [{ path: filePath || parts[0]?.path, diff: diffText }]
  return sections.map(({ path, diff }) => {
    const parsed = parseFileDiff(diff)
    const name = path || parsed?.newPath || parsed?.oldPath || 'file'
    const hunks = parsed?.hunks ?? []
    const lang = detectLanguageFromPath(name)
    const metadata = { fileName: name, fileLang: lang }
    // 可写视图按 Git 的实际行号排版，不能让前端重新匹配重复行后把按钮挂到另一段。
    const blocks = actionable && !ignoreWhitespace && sections.length === 1 ? changeBlocks(hunks) : []
    let file = full && !blocks.length
      ? generateDiffFile(name, oldContent ?? '', name, newContent ?? '', lang, lang, { ignoreWhitespace })
      : DiffFile.createInstance({
          oldFile: { ...metadata, content: oldContent ?? undefined },
          newFile: { ...metadata, content: newContent ?? undefined },
          hunks: [patchText(name, hunks, ignoreWhitespace)]
        })
    // 没有任何变更时库不会创建可展开的区块，用首行上下文锚定两侧原文。
    if (fullContext && oldContent && newContent && !/^@@ /m.test(file._diffList[0])) {
      file = DiffFile.createInstance({
        oldFile: { ...metadata, content: oldContent },
        newFile: { ...metadata, content: newContent },
        hunks: ['--- a/file\n+++ b/file\n@@ -1 +1 @@\n ' + oldContent.split('\n', 1)[0] + '\n']
      })
    }
    file.init()
    file.initSyntax({ registerHighlighter: diffHighlighter })
    file.buildSplitDiffLines()
    file.buildUnifiedDiffLines()
    if (full && fullContext) {
      file.onAllExpand('split')
      file.onAllExpand('unified')
    }
    const targets = blocks.length
      ? blocks.map(({ side, line }, hunk) => ({ side, line, hunk }))
      : changes(file, hunks)
    return { name, diff, file, hunks, targets }
  })
}

export function packDiff(sections: ReturnType<typeof buildDiff>) {
  return sections.map(({ file, ...section }) => ({
    ...section, lang: file._newFileLang, patches: file._diffList, bundle: file.getBundle()
  }))
}

export function unpackDiff(data: ReturnType<typeof packDiff>, args: Parameters<typeof buildDiff>): ReturnType<typeof buildDiff> {
  return data.map(({ lang, patches, bundle, ...section }) => {
    const metadata = { fileName: section.name, fileLang: lang }
    const file = DiffFile.createInstance({
      oldFile: { ...metadata, content: args[2] }, newFile: { ...metadata, content: args[3] }, hunks: patches
    }, bundle)
    return { ...section, file }
  })
}
