import { createElement, Fragment, type ReactNode } from 'react'
import type { RootContent } from 'hast'
import { common, createLowlight } from 'lowlight'
import { highlighter } from '@git-diff-view/lowlight'
import powershell from 'highlight.js/lib/languages/powershell'
import dockerfile from 'highlight.js/lib/languages/dockerfile'
import groovy from 'highlight.js/lib/languages/groovy'
import scala from 'highlight.js/lib/languages/scala'
import properties from 'highlight.js/lib/languages/properties'
import nginx from 'highlight.js/lib/languages/nginx'
import cmake from 'highlight.js/lib/languages/cmake'
import dart from 'highlight.js/lib/languages/dart'
export { detectLanguageFromPath, languageDisplayName } from './fileLanguage'

const engine = createLowlight(common)
const extra = { powershell, dockerfile, groovy, scala, properties, nginx, cmake, dart }
engine.register(extra)
export const diffHighlighter = highlighter
const diffEngine = diffHighlighter.getHighlighterEngine()
// Diff 包当前自带完整语法表，避免重复注册覆盖已有别名。
for (const [name, grammar] of Object.entries(extra)) {
  if (!diffEngine.registered(name)) diffEngine.register(name, grammar)
}

// 预览和编辑共用语法规则、体积限制及失败降级，编辑器只把标记转换为文档区间。
export function highlightTree(code: string, lang: string, lineCount: number): RootContent[] | null {
  if (lang === 'plaintext' || !engine.registered(lang) || lineCount > 8000 ||
      code.length > 307200 || new TextEncoder().encode(code).length > 307200) return null
  try {
    return engine.highlight(lang, code).children
  } catch {
    return null
  }
}

export function highlightCodeLines(code: string, lang: string): ReactNode[] {
  const plain = code.split('\n')
  const tree = highlightTree(code, lang, plain.length)
  if (!tree) return plain

  // 先解析整份源码，再逐层按换行拆开节点。跨行注释和字符串在每行保留完整父级样式。
  function split(nodes: RootContent[]): ReactNode[][] {
    const rows: ReactNode[][] = [[]]
    for (const node of nodes) {
      if (node.type === 'text') {
        node.value.split('\n').forEach((part, i) => {
          if (i) rows.push([])
          if (part) rows[rows.length - 1].push(part)
        })
      } else if (node.type === 'element') {
        const classes = node.properties.className
        const className = Array.isArray(classes) ? classes.join(' ') : undefined
        split(node.children).forEach((children, i) => {
          if (i) rows.push([])
          const row = rows[rows.length - 1]
          if (children.length) row.push(createElement('span', { className, key: row.length }, children))
        })
      }
    }
    return rows
  }
  try {
    return split(tree)
  } catch {
    return plain
  }
}

export function highlightInlineHast(code: string, lang: string): ReactNode {
  return highlightCodeLines(code, lang.toLowerCase()).map((line, i) =>
    createElement(Fragment, { key: i }, i ? '\n' : '', line)
  )
}
