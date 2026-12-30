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
import { basename } from './path'

const engine = createLowlight(common)
const extra = { powershell, dockerfile, groovy, scala, properties, nginx, cmake, dart }
engine.register(extra)
export const diffHighlighter = highlighter
const diffEngine = diffHighlighter.getHighlighterEngine()
// Diff 包当前自带完整语法表，避免重复注册覆盖已有别名。
for (const [name, grammar] of Object.entries(extra)) {
  if (!diffEngine.registered(name)) diffEngine.register(name, grammar)
}

const languages = new Map<string, string>()
const labels = new Map<string, string>()
// 语法名、显示名、文件后缀共用一张表，特殊文件名优先于后缀。
for (const [lang, label, extensions] of [
  ['yaml', 'YAML', 'yaml yml'], ['java', 'Java', 'java'], ['python', 'Python', 'py pyw'],
  ['typescript', 'TypeScript', 'ts tsx mts cts'], ['javascript', 'JavaScript', 'js jsx mjs cjs'],
  ['rust', 'Rust', 'rs'], ['go', 'Go', 'go'], ['c', 'C', 'c h'], ['cpp', 'C++', 'cpp cc cxx hpp'],
  ['csharp', 'C#', 'cs'], ['kotlin', 'Kotlin', 'kt kts'], ['swift', 'Swift', 'swift'],
  ['ruby', 'Ruby', 'rb gemfile rakefile'], ['php', 'PHP', 'php'], ['sql', 'SQL', 'sql'],
  ['bash', 'Bash', 'sh bash zsh .bashrc .zshrc'], ['powershell', 'PowerShell', 'ps1 psm1'],
  ['json', 'JSON', 'json jsonc'], ['ini', 'INI', 'toml ini conf cfg env .editorconfig cargo.lock'],
  ['properties', 'Properties', 'properties .gitignore .gitattributes'],
  ['xml', 'XML', 'xml svg html htm vue svelte'], ['css', 'CSS', 'css'], ['scss', 'SCSS', 'scss'],
  ['less', 'Less', 'less'], ['markdown', 'Markdown', 'md markdown mdx mkd'],
  ['groovy', 'Groovy', 'gradle groovy jenkinsfile'], ['lua', 'Lua', 'lua'], ['r', 'R', 'r'],
  ['scala', 'Scala', 'scala'], ['dart', 'Dart', 'dart'], ['graphql', 'GraphQL', 'graphql gql'],
  ['diff', 'Diff', 'diff patch'], ['dockerfile', 'Dockerfile', 'dockerfile'],
  ['makefile', 'Makefile', 'makefile mk'], ['cmake', 'CMake', 'cmake cmakelists.txt'],
  ['nginx', 'Nginx', 'nginx.conf'], ['perl', 'Perl', 'pl pm'], ['plaintext', 'Text', 'txt']
]) {
  labels.set(lang, label)
  for (const ext of extensions.split(' ')) languages.set(ext, lang)
}

export function detectLanguageFromPath(filePath: string): string {
  const name = basename(filePath).toLowerCase()
  if (name.startsWith('.env.')) return 'ini'
  if (name.startsWith('dockerfile.')) return 'dockerfile'
  return languages.get(name) ?? languages.get(name.slice(name.lastIndexOf('.') + 1)) ?? 'plaintext'
}

export function languageDisplayName(lang: string): string {
  return labels.get(lang) ?? lang
}

export function highlightCodeLines(code: string, lang: string): ReactNode[] {
  const plain = code.split('\n')
  if (lang === 'plaintext' || !engine.registered(lang) || plain.length > 8000 ||
      code.length > 307200 || new TextEncoder().encode(code).length > 307200) return plain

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
    return split(engine.highlight(lang, code).children)
  } catch {
    return plain
  }
}

export function highlightInlineHast(code: string, lang: string): ReactNode {
  return highlightCodeLines(code, lang.toLowerCase()).map((line, i) =>
    createElement(Fragment, { key: i }, i ? '\n' : '', line)
  )
}
