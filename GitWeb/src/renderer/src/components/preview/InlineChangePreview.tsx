import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Copy, Maximize2, Minimize2, Pin, PinOff, Undo2, X } from 'lucide-react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { EditorView } from '@codemirror/view'
import type { InlineChange } from '../../../../shared/patch'
import { useT } from '../../lib/i18n'
import { textBoundary, type InlineComparison, type TextSpan } from '../../lib/inlineReview'
import { highlightInlineHast } from '../../lib/syntaxHighlight'

interface Props {
  change: InlineChange
  row: number
  pointerY?: number
  pinned: boolean
  editor?: EditorView
  scroller: HTMLElement
  lines: string[]
  comparison: InlineComparison
  lang: string
  saving: boolean
  onRestore?: () => void
  onPin: () => void
  onClose: () => void
  onEnter: () => void
  onLeave: () => void
}

export function markedText(text: string, marks: TextSpan[]) {
  const parts = []
  let start = 0
  for (const { from, to } of marks) {
    parts.push(text.slice(start, from), <mark key={from}>{text.slice(from, to)}</mark>)
    start = to
  }
  parts.push(text.slice(start))
  return parts
}

function excerpt(text: string, span: TextSpan) {
  const start = textBoundary(text, Math.max(0, span.from - 24))
  const end = textBoundary(text, Math.min(text.length, span.to + 24))
  const value = span.to - span.from > 64
    ? text.slice(span.from, textBoundary(text, span.from + 32)) + '…' + text.slice(textBoundary(text, span.to - 32), span.to)
    : text.slice(span.from, span.to)
  return <>{start > 0 && '…'}{text.slice(start, span.from)}<mark>{value}</mark>{text.slice(span.to, end)}{end < text.length && '…'}</>
}

