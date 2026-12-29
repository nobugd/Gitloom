import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { ChevronDown, ChevronUp, FileDiff, Plus, Search, X } from 'lucide-react'
import { annotateDiff, type AnnotatedDiffLine } from '../../../shared/patch'
import { useT } from '../lib/i18n'
import { isOverlayActive } from '../lib/useFocusTrap'
import { computePairedWordDiffs, findDiffMatches, type DiffMatch, type WordSegment } from '../lib/wordDiff'
import EmptyState from './EmptyState'

interface DiffViewerProps {
  diffText: string
  /** The text of a file, not a diff: a line starting with "-" is just that line. */
  raw?: boolean
  hunkMode?: 'stage' | 'unstage' | 'none'
  /** Blocks hunk actions while a previous apply is still in flight. */
  hunkActionsDisabled?: boolean
  onStageHunk?: (hunkIndex: number) => void
  onUnstageHunk?: (hunkIndex: number) => void
  onDiscardHunk?: (hunkIndex: number) => void
  onCommentLine?: (line: number) => void
}

type LineKind = AnnotatedDiffLine['kind']

/**
 * Git's file preamble restates what the header above the diff already shows;
 * only the lines that say something new (mode changes, renames, "Binary files
 * differ") are kept.
 */
const NOISE_META = /^(diff --git |index [0-9a-f]+\.\.|--- |\+\+\+ )/

function isNoise(line: AnnotatedDiffLine): boolean {
  return line.kind === 'meta' && NOISE_META.test(line.text)
}

/** "@@ -12,6 +12,8 @@ function foo()" → the range, and the enclosing context git found. */
function splitHunkHeader(text: string): { range: string; context: string } {
  const match = /^(@@ [^@]+ @@)(.*)$/.exec(text)
  return match ? { range: match[1], context: match[2].trim() } : { range: text, context: '' }
}

function HunkHeaderText({ text }: { text: string }): JSX.Element {
  const { range, context } = splitHunkHeader(text)
  return (
    <span className="flex min-w-0 items-baseline gap-3">
      <span className="shrink-0 text-diff-hunk-ink">{range}</span>
      {context && <span className="truncate text-secondary-text">{context}</span>}
    </span>
  )
}

const VIRTUALIZE_THRESHOLD = 500
const ROW_HEIGHT = 20.15

const LINE_STYLES: Record<LineKind, string> = {
  add: 'bg-success-green-soft text-diff-add-ink',
  remove: 'bg-danger-red-soft text-danger-red',
  hunk: 'bg-command-blue-soft/60 text-diff-hunk-ink',
  meta: 'text-diff-meta-ink',
  context: 'text-secondary-text'
}

// Line-number gutter: tinted one step deeper than the line it belongs to, so
// additions and deletions read as a continuous band down the left edge.
const GUTTER_STYLES: Record<LineKind, string> = {
  add: 'bg-success-green-soft text-diff-add-ink',
  remove: 'bg-danger-red-soft text-danger-red',
  hunk: 'text-diff-hunk-ink',
  meta: 'text-diff-gutter-ink',
  context: 'text-diff-gutter-ink'
}

// 匹配可能横跨多个词元。两个有序列表只向前移动，避免每个词都扫描整行匹配。
function highlight(line: AnnotatedDiffLine, words?: WordSegment[], matches?: DiffMatch[], active?: DiffMatch): ReactNode {
  if (!words && !matches) return line.text || ' '
  const tint = line.kind === 'add' ? 'bg-success-green/25' : 'bg-danger-red/25'
  let offset = 0
  let cursor = 0
  function render(text: string): ReactNode {
    const start = offset
    offset += text.length
    if (!matches || cursor === matches.length) return text
    const parts: ReactNode[] = []
    let pos = start
    while (cursor < matches.length && matches[cursor].start < offset) {
      const hit = matches[cursor]
      if (hit.start > pos) parts.push(line.text.slice(pos, hit.start))
      pos = Math.min(hit.end, offset)
      parts.push(
        <span key={hit.start} data-active-match={hit === active || undefined}
          className={hit === active ? 'bg-warning-amber/40 ring-1 ring-warning-amber' : 'bg-warning-amber/25'}>
          {line.text.slice(Math.max(start, hit.start), pos)}
        </span>
      )
      if (hit.end > offset) break
      cursor++
    }
    if (pos < offset) parts.push(line.text.slice(pos, offset))
    return parts
  }
  if (!words) return render(line.text)
  return [render(line.text[0]), ...words.map((word, index) => (
    <span key={index} className={word.changed ? tint + ' rounded-[2px]' : undefined}>{render(word.text)}</span>
  ))]
}

