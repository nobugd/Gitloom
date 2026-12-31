import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DiffModeEnum, DiffView, SplitSide } from '@git-diff-view/react'
import { ArrowDown, ArrowUp, Columns2, FileDiff, FoldVertical, GitCommitHorizontal, Loader2, Rows3, Search, Space, UnfoldVertical, WholeWord, WrapText } from 'lucide-react'
import { buildDiff } from '../lib/diffModel'
import { useDiffPreferences } from '../lib/diffPreferences'
import { classifyFilePreview } from '../lib/filePreviewKind'
import { useT } from '../lib/i18n'
import { applyPageHighlights, clearPageHighlights } from '../lib/pageFind'
import { findDiffMatches } from '../lib/wordDiff'
import { diffHighlighter } from '../lib/syntaxHighlight'
import { isOverlayActive } from '../lib/useFocusTrap'
import ConfirmDialog from './ConfirmDialog'
import FloatingFindBar from './FloatingFindBar'
import CodePreview, { toolbar } from './preview/CodePreview'
import { ImagePreview, PdfPreview } from './preview/FilePreviewer'

interface DiffViewerProps {
  diffText: string
  raw?: boolean
  filePath?: string
  repoPath?: string | null
  oldContent?: string | null
  newContent?: string | null
  oldLabel?: string
  newLabel?: string
  binary?: boolean
  headerPrefix?: ReactNode
  headerActions?: ReactNode
  hunkMode?: 'stage' | 'unstage' | 'none'
  hunkActionsDisabled?: boolean
  onStageHunk?: (hunkIndex: number) => void
  onUnstageHunk?: (hunkIndex: number) => void
  onDiscardHunk?: (hunkIndex: number) => void
  onCommentLine?: (line: number) => void
}

export default function DiffContent(props: DiffViewerProps): JSX.Element {
  const { diffText, filePath, repoPath, raw } = props
  const { ui, topBar } = useT()
  const binary = props.binary || (!raw && filePath && /^(Binary files .* differ|GIT binary patch)\r?$/m.test(diffText))
  if (binary && filePath && repoPath) {
    const kind = classifyFilePreview(filePath)
    const Preview = kind === 'image' ? ImagePreview : kind === 'pdf' ? PdfPreview : null
    if (Preview) return (
      <div className="flex h-full min-h-0 flex-col bg-midnight-base">
        <Suspense fallback={
          <div className="flex h-full items-center justify-center gap-2 text-caption text-tertiary-text">
            <Loader2 size={14} className="animate-spin" aria-hidden />
            {topBar.loadingFile}
          </div>
        }>
          <Preview
            key={repoPath + '\0' + filePath}
            repoPath={repoPath}
            filePath={filePath}
            headerLeft={
              <div className="flex min-w-0 items-center gap-2">
                {props.headerPrefix}
                <span className="shrink-0 rounded-pill bg-command-blue-soft px-2 py-px text-meta text-command-blue">
                  {ui.diffTools.binary}
                </span>
              </div>
            }
            headerRight={props.headerActions}
          />
        </Suspense>
      </div>
    )
  }
  if (raw && filePath) {
    return <CodePreview content={diffText} filePath={filePath} headerLeft={props.headerPrefix} headerRight={props.headerActions} />
  }
  if (raw || binary) return <pre className="h-full select-text overflow-auto p-4 font-mono text-[13px] leading-[1.68] text-[var(--color-code-ink)]">{diffText || topBar.binaryFilePreview}</pre>
  return <DiffBody key={[repoPath, filePath, props.hunkMode].join('\0')} {...props} />
}

function readTheme(): 'light' | 'dark' {
  return document.documentElement.dataset.theme?.startsWith('light') ? 'light' : 'dark'
}

