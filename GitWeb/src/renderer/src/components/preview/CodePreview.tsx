import { useT } from '../../lib/i18n'
import { lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, ChevronUp, Copy, FileDiff, Search, WrapText } from 'lucide-react'
import type { EditorView } from '@codemirror/view'
import type { CodeEditorHandle } from './CodeEditor'
import InlineChangePreview, { markedText } from './InlineChangePreview'
import { compareChange } from '../../lib/inlineReview'
import { useVirtualizer } from '@tanstack/react-virtual'
import { highlightCodeLines, detectLanguageFromPath, languageDisplayName } from '../../lib/syntaxHighlight'
import { isOverlayActive } from '../../lib/useFocusTrap'
import { inlineFileDiff, inlineChangeAt, type InlineChange, type InlineFileDiff } from '../../../../shared/patch'
import FloatingFindBar from '../FloatingFindBar'
import CodeMinimap from './CodeMinimap'

const CodeEditor = lazy(() => import('./CodeEditor'))

export const toolbar = 'flex min-h-[34px] shrink-0 items-center gap-1.5 overflow-x-auto whitespace-nowrap border-b border-default-border bg-obsidian-panel px-2.5 py-1 text-caption text-secondary-text [&_button]:inline-flex [&_button]:items-center [&_button]:justify-center [&_button]:gap-1 [&_button]:rounded-sm [&_button]:px-1.5 [&_button]:py-1 [&_button]:transition-colors [&_button:hover:not(:disabled)]:bg-hover-overlay [&_button:hover:not(:disabled)]:text-primary-text [&_button[aria-pressed=true]]:bg-command-blue-soft [&_button[aria-pressed=true]]:text-command-blue [&_button:disabled]:cursor-not-allowed [&_button:disabled]:opacity-40'

interface Props {
  content: string
  filePath: string
  truncated?: boolean
  /** HEAD content of the working file; undefined while unknown, null when unavailable. */
  baseContent?: string | null
  headerLeft?: ReactNode
  headerRight?: ReactNode
  hideToolbar?: boolean
  onChange?: (text: string) => void
  saving?: boolean
}

interface Review {
  diff: InlineFileDiff
  change: InlineChange
  row: number
  pointerY?: number
  scroller: HTMLElement
  editor?: EditorView
  pinned: boolean
}

const gutterSelector = '.cm-lineNumbers [class*="cm-inline-diff-gutter-"], [data-review-row]'

function normalizeLineEndings(text: string): string {
  return text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
}

