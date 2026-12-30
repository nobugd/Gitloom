import { useT } from '../../lib/i18n'
import { useEffect, useState } from 'react'
import { Grid2x2, Loader2, Maximize2, Minus, Moon, Plus, RotateCw, Sun } from 'lucide-react'
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch'
import { extension, formatByteSize, imageLimit, imageUrl, isSvgPath, isTiffPath, PreviewReadError, readRepoFileBinary } from '../../lib/filePreviewKind'
import CodePreview, { toolbar } from './CodePreview'
import { PreviewError, type BinaryProps } from './FilePreviewer'

async function tiffUrl(buffer: ArrayBuffer, t: ReturnType<typeof useT>['topBar']['previewTools']): Promise<string> {
  const { default: UTIF } = await import('utif2')
  const page = UTIF.decode(buffer)[0]
  // 压缩文件大小不能代表解码开销，分配画布前先检查首帧像素数。
  const width = Number((page?.t256 as number[])?.[0])
  const height = Number((page?.t257 as number[])?.[0])
  if (!(width > 0 && height > 0 && width * height <= 32000000)) throw new PreviewReadError(t.tiff)
  UTIF.decodeImage(buffer, page)
  const canvas = document.createElement('canvas')
  canvas.width = page.width
  canvas.height = page.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new PreviewReadError(t.canvas)
  ctx.putImageData(new ImageData(new Uint8ClampedArray(UTIF.toRGBA8(page)), page.width, page.height), 0, 0)
  return canvas.toDataURL('image/png')
}

export default function ImagePreview({ repoPath, filePath, onOpenDefault, headerLeft, headerRight }: BinaryProps): JSX.Element {
  const messages = useT()
  const t = messages.topBar.previewTools
  const [image, setImage] = useState<{ url: string; size: number; svg?: string }>()
  const [error, setError] = useState('')
  const [source, setSource] = useState(false)
  const [dimensions, setDimensions] = useState('')
  const [scale, setScale] = useState(1)
  const [angle, setAngle] = useState(0)
  const [background, setBackground] = useState('grid')

  useEffect(() => {
    let active = true
    let blob: string | undefined
    readRepoFileBinary(repoPath, filePath, imageLimit).then(async (file) => {
      if (!active) return
      if (!isTiffPath(filePath)) blob = imageUrl(file)
      const url = blob ?? await tiffUrl(file.data.buffer, t)
      // SVG 只进入图片上下文或纯文本代码视图，绝不将标记插入页面。
      const svg = isSvgPath(filePath) ? new TextDecoder().decode(file.data) : undefined
      if (active) setImage({ url, size: file.size, svg })
    }).catch((e) => {
      if (active) setError(e instanceof PreviewReadError ? e.message : t.imageError)
    })
    return () => {
      active = false
      if (blob) URL.revokeObjectURL(blob)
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
  if (!image) {
    return (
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
  const swapped = angle % 180 !== 0
  return (
    <TransformWrapper minScale={0.1} maxScale={16} centerZoomedOut onTransform={(_, state) => setScale(state.scale)}>
      {({ zoomIn, zoomOut, resetTransform }) => <>
        <div className={`diff-file-head ${toolbar}`}>
          {headerLeft && <div className="min-w-0 flex-1">{headerLeft}</div>}
          <span className={`${headerLeft ? 'hidden shrink-0 xl:inline' : 'mr-auto'} font-mono text-meta tabular-nums text-tertiary-text`}>
            {dimensions}{formatByteSize(image.size)} · {extension(filePath).toUpperCase()}
          </span>
          {image.svg !== undefined && (
            <>
              <span className="h-3.5 w-px shrink-0 bg-default-border" aria-hidden />
              <div className="diff-segmented" role="group">
                <button type="button" aria-pressed={!source} onClick={() => setSource(false)}>{t.preview}</button>
                <button type="button" aria-pressed={source} onClick={() => setSource(true)}>SVG {t.source}</button>
              </div>
            </>
          )}
          {!source && (
            <>
              <span className="h-3.5 w-px shrink-0 bg-default-border" aria-hidden />
              <div className="flex shrink-0 items-center gap-0.5">
                <button type="button" title={t.zoomOut} aria-label={t.zoomOut} onClick={() => void zoomOut()}><Minus size={13} aria-hidden /></button>
                <span className="min-w-[44px] text-center font-mono text-meta tabular-nums text-primary-text">{Math.round(scale * 100)}%</span>
                <button type="button" title={t.zoomIn} aria-label={t.zoomIn} onClick={() => void zoomIn()}><Plus size={13} aria-hidden /></button>
              </div>
              <button type="button" title={t.fit} onClick={() => { setAngle(0); void resetTransform() }}>
                <Maximize2 size={12} aria-hidden />
                <span>{t.fit}</span>
              </button>
              <button type="button" title={t.rotate} aria-label={t.rotate} onClick={() => setAngle((angle + 90) % 360)}><RotateCw size={13} aria-hidden /></button>
              <div className="diff-segmented" role="group" aria-label={t.background}>
                <button type="button" title={t.grid} aria-label={t.grid} aria-pressed={background === 'grid'} onClick={() => setBackground('grid')}>
                  <Grid2x2 size={12} aria-hidden />
                </button>
                <button type="button" title={t.dark} aria-label={t.dark} aria-pressed={background === 'dark'} onClick={() => setBackground('dark')}>
                  <Moon size={12} aria-hidden />
                </button>
                <button type="button" title={t.light} aria-label={t.light} aria-pressed={background === 'light'} onClick={() => setBackground('light')}>
                  <Sun size={12} aria-hidden />
                </button>
              </div>
            </>
          )}
          {headerRight && (
            <>
              <span className="h-3.5 w-px shrink-0 bg-default-border" aria-hidden />
              {headerRight}
            </>
          )}
        </div>
        {source ? <CodePreview filePath={filePath} content={image.svg ?? ''} hideToolbar /> :
          <div className="min-h-0 flex-1 overflow-hidden [container-type:size]" style={{
            background: background === 'dark' ? '#121215' : background === 'light' ? '#f5f5f4' :
              'repeating-conic-gradient(var(--color-coal-raised) 0 25%, var(--color-midnight-base) 0 50%) 0 0 / 20px 20px'
          }}>
            <TransformComponent wrapperStyle={{ width: '100%', height: '100%' }}
              contentStyle={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
              <img src={image.url} alt={filePath} draggable={false} className="shrink-0 max-w-none object-contain"
                style={{ width: swapped ? '100cqh' : '100%', height: swapped ? '100cqw' : '100%', transform: `rotate(${angle}deg)` }}
                onLoad={({ currentTarget: img }) => setDimensions(`${img.naturalWidth} × ${img.naturalHeight} px · `)}
                onError={() => setError(t.imageFormat)} />
            </TransformComponent>
          </div>}
      </>}
    </TransformWrapper>
  )
}