// 逐行匹配后再映射回文本节点，让一次搜索可以跨越多个语法高亮标签，并排除行号和按钮。
function collectDiffMatches(root: HTMLElement, query: string, sensitive: boolean): Range[] {
  const rows = Array.from(root.querySelectorAll('.diff-line-content-raw, .diff-line-syntax-raw, pre'),
    (element) => ({ element, kind: 'context', text: element.textContent ?? '' }))
  return findDiffMatches(rows, query, sensitive).map(({ rowIndex, start, end }) => {
    const walker = document.createTreeWalker(rows[rowIndex].element, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    let offset = 0
    let node: Node | null
    while ((node = walker.nextNode())) {
      const next = offset + (node.nodeValue?.length ?? 0)
      if (start >= offset && start < next) range.setStart(node, start - offset)
      if (end <= next) {
        range.setEnd(node, end - offset)
        break
      }
      offset = next
    }
    return range
  })
}

function DiffBody({
  diffText, filePath, oldContent, newContent, oldLabel, newLabel, headerPrefix, headerActions, hunkMode = 'none',
  hunkActionsDisabled, onStageHunk, onUnstageHunk, onDiscardHunk, onCommentLine
}: DiffViewerProps): JSX.Element {
  const { ui, common, topBar } = useT()
  const t = ui.diffTools
  const { viewMode, fullContext, highlightWords, ignoreWhitespace, wrapLines } = useDiffPreferences()
  const set = useDiffPreferences.setState
  const split = viewMode === 'split'
  const full = oldContent != null || newContent != null
  const [theme, setTheme] = useState(readTheme)
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(readTheme()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])

  const sections = useMemo(() => buildDiff(diffText, filePath, oldContent, newContent, fullContext, ignoreWhitespace, hunkMode !== 'none'),
    [diffText, filePath, oldContent, newContent, fullContext, ignoreWhitespace, hunkMode])
  const targets = useMemo(() => sections.flatMap((section, index) =>
    section.targets.map((target) => ({ ...target, index }))), [sections])
  const [position, setPosition] = useState(0)
  const [confirm, setConfirm] = useState<number | null>(null)
  const [shown, setShown] = useState(sections)
  // 切换补丁或更改比较选项后，旧的丢弃确认不能作用于新文件。
  if (shown !== sections) {
    setShown(sections)
    setPosition(0)
    setConfirm(null)
  }
  const target = targets[position]
  const viewer = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState<string | null>(null)
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [current, setCurrent] = useState(0)
  const [matches, setMatches] = useState<Range[]>([])

  useEffect(() => {
    if (!target) {
      body.current?.scrollTo(0, 0)
      return
    }
    // 并排视图分列渲染，统一视图使用两个独立行号属性。等待子组件提交布局再定位。
    const frame = requestAnimationFrame(() => {
      const { index, side, line } = target
      const selector = split ? `.diff-line-${side}-num [data-line-num="${line}"]` : `[data-line-${side}-num="${line}"]`
      body.current?.children[index]?.querySelector(selector)?.scrollIntoView({ block: 'center', inline: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [target, split])

  function move(step: number): void {
    setConfirm(null)
    setPosition((position + step + targets.length) % targets.length)
  }

  useEffect(() => {
    const root = body.current
    if (!query || !root) {
      setMatches([])
      return
    }
    // 展开折叠行或切换布局会替换文本节点，旧 Range 随之失效。
    const refresh = () => {
      const ranges = collectDiffMatches(root, query, caseSensitive)
      setMatches(ranges)
      setCurrent((i) => i < ranges.length ? i : 0)
    }
    refresh()
    const observer = new MutationObserver(refresh)
    observer.observe(root, { childList: true, subtree: true, characterData: true })
    return () => observer.disconnect()
  }, [query, caseSensitive])
  useEffect(() => {
    if (!matches.length) return
    applyPageHighlights(matches, current)
    return clearPageHighlights
  }, [matches, current])

  const openSearch = useCallback(() => {
    setQuery((value) => value ?? '')
    input.current?.select()
  }, [])

  const searching = query !== null
  useEffect(() => {
    if (searching) input.current?.focus()
  }, [searching])

  function jump(step: number): void {
    if (matches.length) setCurrent((index) => (index + step + matches.length) % matches.length)
  }

  const closeSearch = useCallback(() => {
    setQuery(null)
    setCurrent(0)
    viewer.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    if (!searching) return
    const root = viewer.current
    if (!root) return
    function onEscape(e: KeyboardEvent): void {
      if (e.isComposing || e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      closeSearch()
    }
    root.addEventListener('keydown', onEscape)
    return () => root.removeEventListener('keydown', onEscape)
  }, [searching, closeSearch])

  useEffect(() => {
    function onFind(e: KeyboardEvent): void {
      if (e.defaultPrevented || e.isComposing || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'f') return
      const root = viewer.current
      if (!root?.getClientRects().length) return
      // 先让有焦点的查看器处理；弹层打开时，后台差异不能抢走快捷键。
      if (!root.contains(document.activeElement) && (isOverlayActive() || document.activeElement?.closest('[data-diff-viewer]'))) return
      e.preventDefault()
      openSearch()
    }
    window.addEventListener('keydown', onFind, true)
    return () => window.removeEventListener('keydown', onFind, true)
  }, [openSearch])

  const handleAddWidgetClick = useCallback(
    (lineNumber: number, side: SplitSide) => {
      if (side === SplitSide.new) onCommentLine?.(lineNumber)
    },
    [onCommentLine]
  )

  // 操作条始终绑定自身段号，与滚动位置和顶部导航互不依赖。
  const extendData = useMemo(() => {
    if (hunkMode === 'none' || ignoreWhitespace || sections.length !== 1) return
    // 组件会忽略值为 0 的扩展行，传入从 1 开始的显示序号。
    const oldFile: Record<number, { data: number }> = {}
    const newFile: Record<number, { data: number }> = {}
    for (const { side, line, hunk } of targets) {
      if (hunk >= 0) (side === 'new' ? newFile : oldFile)[line] = { data: hunk + 1 }
    }
    return { oldFile, newFile }
  }, [hunkMode, ignoreWhitespace, sections, targets])

  const renderActions = useCallback(({ data: number }: { data: number }) => number ? (
    <div className="flex items-center gap-2 bg-obsidian-panel px-2 py-1 font-sans text-caption select-none">
      <span className="text-tertiary-text">{t.hunk} {number}</span>
      {hunkMode === 'stage' ? (
        <>
          <button type="button" className="diff-hunk-action is-primary h-6 rounded-sm px-2"
            disabled={hunkActionsDisabled} onClick={() => onStageHunk?.(number - 1)}>{ui.stageHunk}</button>
          <button type="button" className="diff-hunk-action is-danger h-6 rounded-sm px-2"
            disabled={hunkActionsDisabled} onClick={() => setConfirm(number - 1)}>{ui.discardHunk}</button>
        </>
      ) : (
        <button type="button" className="diff-hunk-action is-primary h-6 rounded-sm px-2"
          disabled={hunkActionsDisabled} onClick={() => onUnstageHunk?.(number - 1)}>{ui.unstageHunk}</button>
      )}
    </div>
  ) : null, [t.hunk, ui, hunkMode, hunkActionsDisabled, onStageHunk, onUnstageHunk])

  return (
    <div ref={viewer} role="group" data-diff-viewer tabIndex={-1} className="relative flex h-full min-h-0 min-w-0 flex-col bg-midnight-base outline-none">
      <div className={`diff-file-head ${toolbar} diff-jb-toolbar`}>
        {headerPrefix && (
          <>
            <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">{headerPrefix}</div>
            <span className="h-3.5 w-px shrink-0 bg-default-border" aria-hidden />
          </>
        )}
        <div className="flex shrink-0 items-center gap-0.5">
          <button type="button" title={t.previous} aria-label={t.previous} disabled={!target} onClick={() => move(-1)}>
            <ArrowUp size={13} aria-hidden />
          </button>
          <span className="min-w-[34px] text-center font-mono text-meta tabular-nums text-secondary-text">
            {target ? `${position + 1}/${targets.length}` : '0/0'}
          </span>
          <button type="button" title={t.next} aria-label={t.next} disabled={!target} onClick={() => move(1)}>
            <ArrowDown size={13} aria-hidden />
          </button>
        </div>

        <span className="h-3.5 w-px shrink-0 bg-default-border" aria-hidden />

        <div className="diff-segmented" role="group" aria-label={t.split}>
          <button type="button" aria-pressed={split} onClick={() => set({ viewMode: 'split' })}>
            <Columns2 size={12} aria-hidden />
            <span>{t.split}</span>
          </button>
          <button type="button" aria-pressed={!split} onClick={() => set({ viewMode: 'unified' })}>
            <Rows3 size={12} aria-hidden />
            <span>{t.unified}</span>
          </button>
        </div>

        <span className="h-3.5 w-px shrink-0 bg-default-border" aria-hidden />

        <div className="flex shrink-0 items-center gap-0.5">
          {full && (
            <button type="button" title={fullContext ? t.collapse : t.full} aria-label={fullContext ? t.collapse : t.full} aria-pressed={fullContext}
              onClick={() => set({ fullContext: !fullContext })}>
              {fullContext ? <FoldVertical size={13} aria-hidden /> : <UnfoldVertical size={13} aria-hidden />}
            </button>
          )}
          <button type="button" title={t.ignore} aria-label={t.ignore} aria-pressed={ignoreWhitespace} onClick={() => set({ ignoreWhitespace: !ignoreWhitespace })}>
            <Space size={13} aria-hidden />
          </button>
          <button type="button" title={t.words} aria-label={t.words} aria-pressed={highlightWords} onClick={() => set({ highlightWords: !highlightWords })}>
            <WholeWord size={13} aria-hidden />
          </button>
          <button type="button" title={topBar.previewTools.wrap} aria-label={topBar.previewTools.wrap} aria-pressed={wrapLines} onClick={() => set({ wrapLines: !wrapLines })}>
            <WrapText size={13} aria-hidden />
          </button>
          <button type="button" title={ui.findInDiff + ' (Ctrl+F)'} aria-label={ui.findInDiff} aria-pressed={searching} onClick={openSearch}>
            <Search size={13} aria-hidden />
          </button>
        </div>

        {!headerPrefix && <span className="min-w-2 flex-1" />}

        {headerActions && (
          <>
            <span className="h-3.5 w-px shrink-0 bg-default-border" aria-hidden />
            <div className="flex shrink-0 items-center gap-1">{headerActions}</div>
          </>
        )}
      </div>

      {hunkMode !== 'none' && ignoreWhitespace && (
        <button type="button" className="shrink-0 bg-command-blue-soft px-3 py-1 text-left text-caption text-command-blue"
          onClick={() => set({ ignoreWhitespace: false })}>{ui.showAllForHunks}</button>
      )}
      <ConfirmDialog open={confirm !== null} danger title={ui.discardHunkConfirm}
        message={`${filePath} · ${t.hunk} ${(confirm ?? 0) + 1}`}
        confirmLabel={ui.discard} cancelLabel={common.cancel} onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm !== null && !hunkActionsDisabled) onDiscardHunk?.(confirm)
          setConfirm(null)
        }} />

      {split && (oldLabel || newLabel) && (
        <div className="grid shrink-0 grid-cols-2 divide-x divide-default-border border-b border-default-border bg-obsidian-panel/60 text-meta text-secondary-text">
          <div className="flex min-w-0 items-center gap-1.5 px-3 py-0.5">
            {oldLabel && (
              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-secondary-text">
                <GitCommitHorizontal size={11} className="text-tertiary-text" aria-hidden />
                {oldLabel}
              </span>
            )}
            {!headerPrefix && filePath && <span className="truncate font-mono text-[11px] text-tertiary-text" title={filePath}>{filePath}</span>}
          </div>
          <div className="flex min-w-0 items-center gap-1.5 px-3 py-0.5">
            {newLabel && (
              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-primary-text">
                <GitCommitHorizontal size={11} className="text-command-blue" aria-hidden />
                {newLabel}
              </span>
            )}
          </div>
        </div>
      )}

      <FloatingFindBar open={searching} query={query ?? ''} inputRef={input}
        onQueryChange={(value) => { setQuery(value); setCurrent(0) }}
        caseSensitive={caseSensitive} onToggleCaseSensitive={() => { setCaseSensitive(!caseSensitive); setCurrent(0) }}
        activeIndex={current} matchCount={matches.length} placeholder={ui.findInDiff}
        onPrev={() => jump(-1)} onNext={() => jump(1)} onClose={closeSearch} className="absolute top-10 right-3 z-20" />

      <div ref={body} className={`diff-jb-body min-h-0 flex-1 select-text overflow-auto ${highlightWords ? '' : 'diff-no-word-highlight'}`}>
        {sections.map(({ name, file, diff }, i) => (
          <section key={i} className={sections.length > 1 ? 'border-b border-default-border' : undefined}>
            {sections.length > 1 && (
              <h3 className="sticky top-0 z-10 flex items-center gap-2 border-b border-default-border bg-obsidian-panel/95 px-3 py-1.5 font-mono text-caption font-medium text-primary-text backdrop-blur-xs">
                <FileDiff size={13} className="shrink-0 text-command-blue" aria-hidden />
                <span className="truncate" title={name}>{name}</span>
              </h3>
            )}
            {file.unifiedLineLength ? (
              <DiffView diffFile={file} registerHighlighter={diffHighlighter} diffViewHighlight
                diffViewMode={split ? DiffModeEnum.Split : DiffModeEnum.Unified}
                diffViewWrap={wrapLines} diffViewTheme={theme} diffViewFontSize={13}
                extendData={extendData} renderExtendLine={extendData ? renderActions : undefined}
                diffViewAddWidget={Boolean(onCommentLine)}
                onAddWidgetClick={onCommentLine ? handleAddWidgetClick : undefined} />
            ) : <pre className="p-4 font-mono text-[13px] leading-[1.68] text-[var(--color-code-ink)]">{diff}</pre>}
          </section>
        ))}
      </div>
    </div>
  )
}