export default function CodePreview({ content, filePath, truncated, baseContent, headerLeft, headerRight, hideToolbar = false, onChange, saving = false }: Props): JSX.Element {
  const messages = useT()
  const t = messages.topBar.previewTools
  const lang = detectLanguageFromPath(filePath)
  const lines = useMemo(() => content.split('\n'), [content])
  const tokens = useMemo(() => onChange ? [] : highlightCodeLines(content, lang), [content, lang, onChange])
  const [wrap, setWrap] = useState(false)
  const [showChanges, setShowChanges] = useState(true)
  const [review, setReview] = useState<Review | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const lastChange = useRef<number | undefined>(undefined)
  const editor = useRef<CodeEditorHandle>(null)
  const [copy, setCopy] = useState('')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [sensitive, setSensitive] = useState(false)
  const [index, setIndex] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const [readScroller, setReadScroller] = useState<HTMLDivElement | null>(null)
  const bindReadScroll = useCallback((node: HTMLDivElement | null) => {
    scroll.current = node
    setReadScroller(node)
  }, [])

  const inlineDiff = useMemo<InlineFileDiff | null>(() => {
    if (baseContent === undefined || baseContent === null || truncated) return null
    return inlineFileDiff(normalizeLineEndings(baseContent), normalizeLineEndings(content))
  }, [baseContent, content, truncated])
  const visibleDiff = showChanges ? inlineDiff : null
  const second = visibleDiff?.changes[1]
  const belowFirst = second?.startRow === 1 && !second.added ? second : undefined
  const virtual = !onChange && lines.length > 400
  const list = useVirtualizer({
    count: lines.length, enabled: virtual, getScrollElement: () => scroll.current,
    estimateSize: () => 22, overscan: 8
  })
  useLayoutEffect(() => { list.measure() }, [list, wrap, lines])
  const gutterWidth = Math.max(4, String(lines.length).length + 2)
  // A change only belongs to the exact document snapshot that produced it.
  const reviewed = review?.diff === visibleDiff ? review?.change : undefined
  if (review && !reviewed) setReview(null)
  const comparison = useMemo(() => reviewed && compareChange(reviewed, lines), [reviewed, lines])
  const cancelTimer = useCallback(() => window.clearTimeout(timer.current), [])
  const close = useCallback(() => {
    cancelTimer()
    setReview(null)
  }, [cancelTimer])
  const leave = useCallback(() => {
    cancelTimer()
    timer.current = window.setTimeout(() => setReview((prev) => prev?.pinned ? prev : null), 260)
  }, [cancelTimer])
  const show = useCallback((change: InlineChange, row: number, pinned: boolean, pointerY?: number) => {
    cancelTimer()
    const view = editor.current?.view
    const scroller = view?.scrollDOM ?? scroll.current
    if (!scroller || !visibleDiff) return
    const next = { change, row, pinned, pointerY, scroller, editor: view, diff: visibleDiff }
    if (pinned) {
      lastChange.current = change.startRow
      if (pointerY !== undefined) view?.focus()
      setReview(next)
    } else timer.current = window.setTimeout(() => {
      setReview((prev) => prev?.pinned || prev?.change === change ? prev : next)
    }, 150)
  }, [cancelTimer, visibleDiff])

  const navigate = useCallback((step: number) => {
    if (!visibleDiff) return
    const changes = visibleDiff.changes
    const current = reviewed?.startRow ?? lastChange.current
    const last = current === undefined ? -1 : changes.findIndex((item) => item.startRow === current)
    const index = last < 0 ? (step > 0 ? 0 : changes.length - 1) : (last + changes.length + step) % changes.length
    const change = changes[index]
    const row = change.added ? change.startRow : Math.max(0, change.startRow - 1)
    if (editor.current) editor.current.reveal(row)
    else if (virtual) list.scrollToIndex(row, { align: 'center' })
    else scroll.current?.querySelector(`[data-index="${row}"]`)?.scrollIntoView({ block: 'center' })
    show(change, row, true)
  }, [visibleDiff, reviewed, list, virtual, show])

  useLayoutEffect(() => {
    const root = scroll.current
    const diff = visibleDiff
    if (!root || !diff) return
    // Entering a new marker is the only pointer event that starts work. Moving within it is free.
    const handle = (event: MouseEvent): void => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(gutterSelector) : null
      if (!target || (event.relatedTarget instanceof Node && target.contains(event.relatedTarget))) return
      const row = target.dataset.reviewRow === undefined ? Number(target.textContent) - 1 : Number(target.dataset.reviewRow)
      // Two deletions can bracket the only surviving first line. The top and bottom markers have distinct targets.
      let change = inlineChangeAt(diff, row)
      if (!change) return
      if (!row && belowFirst && !change.startRow) {
        const rect = target.getBoundingClientRect()
        if (event.clientY >= rect.top + rect.height / 2) change = belowFirst
      }
      if (event.type === 'click') show(change, row, true, event.clientY)
      else if (!review?.pinned) {
        if (event.type === 'mouseout') leave()
        else show(change, row, false, event.clientY)
      }
    }
    root.addEventListener('mouseover', handle)
    root.addEventListener('mouseout', handle)
    root.addEventListener('click', handle)
    return () => {
      root.removeEventListener('mouseover', handle)
      root.removeEventListener('mouseout', handle)
      root.removeEventListener('click', handle)
      cancelTimer()
    }
  }, [visibleDiff, belowFirst, leave, show, cancelTimer, review?.pinned, readScroller])

  useEffect(() => {
    if (!visibleDiff) return
    const root = scroll.current
    function outside(event: PointerEvent): void {
      const target = event.target
      if (!(target instanceof Element) || target.closest('[data-inline-diff-tooltip], [data-review-nav]')) return
      if (root?.contains(target) && target.closest(gutterSelector)) return
      close()
    }
    function key(event: KeyboardEvent): void {
      if (event.isComposing || event.defaultPrevented || !root?.getClientRects().length || isOverlayActive()) return
      if (event.key === 'Escape' && reviewed) {
        event.preventDefault()
        event.stopPropagation()
        close()
        editor.current?.view.focus()
      } else if (event.key === 'F7' && !event.altKey && !event.ctrlKey && !event.metaKey && event.target instanceof Node && root.closest('[data-code-preview]')?.contains(event.target)) {
        event.preventDefault()
        navigate(event.shiftKey ? -1 : 1)
      }
    }
    window.addEventListener('keydown', key, true)
    document.addEventListener('pointerdown', outside, true)
    return () => {
      window.removeEventListener('keydown', key, true)
      document.removeEventListener('pointerdown', outside, true)
    }
  }, [visibleDiff, reviewed, close, navigate])

  // 搜索原文而非 DOM，否则虚拟列表未挂载的行无法参与查找。
  const matches = useMemo(() => {
    const result: { row: number; start: number; end: number }[] = []
    if (!open || !query) return result
    const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), sensitive ? 'g' : 'gi')
    lines.forEach((line, row) => {
      for (const hit of line.matchAll(pattern)) result.push({ row, start: hit.index, end: hit.index + query.length })
    })
    return result
  }, [lines, open, query, sensitive])
  const active = matches[index]
  useLayoutEffect(() => {
    if (active && virtual) list.scrollToIndex(active.row, { align: 'center' })
  }, [active, virtual, list])

  const reveal = useCallback((el: HTMLElement | null) => {
    if (active) el?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [active])

  function find(): void {
    setOpen(true)
    requestAnimationFrame(() => { input.current?.focus(); input.current?.select() })
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent): void {
      if (e.defaultPrevented || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'f') return
      if (!scroll.current?.getClientRects().length || isOverlayActive() || document.activeElement?.closest('[data-diff-viewer]')) return
      e.preventDefault()
      find()
    }
    window.addEventListener('keydown', shortcut, true)
    return () => window.removeEventListener('keydown', shortcut, true)
  }, [])
  useEffect(() => {
    if (!copy) return
    const timer = setTimeout(() => setCopy(''), 1600)
    return () => clearTimeout(timer)
  }, [copy])

  function row(lineIndex: number, top?: number): JSX.Element {
    const line = lines[lineIndex]
    const change = visibleDiff && inlineChangeAt(visibleDiff, lineIndex)
    const kind = change?.added === 0 ? 'deleted' : visibleDiff?.statuses[lineIndex]
    const leading = change?.added === 0 && !change.startRow
    const both = leading && belowFirst
    const selected = change && (change === reviewed || (both && reviewed === belowFirst))
    const marks = selected && comparison?.after[lineIndex - change.startRow]
    const gutterStyle = { width: `${gutterWidth}ch` }
    return (
      <div key={lineIndex} data-index={lineIndex} ref={virtual ? list.measureElement : undefined}
        style={top === undefined ? undefined : { position: 'absolute', top }}
        className={`review-read-line flex min-h-[22px] min-w-full ${wrap ? 'w-full' : 'w-max'} ${selected ? 'review-selected' : ''}`}>
        {change ? <button type="button" data-review-row={lineIndex} data-kind={kind} style={gutterStyle}
          className={`review-gutter ${leading ? 'review-leading' : ''} ${both ? 'review-both' : ''}`} aria-label={`${t.pinChange} · ${lineIndex + 1}`} aria-pressed={!!selected && review?.pinned}>{lineIndex + 1}</button>
          : <span aria-hidden style={gutterStyle} className="review-gutter">{lineIndex + 1}</span>}
        <span className={wrap ? 'min-w-0 pr-4 whitespace-pre-wrap [overflow-wrap:anywhere]' : 'pr-4 whitespace-pre'}>
          {active?.row === lineIndex ? <>
            {line.slice(0, active.start)}
            <mark className="rounded-[2px] bg-warning-amber/40 text-primary-text ring-1 ring-warning-amber" ref={reveal}>{line.slice(active.start, active.end)}</mark>
            {line.slice(active.end)}
          </> : marks ? markedText(line, marks) : tokens[lineIndex]}
        </span>
      </div>
    )
  }

  return (
    <div data-code-preview ref={onChange ? scroll : undefined} className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col bg-midnight-base">
      {!hideToolbar && (
        <div className={`diff-file-head ${toolbar}`}>
          {headerLeft && <div className="min-w-0 flex-1">{headerLeft}</div>}
          <span className="shrink-0 rounded-sm border border-command-blue/25 bg-command-blue-soft px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-command-blue">{languageDisplayName(lang)}</span>
          <span className={`${headerLeft ? 'shrink-0' : 'mr-auto'} text-meta tabular-nums text-tertiary-text`}>
            {t.lines(lines.length)}{!headerLeft && truncated && ' · ' + messages.topBar.truncatedFileNote}
          </span>
          <span className="h-3.5 w-px shrink-0 bg-default-border" aria-hidden />
          <div className="flex shrink-0 items-center gap-0.5">
            {inlineDiff && (
              <button type="button" title={showChanges ? t.hideChanges : t.showChanges}
                aria-label={showChanges ? t.hideChanges : t.showChanges} aria-pressed={showChanges}
                onClick={() => { close(); setShowChanges(!showChanges) }}>
                <FileDiff size={13} aria-hidden />
                <span className="text-meta tabular-nums">{t.changes(inlineDiff.changeCount)}</span>
              </button>
            )}
            {visibleDiff && <div data-review-nav className="flex">
              <button type="button" onClick={() => navigate(-1)} aria-label={messages.ui.diffTools.previous} title={`${messages.ui.diffTools.previous} (Shift+F7)`}><ChevronUp size={14} /></button>
              <button type="button" onClick={() => navigate(1)} aria-label={messages.ui.diffTools.next} title={`${messages.ui.diffTools.next} (F7)`}><ChevronDown size={14} /></button>
            </div>}
            <button type="button" title={t.wrap} aria-label={t.wrap} aria-pressed={wrap} onClick={() => setWrap(!wrap)}><WrapText size={13} aria-hidden /></button>
            <button type="button" title={t.copy} aria-label={t.copy} onClick={async () => {
              try { await navigator.clipboard.writeText(content); setCopy(t.copied) }
              catch { setCopy(t.copyFailed) }
            }}>{copy === t.copied ? <Check size={13} className="text-success-green" aria-hidden /> : copy ? <span className="text-meta">{copy}</span> : <Copy size={13} aria-hidden />}</button>
            <button type="button" title={t.find + " (Ctrl+F)"} aria-label={t.find} aria-pressed={open} onClick={find}><Search size={13} aria-hidden /></button>
          </div>
          {headerRight && (
            <>
              <span className="h-3.5 w-px shrink-0 bg-default-border" aria-hidden />
              {headerRight}
            </>
          )}
        </div>
      )}
      <FloatingFindBar open={open} inputRef={input} query={query} placeholder={t.find} className={`absolute right-3 ${hideToolbar ? 'top-2.5' : 'top-10'} z-20`}
        onQueryChange={(value) => { setQuery(value); setIndex(0) }} caseSensitive={sensitive}
        onToggleCaseSensitive={() => { setSensitive(!sensitive); setIndex(0) }}
        activeIndex={index} matchCount={matches.length} onClose={() => { setOpen(false); scroll.current?.querySelector<HTMLElement>('.cm-content')?.focus() }}
        onPrev={() => setIndex((index + matches.length - 1) % (matches.length || 1))}
        onNext={() => setIndex((index + 1) % (matches.length || 1))} />
      <div className="relative flex min-h-0 min-w-0 flex-1 [container-type:inline-size]">
        {onChange ? <CodeEditor key={filePath} ref={editor} {...{ filePath, content, wrap, active, saving, onChange, reviewed, comparison }} inlineDiff={visibleDiff} /> : <>
          <div ref={bindReadScroll} className="hljs min-h-0 min-w-0 flex-1 select-text overflow-auto py-1.5 font-mono text-[13px] leading-[1.68] text-[var(--color-code-ink)]">
            {virtual ? <div className="relative" style={{ height: list.getTotalSize() }}>
              {list.getVirtualItems().map((item) => row(item.index, item.start))}
            </div> : lines.map((_, i) => row(i))}
          </div>
          <CodeMinimap content={content} diff={visibleDiff} scroller={readScroller} />
        </>}
        {review && reviewed && comparison && <InlineChangePreview key={reviewed.startRow} {...review}
          {...{ comparison, lines, lang, saving }} onEnter={cancelTimer} onLeave={leave} onClose={close}
          onPin={() => setReview({ ...review, pinned: !review.pinned })}
          onRestore={onChange && baseContent != null ? () => {
            editor.current?.restore(reviewed, baseContent)
            close()
          } : undefined} />}
      </div>
    </div>
  )
}
