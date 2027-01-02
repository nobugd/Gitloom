import { Suspense, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { WorkingDiff } from '../../../shared/git'
import { useVirtualizer } from '@tanstack/react-virtual'
import { DiffModeEnum, DiffView, SplitSide, type DiffFile } from '@git-diff-view/react'
import { ArrowDown, ArrowUp, Columns2, FileDiff, FoldVertical, GitCommitHorizontal, Loader2, Rows3, Search, Space, UnfoldVertical, WholeWord, WrapText } from 'lucide-react'
import { type buildDiff, sliceDiffRows } from '../lib/diffModel'
import { useDiffModel } from '../lib/useDiffModel'
import { DiffLoading } from './preview/PreviewLoading'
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
  snapshot?: WorkingDiff | null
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

// 大文件完整展开时只挂载视口附近的块，避免一次创建成千上万行 DOM。
const VIRTUAL_CHUNK_ROWS = 60
const VIRTUAL_MIN_ROWS = 400
const VIRTUAL_ROW_ESTIMATE = 22
const NO_VIRTUAL_ROWS: { index: number; key: string; start: number; size: number }[] = []

interface ModelSearchMatch {
  row: number
  side: 'old' | 'new'
  start: number
  end: number
}

function rangeFromText(element: Element, start: number, end: number): Range | null {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  let offset = 0
  let node: Node | null
  while ((node = walker.nextNode())) {
    const next = offset + (node.nodeValue?.length ?? 0)
    if (start >= offset && start < next) range.setStart(node, start - offset)
    if (end <= next) {
      range.setEnd(node, end - offset)
      return range
    }
    offset = next
  }
  return null
}

// 逐行匹配后再映射回文本节点，让一次搜索可以跨越多个语法高亮标签，并排除行号和按钮。
function collectDiffMatches(root: HTMLElement, query: string, sensitive: boolean): Range[] {
  const rows = Array.from(root.querySelectorAll('.diff-line-content-raw, .diff-line-syntax-raw, pre'),
    (element) => ({ element, kind: 'context', text: element.textContent ?? '' }))
  return findDiffMatches(rows, query, sensitive).flatMap(({ rowIndex, start, end }) => {
    const range = rangeFromText(rows[rowIndex].element, start, end)
    return range ? [range] : []
  })
}

const reading = new WeakMap<WorkingDiff, { top: number; left: number; position: number; layout: string }>()

function DiffBody(props: DiffViewerProps): JSX.Element {
  const { fullContext, ignoreWhitespace } = useDiffPreferences()
  const { topBar } = useT()
  const deferred = useDeferredValue(props)
  const { diffText, filePath, oldContent, newContent, hunkMode = 'none' } = props.snapshot ? props : deferred
  const sections = useDiffModel(props.snapshot, [diffText, filePath, oldContent, newContent, fullContext, ignoreWhitespace, hunkMode !== 'none'])
  if (!sections) return <DiffLoading label={topBar.loadingFile} title={props.headerPrefix ?? filePath} />
  return <DiffRows {...props} sections={sections} />
}

function Chunk({ file, index, split, children }: {
  file: DiffFile; index: number; split: boolean; children: (slice: DiffFile) => ReactNode
}): JSX.Element {
  const slice = useMemo(() => {
    const start = index * VIRTUAL_CHUNK_ROWS
    const count = split ? file.splitLineLength : file.unifiedLineLength
    return sliceDiffRows(file, split, start, Math.min(count, start + VIRTUAL_CHUNK_ROWS))
  }, [file, index, split])
  const pendingClear = useRef<{ slice: DiffFile; timer: number } | undefined>(undefined)
  useEffect(() => {
    const current = slice
    if (pendingClear.current?.slice === current) {
      window.clearTimeout(pendingClear.current.timer)
      pendingClear.current = undefined
    }
    return () => {
      const timer = window.setTimeout(() => {
        if (pendingClear.current?.slice === current) pendingClear.current = undefined
        current.clear()
      }, 0)
      pendingClear.current = { slice: current, timer }
    }
  }, [slice])
  return <>{children(slice)}</>
}

function DiffRows({
  snapshot, sections, filePath, oldContent, newContent, oldLabel, newLabel, headerPrefix, headerActions, hunkMode = 'none',
  hunkActionsDisabled, onStageHunk, onUnstageHunk, onDiscardHunk, onCommentLine
}: DiffViewerProps & { sections: ReturnType<typeof buildDiff> }): JSX.Element {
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

  const targets = useMemo(() => sections.flatMap((section, index) =>
    section.targets.map((target) => ({ ...target, index }))), [sections])
  // 折叠、换行与多文件补丁仍用完整视图；搜索从完整模型匹配，不取消分块渲染。
  const canVirtualize = sections.length === 1 && full && fullContext && !wrapLines
  const chunkPlan = useMemo(() => {
    if (!canVirtualize) return null
    const file = sections[0].file
    const rowCount = split ? file.splitLineLength : file.unifiedLineLength
    if (rowCount <= VIRTUAL_MIN_ROWS) return null
    const key = `${file.getId()}:${split ? 's' : 'u'}`
    return { file, rowCount, key, hasSyntax: Boolean(file._getHighlighterName()) }
  }, [canVirtualize, sections, split])
  const layout = `${viewMode}:${fullContext}:${wrapLines}:${ignoreWhitespace}`
  const [saved] = useState(() => snapshot ? reading.get(snapshot) : undefined)
  const [position, setPosition] = useState(() => Math.min(saved?.position ?? 0, Math.max(0, targets.length - 1)))
  const [confirm, setConfirm] = useState<number | null>(null)
  const [shown, setShown] = useState(sections)
  // 切换补丁或更改比较选项后，旧的丢弃确认不能作用于新文件。
  if (shown !== sections) {
    setShown(sections)
    // 补丁升级为完整原文时保持当前差异位置，避免跳回第一处；差异变少时只夹取越界位置。
    setPosition((value) => targets.length ? Math.min(value, targets.length - 1) : 0)
    setConfirm(null)
  }
  const target = targets[position]
  const targetIndex = target?.index
  const targetSide = target?.side
  const targetLine = target?.line
  const viewer = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState<string | null>(null)
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [current, setCurrent] = useState(0)
  const [matches, setMatches] = useState<Range[]>([])
  const [modelMatches, setModelMatches] = useState<ModelSearchMatch[]>([])
  const searching = query !== null
  const searchActive = query !== null && query !== ''
  const virtualized = chunkPlan !== null
  // 虚拟滚动下搜索从完整 DiffFile 模型取行，顺序与完整 DOM 一致（并排先旧后新）。
  const searchRows = useMemo(() => {
    if (!chunkPlan || !searchActive) return null
    const file = chunkPlan.file
    const rows: { kind: 'context'; text: string; row: number; side: 'old' | 'new' }[] = []
    if (split) {
      for (const side of ['old', 'new'] as const) {
        for (let i = 0; i < file.splitLineLength; i++) {
          const line = side === 'old' ? file.getSplitLeftLine(i) : file.getSplitRightLine(i)
          if (!line || line.isHidden || !line.lineNumber) continue
          rows.push({ kind: 'context', text: (line.value ?? '').replace(/\n$/, ''), row: i, side })
        }
      }
    } else {
      for (let i = 0; i < file.unifiedLineLength; i++) {
        const line = file.getUnifiedLine(i)
        if (!line || line.isHidden) continue
        rows.push({ kind: 'context', text: (line.value ?? '').replace(/\n$/, ''), row: i, side: line.newLineNumber && !line.oldLineNumber ? 'new' : 'old' })
      }
    }
    return rows
  }, [chunkPlan, split, searchActive])
  const matchCount = virtualized ? modelMatches.length : matches.length
  const activeModelMatch = virtualized ? modelMatches[current] : undefined
  const virtualizer = useVirtualizer({
    count: chunkPlan ? Math.ceil(chunkPlan.rowCount / VIRTUAL_CHUNK_ROWS) : 0,
    getScrollElement: () => body.current,
    initialOffset: saved?.layout === layout ? saved.top : 0,
    estimateSize: (index) => Math.min(VIRTUAL_CHUNK_ROWS, (chunkPlan?.rowCount ?? 0) - index * VIRTUAL_CHUNK_ROWS) * VIRTUAL_ROW_ESTIMATE,
    getItemKey: (index) => `${chunkPlan?.key}:${index}`,
    overscan: 1
  })
  const virtualRows = virtualized ? virtualizer.getVirtualItems() : NO_VIRTUAL_ROWS
  const mountedChunkKeys = virtualRows.map((row) => row.key).join('|')
  const mountedChunkIndices = virtualRows.map((row) => row.index).join(',')
  const layoutRef = useRef({ sections, chunkPlan })
  layoutRef.current = { sections, chunkPlan }
  const horizontalScroll = useRef(saved?.left ?? 0)
  const restore = useRef(saved?.layout === layout ? saved : undefined)
  useLayoutEffect(() => {
    const root = body.current
    if (!snapshot || !root) return
    return () => {
      const left = root.querySelector('.diff-table-scroll-container')?.scrollLeft ?? horizontalScroll.current
      reading.set(snapshot, { top: root.scrollTop, left, position, layout })
    }
  }, [snapshot, position, layout])

  useEffect(() => {
    if (!virtualized) return
    const root = body.current
    if (!root) return
    function onScroll(event: Event): void {
      const source = event.target as HTMLElement | null
      if (!source?.classList.contains('diff-table-scroll-container')) return
      horizontalScroll.current = source.scrollLeft
      for (const el of root!.querySelectorAll<HTMLElement>('.diff-table-scroll-container')) {
        if (el !== source && el.scrollLeft !== source.scrollLeft) el.scrollLeft = source.scrollLeft
      }
    }
    root.addEventListener('scroll', onScroll, true)
    return () => root.removeEventListener('scroll', onScroll, true)
  }, [virtualized])

  useEffect(() => {
    const root = body.current
    if (!virtualized || !root || !mountedChunkKeys) return
    const left = horizontalScroll.current
    if (!left) return
    for (const el of root.querySelectorAll<HTMLElement>('.diff-table-scroll-container')) {
      if (el.scrollLeft !== left) el.scrollLeft = left
    }
  }, [virtualized, mountedChunkKeys])

  const restoredDeps = useRef<unknown[] | null>(null)
  useEffect(() => {
    const deps = [targetIndex, targetSide, targetLine, split, virtualized, virtualizer]
    if (restoredDeps.current?.every((value, index) => Object.is(value, deps[index]))) return
    restoredDeps.current = null
    if (restore.current) {
      const root = body.current
      if (!root) return
      const { top, left } = restore.current
      root.scrollTop = top
      for (const el of root.querySelectorAll('.diff-table-scroll-container')) el.scrollLeft = left
      restore.current = undefined
      // StrictMode replays this effect without changing dependencies; do not jump to the current change.
      restoredDeps.current = deps
      return
    }
    if (targetIndex === undefined || targetSide === undefined || targetLine === undefined) {
      body.current?.scrollTo(0, 0)
      return
    }
    const { sections: currentSections, chunkPlan: plan } = layoutRef.current
    if (virtualized && plan) {
      const file = currentSections[0]?.file
      if (!file) return
      const side = targetSide === 'old' ? SplitSide.old : SplitSide.new
      const row = split ? file.getSplitLineIndexByLineNumber(targetLine, side) : file.getUnifiedLineIndexByLineNumber(targetLine, side)
      const chunk = Math.max(0, Math.floor(Math.max(0, row) / VIRTUAL_CHUNK_ROWS))
      virtualizer.scrollToIndex(chunk, { align: 'center' })
      let tries = 0
      let frame = requestAnimationFrame(function find() {
        const selector = split ? `.diff-line-${targetSide}-num [data-line-num="${targetLine}"]` : `[data-line-${targetSide}-num="${targetLine}"]`
        const hit = body.current?.querySelector<HTMLElement>(`[data-diff-chunk="${chunk}"] ${selector}`)
        if (hit) {
          hit.scrollIntoView({ block: 'center', inline: 'nearest' })
          return
        }
        if (++tries < 12) frame = requestAnimationFrame(find)
      })
      return () => cancelAnimationFrame(frame)
    }
    // 并排视图分列渲染，统一视图使用两个独立行号属性。等待子组件提交布局再定位。
    const frame = requestAnimationFrame(() => {
      const selector = split ? `.diff-line-${targetSide}-num [data-line-num="${targetLine}"]` : `[data-line-${targetSide}-num="${targetLine}"]`
      body.current?.children[targetIndex]?.querySelector(selector)?.scrollIntoView({ block: 'center', inline: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [targetIndex, targetSide, targetLine, split, virtualized, virtualizer])

  function move(step: number): void {
    setConfirm(null)
    setPosition((position + step + targets.length) % targets.length)
  }

  useEffect(() => {
    if (!query) {
      setMatches((prev) => prev.length ? [] : prev)
      setModelMatches((prev) => prev.length ? [] : prev)
      return
    }
    if (virtualized) {
      if (!searchRows) return
      const hits = findDiffMatches(searchRows, query, caseSensitive).map(({ rowIndex, start, end }) => {
        const row = searchRows[rowIndex]
        return { row: row.row, side: row.side, start, end }
      })
      setMatches((prev) => prev.length ? [] : prev)
      setModelMatches(hits)
      setCurrent((i) => i < hits.length ? i : 0)
      return
    }
    const root = body.current
    if (!root) return
    // 展开折叠行或切换布局会替换文本节点，旧 Range 随之失效。
    const refresh = () => {
      const ranges = collectDiffMatches(root, query, caseSensitive)
      setModelMatches((prev) => prev.length ? [] : prev)
      setMatches(ranges)
      setCurrent((i) => i < ranges.length ? i : 0)
    }
    refresh()
    const observer = new MutationObserver(refresh)
    observer.observe(root, { childList: true, subtree: true, characterData: true })
    return () => observer.disconnect()
  }, [query, caseSensitive, virtualized, searchRows])

  useEffect(() => {
    if (virtualized || !matches.length) return
    applyPageHighlights(matches, current)
    return clearPageHighlights
  }, [virtualized, matches, current])

  useEffect(() => {
    if (!virtualized) return
    if (!query || !modelMatches.length) {
      clearPageHighlights()
      return
    }
    const root = body.current
    if (!root) return
    const mounted = new Set(mountedChunkIndices ? mountedChunkIndices.split(',').map(Number) : [])
    const ranges: Range[] = []
    let activeRange: number | null = null
    const contentCache = new Map<string, HTMLElement | null>()
    for (let index = 0; index < modelMatches.length; index++) {
      const match = modelMatches[index]
      const chunk = Math.floor(match.row / VIRTUAL_CHUNK_ROWS)
      if (!mounted.has(chunk)) continue
      const cacheKey = `${chunk}:${match.side}:${match.row}`
      let content = contentCache.get(cacheKey)
      if (content === undefined) {
        // Each chunk is sliced from row 0, while match.row indexes the full model.
        const rowLine = (match.row % VIRTUAL_CHUNK_ROWS) + 1
        const rowSelector = split
          ? `tr[data-line="${rowLine}"][data-side="${match.side}"]`
          : `tr[data-line="${rowLine}"]`
        const row = root.querySelector<HTMLElement>(`[data-diff-chunk="${chunk}"] ${rowSelector}`)
        content = row?.querySelector<HTMLElement>('.diff-line-content-raw, .diff-line-syntax-raw') ?? null
        contentCache.set(cacheKey, content)
      }
      if (!content) continue
      const range = rangeFromText(content, match.start, match.end)
      if (!range) continue
      if (index === current) activeRange = ranges.length
      ranges.push(range)
    }
    if (!ranges.length) return clearPageHighlights
    applyPageHighlights(ranges, activeRange, false)
    return clearPageHighlights
  }, [virtualized, query, modelMatches, current, split, mountedChunkKeys, mountedChunkIndices])

  useEffect(() => {
    if (!virtualized || !activeModelMatch) return
    const chunk = Math.floor(activeModelMatch.row / VIRTUAL_CHUNK_ROWS)
    virtualizer.scrollToIndex(chunk, { align: 'center' })
    const rowLine = (activeModelMatch.row % VIRTUAL_CHUNK_ROWS) + 1
    const selector = split
      ? `tr[data-line="${rowLine}"][data-side="${activeModelMatch.side}"]`
      : `tr[data-line="${rowLine}"]`
    let tries = 0
    let frame = requestAnimationFrame(function find() {
      const row = body.current?.querySelector<HTMLElement>(`[data-diff-chunk="${chunk}"] ${selector}`)
      if (row) {
        row.scrollIntoView({ block: 'center', inline: 'nearest' })
        return
      }
      if (++tries < 12) frame = requestAnimationFrame(find)
    })
    return () => cancelAnimationFrame(frame)
  }, [virtualized, activeModelMatch, split, virtualizer])

  const openSearch = useCallback(() => {
    setQuery((value) => value ?? '')
    input.current?.select()
  }, [])

  useEffect(() => {
    if (searching) input.current?.focus()
  }, [searching])

  function jump(step: number): void {
    if (matchCount) setCurrent((index) => (index + step + matchCount) % matchCount)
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
        activeIndex={current} matchCount={matchCount} placeholder={ui.findInDiff}
        onPrev={() => jump(-1)} onNext={() => jump(1)} onClose={closeSearch} className="absolute top-10 right-3 z-20" />

      <div ref={body} className={`diff-jb-body min-h-0 flex-1 select-text overflow-auto ${highlightWords ? '' : 'diff-no-word-highlight'}`}>
        {virtualized && chunkPlan ? (
          <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
            {virtualRows.map((row) => {
              return (
                <div key={row.key} data-index={row.index} data-diff-chunk={row.index} ref={virtualizer.measureElement}
                  className="absolute top-0 left-0 w-full"
                  style={{ transform: `translateY(${row.start}px)` }}>
                  <Chunk file={chunkPlan.file} split={split} index={row.index}>{(slice) => (
                    <DiffView diffFile={slice} registerHighlighter={diffHighlighter}
                    diffViewHighlight={chunkPlan.hasSyntax}
                    diffViewMode={split ? DiffModeEnum.Split : DiffModeEnum.Unified}
                    diffViewWrap={false} diffViewTheme={theme} diffViewFontSize={13}
                    extendData={extendData} renderExtendLine={extendData ? renderActions : undefined}
                    diffViewAddWidget={Boolean(onCommentLine)}
                    onAddWidgetClick={onCommentLine ? handleAddWidgetClick : undefined} />
                  )}</Chunk>
                </div>
              )
            })}
          </div>
        ) : sections.map(({ name, file, diff }, i) => (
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
