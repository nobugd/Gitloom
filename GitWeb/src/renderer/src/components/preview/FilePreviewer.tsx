import { lazy, Suspense, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { isOverlayActive } from '../../lib/useFocusTrap'
import { setFileDraft, useFileDrafts } from './FileDraftGuard'
import ConfirmDialog from '../ConfirmDialog'
import { Save, Undo2, ExternalLink, FileClock, FileText, FolderOpen, X } from 'lucide-react'
import { classifyFilePreview, extension, previewIcons } from '../../lib/filePreviewKind'
import { detectLanguageFromPath, languageDisplayName } from '../../lib/syntaxHighlight'
import { useRepoStore } from '../../store/repoStore'
import { useT } from '../../lib/i18n'
import EmptyState from '../EmptyState'
import CodePreview, { toolbar } from './CodePreview'
import PreviewLoading from './PreviewLoading'

const MarkdownFilePreview = lazy(() => import('./MarkdownFilePreview'))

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


export default function FilePreviewer(props: Props): JSX.Element {
  // 文件身份改变时重置滚动、缩放和查找状态，避免展示上一个仓库的内容。
  const [revision, setRevision] = useState(0)
  return <Preview key={props.repoPath + '\0' + props.filePath + '\0' + revision} {...props} reload={() => setRevision((n) => n + 1)} />
}

function Preview({ repoPath, filePath, onClose, reload }: Props & { reload: () => void }): JSX.Element {
  const { topBar: t, common, actions } = useT()
  const key = repoPath + '\0' + filePath
  const pane = useRef<HTMLDivElement>(null)
  const draft = useFileDrafts((state) => state.get(key))
  const [confirm, setConfirm] = useState(false)
  const openFileInsight = useRepoStore((s) => s.openFileInsight)
  const kind = classifyFilePreview(filePath)
  const Icon = previewIcons[kind]
  const binary = kind === 'image' || kind === 'pdf'
  const [original, setOriginal] = useState<string>()
  const [head, setHead] = useState<{ key: string; content: string | null }>()
  const [error, setError] = useState('')
  const [truncated, setTruncated] = useState(false)
  const onOpenDefault = () => void window.api.shell.openPath(repoPath, filePath)
  const props = { repoPath, filePath, onOpenDefault }

  useEffect(() => {
    if (binary) return
    let active = true
    // 切回尚在保存的文件时等写入结束；未保存的草稿必须沿用打开时的原文做冲突检查。
    async function load(): Promise<string> {
      await useFileDrafts.getState().get(key)?.saving
      return useFileDrafts.getState().get(key)?.original ?? window.api.fs.readRepoFile(repoPath, filePath, limit)
    }
    load().then((text) => {
      if (!active) return
      if (text.includes('\0')) return setError(t.binaryFilePreview)
      // 文本接口仅返回字符串，沿用工作台的字节阈值判断截断。
      setTruncated(new TextEncoder().encode(text).length >= limit - 16)
      setOriginal(text)
    }).catch(() => { if (active) setError(t.previewTools.readFailed) })
    return () => { active = false }
  }, [repoPath, filePath, binary, t, key])

  useEffect(() => {
    if (binary) return
    let active = true
    // 工作区原文对比 HEAD，修改过的文件在源码视图里直接标出变更并展示原始行。
    window.api.git.diffFileContents(repoPath, filePath, 'staged').then((diff) => {
      if (!active) return
      if (diff.binary || diff.tooLarge) {
        setHead({ key, content: null })
        return
      }
      const entry = useRepoStore.getState().status?.entries.find((item) => item.path === filePath)
      const isNew = Boolean(entry && (entry.index === '?' || entry.index === 'A' || entry.worktree === '?' || entry.worktree === 'A'))
      setHead({ key, content: diff.oldContent ?? (isNew || diff.newContent !== null ? '' : null) })
    }, () => { if (active) setHead({ key, content: null }) })
    return () => { active = false }
  }, [repoPath, filePath, binary, key])

  // 只让能无损往返的文本进入编辑器。BOM 不参与全选替换，保存时还原原始换行。
  const source = useMemo(() => {
    if (original === undefined || truncated || original.includes('\uFFFD') || /\r(?!\n)/.test(original) ||
        (original.includes('\r\n') && /(^|[^\r])\n/.test(original))) return
    return original.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  }, [original, truncated])
  const content = draft?.value ?? source ?? original
  const onChange = source === undefined || original === undefined ? undefined : (value: string) => {
    setFileDraft(key, value === source ? undefined : { original, value })
  }

  function save(): void {
    if (!draft || draft.saving) return
    const bom = draft.original.startsWith('\uFEFF') ? '\uFEFF' : ''
    const text = bom + (draft.original.includes('\r\n') ? draft.value.replace(/\n/g, '\r\n') : draft.value)
    const saving = useRepoStore.getState().saveWorkingFile(repoPath, filePath, draft.original, text).then(() => {
      setOriginal(text)
      setFileDraft(key)
    }, (err: unknown) => {
      setFileDraft(key, { ...draft, error: err instanceof Error ? err.message : String(err) })
    })
    setFileDraft(key, { ...draft, saving, error: undefined })
  }

  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || isOverlayActive() || !onChange ||
        !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 's') return
    // 不接管隐藏标签或其他输入区（提交说明、聊天框）的快捷键。
    if (!pane.current?.getClientRects().length) return
    if (event.target instanceof HTMLElement && !pane.current.contains(event.target) &&
        (event.target.isContentEditable || event.target.matches('textarea, input'))) return
    event.preventDefault()
    save()
  })
  useEffect(() => {
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  const headerLeft = (
    <div className="flex min-w-0 items-center gap-1.5">
      <Icon size={13} className="shrink-0 text-tertiary-text" aria-hidden />
      <span className="min-w-0 truncate font-mono text-[12px] font-medium text-primary-text" title={filePath}>{filePath}</span>
      {draft && <span className="text-command-blue" aria-hidden>●</span>}
      {truncated && (
        <span className="shrink-0 rounded-pill bg-warning-amber-soft px-1.5 py-px text-meta text-warning-amber">
          {t.truncatedFileNote}
        </span>
      )}
    </div>
  )

  const headerRight = (
    <div className="flex shrink-0 items-center gap-0.5">
      {onChange && (
        <>
          {draft && <button type="button" disabled={!!draft.saving} title={actions.discardTitle} aria-label={actions.discardTitle}
            onClick={() => setConfirm(true)}><Undo2 size={13} aria-hidden /></button>}
          <button type="button" title={common.save + ' (Ctrl+S)'} disabled={!draft || !!draft.saving}
            className="text-command-blue" onClick={save}><Save size={13} aria-hidden />{common.save}</button>
        </>
      )}
      <button type="button" title={t.fileTimeline} aria-label={t.fileTimeline} onClick={() => openFileInsight(filePath)}><FileClock size={13} aria-hidden /></button>
      <button type="button" title={t.showInExplorer} aria-label={t.showInExplorer} onClick={() => void window.api.shell.showItemInFolder(repoPath, filePath)}><FolderOpen size={13} aria-hidden /></button>
      <button type="button" title={t.openFileDefault} aria-label={t.openFileDefault} onClick={onOpenDefault}><ExternalLink size={13} aria-hidden /></button>
      {onClose && <button type="button" title={common.close} aria-label={common.close} onClick={onClose}><X size={13} aria-hidden /></button>}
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
  const edit = { filePath, truncated, onChange, saving: Boolean(draft?.saving), ...chrome }
  const headContent = head?.key === key ? head.content : undefined

  return (
    <div ref={pane} className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-midnight-base">
      <ConfirmDialog open={confirm} danger title={actions.discardTitle} message={filePath}
        confirmLabel={actions.discardConfirm} cancelLabel={actions.keepEditing} onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false)
          setFileDraft(key)
          reload()
        }} />
      {draft?.error && <div role="alert" className="px-4 py-2 text-caption text-danger-red">{draft.error}</div>}
      <Suspense fallback={<>{fallbackBar}<PreviewLoading label={t.loadingFile} /></>}>
        {kind === 'image' ? <ImagePreview {...props} {...chrome} />
          : kind === 'pdf' ? <PdfPreview {...props} {...chrome} />
          : error ? <>{fallbackBar}<PreviewError message={error} onOpenDefault={onOpenDefault} /></>
          : original === undefined || content === undefined ? <>{fallbackBar}<PreviewLoading label={t.loadingFile} /></>
          : kind === 'markdown' ? <MarkdownFilePreview {...edit} repoPath={repoPath} content={content} baseContent={headContent} />
          : <CodePreview {...edit} content={content} baseContent={headContent} />}
      </Suspense>
    </div>
  )
}