function DiffLine({
  line,
  children,
  onComment
}: {
  line: AnnotatedDiffLine
  children: ReactNode
  onComment?: (line: number) => void
}): JSX.Element {
  const t = useT().ui
  const commentable = onComment && line.newLine != null && line.kind !== 'remove' && line.kind !== 'hunk' && line.kind !== 'meta'
  if (line.kind === 'hunk') {
    return (
      <div className="diff-hunk-row flex min-w-0 items-center">
        <span className="w-24 shrink-0 select-none" aria-hidden />
        <div className="min-w-0 flex-1 px-4 py-1">
          {children}
        </div>
      </div>
    )
  }
  return (
    <div className={`group flex min-w-0 items-stretch ${LINE_STYLES[line.kind]}`}>
      <span
        className={`flex w-24 shrink-0 select-none border-r border-default-border tabular-nums ${GUTTER_STYLES[line.kind]}`}
        aria-hidden
      >
        {/* 48px per column fits five-digit line numbers at 13px mono. The
            +/- marker already leads line.text, so the gutter adds none. */}
        <span className="w-12 pr-2 text-right">{line.oldLine ?? ''}</span>
        <span className="w-12 pr-2 text-right">{line.newLine ?? ''}</span>
      </span>
      {commentable && (
        <button
          type="button"
          onClick={() => onComment(line.newLine!)}
          className="w-6 shrink-0 text-center text-meta text-tertiary-text opacity-0 hover:text-command-blue group-hover:opacity-100 focus-visible:opacity-100"
          aria-label={t.commentLine(line.newLine!)}
          title={t.commentLine(line.newLine!)}
        >
          <Plus size={11} aria-hidden />
        </button>
      )}
      <div className="min-w-0 flex-1 px-4">{children}</div>
    </div>
  )
}

function HunkToolbar({
  hunkIndex,
  header,
  hunkMode,
  disabled,
  onStageHunk,
  onUnstageHunk,
  onDiscardHunk
}: {
  hunkIndex: number
  header: ReactNode
  hunkMode: 'stage' | 'unstage'
  disabled?: boolean
  onStageHunk?: (hunkIndex: number) => void
  onUnstageHunk?: (hunkIndex: number) => void
  onDiscardHunk?: (hunkIndex: number) => void
}): JSX.Element {
  const t = useT().ui
  const action =
    'diff-hunk-action inline-flex h-6 items-center rounded-pill px-2.5 font-sans text-caption font-medium transition-[background-color,transform,color] duration-100 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50'
  return (
    <div className="diff-hunk-row flex min-w-0 items-center gap-2 pr-2">
      <span className="w-24 shrink-0 select-none" aria-hidden />
      <div className="min-w-0 flex-1 px-4 py-1">
        {header}
      </div>
      <span className="flex shrink-0 items-center gap-1">
        {hunkMode === 'stage' ? (
          <>
            <button type="button" disabled={disabled} onClick={() => onDiscardHunk?.(hunkIndex)} className={`${action} is-danger`}>
              {t.discardHunk}
            </button>
            <button type="button" disabled={disabled} onClick={() => onStageHunk?.(hunkIndex)} className={`${action} is-primary`}>
              {t.stageHunk}
            </button>
          </>
        ) : (
          <button type="button" disabled={disabled} onClick={() => onUnstageHunk?.(hunkIndex)} className={`${action} is-primary`}>
            {t.unstageHunk}
          </button>
        )}
      </span>
    </div>
  )
}

