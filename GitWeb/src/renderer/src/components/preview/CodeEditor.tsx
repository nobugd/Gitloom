import { useEffect, useLayoutEffect, useRef } from 'react'
import { Compartment, EditorState, StateEffect, StateField, type Range } from '@codemirror/state'
import { Decoration, type DecorationSet, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import type { RootContent } from 'hast'
import { detectLanguageFromPath, highlightTree } from '../../lib/syntaxHighlight'
import { isOverlayActive } from '../../lib/useFocusTrap'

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
}

export default function CodeEditor({ filePath, content, wrap, saving, active, onChange }: Props): JSX.Element {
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
        wrapping.of([]), syntax, readonly.of([]),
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

  useLayoutEffect(() => {
    const editor = view.current
    if (!editor || !active || editor.hasFocus) return
    const from = editor.state.doc.line(active.row + 1).from
    editor.dispatch({ selection: { anchor: from + active.start, head: from + active.end }, scrollIntoView: true })
  }, [active])

  return <div ref={host} className="hljs file-editor min-h-0 min-w-0 flex-1" />
}
