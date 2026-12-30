import { useT } from '../../lib/i18n'
import { memo, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Loader2, Minus, Plus, RotateCw } from 'lucide-react'
import * as pdfjsLib from 'pdfjs-dist'
// Vite 的 ?url 在构建时导出资源地址，静态分析只能看到原始工作线程模块。
// oxlint-disable-next-line import/default
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import 'pdfjs-dist/web/pdf_viewer.css'
import { formatByteSize, PreviewReadError, readRepoFileBinary } from '../../lib/filePreviewKind'
import { toolbar } from './CodePreview'
import { PreviewError, type BinaryProps } from './FilePreviewer'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

interface Loaded {
  doc: pdfjsLib.PDFDocumentProxy
  first: pdfjsLib.PDFPageProxy
  size: number
}

const Page = memo(function Page({ doc, first, number, scale, rotation, render }: Omit<Loaded, 'size'> & {
  number: number
  scale: number
  rotation: number
  render: boolean
}): JSX.Element {
  const t = useT().topBar.previewTools
  const [page, setPage] = useState<pdfjsLib.PDFPageProxy>()
  const [failed, setFailed] = useState(false)
  const host = useRef<HTMLDivElement>(null)
  // 未访问的页面按首页尺寸占位，实际尺寸在首次进入缓冲区后保留。
  const proxy = page ?? first
  const viewport = proxy.getViewport({ scale, rotation: (proxy.rotate + rotation) % 360 })
  useEffect(() => {
    if (!render || page) return
    let active = true
    doc.getPage(number).then((value) => { if (active) setPage(value) })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [doc, number, render, page])

  useEffect(() => {
    const root = host.current
    if (!render || !page || !root) return
    let active = true
    let task: pdfjsLib.RenderTask | undefined
    let layer: pdfjsLib.TextLayer | undefined
    // 每轮渲染独占画布和文字层，防止旧任务取消期间复用同一画布。
    const canvas = document.createElement('canvas')
    const text = document.createElement('div')
    async function draw(target: HTMLDivElement, current: pdfjsLib.PDFPageProxy): Promise<void> {
      const view = current.getViewport({ scale, rotation: (current.rotate + rotation) % 360 })
      const ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(16777216 / (view.width * view.height)))
      canvas.width = Math.ceil(view.width * ratio)
      canvas.height = Math.ceil(view.height * ratio)
      canvas.style.width = '100%'
      canvas.style.height = '100%'
      text.className = 'textLayer'
      text.style.setProperty('--total-scale-factor', String(scale * current.userUnit))
      text.style.setProperty('--scale-round-x', '1px')
      text.style.setProperty('--scale-round-y', '1px')
      target.replaceChildren(canvas, text)
      task = current.render({ canvas, viewport: view, transform: [ratio, 0, 0, ratio, 0, 0] })
      layer = new pdfjsLib.TextLayer({ textContentSource: current.streamTextContent(), container: text, viewport: view })
      await Promise.all([task.promise, layer.render()])
    }
    setFailed(false)
    void draw(root, page).catch(() => { if (active) setFailed(true) })
    return () => {
      active = false
      task?.cancel()
      layer?.cancel()
      root.replaceChildren()
      canvas.width = canvas.height = 0
    }
  }, [render, page, scale, rotation])

  return (
    <div data-page={number} className="relative mx-auto mb-4 overflow-hidden rounded-[3px] bg-white shadow-md ring-1 ring-black/15"
      style={{ width: viewport.width, height: viewport.height }}>
      <div ref={host} className="absolute inset-0" />
      {failed && <span className="relative inline-block rounded-sm bg-obsidian-panel px-2 py-1 text-caption text-danger-red">{t.pageError(number)}</span>}
    </div>
  )
})

