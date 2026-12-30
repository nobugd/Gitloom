import { afterEach, expect, it, vi } from 'vitest'

const key = 'gitloom:workbench-header-style'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('缺失或无效的顶栏配置使用单行，切换后重新加载保留双行', async () => {
  const values = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: values.get.bind(values), setItem: values.set.bind(values) })
  const load = async () => {
    vi.resetModules()
    return (await import('../src/renderer/src/store/workbenchLayoutStore')).useWorkbenchLayoutStore.getState()
  }
  expect((await load()).headerStyle).toBe('unified')
  values.set(key, 'unknown')
  const state = await load()
  expect(state.headerStyle).toBe('unified')
  state.setHeaderStyle('stacked')
  expect(values.get(key)).toBe('stacked')
  expect((await load()).headerStyle).toBe('stacked')
})
