import { isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect } from 'react'
import { flushSync } from 'react-dom'
import type { ColorSchemePreference, DarkSurface } from '../../../shared/settings'
import { prefersReducedMotion } from './disintegrate'

export type ResolvedTheme = 'dark' | 'light' | 'dark-hc' | 'light-hc'

let themeTransitionSeq = 0

export function resolveTheme(preference: ColorSchemePreference): ResolvedTheme {
  const prefersDark =
    preference === 'system' ? window.matchMedia('(prefers-color-scheme: dark)').matches : preference === 'dark'
  const prefersHc = window.matchMedia('(prefers-contrast: more)').matches
  if (prefersDark) return prefersHc ? 'dark-hc' : 'dark'
  return prefersHc ? 'light-hc' : 'light'
}

function syncWindowTheme(theme: ResolvedTheme): void {
  if (!isTauri()) return
  const scheme = theme.startsWith('light') ? 'light' : 'dark'
  void getCurrentWindow().setTheme(scheme).catch((error) => {
    console.warn('Failed to sync window theme', error)
  })
}

/** Dark is the CSS `@theme` baseline — omit `data-theme` for that variant. */
export function applyTheme(theme: ResolvedTheme, options?: { syncWindow?: boolean; darkSurface?: DarkSurface }): void {
  const root = document.documentElement
  if (theme === 'dark') {
    delete root.dataset.theme
    root.dataset.darkSurface = options?.darkSurface ?? 'graphite'
  } else {
    // 浅色和高对比度始终使用独立配色，保留设置供切回普通深色时使用。
    delete root.dataset.darkSurface
    root.dataset.theme = theme
  }
  const scheme = theme.startsWith('light') ? 'light' : 'dark'
  root.style.colorScheme = scheme
  const transitioning = Boolean(root.dataset.themeTransition)
  if ((options?.syncWindow ?? true) && !transitioning) {
    syncWindowTheme(theme)
  }
}

function clearTransitionVars(root: HTMLElement): void {
  delete root.dataset.themeTransition
  if (typeof root.style.removeProperty === 'function') {
    root.style.removeProperty('--theme-tx')
    root.style.removeProperty('--theme-ty')
    root.style.removeProperty('--theme-r')
  }
}

/**
 * Switches the app theme with an atomic CSS-driven directional circular View Transition:
 * - Dark → Light (`radial-shrink`): old dark layer stays on top and collapses R → 0 into `origin`.
 * - Light → Dark (`radial-expand`): new dark layer expands 0 → R outward from `origin`.
 *
 * Driving the clip-path purely via CSS `@keyframes` + CSS variables set before `startViewTransition`
 * prevents the 1-frame unclipped flash on Light → Dark, while freezing descendant CSS transitions
 * and deferring native WebView2 `setTheme` until `transition.finished` prevents mid-wipe flicker.
 */
export function switchThemeWithTransition(
  preference: ColorSchemePreference,
  origin: HTMLElement | null,
  onPersist: () => void,
  darkSurface?: DarkSurface
): void {
  const nextTheme = resolveTheme(preference)
  const root = document.documentElement
  const currentTheme = (root.dataset.theme as ResolvedTheme | undefined) ?? 'dark'
  const startViewTransition = (
    document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> }
    }
  ).startViewTransition

  if (currentTheme === nextTheme || prefersReducedMotion() || typeof startViewTransition !== 'function') {
    applyTheme(nextTheme, { darkSurface })
    onPersist()
    return
  }

  const vw = window.innerWidth
  const vh = window.innerHeight
  const rect = origin?.getBoundingClientRect()
  const hasOrigin = Boolean(rect && (rect.width > 0 || rect.height > 0))
  const cx = hasOrigin && rect ? rect.left + rect.width / 2 : vw / 2
  const cy = hasOrigin && rect ? rect.top + rect.height / 2 : vh / 2
  const endR = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy))
  const shrink = !currentTheme.startsWith('light') && nextTheme.startsWith('light')

  const seq = ++themeTransitionSeq
  if (typeof root.style.setProperty === 'function') {
    root.style.setProperty('--theme-tx', `${cx}px`)
    root.style.setProperty('--theme-ty', `${cy}px`)
    root.style.setProperty('--theme-r', `${endR}px`)
  }
  root.dataset.themeTransition = shrink ? 'radial-shrink' : 'radial-expand'

  const transition = startViewTransition.call(document, () => {
    // Commit both CSS variables and React state synchronously before the browser snapshots the new view.
    applyTheme(nextTheme, { syncWindow: false, darkSurface })
    flushSync(() => {
      onPersist()
    })
  })

  void transition.finished
    .catch(() => undefined)
    .finally(() => {
      if (seq !== themeTransitionSeq) return
      clearTransitionVars(root)
      syncWindowTheme(nextTheme)
    })
}

/**
 * Keeps `data-theme` in sync with the user preference and OS media queries.
 * Preference `system` follows `prefers-color-scheme`; contrast media bumps to *-hc.
 */
export function useResolvedTheme(preference: ColorSchemePreference, darkSurface: DarkSurface = 'graphite'): void {
  useEffect(() => {
    function sync(): void {
      applyTheme(resolveTheme(preference), { darkSurface })
    }
    sync()

    const scheme = window.matchMedia('(prefers-color-scheme: dark)')
    const contrast = window.matchMedia('(prefers-contrast: more)')
    scheme.addEventListener('change', sync)
    contrast.addEventListener('change', sync)
    return () => {
      scheme.removeEventListener('change', sync)
      contrast.removeEventListener('change', sync)
    }
  }, [preference, darkSurface])
}
