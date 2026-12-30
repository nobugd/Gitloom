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
  expect(document.documentElement.dataset.darkSurface).toBe('graphite')
  expect(document.documentElement.dataset.theme).toBeUndefined()
  expect(document.documentElement.style.colorScheme).toBe('dark')
})

it.each(['light', 'dark-hc', 'light-hc'] as const)('clears dark surfaces on %s', (theme) => {
  vi.stubGlobal('document', { documentElement: { dataset: {}, style: {} } })
  applyTheme('dark', { darkSurface: 'slate' })
  expect(document.documentElement.dataset.darkSurface).toBe('slate')
  applyTheme(theme, { darkSurface: 'slate' })
  expect(document.documentElement.dataset.darkSurface).toBeUndefined()
})

it('sets atomic CSS View Transition variables for shrink on dark-to-light and expand on light-to-dark, deferring native window theme sync', async () => {
  const vars = new Map<string, string>()
  const root = {
    dataset: {} as Record<string, string>,
    style: {
      colorScheme: '',
      setProperty: (k: string, v: string) => vars.set(k, v),
      removeProperty: (k: string) => vars.delete(k)
    }
  }
  let finishTransition!: () => void
  const startViewTransition = vi.fn((cb: () => void) => {
    cb()
    return {
      ready: Promise.resolve(),
      finished: new Promise<void>((resolve) => {
        finishTransition = resolve
      })
    }
  })
  vi.stubGlobal('window', {
    innerWidth: 1200,
    innerHeight: 800,
    matchMedia: () => ({ matches: false })
  })
  vi.stubGlobal('document', { documentElement: root, startViewTransition })
  vi.stubGlobal('isTauri', true)
  mockWindows('main')
  const invoke = vi.fn()
  mockIPC(invoke)

  const origin = { getBoundingClientRect: () => ({ left: 10, top: 750, width: 30, height: 30 }) } as HTMLElement
  const persist = vi.fn()

  // Dark → Light: sets radial-shrink and CSS center/radius before snapshot; does not call setTheme mid-transition.
  switchThemeWithTransition('light', origin, persist)
  expect(startViewTransition).toHaveBeenCalledTimes(1)
  expect(persist).toHaveBeenCalledTimes(1)
  expect(root.dataset.theme).toBe('light')
  expect(root.dataset.themeTransition).toBe('radial-shrink')
  expect(vars.get('--theme-tx')).toBe('25px')
  expect(vars.get('--theme-ty')).toBe('765px')
  expect(vars.get('--theme-r')).toMatch(/^\d+(\.\d+)?px$/)
  expect(invoke).not.toHaveBeenCalled()

  finishTransition()
  await Promise.resolve()
  await Promise.resolve()
  expect(root.dataset.themeTransition).toBeUndefined()
  expect(vars.size).toBe(0)
  expect(invoke).toHaveBeenLastCalledWith('plugin:window|set_theme', { label: 'main', value: 'light' })

  // Light → Dark: sets radial-expand and defers native window theme sync until finished.
  switchThemeWithTransition('dark', origin, persist, 'obsidian')
  expect(root.dataset.darkSurface).toBe('obsidian')
  expect(startViewTransition).toHaveBeenCalledTimes(2)
  expect(persist).toHaveBeenCalledTimes(2)
  expect(root.dataset.theme).toBeUndefined()
  expect(root.dataset.themeTransition).toBe('radial-expand')
  expect(vars.get('--theme-tx')).toBe('25px')
  expect(vars.get('--theme-ty')).toBe('765px')
  expect(invoke).toHaveBeenCalledTimes(1)

  finishTransition()
  await Promise.resolve()
  await Promise.resolve()
  expect(root.dataset.themeTransition).toBeUndefined()
  expect(invoke).toHaveBeenLastCalledWith('plugin:window|set_theme', { label: 'main', value: 'dark' })
})
