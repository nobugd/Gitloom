import { describe, expect, it } from 'vitest'
import { HARNESS_IDS } from '../src/shared/ai'

describe('local AI tools and routing options', () => {
  it('offers omp and pi as installed CLI harnesses', () => {
    expect(HARNESS_IDS).toContain('omp')
    expect(HARNESS_IDS).toContain('pi')
  })

  it('adds Magpie as a keyless local routing provider', async () => {
    const { KEYLESS_PROVIDERS, isAiConfigured } = await import('../src/renderer/src/store/aiStore')
    expect(KEYLESS_PROVIDERS.has('magpie')).toBe(true)
    const settings = {
      activeProvider: 'magpie', keyProvider: 'magpie', samplingMode: 'system', maxDiffChars: 6000,
      userSampling: { thinking: {}, nonThinking: {} }, reasoningEffort: 'off', investigationConcurrency: 1,
      investigationContextTokens: 32768,
      providers: { magpie: { model: 'group/cheap-free-split', apiBaseUrl: 'http://127.0.0.1:3425/v1' } }
    } as never
    expect(isAiConfigured(settings, '')).toBe(true)
  })
})