// A flat row list so hunk mode and plain mode share one renderer — and therefore
// one virtualizer. Toolbars are rows like any other line.
function VirtualizedDiff({
  active,
  rows,
  renderRow,
  className
}: {
  active?: DiffMatch
  rows: AnnotatedDiffLine[]
  renderRow: (row: AnnotatedDiffLine, index: number) => JSX.Element
  className: string
}): JSX.Element {
  const parentRef = useRef<HTMLDivElement>(null)
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 20
  })

  useEffect(() => {
    if (active) virtualizer.scrollToIndex(active.rowIndex, { align: 'center' })
  }, [active, virtualizer])

  return (
    <div ref={parentRef} className={className}>
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
        {virtualizer.getVirtualItems().map((virtualRow) => (
          <div
            key={virtualRow.key}
            data-index={virtualRow.index}
            ref={virtualizer.measureElement}
            style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${virtualRow.start}px)` }}
          >
            {renderRow(rows[virtualRow.index], virtualRow.index)}
          </div>
        ))}
      </div>
    </div>
  )
}

function DiffViewer({
  diffText,
  raw = false,
  hunkMode = 'none',
  hunkActionsDisabled = false,
  onStageHunk,
  onUnstageHunk,
  onDiscardHunk,
  onCommentLine
}: DiffViewerProps): JSX.Element {
  const [confirmDiscard, setConfirmDiscard] = useState<number | null>(null)
  const viewer = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState<string | null>(null)
  const [current, setCurrent] = useState(0)
  const messages = useT()
  const t = messages.ui

  // The viewer keeps its place in the tree when another file is selected, so the
  // confirmation bar has to be dropped with the diff it belonged to — otherwise
  // confirming it would discard a hunk of the file the user just left.
  const [diffShown, setDiffShown] = useState(diffText)
  if (diffShown !== diffText) {
    setDiffShown(diffText)
    setCurrent(0)
    setConfirmDiscard(null)
  }

  // 直接用注解行作为虚拟列表和搜索的共同坐标，区块标题原位渲染为工具栏。
  const rows = useMemo<AnnotatedDiffLine[]>(() => raw
    ? diffText.split('\n').map((text) => ({ text: text.replace(/\r$/, ''), kind: 'context' }))
    : annotateDiff(diffText).filter((line) => !isNoise(line)), [diffText, raw])
  const hunkRows = hunkMode !== 'none' && rows.some((row) => row.kind === 'hunk' && row.hunkIndex != null)
  const words = useMemo(() => raw ? undefined : computePairedWordDiffs(rows), [raw, rows])
  const { matches, byRow } = useMemo(() => {
    const matches = findDiffMatches(rows, query ?? '')
    const byRow = new Map<number, DiffMatch[]>()
    for (const hit of matches) {
      const group = byRow.get(hit.rowIndex)
      if (group) group.push(hit)
      else byRow.set(hit.rowIndex, [hit])
    }
    return { matches, byRow }
  }, [rows, query])
  const active = matches[current]
  const virtual = rows.length > VIRTUALIZE_THRESHOLD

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
    window.addEventListener('keydown', onFind)
    return () => window.removeEventListener('keydown', onFind)
  }, [openSearch])

  useEffect(() => {
    if (active && !virtual) viewer.current?.querySelector('[data-active-match]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active, virtual])

  if (!diffText) {
    return (
      <EmptyState icon={FileDiff} title={t.selectFileForDiff} hint={t.selectFileForDiffHint} className="h-full justify-center p-6" />
    )
  }

  const containerClass = hunkRows
    ? 'h-full overflow-auto font-mono text-[13px] leading-[1.55]'
    : 'h-full overflow-auto whitespace-pre font-mono text-[13px] leading-[1.55]'

  const renderRow = (row: AnnotatedDiffLine, index: number): JSX.Element => {
    const hits = byRow.get(index)
    const content = row.kind === 'hunk' && !hits
      ? <HunkHeaderText text={row.text} />
      : highlight(row, words?.get(index), hits, active)
    if (hunkRows && row.kind === 'hunk' && row.hunkIndex != null) {
      const { hunkIndex } = row
      return (
        <div key={`toolbar-${hunkIndex}`}>
          <HunkToolbar
            hunkIndex={hunkIndex}
            header={content}
            hunkMode={hunkMode === 'unstage' ? 'unstage' : 'stage'}
            disabled={hunkActionsDisabled}
            onStageHunk={onStageHunk}
            onUnstageHunk={onUnstageHunk}
            onDiscardHunk={setConfirmDiscard}
          />
          {confirmDiscard === row.hunkIndex && (
            <div className="flex items-center gap-3 bg-danger-red-soft py-1.5 pr-3 pl-[112px] font-sans text-caption text-danger-red">
              {t.discardHunkConfirm}
              <button
                type="button"
                className="underline"
                onClick={() => {
                  onDiscardHunk?.(hunkIndex)
                  setConfirmDiscard(null)
                }}
              >
                {t.discard}
              </button>
              <button type="button" className="text-secondary-text underline" onClick={() => setConfirmDiscard(null)}>
                {messages.common.cancel}
              </button>
            </div>
          )}
        </div>
      )
    }
    return (
      <div key={`line-${index}`} className={hunkRows ? 'whitespace-pre' : undefined}>
        <DiffLine line={row} onComment={onCommentLine}>{content}</DiffLine>
      </div>
    )
  }

  return (
    <div ref={viewer} role="group" data-diff-viewer tabIndex={-1} className="relative flex h-full min-h-0 flex-col outline-none">
      {query === null ? (
        <button type="button" className="btn-ghost absolute left-0 top-0 z-10 size-5 px-0 text-tertiary-text hover:text-primary-text"
          title={t.findInDiff} aria-label={t.findInDiff} onClick={openSearch}>
          <Search size={13} aria-hidden />
        </button>
      ) : (
        <div role="search" className="flex shrink-0 items-center gap-1 border-b border-default-border bg-obsidian-panel px-2 py-1 text-caption text-secondary-text">
          <Search size={14} aria-hidden />
          <input ref={input} value={query} placeholder={t.findInDiff} aria-label={t.findInDiff}
            className="min-w-0 flex-1 bg-transparent px-1 text-primary-text"
            onChange={(e) => { setQuery(e.target.value); setCurrent(0) }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
              e.preventDefault()
              e.stopPropagation()
              jump(e.shiftKey ? -1 : 1)
            }} />
          <span aria-live="polite" className="tabular-nums">{active ? current + 1 : 0} / {matches.length}</span>
          <button type="button" className="btn-ghost size-6 px-0" disabled={!active} title={t.prevMatch} aria-label={t.prevMatch} onClick={() => jump(-1)}>
            <ChevronUp size={14} aria-hidden />
          </button>
          <button type="button" className="btn-ghost size-6 px-0" disabled={!active} title={t.nextMatch} aria-label={t.nextMatch} onClick={() => jump(1)}>
            <ChevronDown size={14} aria-hidden />
          </button>
          <button type="button" className="btn-ghost size-6 px-0" title={t.closeSearch} aria-label={t.closeSearch} onClick={closeSearch}>
            <X size={14} aria-hidden />
          </button>
        </div>
      )}
      {virtual
        ? <VirtualizedDiff rows={rows} active={active} renderRow={renderRow} className={containerClass} />
        : <div className={containerClass}>{rows.map(renderRow)}</div>}
    </div>
  )
}

export default DiffViewer
