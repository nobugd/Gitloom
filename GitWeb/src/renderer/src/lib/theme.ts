import { isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect } from 'react'
import type { ColorSchemePreference } from '../../../shared/settings'
import { prefersReducedMotion } from './disintegrate'
import { SHEET_EXPO, SHEET_SPRING } from './sheetReveal'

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
 * Switches the app theme with a directional circular View Transition anchored at `origin`:
 * - Dark → Light: the old dark layer shrinks from the screen edges into the button (R → 0),
 *   unveiling the light theme from the outside in.
 * - Light → Dark: the new dark layer expands outward from the button across the screen (0 → R).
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
  const endR = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy))
  const shrink = !currentTheme.startsWith('light') && nextTheme.startsWith('light')

  const seq = ++themeTransitionSeq
  root.dataset.themeTransition = shrink ? 'radial-shrink' : 'radial-expand'

  const transition = startViewTransition.call(document, () => {
    applyTheme(nextTheme)
    onPersist()
  })

  void transition.ready
    .then(() => {
      if (seq !== themeTransitionSeq) return
      const clipPath = shrink
        ? [`circle(${endR}px at ${cx}px ${cy}px)`, `circle(0px at ${cx}px ${cy}px)`]
        : [`circle(0px at ${cx}px ${cy}px)`, `circle(${endR}px at ${cx}px ${cy}px)`]
      root.animate(
        { clipPath },
        {
          duration: 500,
          easing: shrink ? SHEET_SPRING : SHEET_EXPO,
          fill: 'both',
          pseudoElement: shrink ? '::view-transition-old(root)' : '::view-transition-new(root)'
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
