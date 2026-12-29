import { memo, useEffect, useRef, useState } from 'react'
import { COLORS, createEngine, defineColor, SHAPES, type Shape, type Theme } from '@meowsora/bloub-core'
import { mountAvatar, type AvatarOptions, type MountedAvatar } from '@meowsora/bloub-core/player'
import { DEFAULT_APP_SETTINGS, type GitinLook } from '../../../shared/settings'
import { useMediaQuery } from '../lib/useMediaQuery'
import { useAppSettingsStore } from '../store/appSettingsStore'
import type { GitinMood } from './Gitin'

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

// 造型列表和不支持 WebGL 2 的环境共用官方引擎的静态轮廓，无需为每个缩略图启动播放器。
const Poster = memo(function Poster({ shape, body, eyes }: { shape: Shape; body: string; eyes: string }) {
  const frame = createEngine({ shape }).sample(0)
  const points = frame.body.radii.map((radius, i, radii) => {
    const angle = (2 * Math.PI * i) / radii.length
    return `${radius * Math.cos(angle)},${radius * Math.sin(angle)}`
  })
  return (
    <svg viewBox="-1.525 -1.525 3.05 3.05" className="absolute size-[140%] pointer-events-none">
      <polygon points={points.join(' ')} fill={body} />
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
  preview: boolean
  theme?: Theme
  tone: string | null
  body: string | null
}

export default function BloubFace({ shape, mood, happy, size, preview, theme, tone, body }: Props): JSX.Element {
  const currentTheme = useBloubTheme()
  const variant = theme ?? currentTheme
  const { base, eyes: defaultEyes } = bloubPalette(shape, variant, body)
  const eyes = tone ?? defaultEyes
  const material = useAppSettingsStore((s) => s.settings?.gitinMaterial ?? DEFAULT_APP_SETTINGS.gitinMaterial)
  const paused = useMediaQuery('(prefers-reduced-motion: reduce)')
  const canvas = useRef<HTMLCanvasElement>(null)
  const player = useRef<MountedAvatar | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (preview || !canvas.current) return
    // 更新时传入完整配置，沿用同一个播放器，让造型、表情和材质平滑过渡。
    const options: AvatarOptions = {
      ...poses[mood],
      ...(happy && { expression: 'smile' }),
      shape: shape.id,
      theme: variant,
      size,
      color: defineColor({ body: base as `#${string}`, eyes: eyes as `#${string}` }),
      material: material === 'plush' ? { type: 'plush', brush: true } : material,
      follow: true,
      paused,
      onRenderStatus: (status) => setReady(status === 'ready')
    }
    if (player.current) player.current.update(options)
    else player.current = mountAvatar(canvas.current, options)
  }, [shape, variant, size, base, eyes, material, mood, happy, paused, preview])

  // 仅在卸载或切到静态预览时释放绘图资源。上下文临时丢失时保留播放器以便自动恢复。
  useEffect(() => {
    if (preview) return
    return () => {
      player.current?.destroy()
      player.current = null
    }
  }, [preview])

  return (
    <>
      {!preview && <canvas ref={canvas} className="absolute size-[140%]" onPointerDown={() => player.current?.play('laugh')} />}
      {(preview || !ready) && <Poster shape={shape} body={base} eyes={eyes} />}
    </>
  )
}
