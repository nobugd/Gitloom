import { getT } from './i18n'
import { BookOpen, FileCode2, FileText, Image } from 'lucide-react'
import { basename } from './path'
import { detectLanguageFromPath } from './syntaxHighlight'

export type FilePreviewKind = 'markdown' | 'image' | 'pdf' | 'code' | 'text'
export const previewIcons = { image: Image, markdown: BookOpen, pdf: FileText, code: FileCode2, text: FileText }
export const IMAGE_EXTENSIONS = new Set('png jpg jpeg gif webp svg bmp ico avif apng tif tiff jfif pjpeg pjp'.split(' '))
export const MARKDOWN_EXTENSIONS = new Set(['md', 'markdown', 'mdx', 'mkd'])
export const PDF_EXTENSIONS = new Set(['pdf'])

export function extension(path: string): string {
  const name = basename(path).toLowerCase()
  return name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : ''
}

export function classifyFilePreview(filePath: string): FilePreviewKind {
  const ext = extension(filePath)
  if (IMAGE_EXTENSIONS.has(ext)) return 'image'
  if (MARKDOWN_EXTENSIONS.has(ext)) return 'markdown'
  if (PDF_EXTENSIONS.has(ext)) return 'pdf'
  return detectLanguageFromPath(filePath) === 'plaintext' ? 'text' : 'code'
}

export function isTiffPath(filePath: string): boolean {
  return ['tif', 'tiff'].includes(extension(filePath))
}

export function isSvgPath(filePath: string): boolean {
  return extension(filePath) === 'svg'
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const unit = Math.min(3, Math.floor(Math.log2(bytes) / 10))
  return `${(bytes / 1024 ** unit).toFixed(1)} ${['B', 'KB', 'MB', 'GB'][unit]}`
}

// 只向界面传递预览模块产生的本地化提示，底层解析器错误由对应视图概括。
export class PreviewReadError extends Error {}

export const imageLimit = 25 * 1024 * 1024

// 集中兼容尚未提供二进制接口的宿主，超限时不为 Base64 再分配解码缓冲区。
export async function readRepoFileBinary(repoPath: string, filePath: string, maxBytes?: number) {
  const fs = window.api.fs
  if (!fs.readRepoFileBinary) throw new PreviewReadError(getT().topBar.previewTools.unsupported)
  const { base64, mimeType, size, tooLarge } = await fs.readRepoFileBinary(repoPath, filePath, maxBytes)
  if (tooLarge || (maxBytes && size > maxBytes)) throw new PreviewReadError(`${getT().topBar.previewTools.tooLarge} (${formatByteSize(size)})`)
  const raw = atob(base64)
  const data = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) data[i] = raw.charCodeAt(i)
  return { data, size, mimeType: isSvgPath(filePath) ? 'image/svg+xml' : mimeType }
}

export function imageUrl({ data, mimeType }: Awaited<ReturnType<typeof readRepoFileBinary>>): string {
  return URL.createObjectURL(new Blob([data], { type: mimeType }))
}