export default function InlineChangePreview({ change, row, pointerY, pinned, editor, scroller, lines, comparison, lang, saving, onRestore, onPin, onClose, onEnter, onLeave }: Props) {
  const { topBar: { previewTools: t }, common } = useT()
  const popup = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [copy, setCopy] = useState('')
  const [expanded, setExpanded] = useState(false)
  const { added, deleted, oldStart, startRow } = change
  const { locations } = comparison
  const [index, setIndex] = useState(() => Math.max(0, locations.findIndex((part) => part.line === row - startRow)))
  const location = locations[index]
  const long = location && locations.some(({ line }) => Math.max(deleted[line].text.length, lines[startRow + line].length) > 76)
  const compact = long && !expanded
  const virtual = !compact && deleted.length > 60
  const list = useVirtualizer({ count: deleted.length, enabled: virtual, getScrollElement: () => body.current, estimateSize: () => 22, overscan: 4 })

  useEffect(() => {
    if (!copy) return
    const timer = setTimeout(() => setCopy(''), 1600)
    return () => clearTimeout(timer)
  }, [copy])

  // Match the gutter's mouseout event. A pointerenter here would precede that mouseout.
  useLayoutEffect(() => {
    const el = popup.current!
    el.addEventListener('mouseenter', onEnter)
    el.addEventListener('mouseleave', onLeave)
    return () => {
      el.removeEventListener('mouseenter', onEnter)
      el.removeEventListener('mouseleave', onLeave)
    }
  }, [onEnter, onLeave])

  useLayoutEffect(() => {
    const el = popup.current!
    const pane = el.offsetParent as HTMLElement
    if (!pane) return
    let placed = false
    function position() {
      const bounds = scroller.getBoundingClientRect()
      if (!bounds.width || !bounds.height) { onClose(); return }
      const parent = pane.getBoundingClientRect()
      function lineBox(i: number) {
        if (!editor) return scroller.querySelector<HTMLElement>(`[data-index="${i}"]`)?.getBoundingClientRect()
        const block = editor.lineBlockAt(editor.state.doc.line(i + 1).from)
        const top = editor.documentTop + block.top
        return { top, bottom: top + block.height }
      }
      const target = lineBox(row)
      if (!target || target.bottom <= bounds.top || target.top >= bounds.bottom) {
        // Navigation can queue a CodeMirror measurement or a virtual list update before scrolling.
        if (placed || pointerY !== undefined) onClose()
        return
      }
      const margin = 8
      const left = bounds.left + Math.min(48, Math.max(margin, scroller.clientWidth - 340))
      const bottom = bounds.top + scroller.clientHeight - margin
      const top = bounds.top + margin
      const limit = Math.round(bounds.height * 0.45)
      const first = added ? lineBox(startRow) : target
      const last = added ? lineBox(startRow + added - 1) : target
      el.style.left = `${left - parent.left}px`
      el.style.maxWidth = `${Math.max(1, Math.min(expanded ? Infinity : 720, bounds.left + scroller.clientWidth - margin - left))}px`
      const ideal = Math.min(limit, el.firstElementChild!.clientHeight + body.current!.scrollHeight + 4)
      const anchor = Math.max(top, Math.min(bottom, pointerY ?? target.top + 11))
      // Prefer the whole block, then one line, then the pointed part of a tall wrapped line.
      const fits = (a: number, b: number) => Math.max(a - top, bottom - b) >= ideal + 4
      const block = first && last && fits(first.top, last.bottom) ? { top: first.top, bottom: last.bottom }
        : fits(target.top, target.bottom) ? target : { top: anchor - 11, bottom: anchor + 11 }
      const down = bottom - block.bottom - 4
      const up = block.top - top - 4
      const flip = down < ideal && up > down
      el.style.maxHeight = `${Math.max(1, Math.min(limit, flip ? up : down))}px`
      el.style.top = `${(flip ? block.top - 4 - el.offsetHeight : block.bottom + 4) - parent.top}px`
      el.style.visibility = 'visible'
      if (!placed && pointerY === undefined && !el.contains(document.activeElement)) el.focus({ preventScroll: true })
      placed = true
    }
    position()
    let frame = 0
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; position() })
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(scroller)
    observer.observe(el)
    observer.observe(editor?.contentDOM ?? scroller.firstElementChild!)
    scroller.addEventListener('scroll', schedule, { passive: true })
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      scroller.removeEventListener('scroll', schedule)
    }
  }, [scroller, editor, row, pointerY, added, startRow, expanded, onClose])

  async function copyOriginal() {
    try {
      await navigator.clipboard.writeText(deleted.map((line) => line.text).join('\n'))
      setCopy(t.copied)
    } catch { setCopy(t.copyFailed) }
  }
  function original(i: number, top?: number) {
    const line = deleted[i]
    const marks = comparison.before[i]
    return <div key={i} className="review-line" style={top === undefined ? undefined : { position: 'absolute', top }}>
      <span aria-hidden>{line.number} −</span>
      <code>{marks ? markedText(line.text, marks) : line.text.length > 1000 ? line.text : highlightInlineHast(line.text, lang)}</code>
    </div>
  }
  const first = deleted.length ? oldStart : startRow + 1
  const count = deleted.length || added
  const range = count > 1 ? `${first}–${first + count - 1}` : first
  const toggle = expanded ? t.excerpt : t.fullOriginal
  const copyLabel = copy || t.copyOriginal
  return (
    <div ref={popup} role="dialog" tabIndex={-1} aria-label={`${t.original} · HEAD`} data-inline-diff-tooltip
      className={`inline-diff-tooltip ${compact ? 'review-compact' : ''}`}>
      <div className="review-tools">
        <span className="review-base" title={t.original}>HEAD<span>{!deleted.length && '+'}{range}</span></span>
        {onRestore && <button type="button" className="review-restore" disabled={saving} onClick={onRestore}>
          <Undo2 size={14} aria-hidden />{t.restoreChange(added, deleted.length)}
        </button>}
        {deleted.length > 0 && <button type="button" title={copyLabel} aria-label={copyLabel} onClick={copyOriginal}>
          {copy === t.copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          <span className="sr-only" aria-live="polite">{copy}</span>
        </button>}
        {long && <div className="review-fragments">
          <button type="button" title={toggle} aria-label={toggle} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          {compact && locations.length > 1 && <>
            <button type="button" title={t.prevEdit} aria-label={t.prevEdit} onClick={() => setIndex((index + locations.length - 1) % locations.length)}><ChevronLeft size={14} /></button>
            <span className="tabular-nums" aria-live="polite">{index + 1}/{locations.length}</span>
            <button type="button" title={t.nextEdit} aria-label={t.nextEdit} onClick={() => setIndex((index + 1) % locations.length)}><ChevronRight size={14} /></button>
          </>}
        </div>}
        <div className="ml-auto flex">
          <button type="button" title={pinned ? t.unpinChange : t.pinChange} aria-label={t.pinChange} aria-pressed={pinned} onClick={onPin}>
            {pinned ? <PinOff size={14} /> : <Pin size={14} />}
          </button>
          <button type="button" title={`${common.close} (Esc)`} aria-label={common.close} onClick={() => { onClose(); editor?.focus() }}><X size={14} /></button>
        </div>
      </div>
      <div className="review-body hljs" ref={body}>
        {!deleted.length ? <p>{t.originalEmpty}</p> : compact ? <>
          <div className="review-line review-excerpt"><span>{oldStart + location.line} −</span><code>{excerpt(deleted[location.line].text, location.before)}</code></div>
          <div className="review-line review-excerpt review-current"><span>{startRow + location.line + 1} +</span><code>{excerpt(lines[startRow + location.line], location.after)}</code></div>
        </> : virtual ? <div className="relative" style={{ height: list.getTotalSize() }}>
          {list.getVirtualItems().map((item) => original(item.index, item.start))}
        </div> : deleted.map((_, i) => original(i))}
      </div>
    </div>
  )
}
