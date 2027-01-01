import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { Compartment, EditorState, RangeSet, StateEffect, StateField, type Range } from '@codemirror/state'
import { Decoration, type DecorationSet, EditorView, GutterMarker, gutterLineClass, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab, isolateHistory, undo } from '@codemirror/commands'
import type { RootContent } from 'hast'
import { detectLanguageFromPath, highlightTree } from '../../lib/syntaxHighlight'
import { isOverlayActive } from '../../lib/useFocusTrap'
import type { InlineChange, InlineFileDiff } from '../../../../shared/patch'
import { inlineRestore, type InlineComparison } from '../../lib/inlineReview'
import { useT } from '../../lib/i18n'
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
const deletedMarker = new DiffGutterMarker('cm-inline-diff-gutter-deleted review-trailing')
const leadingDeletion = new DiffGutterMarker('cm-inline-diff-gutter-deleted review-leading')

const selectedMarker = new DiffGutterMarker('cm-inline-diff-gutter-hover')
const activeLine = Decoration.line({ class: 'cm-inline-diff-hover' })
const activeText = Decoration.mark({ class: 'review-word' })
interface Markers { decorations: DecorationSet; gutters: RangeSet<GutterMarker> }
const empty: Markers = { decorations: Decoration.none, gutters: RangeSet.empty }
const diffEffect = StateEffect.define<Markers>()
const reviewEffect = StateEffect.define<Markers>()
function markerField(effect: typeof diffEffect) {
  return StateField.define<Markers>({
    create: () => empty,
    update(current, tr) {
      for (const item of tr.effects) if (item.is(effect)) return item.value
      if (!tr.docChanged) return current
      if (effect === reviewEffect) return empty
      return { decorations: current.decorations.map(tr.changes), gutters: current.gutters.map(tr.changes) }
    },
    provide: (field) => [
      EditorView.decorations.from(field, (value) => value.decorations),
      gutterLineClass.from(field, (value) => value.gutters)
    ]
  })
}
const diffState = markerField(diffEffect)
const reviewState = markerField(reviewEffect)

function diffDecorations(editor: EditorView, diff: InlineFileDiff | null): Markers {
  if (!diff) return empty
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
  for (const change of diff.changes) {
    if (change.added) continue
    const line = doc.line(Math.max(1, Math.min(change.startRow, doc.lines)))
    ranges.push(Decoration.line({ class: 'cm-inline-diff-deleted-marker' }).range(line.from))
    gutters.push((change.startRow ? deletedMarker : leadingDeletion).range(line.from))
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

export interface CodeEditorHandle {
  view: EditorView
  restore: (change: InlineChange, base: string) => void
  reveal: (row: number) => void
}

interface Props {
  filePath: string
  content: string
  wrap: boolean
  saving: boolean
  active?: { row: number; start: number; end: number }
  onChange: (text: string) => void
  inlineDiff?: InlineFileDiff | null
  ref: Ref<CodeEditorHandle>
  reviewed?: InlineChange
  comparison?: InlineComparison
}

export default function CodeEditor({ filePath, content, wrap, saving, active, onChange, inlineDiff, ref, reviewed, comparison }: Props): JSX.Element {
  const t = useT().topBar.previewTools
  const [restored, setRestored] = useState<EditorState['doc'] | null>(null)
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
        wrapping.of([]), syntax, diffState, reviewState, readonly.of([]),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return
          setRestored(null)
          change.current(update.state.doc.toString())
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
    // 仅同步编辑器外部的内容变更。局部恢复使用独立的编辑事务。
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

  useImperativeHandle(ref, () => {
    const editor = view.current!
    return {
      view: editor,
      reveal(row) {
        editor.dispatch({ effects: EditorView.scrollIntoView(editor.state.doc.line(row + 1).from, { y: 'center' }) })
      },
      restore(block, base) {
        if (saving || editor.state.readOnly || editor.composing || block !== reviewed || editor.state.doc.toString() !== content) return
        editor.dispatch({
          changes: inlineRestore(editor.state.doc, block, base),
          annotations: isolateHistory.of('full'),
          userEvent: 'input.restore'
        })
        setRestored(editor.state.doc)
        editor.focus()
      }
    }
  }, [content, reviewed, saving])

  useEffect(() => {
    if (!restored) return
    const timer = setTimeout(() => setRestored(null), 4500)
    return () => clearTimeout(timer)
  }, [restored])

  // Separate from the file decorations: only the active block changes on hover.
  useLayoutEffect(() => {
    const editor = view.current!
    if (!reviewed || !comparison) {
      if (editor.state.field(reviewState) !== empty) editor.dispatch({ effects: reviewEffect.of(empty) })
      return
    }
    const ranges: Range<Decoration>[] = []
    const gutters: Range<GutterMarker>[] = []
    const first = reviewed.added ? reviewed.startRow : Math.max(0, reviewed.startRow - 1)
    for (let i = 0; i < Math.max(1, reviewed.added); i++) {
      const line = editor.state.doc.line(first + i + 1)
      ranges.push(activeLine.range(line.from))
      gutters.push(selectedMarker.range(line.from))
      for (const { from, to } of comparison.after[i] ?? []) ranges.push(activeText.range(line.from + from, line.from + to))
    }
    editor.dispatch({ effects: reviewEffect.of({ decorations: Decoration.set(ranges, true), gutters: RangeSet.of(gutters) }) })
  }, [reviewed, comparison])

  useLayoutEffect(() => {
    const editor = view.current
    if (!editor || !active || editor.hasFocus) return
    const from = editor.state.doc.line(active.row + 1).from
    editor.dispatch({ selection: { anchor: from + active.start, head: from + active.end }, scrollIntoView: true })
  }, [active])

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1">
      <div ref={host} className="hljs file-editor min-h-0 min-w-0 flex-1" />
      {restored && <div className="review-feedback" role="status">
        {t.restored}
        <button type="button" disabled={saving} onClick={() => {
          const editor = view.current
          if (editor && editor.state.doc === restored && !editor.state.readOnly) {
            undo(editor)
            editor.focus()
          }
        }}>{t.undoRestore}</button>
      </div>}
      <CodeMinimap content={content} diff={inlineDiff ?? null} scroller={scroller} />
    </div>
  )
}
