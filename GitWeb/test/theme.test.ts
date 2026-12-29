import { mockIPC, mockWindows } from '@tauri-apps/api/mocks'
import { afterEach, expect, it, vi } from 'vitest'
import { applyTheme, resolveTheme } from '../src/renderer/src/lib/theme'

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
