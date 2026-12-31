import {
  Atom,
  Binary,
  Blocks,
  BookOpen,
  Braces,
  CodeXml,
  Coffee,
  Container,
  Database,
  FileArchive,
  FileAudio,
  FileChartColumn,
  FileCode2,
  FileCog,
  FileImage,
  FileJson,
  FileKey,
  FileLock,
  FileSpreadsheet,
  FileTerminal,
  FileText,
  FileType,
  FileVideo,
  Flame,
  Gem,
  Globe,
  Hash,
  Package,
  Palette,
  Presentation,
  ScrollText,
  Wrench,
  type LucideIcon
} from 'lucide-react'
import { basename } from '../lib/path'
import { extension, IMAGE_EXTENSIONS, MARKDOWN_EXTENSIONS, PDF_EXTENSIONS } from '../lib/filePreviewKind'

interface FileIconSpec {
  icon: LucideIcon
  tone: string
}

const byName: Record<string, FileIconSpec> = {
  dockerfile: { icon: Container, tone: 'text-file-cyan' },
  makefile: { icon: Wrench, tone: 'text-file-orange' },
  license: { icon: ScrollText, tone: 'text-file-neutral' },
  readme: { icon: BookOpen, tone: 'text-file-blue' },
  'package.json': { icon: Package, tone: 'text-file-amber' },
  'package-lock.json': { icon: FileLock, tone: 'text-file-amber' },
  'pnpm-lock.yaml': { icon: FileLock, tone: 'text-file-amber' },
  'yarn.lock': { icon: FileLock, tone: 'text-file-amber' },
  'cargo.toml': { icon: Package, tone: 'text-file-orange' },
  'cargo.lock': { icon: FileLock, tone: 'text-file-orange' },
  'tsconfig.json': { icon: FileCog, tone: 'text-file-blue' },
  'jsconfig.json': { icon: FileCog, tone: 'text-file-amber' },
  '.gitignore': { icon: FileCog, tone: 'text-file-neutral' },
  '.gitattributes': { icon: FileCog, tone: 'text-file-neutral' },
  '.editorconfig': { icon: FileCog, tone: 'text-file-neutral' },
  '.env': { icon: FileKey, tone: 'text-file-green' }
}

