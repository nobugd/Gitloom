import { isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect } from 'react'
import type { ColorSchemePreference } from '../../../shared/settings'
import { prefersReducedMotion } from './disintegrate'
import { SHEET_EXPO } from './sheetReveal'

export type ResolvedTheme = 'dark' | 'light' | 'dark-hc' | 'light-hc'

let themeTransitionSeq = 0

export function resolveTheme(preference: ColorSchemePreference): ResolvedTheme {
  const prefersDark =
    preference === 'system' ? window.matchMedia('(prefers-color-scheme: dark)').matches : preference === 'dark'
  const prefersHc = window.matchMedia('(prefers-contrast: more)').matches
  if (prefersDark) return prefersHc ? 'dark-hc' : 'dark'
  return prefersHc ? 'light-hc' : 'light'
}

/** Dark is the CSS `@theme` baseline — omit `data-theme` for that variant. */
export function applyTheme(theme: ResolvedTheme): void {
  const root = document.documentElement
  if (theme === 'dark') {
    delete root.dataset.theme
  } else {
    root.dataset.theme = theme
  }
  const scheme = theme.startsWith('light') ? 'light' : 'dark'
  root.style.colorScheme = scheme
  if (isTauri()) {
    void getCurrentWindow().setTheme(scheme).catch((error) => {
      console.warn('Failed to sync window theme', error)
    })
  }
}

/**
 * Switches the app theme with a radial circular reveal expanding from `origin`
 * (matching the Settings sheet reveal curve), falling back cleanly when reduced
 * motion is enabled or View Transitions are unavailable.
 */
export function switchThemeWithTransition(
  preference: ColorSchemePreference,
  origin: HTMLElement | null,
  onPersist: () => void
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
    applyTheme(nextTheme)
    onPersist()
    return
  }

  const vw = window.innerWidth
  const vh = window.innerHeight
  const rect = origin?.getBoundingClientRect()
  const hasOrigin = Boolean(rect && (rect.width > 0 || rect.height > 0))
  const cx = hasOrigin && rect ? rect.left + rect.width / 2 : vw / 2
  const cy = hasOrigin && rect ? rect.top + rect.height / 2 : vh / 2
  const startR = hasOrigin && rect ? Math.max(rect.width, rect.height) / 2 : 0
  const endR = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy))

  const seq = ++themeTransitionSeq
  root.dataset.themeTransition = 'radial'

  const transition = startViewTransition.call(document, () => {
    applyTheme(nextTheme)
    onPersist()
  })

  void transition.ready
    .then(() => {
      if (seq !== themeTransitionSeq) return
      root.animate(
        {
          clipPath: [`circle(${startR}px at ${cx}px ${cy}px)`, `circle(${endR}px at ${cx}px ${cy}px)`]
        },
        {
          duration: 480,
          easing: SHEET_EXPO,
          fill: 'both',
          pseudoElement: '::view-transition-new(root)'
        }
      )
    })
    .catch(() => {
      // Transition was skipped by a newer rapid click or unsupported context.
    })

  void transition.finished
    .catch(() => undefined)
    .finally(() => {
      if (seq === themeTransitionSeq) delete root.dataset.themeTransition
    })
}

/**
 * Keeps `data-theme` in sync with the user preference and OS media queries.
 * Preference `system` follows `prefers-color-scheme`; contrast media bumps to *-hc.
 */
export function useResolvedTheme(preference: ColorSchemePreference): void {
  useEffect(() => {
    function sync(): void {
      applyTheme(resolveTheme(preference))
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
  }, [preference])
}
