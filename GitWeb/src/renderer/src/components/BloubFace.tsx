import { memo, useEffect, useId, useRef, useState } from 'react'
import { COLORS, createEngine, defineColor, SHAPES, type Shape, type Theme } from '@meowsora/bloub-core'
import { mountAvatar, type AvatarOptions, type MaterialId, type MountedAvatar } from '@meowsora/bloub-core/player'
import { DEFAULT_APP_SETTINGS, type GitinLook } from '../../../shared/settings'
import { useMediaQuery } from '../lib/useMediaQuery'
import { useAppSettingsStore } from '../store/appSettingsStore'
import type { GitinMood } from './Gitin'

export type GitinMaterial = MaterialId
type BloubAction = Parameters<MountedAvatar['play']>[0]

/**
 * Bloub's viewport spans `VIEW_EXTENT = 305 / 100 = 3.05` reference radii, while the
 * reference body diameter is `2.0`. Scaling the local canvas by `3.05 / 2 = 1.525`
 * (adjusted per material's internal `BODY_SCALE`) matches the native Gitin orb's
 * optical diameter 1:1 across every size without double-scaling under `.gitin`'s CSS zoom.
 */
const MATERIAL_CANVAS_SCALE: Record<GitinMaterial, number> = {
  flat: 1.525,
  plush: 1.62,
  sticker: 1.48,
  matrix: 1.56
}

const MAX_BUFFER_PIXELS = 4096

export function bloubCanvasSize(baseSize: number, material: GitinMaterial): number {
  return Math.round(baseSize * MATERIAL_CANVAS_SCALE[material])
}

/**
 * Target WebGL drawing-buffer side in device pixels for a Bloub rendered inside a
 * `.gitin` box zoomed from `baseSize` to `size`. Floor at 2x supersampling so curves,
 * eyes, fur, and sticker ink stay crisp on 100%/125% displays and during hover/drag scale.
 */
export function bloubBufferPixels(localCanvasSize: number, size: number, baseSize: number, dpr: number): number {
  const visualSize = (localCanvasSize * size) / baseSize
  const safeDpr = Number.isFinite(dpr) && dpr > 0 ? dpr : 1
  const density = Math.min(Math.max(safeDpr, 2), 3)
  return Math.max(1, Math.min(MAX_BUFFER_PIXELS, Math.round(visualSize * density)))
}

export function bloubShape(look: GitinLook): Shape | undefined {
  return SHAPES.find((shape) => shape.id === look)
}

// 复用颜色选择器的亮度判断，浅色身体上的默认眼睛和勾选标记都用深色。
export function isPale(color: string): boolean {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color)
  if (!hex) return false
  const [r, g, b] = hex.slice(1).map((h) => parseInt(h, 16))
  return 0.299 * r + 0.587 * g + 0.114 * b > 170
}

export function useBloubTheme(): Theme {
  const scheme = useAppSettingsStore((s) => s.settings?.colorScheme ?? 'system')
  const dark = useMediaQuery('(prefers-color-scheme: dark)')
  return scheme === 'system' ? (dark ? 'dark' : 'light') : scheme
}

export function bloubPalette(shape: Shape, theme: Theme, body: string | null) {
  const original = COLORS.find((c) => c.id === shape.color)![theme]
  const base = body ?? original
  return { original, base, eyes: isPale(base) ? '#000000' : '#ffffff' }
}

// 直接使用助手已有的状态，避免等待用户授权时仍显示正在执行。
const poses = {
  idle: { state: 'idle' },
  thinking: { state: 'think' },
  working: { state: 'work' },
  sleeping: { state: 'sleep' },
  pending: { state: 'listen', expression: 'curious' },
  idea: { state: 'idle', expression: 'surprise' },
  error: { state: 'idle', expression: 'concern' }
} as const satisfies Record<GitinMood, AvatarOptions>

const QUIRK_ACTIONS: Partial<Record<string, BloubAction>> = {
  wink: 'wink',
  curious: 'tilt',
  scan: 'glance',
  hop: 'hop',
  stretch: 'stretch',
  surprise: 'startle',
  nod: 'nod',
  pleased: 'nod',
  giggle: 'laugh',
  pout: 'shake',
  sorry: 'shake'
}

export function bloubQuirkAction(quirk: string): BloubAction | undefined {
  return QUIRK_ACTIONS[quirk]
}

