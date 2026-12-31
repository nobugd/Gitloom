import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, SwatchBook } from 'lucide-react'
import { DARK_SURFACES, type DarkSurface } from '../../../shared/settings'
import { resolveTheme, switchThemeWithTransition } from '../lib/theme'
import { useClickOutside } from '../lib/useClickOutside'
import { useMenuKeyboard } from '../lib/useMenuKeyboard'
import { useT } from '../lib/i18n'
import { useAppSettingsStore } from '../store/appSettingsStore'

/** Miniature of a dark surface: canvas, panel chrome, accent and text colors. */
export function SurfaceSwatch({ surface, className = 'h-6 w-10' }: { surface: DarkSurface; className?: string }): JSX.Element {
  return (
    <svg viewBox="0 0 32 20" aria-hidden data-preview-surface={surface} className={`shrink-0 rounded-[4px] ${className}`}>
      <rect width="32" height="20" fill="var(--m-bg)" />
      <rect width="32" height="5" fill="var(--m-panel)" />
      <rect y="5" width="10" height="15" fill="var(--m-panel)" />
      <rect x="1.5" y="8" width="7" height="2.2" rx="1.1" fill="var(--m-blue)" />
      <rect x="1.5" y="12.2" width="4.5" height="1.8" rx="0.9" fill="var(--m-raised)" />
      <rect x="13.5" y="8.4" width="7.5" height="2.2" rx="1.1" fill="var(--m-text)" opacity="0.85" />
      <rect x="13.5" y="13" width="15" height="3.6" rx="1.6" fill="var(--m-raised)" />
      <circle cx="27.6" cy="9.5" r="1.9" fill="var(--m-blue)" />
      <rect x="0.5" y="0.5" width="31" height="19" rx="3.5" fill="none" stroke="#ffffff1f" />
    </svg>
  )
}

// 三个入口共用一次保存。跟随系统且已处于深色时，保留跟随设置。
export function selectDarkSurface(darkSurface: DarkSurface, origin: HTMLElement | null): void {
  const { settings, updateSettings } = useAppSettingsStore.getState()
  if (resolveTheme(settings?.colorScheme ?? 'system').startsWith('light')) {
    switchThemeWithTransition('dark', origin, () => void updateSettings({ colorScheme: 'dark', darkSurface }), darkSurface)
  } else {
    void updateSettings({ darkSurface })
  }
}

export default function DarkSurfaceButton({ className, size = 16 }: { className: string; size?: number }): JSX.Element {
  const t = useT().settings.appearance
  const active = useAppSettingsStore((s) => s.settings?.darkSurface ?? 'graphite')
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const close = useCallback(() => {
    setOpen(false)
    trigger.current?.focus()
  }, [])
  useClickOutside([trigger, menu], () => setOpen(false))
  useMenuKeyboard(menu, open, close)

  // 页脚和侧栏共用菜单，按实际尺寸定位，窄窗口内留出焦点边框。
  useLayoutEffect(() => {
    if (!open) return
    function position(): void {
      const rect = trigger.current?.getBoundingClientRect()
      const panel = menu.current
      if (!rect || !panel) return
      const above = rect.top - panel.offsetHeight - 6
      panel.style.top = Math.max(8, above >= 8 ? above : Math.min(rect.bottom + 6, window.innerHeight - panel.offsetHeight - 8)) + 'px'
      panel.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - panel.offsetWidth - 8)) + 'px'
    }
    position()
    window.addEventListener('resize', position)
    return () => window.removeEventListener('resize', position)
  }, [open])

  const title = t.darkSurfaceTitle + ' · ' + t.surfaces[active]
  return (
    <>
      <button ref={trigger} type="button" className={className} title={title} aria-label={title}
        aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <SwatchBook size={size} aria-hidden />
      </button>
      {open && createPortal(
        <div ref={menu} role="menu" aria-label={t.darkSurface}
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget) && e.relatedTarget !== trigger.current) setOpen(false) }}
          className="fixed z-[100] max-h-[calc(100vh-16px)] w-44 max-w-[calc(100vw-16px)] overflow-auto rounded-[10px] border border-default-border bg-obsidian-panel p-1.5 shadow-floating">
          {DARK_SURFACES.map((surface) => (
            <button key={surface} type="button" role="menuitem" aria-current={active === surface}
              onClick={() => { close(); selectDarkSurface(surface, trigger.current) }}
              className="flex w-full items-center gap-2 rounded-sm px-2 py-2 text-body text-primary-text hover:bg-hover-overlay active:bg-active-overlay">
              <SurfaceSwatch surface={surface} />
              {t.surfaces[surface]}
              {active === surface && <Check size={14} className="ml-auto text-command-blue" aria-hidden />}
            </button>
          ))}
        </div>,
        document.body
      )}
    </>
  )
}
