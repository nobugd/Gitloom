import { useT } from '../../lib/i18n'
import { lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, Search, WrapText } from 'lucide-react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { detectLanguageFromPath, highlightCodeLines, languageDisplayName } from '../../lib/syntaxHighlight'
import { isOverlayActive } from '../../lib/useFocusTrap'
import FloatingFindBar from '../FloatingFindBar'

const CodeEditor = lazy(() => import('./CodeEditor'))

export const toolbar = 'flex min-h-[34px] shrink-0 items-center gap-1.5 overflow-x-auto whitespace-nowrap border-b border-default-border bg-obsidian-panel px-2.5 py-1 text-caption text-secondary-text [&_button]:inline-flex [&_button]:items-center [&_button]:justify-center [&_button]:gap-1 [&_button]:rounded-sm [&_button]:px-1.5 [&_button]:py-1 [&_button]:transition-colors [&_button:hover:not(:disabled)]:bg-hover-overlay [&_button:hover:not(:disabled)]:text-primary-text [&_button[aria-pressed=true]]:bg-command-blue-soft [&_button[aria-pressed=true]]:text-command-blue [&_button:disabled]:cursor-not-allowed [&_button:disabled]:opacity-40'

interface Props {
  content: string
  filePath: string
  truncated?: boolean
  headerLeft?: ReactNode
  headerRight?: ReactNode
  hideToolbar?: boolean
  onChange?: (text: string) => void
  saving?: boolean
}

export default function CodePreview({ content, filePath, truncated, headerLeft, headerRight, hideToolbar = false, onChange, saving = false }: Props): JSX.Element {
  const messages = useT()
  const t = messages.topBar.previewTools
  const lang = detectLanguageFromPath(filePath)
  const lines = useMemo(() => content.split('\n'), [content])
  const tokens = useMemo(() => onChange ? [] : highlightCodeLines(content, lang), [content, lang, onChange])
  const [wrap, setWrap] = useState(false)
  const [copy, setCopy] = useState('')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [sensitive, setSensitive] = useState(false)
  const [index, setIndex] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const virtual = !onChange && lines.length > 400
  const list = useVirtualizer({
    count: lines.length, enabled: virtual, getScrollElement: () => scroll.current,
    estimateSize: () => 22, overscan: 8
  })
  useLayoutEffect(() => { list.measure() }, [list, wrap, content])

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

  function row(i: number, top?: number): JSX.Element {
    const line = lines[i]
    return (
      <div key={i} data-index={i} ref={virtual ? list.measureElement : undefined}
        style={top === undefined ? undefined : { position: 'absolute', top, minWidth: '100%' }}
        className={`flex min-h-[22px] hover:bg-hover-overlay/50 ${wrap ? 'w-full' : 'w-max'}`}>
        <span aria-hidden className="mr-3.5 shrink-0 select-none border-r border-default-border/60 bg-obsidian-panel/40 pr-2.5 text-right tabular-nums text-diff-gutter-ink"
          style={{ width: `${Math.max(4, String(lines.length).length + 2)}ch` }}>{i + 1}</span>
        <span className={wrap ? 'min-w-0 pr-4 whitespace-pre-wrap [overflow-wrap:anywhere]' : 'pr-4 whitespace-pre'}>
          {active?.row === i ? <>
            {line.slice(0, active.start)}
            <mark className="rounded-[2px] bg-warning-amber/40 text-primary-text ring-1 ring-warning-amber" ref={reveal}>{line.slice(active.start, active.end)}</mark>
            {line.slice(active.end)}
          </> : tokens[i]}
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
      {onChange ? <CodeEditor {...{ filePath, content, wrap, active, saving, onChange }} /> : (
        <div ref={scroll} className="hljs min-h-0 flex-1 select-text overflow-auto py-1.5 font-mono text-[13px] leading-[1.68] text-[var(--color-code-ink)]">
          {virtual ? <div className="relative" style={{ height: list.getTotalSize() }}>
            {list.getVirtualItems().map((item) => row(item.index, item.start))}
          </div> : lines.map((_, i) => row(i))}
        </div>
      )}
    </div>
  )
}
