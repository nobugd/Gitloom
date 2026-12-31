import { useT } from '../../lib/i18n'
import { lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy, FileDiff, Search, WrapText } from 'lucide-react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { highlightCodeLines, detectLanguageFromPath, languageDisplayName } from '../../lib/syntaxHighlight'
import { isOverlayActive } from '../../lib/useFocusTrap'
import { inlineFileDiff, inlineChangeAt, type InlineChange, type InlineFileDiff, type InlineLineStatus } from '../../../../shared/patch'
import FloatingFindBar from '../FloatingFindBar'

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
  status: InlineLineStatus | 'deleted'
  line?: number
  oldLine?: number
  text?: string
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

  const inlineDiff = useMemo<InlineFileDiff | null>(() => {
    if (baseContent === undefined || baseContent === null || truncated) return null
    return inlineFileDiff(normalizeLineEndings(baseContent), normalizeLineEndings(content))
  }, [baseContent, content, truncated])
  const visibleDiff = showChanges ? inlineDiff : null
  const renderRows = useMemo<CodeDisplayRow[]>(() => {
    if (!visibleDiff) return lines.map((_, line) => ({ key: `line:${line}`, line, status: 'unchanged' }))
    const rows: CodeDisplayRow[] = []
    const blocks = [...visibleDiff.blocks].sort((left, right) => left.afterRow - right.afterRow)
    let blockIndex = 0
    const pushBlocks = (afterRow: number): void => {
      while (blockIndex < blocks.length && blocks[blockIndex].afterRow <= afterRow) {
        const block = blocks[blockIndex]
        if (block.afterRow === afterRow) {
          const change = visibleDiff.changes[block.change]
          for (const deleted of block.lines) {
            rows.push({ key: `del:${blockIndex}:${deleted.number}`, oldLine: deleted.number, text: deleted.text, status: 'deleted', change })
          }
        }
        blockIndex++
      }
    }
    pushBlocks(-1)
    lines.forEach((_, line) => {
      rows.push({ key: `line:${line}`, line, status: visibleDiff.statuses[line] ?? 'unchanged', change: inlineChangeAt(visibleDiff, line) ?? undefined })
      pushBlocks(line)
    })
    while (blockIndex < blocks.length) {
      const block = blocks[blockIndex++]
      const change = visibleDiff.changes[block.change]
      for (const deleted of block.lines) {
        rows.push({ key: `del:${blockIndex}:${deleted.number}`, oldLine: deleted.number, text: deleted.text, status: 'deleted', change })
      }
    }
    return rows
  }, [lines, visibleDiff])

  const clearHideTimer = useCallback(() => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current)
      hideTimer.current = null
    }
  }, [])
  const showHover = useCallback((change: InlineChange, rect: DOMRect) => {
    clearHideTimer()
    setHover({ change, rect })
  }, [clearHideTimer])
  const hideHoverSoon = useCallback(() => {
    clearHideTimer()
    hideTimer.current = setTimeout(() => {
      hideTimer.current = null
      setHover(null)
    }, 160)
  }, [clearHideTimer])
  useEffect(() => clearHideTimer, [clearHideTimer])

  const hoverLines = useMemo(() => {
    if (!hover) return null
    const change = hover.change
    if (change.deleted.length > 0) {
      return { rows: change.deleted.map((line) => ({ ...line, deleted: true })), note: null }
    }
    if (baseContent === undefined || baseContent === null) return { rows: [], note: t.originalEmpty }
    const normalized = normalizeLineEndings(baseContent)
    const original = normalized === '' ? [] : (normalized.endsWith('\n') ? normalized.slice(0, -1) : normalized).split('\n')
    if (original.length === 0) return { rows: [], note: t.originalEmpty }
    const start = Math.max(1, change.oldStart - 2)
    const end = Math.min(original.length, change.oldStart + 1)
    const rows: { number: number; text: string; deleted: boolean }[] = []
    for (let number = start; number <= end; number++) rows.push({ number, text: original[number - 1], deleted: false })
    return { rows, note: t.originalEmpty }
  }, [hover, baseContent, t.originalEmpty])
  const lineRow = useMemo(() => {
    const map = new Uint32Array(lines.length)
    renderRows.forEach((entry, row) => { if (entry.line !== undefined) map[entry.line] = row })
    return map
  }, [renderRows, lines.length])
  const gutterWidth = useMemo(() => {
    let max = lines.length
    for (const entry of renderRows) if (entry.oldLine !== undefined && entry.oldLine > max) max = entry.oldLine
    return Math.max(4, String(max).length + 2)
  }, [renderRows, lines.length])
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
    const line = lineIndex === undefined ? entry.text ?? '' : lines[lineIndex]
    const status = entry.status
    const deleted = status === 'deleted'
    const tone = status === 'added'
      ? 'border-success-green bg-success-green-soft'
      : status === 'modified'
        ? 'border-diff-hunk-ink bg-command-blue-soft'
        : deleted
          ? 'border-danger-red bg-danger-red-soft'
          : 'border-transparent hover:bg-hover-overlay/50'
    const ink = status === 'added'
      ? 'text-success-green'
      : status === 'modified'
        ? 'text-diff-hunk-ink'
        : deleted ? 'text-danger-red' : 'text-diff-gutter-ink'
    const sign = status === 'added' ? '+' : status === 'modified' ? '~' : deleted ? '−' : ''
    return (
      <div key={entry.key} data-index={i} ref={virtual ? list.measureElement : undefined}
        style={top === undefined ? undefined : { position: 'absolute', top, minWidth: '100%' }}
        title={deleted ? t.original : undefined}
        className={`flex min-h-[22px] ${visibleDiff ? 'border-l-2' : ''} ${tone} ${status !== 'unchanged' ? 'min-w-full' : ''} ${wrap ? 'w-full' : 'w-max'}`}>
        <span aria-hidden className={`mr-3.5 shrink-0 select-none border-r border-default-border/60 bg-obsidian-panel/40 pr-2.5 text-right tabular-nums ${ink}`}
          style={{ width: `${gutterWidth}ch` }}
          onMouseEnter={entry.change && visibleDiff ? (event) => showHover(entry.change!, event.currentTarget.getBoundingClientRect()) : undefined}
          onMouseLeave={entry.change && visibleDiff ? hideHoverSoon : undefined}>{deleted ? entry.oldLine : (lineIndex ?? 0) + 1}</span>
        {visibleDiff && (
          <span aria-hidden className={`w-4 shrink-0 select-none text-center ${ink}`}>{sign}</span>
        )}
        <span className={wrap ? 'min-w-0 pr-4 whitespace-pre-wrap [overflow-wrap:anywhere]' : 'pr-4 whitespace-pre'}>
          {!deleted && active?.row === lineIndex ? <>
            {line.slice(0, active.start)}
            <mark className="rounded-[2px] bg-warning-amber/40 text-primary-text ring-1 ring-warning-amber" ref={reveal}>{line.slice(active.start, active.end)}</mark>
            {line.slice(active.end)}
          </> : lineIndex === undefined ? line : tokens[lineIndex]}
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
        inlineDiff={visibleDiff} originalLabel={t.original}
        onInlineHover={showHover} onInlineHoverEnd={hideHoverSoon} /> : (
        <div ref={scroll} className="hljs min-h-0 flex-1 select-text overflow-auto py-1.5 font-mono text-[13px] leading-[1.68] text-[var(--color-code-ink)]">
          {virtual ? <div className="relative" style={{ height: list.getTotalSize() }}>
            {list.getVirtualItems().map((item) => row(item.index, item.start))}
          </div> : renderRows.map((_, i) => row(i))}
        </div>
      )}
      {hover && hoverLines && createPortal(
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- 指针移入弹窗时保持打开，方便查看或滚动原文
        <div role="tooltip"
          className="fixed z-[70] w-[min(380px,calc(100vw-24px))] overflow-hidden rounded-xl border border-default-border bg-obsidian-panel text-caption shadow-floating"
          style={{
            left: Math.max(8, Math.min(hover.rect.right + 8, window.innerWidth - 388)),
            top: Math.max(8, Math.min(hover.rect.top, window.innerHeight - 220))
          }}
          onMouseEnter={clearHideTimer}
          onMouseLeave={hideHoverSoon}>
          <div className="flex items-center gap-2 border-b border-default-border px-3 py-2">
            <FileDiff size={13} className="shrink-0 text-danger-red" aria-hidden />
            <span className="font-medium text-primary-text">{t.original}</span>
            {hover.change.deleted.length > 0 && (
              <span className="font-mono text-meta text-tertiary-text">
                {hover.change.deleted[0].number}
                {hover.change.deleted.length > 1 ? `-${hover.change.deleted[hover.change.deleted.length - 1].number}` : ''}
              </span>
            )}
          </div>
          {hoverLines.note && <p className="border-b border-default-border px-3 py-2 text-meta text-tertiary-text">{hoverLines.note}</p>}
          {hoverLines.rows.length > 0 && (
            <div className="max-h-[240px] overflow-auto py-1 font-mono text-[12px] leading-[1.65]">
              {hoverLines.rows.map((line) => (
                <div key={`${line.number}:${line.deleted ? 'd' : 'c'}:${line.text}`}
                  className={`flex min-w-full ${line.deleted ? 'bg-danger-red-soft' : ''}`}>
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
