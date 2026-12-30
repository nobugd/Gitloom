import { basename } from './path'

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