const byExtension: Record<string, FileIconSpec> = {
  ts: { icon: FileCode2, tone: 'text-file-blue' },
  mts: { icon: FileCode2, tone: 'text-file-blue' },
  cts: { icon: FileCode2, tone: 'text-file-blue' },
  tsx: { icon: Atom, tone: 'text-file-cyan' },
  jsx: { icon: Atom, tone: 'text-file-cyan' },
  js: { icon: Braces, tone: 'text-file-amber' },
  mjs: { icon: Braces, tone: 'text-file-amber' },
  cjs: { icon: Braces, tone: 'text-file-amber' },
  vue: { icon: Blocks, tone: 'text-file-green' },
  svelte: { icon: Flame, tone: 'text-file-orange' },
  astro: { icon: Blocks, tone: 'text-file-purple' },
  json: { icon: FileJson, tone: 'text-file-amber' },
  jsonc: { icon: FileJson, tone: 'text-file-amber' },
  json5: { icon: FileJson, tone: 'text-file-amber' },
  css: { icon: Palette, tone: 'text-file-pink' },
  scss: { icon: Palette, tone: 'text-file-pink' },
  sass: { icon: Palette, tone: 'text-file-pink' },
  less: { icon: Palette, tone: 'text-file-pink' },
  styl: { icon: Palette, tone: 'text-file-pink' },
  html: { icon: Globe, tone: 'text-file-orange' },
  htm: { icon: Globe, tone: 'text-file-orange' },
  xml: { icon: CodeXml, tone: 'text-file-orange' },
  plist: { icon: CodeXml, tone: 'text-file-orange' },
  zip: { icon: FileArchive, tone: 'text-file-amber' },
  tar: { icon: FileArchive, tone: 'text-file-amber' },
  gz: { icon: FileArchive, tone: 'text-file-amber' },
  tgz: { icon: FileArchive, tone: 'text-file-amber' },
  bz2: { icon: FileArchive, tone: 'text-file-amber' },
  xz: { icon: FileArchive, tone: 'text-file-amber' },
  '7z': { icon: FileArchive, tone: 'text-file-amber' },
  rar: { icon: FileArchive, tone: 'text-file-amber' },
  mp4: { icon: FileVideo, tone: 'text-file-purple' },
  mov: { icon: FileVideo, tone: 'text-file-purple' },
  webm: { icon: FileVideo, tone: 'text-file-purple' },
  mkv: { icon: FileVideo, tone: 'text-file-purple' },
  avi: { icon: FileVideo, tone: 'text-file-purple' },
  m4v: { icon: FileVideo, tone: 'text-file-purple' },
  mp3: { icon: FileAudio, tone: 'text-file-purple' },
  wav: { icon: FileAudio, tone: 'text-file-purple' },
  ogg: { icon: FileAudio, tone: 'text-file-purple' },
  flac: { icon: FileAudio, tone: 'text-file-purple' },
  m4a: { icon: FileAudio, tone: 'text-file-purple' },
  aac: { icon: FileAudio, tone: 'text-file-purple' },
  yml: { icon: FileCog, tone: 'text-file-amber' },
  yaml: { icon: FileCog, tone: 'text-file-amber' },
  toml: { icon: FileCog, tone: 'text-file-orange' },
  ini: { icon: FileCog, tone: 'text-file-amber' },
  conf: { icon: FileCog, tone: 'text-file-amber' },
  cfg: { icon: FileCog, tone: 'text-file-amber' },
  env: { icon: FileKey, tone: 'text-file-green' },
  properties: { icon: FileCog, tone: 'text-file-amber' },
  sh: { icon: FileTerminal, tone: 'text-file-green' },
  bash: { icon: FileTerminal, tone: 'text-file-green' },
  zsh: { icon: FileTerminal, tone: 'text-file-green' },
  fish: { icon: FileTerminal, tone: 'text-file-green' },
  bat: { icon: FileTerminal, tone: 'text-file-green' },
  cmd: { icon: FileTerminal, tone: 'text-file-green' },
  ps1: { icon: FileTerminal, tone: 'text-file-green' },
  sql: { icon: Database, tone: 'text-file-cyan' },
  sqlite: { icon: Database, tone: 'text-file-cyan' },
  db: { icon: Database, tone: 'text-file-cyan' },
  py: { icon: FileCode2, tone: 'text-file-green' },
  rs: { icon: Wrench, tone: 'text-file-orange' },
  go: { icon: FileCode2, tone: 'text-file-cyan' },
  java: { icon: Coffee, tone: 'text-file-orange' },
  kt: { icon: Coffee, tone: 'text-file-orange' },
  kts: { icon: Coffee, tone: 'text-file-orange' },
  scala: { icon: Coffee, tone: 'text-file-orange' },
  groovy: { icon: Coffee, tone: 'text-file-orange' },
  c: { icon: Hash, tone: 'text-file-cyan' },
  h: { icon: Hash, tone: 'text-file-cyan' },
  cc: { icon: Hash, tone: 'text-file-cyan' },
  cpp: { icon: Hash, tone: 'text-file-cyan' },
  cxx: { icon: Hash, tone: 'text-file-cyan' },
  hpp: { icon: Hash, tone: 'text-file-cyan' },
  hh: { icon: Hash, tone: 'text-file-cyan' },
  cs: { icon: FileCode2, tone: 'text-file-purple' },
  rb: { icon: Gem, tone: 'text-file-red' },
  php: { icon: FileCode2, tone: 'text-file-purple' },
  swift: { icon: FileCode2, tone: 'text-file-orange' },
  dart: { icon: FileCode2, tone: 'text-file-cyan' },
  lua: { icon: FileCode2, tone: 'text-file-purple' },
  r: { icon: FileChartColumn, tone: 'text-file-blue' },
  graphql: { icon: FileCode2, tone: 'text-file-pink' },
  gql: { icon: FileCode2, tone: 'text-file-pink' },
  proto: { icon: FileCode2, tone: 'text-file-purple' },
  csv: { icon: FileSpreadsheet, tone: 'text-file-green' },
  tsv: { icon: FileSpreadsheet, tone: 'text-file-green' },
  xls: { icon: FileSpreadsheet, tone: 'text-file-green' },
  xlsx: { icon: FileSpreadsheet, tone: 'text-file-green' },
  ods: { icon: FileSpreadsheet, tone: 'text-file-green' },
  doc: { icon: ScrollText, tone: 'text-file-blue' },
  docx: { icon: ScrollText, tone: 'text-file-blue' },
  odt: { icon: ScrollText, tone: 'text-file-blue' },
  rtf: { icon: ScrollText, tone: 'text-file-blue' },
  ppt: { icon: Presentation, tone: 'text-file-orange' },
  pptx: { icon: Presentation, tone: 'text-file-orange' },
  odp: { icon: Presentation, tone: 'text-file-orange' },
  txt: { icon: FileText, tone: 'text-file-neutral' },
  text: { icon: FileText, tone: 'text-file-neutral' },
  log: { icon: FileText, tone: 'text-file-neutral' },
  lock: { icon: FileLock, tone: 'text-file-amber' },
  exe: { icon: Binary, tone: 'text-file-neutral' },
  dll: { icon: Binary, tone: 'text-file-neutral' },
  so: { icon: Binary, tone: 'text-file-neutral' },
  dylib: { icon: Binary, tone: 'text-file-neutral' },
  bin: { icon: Binary, tone: 'text-file-neutral' },
  o: { icon: Binary, tone: 'text-file-neutral' },
  obj: { icon: Binary, tone: 'text-file-neutral' },
  class: { icon: Binary, tone: 'text-file-neutral' },
  jar: { icon: Binary, tone: 'text-file-neutral' },
  wasm: { icon: Binary, tone: 'text-file-purple' },
  woff: { icon: FileType, tone: 'text-file-purple' },
  woff2: { icon: FileType, tone: 'text-file-purple' },
  ttf: { icon: FileType, tone: 'text-file-purple' },
  otf: { icon: FileType, tone: 'text-file-purple' },
  eot: { icon: FileType, tone: 'text-file-purple' }
}

