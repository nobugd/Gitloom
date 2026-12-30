import { mockIPC, mockWindows } from '@tauri-apps/api/mocks'
import { afterEach, expect, it, vi } from 'vitest'
import { applyTheme, resolveTheme, switchThemeWithTransition } from '../src/renderer/src/lib/theme'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('keeps the main window and CSS in sync across system and preference changes', () => {
  const media = { dark: true, contrast: false }
  vi.stubGlobal('window', {
    matchMedia: (query: string) => ({ matches: query.includes('contrast') ? media.contrast : media.dark })
  })
  vi.stubGlobal('document', { documentElement: { dataset: {}, style: {} } })
  vi.stubGlobal('isTauri', true)
  mockWindows('main')
  const invoke = vi.fn()
  mockIPC(invoke)

  applyTheme(resolveTheme('system'))
  media.dark = false
  applyTheme(resolveTheme('system'))
  media.contrast = true
  applyTheme(resolveTheme('dark'))
  expect(document.documentElement.dataset.theme).toBe('dark-hc')
  applyTheme(resolveTheme('light'))
  expect(document.documentElement.dataset.theme).toBe('light-hc')
  expect(document.documentElement.style.colorScheme).toBe('light')
  expect(invoke.mock.calls.map(([command, args]) => [command, args])).toEqual(
    ['dark', 'light', 'dark', 'light'].map((value) => ['plugin:window|set_theme', { label: 'main', value }])
  )
})

it('applies the browser theme without a native window', () => {
  vi.stubGlobal('document', { documentElement: { dataset: { theme: 'light' }, style: {} } })
  applyTheme('dark')
  expect(document.documentElement.dataset.theme).toBeUndefined()
  expect(document.documentElement.style.colorScheme).toBe('dark')
})

it('shrinks the old dark layer into the button on dark-to-light and expands from the button on light-to-dark', async () => {
  const animate = vi.fn()
  const root = { dataset: {} as Record<string, string>, style: {} as Record<string, string>, animate }
  const startViewTransition = vi.fn((cb: () => void) => {
    cb()
    return { ready: Promise.resolve(), finished: Promise.resolve() }
  })
  vi.stubGlobal('window', {
    innerWidth: 1200,
    innerHeight: 800,
    matchMedia: () => ({ matches: false })
  })
  vi.stubGlobal('document', { documentElement: root, startViewTransition })

  const origin = { getBoundingClientRect: () => ({ left: 10, top: 750, width: 30, height: 30 }) } as HTMLElement
  const persist = vi.fn()

  // Dark → Light: old dark layer collapses R → 0 into the trigger button.
  switchThemeWithTransition('light', origin, persist)
  expect(startViewTransition).toHaveBeenCalledTimes(1)
  expect(persist).toHaveBeenCalledTimes(1)
  expect(root.dataset.theme).toBe('light')
  expect(root.dataset.themeTransition).toBe('radial-shrink')
  await Promise.resolve()
  expect(animate).toHaveBeenLastCalledWith(
    {
      clipPath: [
        expect.stringMatching(/^circle\(\d+(\.\d+)?px at 25px 765px\)$/),
        'circle(0px at 25px 765px)'
      ]
    },
    expect.objectContaining({ pseudoElement: '::view-transition-old(root)' })
  )

  // Light → Dark: new dark layer expands 0 → R outward from the trigger button.
  switchThemeWithTransition('dark', origin, persist)
  expect(startViewTransition).toHaveBeenCalledTimes(2)
  expect(persist).toHaveBeenCalledTimes(2)
  expect(root.dataset.theme).toBeUndefined()
  expect(root.dataset.themeTransition).toBe('radial-expand')
  await Promise.resolve()
  expect(animate).toHaveBeenLastCalledWith(
    {
      clipPath: [
        'circle(0px at 25px 765px)',
        expect.stringMatching(/^circle\(\d+(\.\d+)?px at 25px 765px\)$/)
      ]
    },
    expect.objectContaining({ pseudoElement: '::view-transition-new(root)' })
  )
})