function Pages({ doc, first, size, headerLeft, headerRight }: Loaded & { headerLeft?: ReactNode; headerRight?: ReactNode }): JSX.Element {
  const messages = useT()
  const t = messages.topBar.previewTools
  const scroll = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState(1)
  const [draft, setDraft] = useState<string>()
  const [range, setRange] = useState([1, 2])
  const [rotation, setRotation] = useState(0)
  const [zoom, setZoom] = useState<number>()
  const [width, setWidth] = useState(0)
  const base = first.getViewport({ scale: 1, rotation: (first.rotate + rotation) % 360 })
  const scale = zoom ?? (width ? Math.max(1, width - 32) / base.width : 1)
  const count = doc.numPages

  useLayoutEffect(() => {
    const root = scroll.current!
    const resize = new ResizeObserver(() => setWidth(root.clientWidth))
    resize.observe(root)
    // 同一个观察器追踪所有占位页，只为可见区及上下各一页分配画布。
    const visible = new Set<number>()
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const n = Number((entry.target as HTMLElement).dataset.page)
        if (entry.isIntersecting) visible.add(n)
        else visible.delete(n)
      }
      if (!visible.size) return
      const start = Math.min(...visible)
      setCurrent(root.scrollTop > 0 && root.scrollTop + root.clientHeight >= root.scrollHeight - 1 ? count : start)
      setRange([start - 1, Math.max(...visible) + 1])
    }, { root })
    for (const child of root.children) observer.observe(child)
    return () => { observer.disconnect(); resize.disconnect() }
  }, [count])

  function jump(n: number): void {
    const next = Math.max(1, Math.min(count, Math.round(n) || current))
    scroll.current?.children[next - 1]?.scrollIntoView({ block: 'start', inline: 'nearest' })
    setDraft(undefined)
    setCurrent(next)
  }
  // 缩放与旋转改变前面所有占位页的高度，重新锚定当前页。
  const layout = useRef({ scale, rotation })
  const anchor = useEffectEvent(() => scroll.current?.children[current - 1]?.scrollIntoView({ block: 'start' }))
  useLayoutEffect(() => {
    const previous = layout.current
    if (previous.scale !== scale || previous.rotation !== rotation) anchor()
    layout.current = { scale, rotation }
  }, [scale, rotation])

  return (
    <>
      <div className={`diff-file-head ${toolbar}`}>
        {headerLeft && <div className="min-w-0 flex-1">{headerLeft}</div>}
        <span className={`${headerLeft ? 'hidden shrink-0 xl:inline' : 'mr-auto'} font-mono text-meta tabular-nums text-tertiary-text`}>
          PDF · {formatByteSize(size)}
        </span>
        <span className="h-3.5 w-px shrink-0 bg-default-border" aria-hidden />
        <div className="flex shrink-0 items-center gap-0.5">
          <button type="button" title={t.prevPage} aria-label={t.prevPage} disabled={current === 1} onClick={() => jump(current - 1)}><ChevronLeft size={13} aria-hidden /></button>
          <input aria-label={t.page} className="h-6 w-12 rounded-sm border border-default-border bg-coal-raised px-1 text-center font-mono text-meta tabular-nums text-primary-text outline-none focus:border-command-blue"
            type="number" min={1} max={count} value={draft ?? current} onChange={(e) => setDraft(e.target.value)}
            onBlur={() => { if (draft !== undefined) jump(Number(draft)) }}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
          <span className="px-1 font-mono text-meta tabular-nums text-tertiary-text">/ {count}</span>
          <button type="button" title={t.nextPage} aria-label={t.nextPage} disabled={current === count} onClick={() => jump(current + 1)}><ChevronRight size={13} aria-hidden /></button>
        </div>
        <span className="h-3.5 w-px shrink-0 bg-default-border" aria-hidden />
        <div className="flex shrink-0 items-center gap-0.5">
          <button type="button" title={t.zoomOut} aria-label={t.zoomOut} onClick={() => setZoom(Math.max(0.1, scale / 1.2))}><Minus size={13} aria-hidden /></button>
          <span className="min-w-[44px] text-center font-mono text-meta tabular-nums text-primary-text">{Math.round(scale * 100)}%</span>
          <button type="button" title={t.zoomIn} aria-label={t.zoomIn} onClick={() => setZoom(Math.min(8, scale * 1.2))}><Plus size={13} aria-hidden /></button>
        </div>
        <button type="button" aria-pressed={zoom === undefined} onClick={() => setZoom(undefined)}>{t.width}</button>
        <button type="button" title={t.rotate} aria-label={t.rotate} onClick={() => setRotation((rotation + 90) % 360)}><RotateCw size={13} aria-hidden /></button>
        {headerRight && (
          <>
            <span className="h-3.5 w-px shrink-0 bg-default-border" aria-hidden />
            {headerRight}
          </>
        )}
      </div>
      <div ref={scroll} className="min-h-0 flex-1 overflow-auto bg-midnight-base p-4">
        {Array.from({ length: count }, (_, i) =>
          <Page key={i} doc={doc} first={first} number={i + 1} scale={scale} rotation={rotation}
            render={i + 1 >= range[0] && i + 1 <= range[1]} />)}
      </div>
    </>
  )
}

export default function PdfPreview({ repoPath, filePath, onOpenDefault, headerLeft, headerRight }: BinaryProps): JSX.Element {
  const messages = useT()
  const t = messages.topBar.previewTools
  const [loaded, setLoaded] = useState<Loaded>()
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    let task: pdfjsLib.PDFDocumentLoadingTask | undefined
    readRepoFileBinary(repoPath, filePath, 50 * 1024 * 1024).then(async ({ data, size }) => {
      if (!active) return
      task = pdfjsLib.getDocument({ data })
      const doc = await task.promise
      const first = await doc.getPage(1)
      if (active) setLoaded({ doc, first, size })
    }).catch((e) => {
      if (active) setError(e instanceof PreviewReadError ? e.message : t.pdfError)
    })
    return () => {
      active = false
      // 加载任务统一拥有文档与工作线程，销毁一次即可。
      void task?.destroy()
    }
  }, [repoPath, filePath, t])

  if (error) {
    return (
      <>
        {(headerLeft || headerRight) && (
          <div className={`diff-file-head ${toolbar}`}>
            <div className="min-w-0 flex-1">{headerLeft}</div>
            {headerRight}
          </div>
        )}
        <PreviewError message={error} onOpenDefault={onOpenDefault} />
      </>
    )
  }
  return loaded ? <Pages {...loaded} headerLeft={headerLeft} headerRight={headerRight} /> : (
    <>
      {(headerLeft || headerRight) && (
        <div className={`diff-file-head ${toolbar}`}>
          <div className="min-w-0 flex-1">{headerLeft}</div>
          {headerRight}
        </div>
      )}
      <div className="flex h-full min-h-[160px] flex-1 items-center justify-center gap-2 text-caption text-tertiary-text">
        <Loader2 size={14} className="animate-spin" aria-hidden />
        <span>{messages.topBar.loadingFile}</span>
      </div>
    </>
  )
}
