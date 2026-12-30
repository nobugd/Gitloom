import { useEffect, useState, type MouseEvent } from 'react'
import { isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { useLocale } from '../lib/i18n'
import type { Locale } from '../../../shared/i18n/locales'

/** Tauri drag regions start dragging on mousedown; double-click toggles maximize like native chrome. */
export function handleTitleBarDoubleClick(event: MouseEvent<HTMLElement>): void {
  if (!isTauri()) return
  const target = event.target
  if (!(target instanceof HTMLElement) || !target.hasAttribute('data-tauri-drag-region')) return
  event.preventDefault()
  void getCurrentWindow().toggleMaximize()
}

const LABELS: Record<Locale, { minimize: string; maximize: string; restore: string; close: string }> = {
  en: { minimize: 'Minimize', maximize: 'Maximize', restore: 'Restore', close: 'Close' },
  'zh-CN': { minimize: '最小化', maximize: '最大化', restore: '还原', close: '关闭' },
  'pt-BR': { minimize: 'Minimizar', maximize: 'Maximizar', restore: 'Restaurar', close: 'Fechar' },
  es: { minimize: 'Minimizar', maximize: 'Maximizar', restore: 'Restaurar', close: 'Cerrar' }
}

/**
 * Native-proportioned Windows/Linux window chrome buttons for undecorated Tauri
 * windows. Renders nothing in plain browser preview mode.
 */
export function WindowControls({ className = '' }: { className?: string }): JSX.Element | null {
  const t = LABELS[useLocale()]
  const tauri = isTauri()
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    if (!tauri) return
    const win = getCurrentWindow()
    let alive = true
    void win.isMaximized().then((value) => {
      if (alive) setMaximized(value)
    })
    let unlisten: (() => void) | undefined
    void win
      .onResized(() => {
        void win.isMaximized().then((value) => {
          if (alive) setMaximized(value)
        })
      })
      .then((fn) => {
        if (alive) unlisten = fn
        else fn()
      })
    return () => {
      alive = false
      unlisten?.()
    }
  }, [tauri])

  if (!tauri) return null

  const win = getCurrentWindow()
  const btn =
    'inline-flex h-full w-[42px] shrink-0 items-center justify-center text-secondary-text transition-colors duration-100 hover:bg-hover-overlay hover:text-primary-text active:bg-primary-text/15 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-command-blue'

  return (
    <div className={`flex h-full shrink-0 items-stretch select-none ${className}`}>
      <button
        type="button"
        onClick={() => void win.minimize()}
        title={t.minimize}
        aria-label={t.minimize}
        className={btn}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.15" aria-hidden>
          <line x1="0.5" y1="5" x2="9.5" y2="5" />
        </svg>
      </button>
      <button
        type="button"
        onClick={() => void win.toggleMaximize()}
        title={maximized ? t.restore : t.maximize}
        aria-label={maximized ? t.restore : t.maximize}
        className={btn}
      >
        {maximized ? (
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden>
            <rect x="0.75" y="2.5" width="6.75" height="6.75" rx="0.6" />
            <path d="M2.5 2.5V1.25C2.5 0.97 2.72 0.75 3 0.75H8.75C9.03 0.75 9.25 0.97 9.25 1.25V7C9.25 7.28 9.03 7.5 8.75 7.5H7.5" />
          </svg>
        ) : (
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden>
            <rect x="0.75" y="0.75" width="8.5" height="8.5" rx="0.75" />
          </svg>
        )}
      </button>
      <button
        type="button"
        onClick={() => void win.close()}
        title={t.close}
        aria-label={t.close}
        className="inline-flex h-full w-[44px] shrink-0 items-center justify-center text-secondary-text transition-colors duration-100 hover:bg-[#e81123] hover:text-white active:bg-[#c50f1f] active:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-danger-red"
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" aria-hidden>
          <line x1="1" y1="1" x2="9" y2="9" />
          <line x1="9" y1="1" x2="1" y2="9" />
        </svg>
      </button>
    </div>
  )
}

/**
 * Slim integrated drag bar for screens that do not render a full-width top bar
 * (Initial, Welcome, About, Settings/Messages without repo, and Standard sidebar mode).
 */
export function FramelessTitleBar({ title = 'Gitloom' }: { title?: string }): JSX.Element | null {
  if (!isTauri()) return null
  return (
    <div
      data-tauri-drag-region
      onDoubleClick={handleTitleBarDoubleClick}
      className="flex h-[32px] shrink-0 items-center border-b border-default-border bg-obsidian-panel pl-3 select-none"
    >
      <span data-tauri-drag-region className="text-[11.5px] font-medium tracking-[-0.01em] text-secondary-text">
        {title}
      </span>
      <span data-tauri-drag-region className="h-full min-w-4 flex-1" />
      <WindowControls />
    </div>
  )
}
