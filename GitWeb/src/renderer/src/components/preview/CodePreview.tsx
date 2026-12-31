import { useT } from '../../lib/i18n'
import { lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy, FileDiff, Search, Undo2, WrapText } from 'lucide-react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { highlightCodeLines, detectLanguageFromPath, languageDisplayName } from '../../lib/syntaxHighlight'
import { isOverlayActive } from '../../lib/useFocusTrap'
import { inlineFileDiff, inlineChangeAt, type InlineChange, type InlineFileDiff, type InlineLineStatus } from '../../../../shared/patch'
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

interface CodeDisplayRow {
  key: string
  /** 当前文件行（0-based）及其修改状态；已删除行不再插入源码视图。 */
  line: number
  status: InlineLineStatus
  change?: InlineChange
}

interface InlineHover {
  change: InlineChange
  rect: DOMRect
}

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
  const [hover, setHover] = useState<InlineHover | null>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [copy, setCopy] = useState('')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [sensitive, setSensitive] = useState(false)
  const [index, setIndex] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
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
  const renderRows = useMemo<CodeDisplayRow[]>(() => {
    return lines.map((_, line) => ({
      key: `line:${line}`,
      line,
      status: visibleDiff?.statuses[line] ?? 'unchanged',
      change: visibleDiff ? inlineChangeAt(visibleDiff, line) ?? undefined : undefined
    }))
  }, [lines, visibleDiff])

  const clearHideTimer = useCallback(() => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current)
      hideTimer.current = null
    }
  }, [])

  function restoreChange(change: InlineChange): void {
    if (!onChange) return
    const lines = normalizeLineEndings(content).split('\n')
    const start = Math.max(0, Math.min(change.startRow, lines.length))
    const count = Math.min(change.added, lines.length - start)
    lines.splice(start, count, ...change.deleted.map((line) => line.text))
    clearHideTimer()
    setHover(null)
    onChange(lines.join('\n'))
  }
  const showHover = useCallback((change: InlineChange, rect: DOMRect) => {
    clearHideTimer()
    setHover({ change, rect })
  }, [clearHideTimer])
  const hideHoverSoon = useCallback(() => {
    clearHideTimer()
    hideTimer.current = setTimeout(() => {
      hideTimer.current = null
      setHover(null)
    }, 320)
  }, [clearHideTimer])
  useEffect(() => clearHideTimer, [clearHideTimer])

  const hoverLines = useMemo(() => {
    if (!hover) return null
    const change = hover.change
    if (change.deleted.length === 0) return { rows: [], note: null }
    return { rows: change.deleted.map((line) => ({ ...line, deleted: true })), note: null }
  }, [hover])
  const hoverRange = useMemo(() => {
    const rows = hoverLines?.rows
    if (!rows || rows.length === 0) return ''
    const first = rows[0].number
    const last = rows[rows.length - 1].number
    return first === last ? String(first) : `${first}-${last}`
  }, [hoverLines])

  useLayoutEffect(() => {
    const popup = popupRef.current
    if (!popup || !hover) return
    const margin = 8
    const gap = 0
    const maxWidth = Math.max(1, window.innerWidth - margin * 2)
    const maxHeight = Math.max(1, window.innerHeight - margin * 2)
    const width = popup.offsetWidth
    const height = popup.offsetHeight
    const rightSpace = window.innerWidth - hover.rect.right - gap - margin
    const leftSpace = hover.rect.left - gap - margin
    let left = hover.rect.right + gap
    if (width > rightSpace && width <= leftSpace) {
      left = hover.rect.left - gap - width
    } else if (width > rightSpace) {
      left = Math.max(margin, window.innerWidth - margin - width)
    }
    left = Math.max(margin, Math.min(left, window.innerWidth - margin - width))
    const top = Math.max(margin, Math.min(hover.rect.top, window.innerHeight - margin - height))
    popup.style.maxWidth = `${maxWidth}px`
    popup.style.maxHeight = `${maxHeight}px`
    popup.style.left = `${left}px`
    popup.style.top = `${top}px`
    popup.style.visibility = 'visible'
  }, [hover, hoverLines])
  const lineRow = useMemo(() => {
    const map = new Uint32Array(lines.length)
    renderRows.forEach((entry, row) => { map[entry.line] = row })
    return map
  }, [renderRows, lines.length])
  const gutterWidth = useMemo(() => {
    let max = lines.length
    if (visibleDiff) {
      for (const change of visibleDiff.changes) {
        for (const deleted of change.deleted) if (deleted.number > max) max = deleted.number
      }
    }
    return Math.max(4, String(max).length + 2)
  }, [lines.length, visibleDiff])
  const virtual = !onChange && renderRows.length > 400
  const list = useVirtualizer({
    count: renderRows.length, enabled: virtual, getScrollElement: () => scroll.current,
    estimateSize: () => 22, overscan: 8
  })
  useLayoutEffect(() => { list.measure() }, [list, wrap, renderRows])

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
    if (active && virtual) list.scrollToIndex(lineRow[active.row] ?? active.row, { align: 'center' })
  }, [active, lineRow, virtual, list])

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

  function row(i: number, top?: number): JSX.Element {
    const entry = renderRows[i]
    const lineIndex = entry.line
    const line = lines[lineIndex] ?? ''
    const status = entry.status
    const hasDeletedOriginal = Boolean(entry.change && entry.change.deleted.length > 0)
    const deletionAnchor = hasDeletedOriginal && status === 'unchanged' && entry.change?.added === 0
    const tone = status === 'added'
      ? 'border-success-green bg-success-green-soft'
      : status === 'modified'
        ? 'border-diff-hunk-ink bg-command-blue-soft'
        : deletionAnchor
          ? 'border-danger-red bg-danger-red-soft/40'
          : 'border-transparent hover:bg-hover-overlay/50'
    const ink = status === 'added'
      ? 'text-success-green'
      : status === 'modified'
        ? 'text-diff-hunk-ink'
        : deletionAnchor ? 'text-danger-red' : 'text-diff-gutter-ink'
    const sign = status === 'added' ? '+' : status === 'modified' ? '~' : ''
    return (
      <div key={entry.key} data-index={i} ref={virtual ? list.measureElement : undefined}
        style={top === undefined ? undefined : { position: 'absolute', top, minWidth: '100%' }}
        className={`flex min-h-[22px] ${visibleDiff ? 'border-l-2' : ''} ${tone} ${status !== 'unchanged' || deletionAnchor ? 'min-w-full' : ''} ${wrap ? 'w-full' : 'w-max'}`}>
        <span aria-hidden className={`group/gutter relative mr-3.5 shrink-0 select-none border-r border-default-border/60 bg-obsidian-panel/40 pr-2.5 text-right tabular-nums transition-colors ${ink} ${hasDeletedOriginal ? 'cursor-pointer hover:bg-danger-red-soft/50' : ''}`}
          style={{ width: `${gutterWidth}ch` }}
          onMouseEnter={entry.change && visibleDiff ? (event) => showHover(entry.change!, event.currentTarget.getBoundingClientRect()) : undefined}
          onMouseLeave={entry.change && visibleDiff ? hideHoverSoon : undefined}>
          {hasDeletedOriginal && (
            <span aria-hidden className="absolute left-0.5 top-1/2 size-[5px] -translate-y-1/2 rounded-full bg-danger-red ring-2 ring-danger-red/20 transition-transform duration-150 group-hover/gutter:scale-125" />
          )}
          {lineIndex + 1}
        </span>
        {visibleDiff && (
          <span aria-hidden className={`w-4 shrink-0 select-none text-center ${ink}`}>{sign}</span>
        )}
        <span className={wrap ? 'min-w-0 pr-4 whitespace-pre-wrap [overflow-wrap:anywhere]' : 'pr-4 whitespace-pre'}>
          {active?.row === lineIndex ? <>
            {line.slice(0, active.start)}
            <mark className="rounded-[2px] bg-warning-amber/40 text-primary-text ring-1 ring-warning-amber" ref={reveal}>{line.slice(active.start, active.end)}</mark>
            {line.slice(active.end)}
          </> : tokens[lineIndex]}
        </span>
      </div>
    )
  }

  return (
    <div ref={onChange ? scroll : undefined} className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col bg-midnight-base">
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
                onClick={() => { setHover(null); setShowChanges(!showChanges) }}>
                <FileDiff size={13} aria-hidden />
                <span className="text-meta tabular-nums">{t.changes(inlineDiff.changeCount)}</span>
              </button>
            )}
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
      {onChange ? <CodeEditor {...{ filePath, content, wrap, active, saving, onChange }}
        inlineDiff={visibleDiff}
        onInlineHover={showHover} onInlineHoverEnd={hideHoverSoon} /> : (
        <div className="relative flex min-h-0 min-w-0 flex-1">
          <div ref={bindReadScroll} className="hljs min-h-0 min-w-0 flex-1 select-text overflow-auto py-1.5 font-mono text-[13px] leading-[1.68] text-[var(--color-code-ink)]">
            {virtual ? <div className="relative" style={{ height: list.getTotalSize() }}>
              {list.getVirtualItems().map((item) => row(item.index, item.start))}
            </div> : renderRows.map((_, i) => row(i))}
          </div>
          <CodeMinimap content={content} diff={visibleDiff} scroller={readScroller} />
        </div>
      )}
      {hover && hoverLines && createPortal(
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- 指针移入弹窗时保持打开，方便查看或滚动原文
        <div ref={popupRef} role="tooltip" data-inline-diff-tooltip
          className="inline-diff-tooltip fixed z-[70] flex w-max flex-col overflow-hidden rounded-xl border border-default-border bg-obsidian-panel text-caption shadow-floating ring-1 ring-inset ring-primary-text/[0.04]"
          style={{
            left: 8,
            top: 8,
            maxWidth: Math.max(1, window.innerWidth - 16),
            maxHeight: Math.max(1, window.innerHeight - 16),
            visibility: 'hidden'
          }}
          onMouseEnter={clearHideTimer}
          onMouseMove={clearHideTimer}
          onMouseLeave={hideHoverSoon}>
          <div className="flex shrink-0 items-center gap-2 border-b border-default-border bg-danger-red-soft/40 px-3 py-2">
            <span className="grid size-5 shrink-0 place-items-center rounded-[5px] border border-danger-red/20 bg-danger-red-soft text-danger-red">
              <FileDiff size={12} aria-hidden />
            </span>
            <span className="font-medium text-primary-text">{t.original}</span>
            <div className="ml-auto flex items-center gap-1.5">
              {hoverRange && (
                <span className="rounded-sm bg-obsidian-panel/70 px-1.5 py-0.5 font-mono text-meta tabular-nums text-tertiary-text">
                  {hoverRange}
                </span>
              )}
              {onChange && (
                <button
                  type="button"
                  title={t.restoreChange}
                  aria-label={t.restoreChange}
                  className="inline-flex items-center gap-1 rounded-sm border border-default-border bg-obsidian-panel/70 px-1.5 py-0.5 text-meta font-medium text-secondary-text transition-colors hover:border-command-blue/50 hover:bg-command-blue-soft hover:text-command-blue"
                  onClick={() => restoreChange(hover.change)}
                >
                  <Undo2 size={11} aria-hidden />
                  <span>{t.restoreChange}</span>
                </button>
              )}
            </div>
          </div>
          {hoverLines.note && <p className="shrink-0 border-b border-default-border px-3 py-2 text-meta text-tertiary-text">{hoverLines.note}</p>}
          {hoverLines.rows.length > 0 && (
            <div className="min-h-0 min-w-0 overflow-auto overscroll-contain py-1 font-mono text-[12px] leading-[1.65]">
              {hoverLines.rows.map((line) => (
                <div key={`${line.number}:${line.deleted ? 'd' : 'c'}:${line.text}`}
                  className={`flex w-max min-w-full ${line.deleted ? 'bg-danger-red-soft' : ''}`}>
                  <span className={`w-10 shrink-0 select-none pr-2 text-right text-meta tabular-nums ${line.deleted ? 'text-danger-red' : 'text-tertiary-text'}`}>{line.number}</span>
                  <span className={`w-4 shrink-0 select-none text-center ${line.deleted ? 'text-danger-red' : 'text-tertiary-text'}`}>{line.deleted ? '−' : ' '}</span>
                  <span className={`whitespace-pre pr-3 ${line.deleted ? 'text-[var(--color-code-ink)]' : 'text-secondary-text'}`}>{line.text}</span>
                </div>
              ))}
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  )
}