// 造型列表和不支持 WebGL 2 的环境共用官方引擎的静态轮廓，无需为每个缩略图启动播放器。
const Poster = memo(function Poster({ shape, body, eyes }: { shape: Shape; body: string; eyes: string }) {
  const sheenId = useId()
  const frame = createEngine({ shape }).sample(0)
  const points = frame.body.radii
    .map((radius, i, radii) => {
      const angle = (2 * Math.PI * i) / radii.length
      return `${radius * Math.cos(angle)},${radius * Math.sin(angle)}`
    })
    .join(' ')
  return (
    <svg viewBox="-1.525 -1.525 3.05 3.05" className="bloub-layer pointer-events-none absolute size-[152.5%]">
      <defs>
        <radialGradient id={sheenId} cx="35%" cy="24%" r="74%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.26" />
          <stop offset="48%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.2" />
        </radialGradient>
      </defs>
      <polygon points={points} fill={body} />
      <polygon points={points} fill={`url(#${sheenId})`} />
      {frame.eyes.map((eye, i) => (
        <polygon key={i} points={eye.points.map(({ x, y }) => `${x},${y}`).join(' ')} fill={eyes} />
      ))}
    </svg>
  )
})

interface Props {
  shape: Shape
  mood: GitinMood
  happy: boolean
  size: number
  baseSize: number
  gaze: boolean
  live: boolean
  quirk: { id: number; name: string } | null
  preview: boolean
  theme?: Theme
  tone: string | null
  body: string | null
  material?: GitinMaterial
}

export default function BloubFace({
  shape,
  mood,
  happy,
  size,
  baseSize,
  gaze,
  live,
  quirk,
  preview,
  theme,
  tone,
  body,
  material: materialOverride
}: Props): JSX.Element {
  const currentTheme = useBloubTheme()
  const variant = theme ?? currentTheme
  const { base, eyes: defaultEyes } = bloubPalette(shape, variant, body)
  const eyes = tone ?? defaultEyes
  const savedMaterial = useAppSettingsStore((s) => s.settings?.gitinMaterial ?? DEFAULT_APP_SETTINGS.gitinMaterial)
  const material = materialOverride ?? savedMaterial
  const paused = useMediaQuery('(prefers-reduced-motion: reduce)')
  const canvas = useRef<HTMLCanvasElement>(null)
  const player = useRef<MountedAvatar | null>(null)
  const [ready, setReady] = useState(false)

  const localCanvasSize = bloubCanvasSize(baseSize, material)

  useEffect(() => {
    const el = canvas.current
    if (preview || !el) return

    function syncBuffer(): void {
      if (!el) return
      const target = bloubBufferPixels(localCanvasSize, size, baseSize, window.devicePixelRatio || 1)
      if (el.width !== target || el.height !== target) {
        el.width = target
        el.height = target
      }
    }

    // 更新时传入完整配置，沿用同一个播放器，让造型、表情和材质平滑过渡。
    const options: AvatarOptions = {
      ...poses[mood],
      ...(happy && { expression: 'smile' }),
      shape: shape.id,
      theme: variant,
      size: localCanvasSize,
      color: defineColor({ body: base as `#${string}`, eyes: eyes as `#${string}` }),
      material: material === 'plush' ? { type: 'plush', brush: live } : material,
      follow: gaze,
      paused,
      onRenderStatus: (status) => setReady(status === 'ready')
    }
    if (player.current) player.current.update(options)
    else player.current = mountAvatar(el, options)

    // mountAvatar's internal fitBuffer reads getBoundingClientRect(), which returns 40%
    // during .edge-orb's entrance scale animation (gitin-in: scale 0.4 -> 1). Override
    // immediately and re-sync after ResizeObserver / DPR changes so edges stay sharp.
    syncBuffer()
    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncBuffer) : null
    resizeObserver?.observe(el)
    const densityMedia =
      typeof window.matchMedia === 'function' ? window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`) : null
    densityMedia?.addEventListener('change', syncBuffer)

    return () => {
      resizeObserver?.disconnect()
      densityMedia?.removeEventListener('change', syncBuffer)
    }
  }, [shape, variant, localCanvasSize, size, baseSize, base, eyes, material, mood, happy, gaze, live, paused, preview])

  useEffect(() => {
    if (preview || !quirk) return
    const action = bloubQuirkAction(quirk.name)
    if (action) player.current?.play(action)
  }, [preview, quirk])

  // 仅在卸载或切到静态预览时释放绘图资源。上下文临时丢失时保留播放器以便自动恢复。
  useEffect(() => {
    if (preview) return
    return () => {
      player.current?.destroy()
      player.current = null
      setReady(false)
    }
  }, [preview])

  return (
    <>
      {!preview && <canvas ref={canvas} className={`bloub-layer absolute${live || gaze ? '' : ' pointer-events-none'}`} />}
      {(preview || !ready) && <Poster shape={shape} body={base} eyes={eyes} />}
    </>
  )
}
