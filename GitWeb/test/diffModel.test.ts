import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { DiffModeEnum, DiffView } from '@git-diff-view/react'
import { describe, expect, it } from 'vitest'
import { buildDiff, packDiff, sliceDiffRows, unpackDiff } from '../src/renderer/src/lib/diffModel'

describe('差异查看器', () => {
  const before = Array.from({ length: 40 }, (_, i) => 'const x = ' + i + '\n').join('')
  const after = before.replace('= 20', '= 99')

  it('完整模式展开两种布局，紧凑模式保留折叠行', () => {
    for (const full of [true, false]) {
      const [{ file, targets }] = buildDiff('', 'a.ts', before, after, full, false)
      expect(file.getSplitLeftLine(0).isHidden).toBe(!full)
      expect(file.getUnifiedLine(0).isHidden).toBe(!full)
      expect(file.getSplitRightLine(39).isHidden).toBe(!full)
      expect(targets).toEqual([{ side: 'old', line: 21, hunk: -1 }])
    }
  })

  it('React 组件复制模型后，两种布局仍能显示首尾行和变更行', () => {
    const [{ file }] = buildDiff('', 'a.ts', before, after, true, false)
    for (const mode of [DiffModeEnum.Split, DiffModeEnum.Unified]) {
      const html = renderToStaticMarkup(createElement(DiffView, { diffFile: file, diffViewMode: mode }))
      const text = html.replace(/<[^>]+>/g, '')
      expect(text).toContain('const x = 0')
      expect(text).toContain('const x = 99')
      expect(text).toContain('const x = 39')
    }
  })

  it('后台模型传输保留语法、区块映射、全文搜索行号和视口切片', () => {
    const args: Parameters<typeof buildDiff> = ['@@ -21 +21 @@\n-const x = 20\n+const x = 99\n', 'a.ts', before, after, true, false, true]
    const source = buildDiff(...args)
    const [{ file, targets }] = unpackDiff(structuredClone(packDiff(source)), args)
    expect(targets).toEqual([{ side: 'new', line: 21, hunk: 0 }])
    expect(file.getNewSyntaxLine(21)).toEqual(source[0].file.getNewSyntaxLine(21))
    expect(sliceDiffRows(file, true, 20, 30).getSplitRightLine(0).value).toContain('99')
    expect(sliceDiffRows(file, false, 20, 30).getUnifiedLine(1).value).toContain('99')
    expect(file.getUnifiedLine(40).value).toContain('39')
  })
  it('忽略全部空白变化时仍可查看完整原文', () => {
    const [{ file, targets }] = buildDiff('', 'a.ts', before, '  ' + before, true, true)
    expect(targets).toEqual([])
    expect(file.getSplitRightLine(0).value).toBe('  const x = 0\n')
    expect(file.getUnifiedLine(39).isHidden).toBe(false)
  })

  it('处理没有文件头的 PR 片段，并保留原行号', () => {
    const [section] = buildDiff('@@ -42 +42 @@\n-a\n+b', 'a.ts', null, null, true, false)
    expect(section.targets).toEqual([{ side: 'old', line: 42, hunk: 0 }])
    expect(section.file.getNewSyntaxLine(42)?.value).toContain('b')
  })

  it('忽略空白后仍指向第二个 Git 区块', () => {
    const patch = '@@ -1 +1 @@\n-const x = 0\n+  const x = 0\n@@ -21 +21 @@\n-const x = 20\n+const x = 99\n'
    for (const full of [true, false]) {
      const [section] = buildDiff(patch, 'a.ts', full ? before : null, full ? '  ' + after : null, true, true)
      expect(section.targets).toEqual([{ side: 'old', line: 21, hunk: 1 }])
    }
  })

  it('同一区块的纯删除和替换分开操作，末尾上下文的无换行标记不产生按钮', () => {
    const patch = '@@ -1,4 +1,3 @@\n-first\n next\n-left\n+right\n last\n\\ No newline at end of file\n'
    for (const full of [true, false]) {
      const [section] = buildDiff(patch, 'a.ts', 'first\nnext\nleft\nlast', 'next\nright\nlast', full, false, true)
      expect(section.targets).toEqual([
        { side: 'old', line: 1, hunk: 0 },
        { side: 'new', line: 2, hunk: 1 }
      ])
      expect(section.file.getSplitRightLine(2).value).toContain('right')
    }
  })

  it('二进制和纯元数据补丁保留原始说明', () => {
    const diff = 'diff --git a/icon.png b/icon.png\nBinary files a/icon.png and b/icon.png differ\n'
    const [section] = buildDiff(diff, undefined, null, null, true, false)
    expect(section.file.unifiedLineLength).toBe(0)
    expect(section.diff).toBe(diff)
  })

  it('按文件拆分补丁，分别识别语言', () => {
    const patch = ['a.ts', 'b.py'].map((name) => 'diff --git a/' + name + ' b/' + name + '\n@@ -1 +1 @@\n-x\n+y\n').join('')
    const sections = buildDiff(patch, undefined, null, null, true, false)
    expect(sections.map((s) => s.file._newFileLang)).toEqual(['typescript', 'python'])
    expect(sections.map((s) => s.targets.length)).toEqual([1, 1])
  })
})