const fallback: FileIconSpec = { icon: FileText, tone: 'text-file-neutral' }

export function fileIconFor(path: string): FileIconSpec {
  const name = basename(path).toLowerCase()
  if (name === 'dockerfile' || name.startsWith('dockerfile.')) return byName.dockerfile
  if (name === '.env' || name.startsWith('.env.')) return byName['.env']
  const named = byName[name]
  if (named) return named
  const ext = extension(path)
  if (MARKDOWN_EXTENSIONS.has(ext)) return { icon: BookOpen, tone: 'text-file-blue' }
  if (PDF_EXTENSIONS.has(ext)) return { icon: FileText, tone: 'text-file-red' }
  if (IMAGE_EXTENSIONS.has(ext)) {
    return ext === 'svg'
      ? { icon: Palette, tone: 'text-file-cyan' }
      : { icon: FileImage, tone: 'text-file-green' }
  }
  return byExtension[ext] ?? fallback
}

export default function FileTypeIcon({
  path,
  size = 13,
  strokeWidth = 1.75,
  className
}: {
  path: string
  size?: number
  strokeWidth?: number
  className?: string
}): JSX.Element {
  const { icon: Icon, tone } = fileIconFor(path)
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden className={`shrink-0 ${tone}${className ? ` ${className}` : ''}`} />
}
