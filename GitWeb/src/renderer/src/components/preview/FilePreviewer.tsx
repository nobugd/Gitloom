import { lazy, Suspense, useEffect, useState } from 'react'
import { ExternalLink, FileClock, FileText, FolderOpen, Loader2, X } from 'lucide-react'
import { classifyFilePreview, extension, previewIcons } from '../../lib/filePreviewKind'
import { detectLanguageFromPath, languageDisplayName } from '../../lib/syntaxHighlight'
import { useRepoStore } from '../../store/repoStore'
import { useT } from '../../lib/i18n'
import EmptyState from '../EmptyState'
import CodePreview, { toolbar } from './CodePreview'
import MarkdownFilePreview from './MarkdownFilePreview'

// 只有实际打开对应文件时才加载 PDF 工作线程及图片解码依赖。
export const ImagePreview = lazy(() => import('./ImagePreview'))
export const PdfPreview = lazy(() => import('./PdfPreview'))
const limit = 512 * 1024

interface Props {
  repoPath: string
  filePath: string
  onClose?: () => void
}

export interface PreviewChromeProps {
  headerLeft?: React.ReactNode
  headerRight?: React.ReactNode
  hideToolbar?: boolean
}

export interface BinaryProps extends Omit<Props, 'onClose'>, PreviewChromeProps {
  onOpenDefault?: () => void
}

export function PreviewError({ message, onOpenDefault }: Pick<BinaryProps, 'onOpenDefault'> & { message: string }): JSX.Element {
  const t = useT().topBar
  return (
    <EmptyState icon={FileText} title={message} className="flex-1 justify-center p-6">
      {onOpenDefault && (
        <button type="button" className="btn-secondary mt-3 h-7 px-3 text-caption" onClick={onOpenDefault}>
          {t.openFileDefault}
        </button>
      )}
    </EmptyState>
  )
}

function PreviewLoading({ label }: { label: string }): JSX.Element {
  return (
    <div className="flex h-full min-h-[160px] flex-1 items-center justify-center gap-2 text-caption text-tertiary-text">
      <Loader2 size={14} className="animate-spin" aria-hidden />
      <span>{label}</span>
    </div>
  )
}

export default function FilePreviewer(props: Props): JSX.Element {
  // 文件身份改变时重置滚动、缩放和查找状态，避免展示上一个仓库的内容。
  return <Preview key={props.repoPath + '\0' + props.filePath} {...props} />
}

function Preview({ repoPath, filePath, onClose }: Props): JSX.Element {
  const t = useT().topBar
  const { close } = useT().common
  const openFileInsight = useRepoStore((s) => s.openFileInsight)
  const kind = classifyFilePreview(filePath)
  const Icon = previewIcons[kind]
  const binary = kind === 'image' || kind === 'pdf'
  const [content, setContent] = useState<string>()
  const [error, setError] = useState('')
  const [truncated, setTruncated] = useState(false)
  const onOpenDefault = () => void window.api.shell.openPath(repoPath, filePath)
  const props = { repoPath, filePath, onOpenDefault }

  useEffect(() => {
    if (binary) return
    let active = true
    window.api.fs.readRepoFile(repoPath, filePath, limit).then((text) => {
      if (!active) return
      if (text.includes('\0')) return setError(t.binaryFilePreview)
      // 文本接口仅返回字符串，沿用工作台的字节阈值判断截断。
      setTruncated(new TextEncoder().encode(text).length >= limit - 16)
      setContent(text)
    }).catch(() => { if (active) setError(t.previewTools.readFailed) })
    return () => { active = false }
  }, [repoPath, filePath, binary, t])

  const headerLeft = (
    <div className="flex min-w-0 items-center gap-1.5">
      <Icon size={13} className="shrink-0 text-tertiary-text" aria-hidden />
      <span className="min-w-0 truncate font-mono text-[12px] font-medium text-primary-text" title={filePath}>{filePath}</span>
      {truncated && (
        <span className="shrink-0 rounded-pill bg-warning-amber-soft px-1.5 py-px text-meta text-warning-amber">
          {t.truncatedFileNote}
        </span>
      )}
    </div>
  )

  const headerRight = (
    <div className="flex shrink-0 items-center gap-0.5">
      <button type="button" title={t.fileTimeline} aria-label={t.fileTimeline} onClick={() => openFileInsight(filePath)}><FileClock size={13} aria-hidden /></button>
      <button type="button" title={t.showInExplorer} aria-label={t.showInExplorer} onClick={() => void window.api.shell.showItemInFolder(repoPath, filePath)}><FolderOpen size={13} aria-hidden /></button>
      <button type="button" title={t.openFileDefault} aria-label={t.openFileDefault} onClick={onOpenDefault}><ExternalLink size={13} aria-hidden /></button>
      {onClose && <button type="button" title={close} aria-label={close} onClick={onClose}><X size={13} aria-hidden /></button>}
    </div>
  )

  const fallbackBar = (
    <div className={`diff-file-head ${toolbar}`}>
      {headerLeft}
      <span className="min-w-2 flex-1" />
      <span className="shrink-0 rounded-sm border border-default-border bg-coal-raised px-1.5 py-0.5 font-mono text-[10.5px] text-secondary-text">
        {binary ? extension(filePath).toUpperCase() : languageDisplayName(detectLanguageFromPath(filePath))}
      </span>
      <span className="h-3.5 w-px shrink-0 bg-default-border" aria-hidden />
      {headerRight}
    </div>
  )

  const chrome = { headerLeft, headerRight }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-midnight-base">
      <Suspense fallback={<>{fallbackBar}<PreviewLoading label={t.loadingFile} /></>}>
        {kind === 'image' ? <ImagePreview {...props} {...chrome} />
          : kind === 'pdf' ? <PdfPreview {...props} {...chrome} />
          : error ? <>{fallbackBar}<PreviewError message={error} onOpenDefault={onOpenDefault} /></>
          : content === undefined ? <>{fallbackBar}<PreviewLoading label={t.loadingFile} /></>
          : kind === 'markdown' ? <MarkdownFilePreview {...{ repoPath, filePath, content, truncated }} {...chrome} />
          : <CodePreview {...{ filePath, content, truncated }} {...chrome} />}
      </Suspense>
    </div>
  )
}
