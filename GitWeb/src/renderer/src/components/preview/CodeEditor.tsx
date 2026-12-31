import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Compartment, EditorState, RangeSet, StateEffect, StateField, type Range } from '@codemirror/state'
import { Decoration, type DecorationSet, EditorView, GutterMarker, gutterLineClass, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import type { RootContent } from 'hast'
import { detectLanguageFromPath, highlightTree } from '../../lib/syntaxHighlight'
import { isOverlayActive } from '../../lib/useFocusTrap'
import { inlineChangeAt, type InlineChange, type InlineFileDiff } from '../../../../shared/patch'
import CodeMinimap from './CodeMinimap'

const wrapping = new Compartment()
// 两次高亮之间按编辑事务移动旧标记，避免大段删除后残留越界区间。
const highlight = StateEffect.define<DecorationSet>()
const syntax = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(current, tr) {
    for (const effect of tr.effects) if (effect.is(highlight)) return effect.value
    return current.map(tr.changes)
  },
  provide: (field) => EditorView.decorations.from(field)
})
const readonly = new Compartment()

class DiffGutterMarker extends GutterMarker {
  elementClass: string
  constructor(className: string) {
    super()
    this.elementClass = className
  }
}
const addedMarker = new DiffGutterMarker('cm-inline-diff-gutter-added')
const modifiedMarker = new DiffGutterMarker('cm-inline-diff-gutter-modified')
const deletedMarker = new DiffGutterMarker('cm-inline-diff-gutter-deleted')

const diffEffect = StateEffect.define<{ decorations: DecorationSet; gutters: RangeSet<GutterMarker> }>()
const diffState = StateField.define<{ decorations: DecorationSet; gutters: RangeSet<GutterMarker> }>({
  create: () => ({ decorations: Decoration.none, gutters: RangeSet.empty }),
  update(current, tr) {
    let next = { decorations: current.decorations.map(tr.changes), gutters: current.gutters.map(tr.changes) }
    for (const effect of tr.effects) if (effect.is(diffEffect)) next = effect.value
    return next
  },
  provide: (field) => [
    EditorView.decorations.from(field, (value) => value.decorations),
    gutterLineClass.from(field, (value) => value.gutters)
  ]
})

function diffDecorations(editor: EditorView, diff: InlineFileDiff | null): { decorations: DecorationSet; gutters: RangeSet<GutterMarker> } {
  if (!diff) return { decorations: Decoration.none, gutters: RangeSet.empty }
  const doc = editor.state.doc
  const ranges: Range<Decoration>[] = []
  const gutters: Range<GutterMarker>[] = []
  for (let row = 0; row < diff.statuses.length && row < doc.lines; row++) {
    const status = diff.statuses[row]
    if (status === 'unchanged') continue
    const line = doc.line(row + 1)
    ranges.push(Decoration.line({ class: status === 'added' ? 'cm-inline-diff-added' : 'cm-inline-diff-modified' }).range(line.from))
    gutters.push((status === 'added' ? addedMarker : modifiedMarker).range(line.from))
  }
  const deletedAnchors = new Set<number>()
  for (const change of diff.changes) {
    if (change.added > 0 || change.deleted.length === 0) continue
    const row = Math.max(0, Math.min(change.startRow - 1, doc.lines - 1))
    if (deletedAnchors.has(row)) continue
    deletedAnchors.add(row)
    const line = doc.line(row + 1)
    ranges.push(Decoration.line({ class: 'cm-inline-diff-deleted-marker' }).range(line.from))
    gutters.push(deletedMarker.range(line.from))
  }
  return { decorations: Decoration.set(ranges, true), gutters: RangeSet.of(gutters, true) }
}

function marks(doc: EditorState['doc'], filePath: string): DecorationSet {
  const tree = highlightTree(doc.toString(), detectLanguageFromPath(filePath), doc.lines)
  const ranges: Range<Decoration>[] = []
  let pos = 0
  function visit(nodes: RootContent[]): void {
    for (const node of nodes) {
      if (node.type === 'text') pos += node.value.length
      if (node.type !== 'element') continue
      const from = pos
      visit(node.children)
      const classes = node.properties.className
      if (pos > from && Array.isArray(classes)) {
        ranges.push(Decoration.mark({ class: classes.join(' ') }).range(from, pos))
      }
    }
  }
  if (tree) visit(tree)
  return Decoration.set(ranges, true)
}

