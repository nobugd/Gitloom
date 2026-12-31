import { useEffect, useLayoutEffect, useRef } from 'react'
import { Compartment, EditorState, RangeSet, StateEffect, StateField, type Range } from '@codemirror/state'
import { Decoration, type DecorationSet, EditorView, GutterMarker, WidgetType, gutterLineClass, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import type { RootContent } from 'hast'
import { detectLanguageFromPath, highlightTree } from '../../lib/syntaxHighlight'
import { isOverlayActive } from '../../lib/useFocusTrap'
import { inlineChangeAt, type InlineChange, type InlineDeletedLine, type InlineFileDiff } from '../../../../shared/patch'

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

class OriginalLinesWidget extends WidgetType {
  constructor(readonly lines: InlineDeletedLine[], readonly label: string) { super() }

  eq(other: WidgetType): boolean {
    return other instanceof OriginalLinesWidget && other.label === this.label &&
      other.lines.length === this.lines.length &&
      other.lines.every((line, index) => line.number === this.lines[index].number && line.text === this.lines[index].text)
  }

  toDOM(): HTMLElement {
    const box = document.createElement('div')
    box.className = 'cm-inline-diff-original'
    box.setAttribute('aria-label', this.label)
    for (const line of this.lines) {
      const row = document.createElement('div')
      row.className = 'cm-inline-diff-original-row'
      const number = document.createElement('span')
      number.className = 'cm-inline-diff-original-num'
      number.textContent = String(line.number)
      const sign = document.createElement('span')
      sign.className = 'cm-inline-diff-original-sign'
      sign.textContent = '−'
      const code = document.createElement('span')
      code.className = 'cm-inline-diff-original-code'
      code.textContent = line.text
      row.append(number, sign, code)
      box.append(row)
    }
    return box
  }

  ignoreEvent(): boolean { return true }
}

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

function diffDecorations(editor: EditorView, diff: InlineFileDiff | null, label: string): { decorations: DecorationSet; gutters: RangeSet<GutterMarker> } {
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
  for (const block of diff.blocks) {
    const anchor = Math.max(-1, Math.min(block.afterRow, doc.lines - 1))
    const line = doc.line(anchor < 0 ? 1 : anchor + 1)
    const pos = anchor < 0 ? line.from : line.to
    ranges.push(Decoration.widget({ widget: new OriginalLinesWidget(block.lines, label), block: true, side: 1 }).range(pos))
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
  originalLabel?: string
  onInlineHover?: (change: InlineChange, rect: DOMRect) => void
  onInlineHoverEnd?: () => void
}

export default function CodeEditor({ filePath, content, wrap, saving, active, onChange, inlineDiff, originalLabel = 'Original', onInlineHover, onInlineHoverEnd }: Props): JSX.Element {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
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
    if (!isOverlayActive()) editor.focus()
    return () => { view.current = null; editor.destroy() }
  }, [filePath])

  useLayoutEffect(() => {
    view.current?.dispatch({ effects: [
      wrapping.reconfigure(wrap ? EditorView.lineWrapping : []),
      readonly.reconfigure(EditorState.readOnly.of(saving))
    ] })
  }, [wrap, saving])

  useEffect(() => {
    // 连续输入时推迟整文高亮，不阻塞中文输入法和光标移动。
    const timer = setTimeout(() => {
      const editor = view.current
      if (editor && editor.state.doc.toString() === content) editor.dispatch({ effects: highlight.of(marks(editor.state.doc, filePath)) })
    }, 120)
    return () => clearTimeout(timer)
  }, [content, filePath])

  useEffect(() => {
    const editor = view.current
    if (!editor || editor.contentDOM.getAttribute('aria-label') !== filePath) return
    editor.dispatch({ effects: diffEffect.of(diffDecorations(editor, inlineDiff ?? null, originalLabel)) })
  }, [inlineDiff, originalLabel, filePath])

  useEffect(() => {
    const root = host.current
    if (!root) return
    let activeChange: InlineChange | null = null
    function hide(): void {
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
      if (gutter) {
        row = Number(gutter.textContent) - 1
        anchorRect = gutter.getBoundingClientRect()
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
      }
      const change = inlineChangeAt(inlineDiff, row)
      if (!change || !anchorRect) {
        hide()
        return
      }
      if (change !== activeChange) {
        activeChange = change
        onInlineHover?.(change, anchorRect)
      }
    }
    root.addEventListener('mousemove', onMove)
    root.addEventListener('mouseleave', hide)
    return () => {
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

  return <div ref={host} className="hljs file-editor min-h-0 min-w-0 flex-1" />
}
