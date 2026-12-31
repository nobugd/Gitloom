import { useT } from '../../lib/i18n'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { classifyFilePreview, imageLimit, imageUrl, readRepoFileBinary } from '../../lib/filePreviewKind'
import { dirname } from '../../lib/path'
import Markdown from '../Markdown'
import CodePreview, { toolbar } from './CodePreview'

interface Props {
  repoPath: string
  filePath: string
  content: string
  truncated?: boolean
  baseContent?: string | null
  onChange?: (text: string) => void
  saving?: boolean
  headerLeft?: ReactNode
  headerRight?: ReactNode
}

export default function MarkdownFilePreview({ repoPath, filePath, content, truncated, baseContent, onChange, saving, headerLeft, headerRight }: Props): JSX.Element {
  const messages = useT()
  const t = messages.topBar.previewTools
  const [mode, setMode] = useState(onChange ? 'source' : 'preview')
  const cache = useRef(new Map<string, Promise<string | null>>())
  useEffect(() => {
    const images = cache.current
    return () => {
      // 请求尚未完成时也登记释放操作，避免快速切换文件泄漏 Blob。
      for (const pending of images.values()) void pending.then((url) => { if (url) URL.revokeObjectURL(url) })
      images.clear()
    }
  }, [])

  const resolveLocalImage = useCallback(async (src: string) => {
    const path = decodeURIComponent(src.split(/[?#]/)[0]).replaceAll('\\', '/')
    if (!path || path.startsWith('/') || /[:\0]/.test(path)) return null
    const parts = dirname(filePath).split(/[\\/]/).filter(Boolean)
    // 解码后逐段处理，禁止 .. 越过仓库根目录。实际文件边界仍由宿主校验。
    for (const part of path.split('/')) {
      if (part === '..') {
        if (!parts.pop()) return null
      } else if (part && part !== '.') parts.push(part)
    }
    const relative = parts.join('/')
    if (classifyFilePreview(relative) !== 'image') return null
    if (!cache.current.has(relative)) {
      cache.current.set(relative, readRepoFileBinary(repoPath, relative, imageLimit).then(imageUrl).catch(() => null))
    }
    return cache.current.get(relative) ?? null
  }, [repoPath, filePath])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={`diff-file-head ${toolbar}`}>
        {headerLeft && <div className="min-w-0 flex-1">{headerLeft}</div>}
        <div className="diff-segmented" role="group">
          {(['preview', 'split', 'source'] as const).map((label) => (
            <button key={label} type="button" aria-pressed={mode === label} onClick={() => setMode(label)}>
              {t[label]}
            </button>
          ))}
        </div>
        {headerRight && (
          <>
            <span className="h-3.5 w-px shrink-0 bg-default-border" aria-hidden />
            {headerRight}
          </>
        )}
      </div>
      <div className="flex min-h-0 flex-1 divide-x divide-default-border">
        <div className={mode === 'preview' ? 'hidden' : 'flex min-w-0 flex-1'}>
          <CodePreview {...{ content, filePath, truncated, baseContent, onChange, saving }} hideToolbar />
        </div>
        {mode !== 'source' && <div className="min-w-0 flex-1 overflow-auto bg-midnight-base">
          <article className="hljs preview-markdown mx-auto max-w-[840px] select-text px-8 py-6 text-body leading-[1.7] text-primary-text [&_img]:max-w-full [&_img]:rounded-md">
            <Markdown text={content} resolveLocalImage={resolveLocalImage} />
          </article>
        </div>}
      </div>
    </div>
  )
}