interface Props {
  filePath: string
  content: string
  wrap: boolean
  saving: boolean
  active?: { row: number; start: number; end: number }
  onChange: (text: string) => void
  inlineDiff?: InlineFileDiff | null
  onInlineHover?: (change: InlineChange, rect: DOMRect) => void
  onInlineHoverEnd?: () => void
}

export default function CodeEditor({ filePath, content, wrap, saving, active, onChange, inlineDiff, onInlineHover, onInlineHoverEnd }: Props): JSX.Element {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const [scroller, setScroller] = useState<HTMLElement | null>(null)
  const initial = useRef(content)
  const change = useRef(onChange)
  useLayoutEffect(() => { change.current = onChange })

  // 一个文件只创建一次视图。输入、保存、切换换行方式都不重建编辑器，保留光标与撤销栈。
  useLayoutEffect(() => {
    const editor = new EditorView({
      parent: host.current!,
      doc: initial.current,
      extensions: [
        lineNumbers(), highlightActiveLine(), highlightActiveLineGutter(), history(),
        keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
        EditorView.contentAttributes.of({ 'aria-label': filePath, spellcheck: 'false' }),
        wrapping.of([]), syntax, diffState, readonly.of([]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) change.current(update.state.doc.toString())
        })
      ]
    })
    view.current = editor
    // oxlint-disable-next-line react/set-state-in-effect -- the minimap receives the editor's own scroll container once the view exists
    setScroller(editor.scrollDOM)
    if (!isOverlayActive()) editor.focus()
    return () => {
      view.current = null
      // oxlint-disable-next-line react/set-state-in-effect -- drop the stale scroll container together with the editor
      setScroller(null)
      editor.destroy()
    }
  }, [filePath])

  useLayoutEffect(() => {
    view.current?.dispatch({ effects: [
      wrapping.reconfigure(wrap ? EditorView.lineWrapping : []),
      readonly.reconfigure(EditorState.readOnly.of(saving))
    ] })
  }, [wrap, saving])

  useEffect(() => {
    const editor = view.current
    if (!editor) return
    // 弹窗恢复等外部内容变更需要同步回编辑器，并保留撤销历史。
    if (editor.state.doc.toString() !== content) {
      editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: content } })
      editor.dispatch({ effects: highlight.of(marks(editor.state.doc, filePath)) })
      return
    }
    // 连续输入时推迟整文高亮，不阻塞中文输入法和光标移动。
    const timer = setTimeout(() => {
      const current = view.current
      if (current && current.state.doc.toString() === content) current.dispatch({ effects: highlight.of(marks(current.state.doc, filePath)) })
    }, 120)
    return () => clearTimeout(timer)
  }, [content, filePath])

  useEffect(() => {
    const editor = view.current
    if (!editor || editor.contentDOM.getAttribute('aria-label') !== filePath) return
    editor.dispatch({ effects: diffEffect.of(diffDecorations(editor, inlineDiff ?? null)) })
  }, [inlineDiff, filePath])

  useEffect(() => {
    const root = host.current
    if (!root) return
    let activeChange: InlineChange | null = null
    let hoveredLine: HTMLElement | null = null
    let hoveredGutter: HTMLElement | null = null
    function clearHighlight(): void {
      hoveredLine?.classList.remove('cm-inline-diff-hover')
      hoveredGutter?.classList.remove('cm-inline-diff-gutter-hover')
      hoveredLine = null
      hoveredGutter = null
      root?.classList.remove('cm-inline-diff-hot')
    }
    function highlight(row: number, lineElement: HTMLElement | null, gutterElement: HTMLElement | null): void {
      const editor = view.current
      if (!editor || !root) return
      let line = lineElement
      if (!line && gutterElement) {
        const gutterRect = gutterElement.getBoundingClientRect()
        const mid = gutterRect.top + gutterRect.height / 2
        let closest: { element: HTMLElement; distance: number } | null = null
        for (const candidate of editor.contentDOM.querySelectorAll<HTMLElement>('.cm-line')) {
          const rect = candidate.getBoundingClientRect()
          if (mid >= rect.top && mid <= rect.bottom) {
            line = candidate
            break
          }
          const distance = mid < rect.top ? rect.top - mid : mid - rect.bottom
          if (!closest || distance < closest.distance) closest = { element: candidate, distance }
        }
        line ??= closest?.element ?? null
      }
      let gutter = gutterElement
      if (!gutter) {
        for (const candidate of editor.dom.querySelectorAll<HTMLElement>(
          '.cm-lineNumbers .cm-gutterElement.cm-inline-diff-gutter-added, .cm-lineNumbers .cm-gutterElement.cm-inline-diff-gutter-modified, .cm-lineNumbers .cm-gutterElement.cm-inline-diff-gutter-deleted'
        )) {
          if (Number(candidate.textContent) === row + 1) {
            gutter = candidate
            break
          }
        }
      }
      if (hoveredLine !== line) {
        hoveredLine?.classList.remove('cm-inline-diff-hover')
        hoveredLine = line
        line?.classList.add('cm-inline-diff-hover')
      }
      if (hoveredGutter !== gutter) {
        hoveredGutter?.classList.remove('cm-inline-diff-gutter-hover')
        hoveredGutter = gutter
        gutter?.classList.add('cm-inline-diff-gutter-hover')
      }
      root.classList.add('cm-inline-diff-hot')
    }
    function hide(): void {
      clearHighlight()
      if (activeChange) {
        activeChange = null
        onInlineHoverEnd?.()
      }
    }
    function onMove(event: MouseEvent): void {
      const editor = view.current
      const target = event.target instanceof Element ? event.target : null
      if (!inlineDiff || !editor || !target) {
        hide()
        return
      }
      const gutter = target.closest<HTMLElement>('.cm-inline-diff-gutter-added, .cm-inline-diff-gutter-modified, .cm-inline-diff-gutter-deleted')
      let row = -1
      let anchorRect: DOMRect | null = null
      let lineElement: HTMLElement | null = null
      let gutterElement: HTMLElement | null = null
      if (gutter) {
        row = Number(gutter.textContent) - 1
        anchorRect = gutter.getBoundingClientRect()
        gutterElement = gutter
      } else {
        const line = target.closest<HTMLElement>('.cm-line.cm-inline-diff-added, .cm-line.cm-inline-diff-modified, .cm-line.cm-inline-diff-deleted-marker')
        if (!line) {
          hide()
          return
        }
        const rect = line.getBoundingClientRect()
        if (event.clientX > rect.left + 14) {
          hide()
          return
        }
        row = editor.state.doc.lineAt(editor.posAtDOM(line, 0)).number - 1
        // 弹窗紧挨着行首的修改竖线，而不是整行末尾。
        anchorRect = new DOMRect(rect.left + 2, rect.top, 0, rect.height)
        lineElement = line
      }
      const change = inlineChangeAt(inlineDiff, row)
      if (!change || !anchorRect) {
        hide()
        return
      }
      highlight(row, lineElement, gutterElement)
      if (change !== activeChange) {
        activeChange = change
        onInlineHover?.(change, anchorRect)
      }
    }
    root.addEventListener('mousemove', onMove)
    root.addEventListener('mouseleave', hide)
    return () => {
      clearHighlight()
      root.removeEventListener('mousemove', onMove)
      root.removeEventListener('mouseleave', hide)
    }
  }, [inlineDiff, onInlineHover, onInlineHoverEnd])

  useLayoutEffect(() => {
    const editor = view.current
    if (!editor || !active || editor.hasFocus) return
    const from = editor.state.doc.line(active.row + 1).from
    editor.dispatch({ selection: { anchor: from + active.start, head: from + active.end }, scrollIntoView: true })
  }, [active])

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1">
      <div ref={host} className="hljs file-editor min-h-0 min-w-0 flex-1" />
      <CodeMinimap content={content} diff={inlineDiff ?? null} scroller={scroller} />
    </div>
  )
}
