import { useCallback, useEffect, useRef, useState } from 'react'
import { DEFAULT_APP_SETTINGS } from '../../../../shared/settings'
import { useAppSettingsStore } from '../../store/appSettingsStore'
import type { InlineFileDiff, InlineLineStatus } from '../../../../shared/patch'

interface Props {
  /** 当前文件内容，用于绘制缩略代码行。 */
  content: string
  /** 与内容对应的行级差异；为空时只显示缩略图。 */
  diff: InlineFileDiff | null
  /** 需要同步和控制的滚动容器。 */
  scroller: HTMLElement | null
}

function cssColor(styles: CSSStyleDeclaration, name: string, fallback: string): string {
  return styles.getPropertyValue(name).trim() || fallback
}

/**
 * 源码编辑器右侧的改动缩略图：用色条表现新增、修改和删除区域，
 * 并同步显示当前视口，点击或拖动可以直接跳转滚动位置。
 */
export default function CodeMinimap({ content, diff, scroller }: Props): JSX.Element {
  const host = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const dragging = useRef(false)
  const minimapStyle = useAppSettingsStore((s) => s.settings?.minimapStyle ?? DEFAULT_APP_SETTINGS.minimapStyle)
  const wide = minimapStyle === 'wide'
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [themeVersion, setThemeVersion] = useState(0)
  const [viewport, setViewport] = useState({ scrollTop: 0, clientHeight: 1, scrollHeight: 1 })

  useEffect(() => {
    const element = host.current
    if (!element) return
    const measure = (): void => {
      const width = element.clientWidth
      const height = element.clientHeight
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const observer = new MutationObserver(() => setThemeVersion((version) => version + 1))
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-dark-surface', 'style']
    })
    return () => observer.disconnect()
  }, [])

  const syncViewport = useCallback(() => {
    if (!scroller) return
    const next = {
      scrollTop: scroller.scrollTop,
      clientHeight: scroller.clientHeight,
      scrollHeight: scroller.scrollHeight
    }
    setViewport((prev) =>
      prev.scrollTop === next.scrollTop &&
      prev.clientHeight === next.clientHeight &&
      prev.scrollHeight === next.scrollHeight
        ? prev
        : next
    )
  }, [scroller])

  useEffect(() => {
    if (!scroller) return
    // oxlint-disable-next-line react/set-state-in-effect -- read the scroll container's metrics when it mounts
    syncViewport()
    scroller.addEventListener('scroll', syncViewport, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(syncViewport)
    observer?.observe(scroller)
    return () => {
      scroller.removeEventListener('scroll', syncViewport)
      observer?.disconnect()
    }
  }, [scroller, syncViewport])

  // content、diff 和尺寸变化都可能改变 scrollHeight，需要重新读取一次视口比例。
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- content or diff can change scrollHeight without resizing the element
    syncViewport()
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- content, diff and size are triggers for a fresh scrollHeight read
  }, [content, diff, size, syncViewport])

  useEffect(() => {
    const target = canvas.current
    const element = host.current
    if (!target || !element || size.width <= 0 || size.height <= 0) return
    const context = target.getContext('2d')
    if (!context) return

    const dpr = window.devicePixelRatio || 1
    const pixelWidth = Math.max(1, Math.round(size.width * dpr))
    const pixelHeight = Math.max(1, Math.round(size.height * dpr))
    if (target.width !== pixelWidth) target.width = pixelWidth
    if (target.height !== pixelHeight) target.height = pixelHeight
    context.setTransform(dpr, 0, 0, dpr, 0, 0)
    context.clearRect(0, 0, size.width, size.height)

    const styles = getComputedStyle(element)
    const ink = cssColor(styles, '--color-tertiary-text', '#8a8f98')
    const green = cssColor(styles, '--color-success-green', '#3fb950')
    const blue = cssColor(styles, '--color-diff-hunk-ink', cssColor(styles, '--color-command-blue', '#58a6ff'))
    const red = cssColor(styles, '--color-danger-red', '#f85149')

    const lines = content.split('\n')
    const lineCount = Math.max(1, lines.length)
    const pad = 6
    const usable = Math.max(1, size.height - pad * 2)
    const step = usable / lineCount
    const width = size.width
    const deletedRows = new Set<number>()
    if (diff) {
      for (const change of diff.changes) {
        if (change.added === 0 && change.deleted.length > 0) {
          deletedRows.add(Math.max(0, Math.min(change.startRow - 1, lineCount - 1)))
        }
      }
    }

    const colorOf = (row: number): string | null => {
      const status: InlineLineStatus = diff?.statuses[row] ?? 'unchanged'
      if (status === 'added') return green
      if (status === 'modified') return blue
      return deletedRows.has(row) ? red : null
    }

    context.imageSmoothingEnabled = false
    if (!wide) {
      // 边缘模式像 IDEA 的滚动条标记：在原生滚动条上叠加细横线，不占额外宽度。
      for (let row = 0; row < lineCount; row++) {
        const color = colorOf(row)
        if (!color) continue
        const y = pad + row * step + step / 2 - 1
        context.globalAlpha = 0.95
        context.fillStyle = color
        context.fillRect(1, y, Math.max(1, width - 1), 2)
      }
      context.globalAlpha = 1
      void themeVersion
      // oxlint-disable-next-line react/exhaustive-effect-dependencies -- themeVersion is a redraw trigger: canvas colors come from the current theme's CSS variables
      return
    }

    const parsed = Array.from({ length: lineCount }, () => ({ indent: 0, length: 0 }))
    let maxLength = 1
    for (let row = 0; row < lineCount; row++) {
      const line = lines[row] ?? ''
      let indent = 0
      while (indent < line.length && (line[indent] === ' ' || line[indent] === '\t')) indent++
      const length = line.length - indent
      if (length > maxLength) maxLength = length
      parsed[row] = { indent, length }
    }

    const contentWidth = width - 8
    for (let row = 0; row < lineCount; row++) {
      const color = colorOf(row)
      const { indent, length } = parsed[row]
      const slotTop = pad + row * step
      const bandHeight = Math.max(2, Math.min(step, 8))
      if (color) {
        context.globalAlpha = 0.16
        context.fillStyle = color
        context.fillRect(0, slotTop + Math.max(0, (step - bandHeight) / 2), width, bandHeight)
      }
      if (length === 0) continue
      const barHeight = Math.max(1, Math.min(3, step * 0.72))
      const indentShift = Math.min(contentWidth * 0.22, indent * 0.55)
      const available = Math.max(3, contentWidth - indentShift - 3)
      const barWidth = Math.max(3, Math.min(available, (length / maxLength) * available))
      context.globalAlpha = color ? 0.95 : 0.38
      context.fillStyle = color ?? ink
      context.fillRect(4 + indentShift, slotTop + Math.max(0, (step - barHeight) / 2), barWidth, barHeight)
    }
    context.globalAlpha = 1
    void themeVersion
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- themeVersion is a redraw trigger: canvas colors come from the current theme's CSS variables
  }, [content, diff, size, themeVersion, wide])

  const scrollable = viewport.scrollHeight > viewport.clientHeight + 1
  const heightPercent = scrollable
    ? Math.min(100, Math.max(6, (viewport.clientHeight / viewport.scrollHeight) * 100))
    : 100
  const maxTop = 100 - heightPercent
  const topPercent = scrollable
    ? Math.min(1, Math.max(0, viewport.scrollTop / (viewport.scrollHeight - viewport.clientHeight))) * maxTop
    : 0

  function scrollFromPointer(clientY: number): void {
    if (!scroller) return
    const element = host.current
    if (!element) return
    const rect = element.getBoundingClientRect()
    if (rect.height <= 0) return
    const range = scroller.scrollHeight - scroller.clientHeight
    if (range <= 0) return
    const ratio = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height))
    scroller.scrollTo({ top: ratio * range })
  }

  return (
    <div
      ref={host}
      className={`code-minimap group cursor-pointer touch-none overflow-hidden select-none ${
        wide
          ? 'relative h-full w-[72px] shrink-0 border-l border-default-border bg-obsidian-panel/50'
          : 'absolute inset-y-0 right-0 z-20 h-full w-[14px]'
      }`}
      onWheel={(event) => {
        if (!scroller || wide) return
        const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
        scroller.scrollTo({ top: scroller.scrollTop + delta })
        event.preventDefault()
      }}
      onPointerDown={(event) => {
        if (!scroller || event.button !== 0) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        dragging.current = true
        scrollFromPointer(event.clientY)
      }}
      onPointerMove={(event) => {
        if (dragging.current) scrollFromPointer(event.clientY)
      }}
      onPointerUp={(event) => {
        dragging.current = false
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId)
        }
      }}
      onPointerCancel={() => {
        dragging.current = false
      }}
    >
      <canvas ref={canvas} aria-hidden="true" className="block size-full" />
      {wide && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 rounded-[3px] border border-command-blue/45 bg-command-blue/10 transition-colors duration-100 group-hover:border-command-blue/70 group-hover:bg-command-blue/15"
          style={{ top: `${topPercent}%`, height: `${heightPercent}%` }}
        />
      )}
    </div>
  )
}
