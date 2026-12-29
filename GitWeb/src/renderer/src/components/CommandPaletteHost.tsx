import { lazy, Suspense, useEffect, useState } from 'react'
import { isOverlayActive } from '../lib/useFocusTrap'

const CommandPalette = lazy(() => import('./CommandPalette'))
const OPEN_EVENT = 'gitloom:open-command-palette'

export function openCommandPalette(): void {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT))
}

export default function CommandPaletteHost(): JSX.Element | null {
  // 首次触发前不加载 cmdk，关闭后保留组件以播放退出动画。
  const [open, setOpen] = useState<boolean | null>(null)

  useEffect(() => {
    const onOpen = (): void => setOpen(true)
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.isComposing || isOverlayActive()) return
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((v) => !v)
      }
    }
    window.addEventListener(OPEN_EVENT, onOpen)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener(OPEN_EVENT, onOpen)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  if (open === null) return null
  return (
    <Suspense fallback={null}>
      <CommandPalette open={open} close={() => setOpen(false)} />
    </Suspense>
  )
}
