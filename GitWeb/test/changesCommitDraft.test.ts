import React, { Children, createElement, isValidElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DEFAULT_APP_SETTINGS } from '../src/shared/settings'
import { saveProjectCommitPreferences } from '../src/renderer/src/lib/projectCommitPreferences'

// Run the mounted view's subscriptions explicitly since server rendering skips effects.
const effects: React.EffectCallback[] = []
vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof React>(),
  useLayoutEffect: (effect: React.EffectCallback) => effects.push(effect)
}))
const generate = vi.fn(async () => ({ summary: 'Generated', description: 'Body' }))
const config = vi.fn(async () => ({ settings: {}, apiKey: 'mock' }))
vi.mock('../src/renderer/src/lib/ai/commitMessage', () => ({ generateCommitMessage: generate }))
vi.mock('../src/renderer/src/store/aiStore', () => ({
  useAiStore: () => null, isAiConfigured: () => true
}))
vi.mock('../src/renderer/src/lib/commitAi', () => ({ getCommitAiConfig: config, useCommitAiAvailable: () => true }))
vi.mock('../src/renderer/src/lib/branchProtection', () => ({ directPushBlock: async () => null }))
vi.stubGlobal('window', {
  matchMedia: () => ({ matches: true }),
  api: { git: { diffStagedAll: async () => 'diff', remoteUrl: async () => null } }
})
vi.stubGlobal('navigator', { languages: ['en'] })
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) })
const { useRepoStore } = await import('../src/renderer/src/store/repoStore')
const { useAppSettingsStore } = await import('../src/renderer/src/store/appSettingsStore')
const { default: ChangesView } = await import('../src/renderer/src/views/ChangesView')
const { default: ConfirmDialog } = await import('../src/renderer/src/components/ConfirmDialog')
const commitChanges = vi.fn(async () => undefined)

beforeEach(() => {
  vi.clearAllMocks()
  storage.clear()
  // SSR normally reads Zustand's initial state, before the repository was opened.
  vi.spyOn(React, 'useSyncExternalStore').mockImplementation((_, snapshot) => snapshot())
  useRepoStore.setState({
    currentRepoPath: 'C:/repo', commitSummary: 'Manual', commitDescription: 'Notes', commitChanges,
    status: { branch: 'feature', entries: [{ path: 'a.ts', index: 'M', worktree: ' ' }] } as never
  })
  useAppSettingsStore.setState({ settings: {
    ...DEFAULT_APP_SETTINGS, language: 'en', sensitiveCheck: false, commitLanguage: 'ja',
    commitTemplate: '[{{branch}}] {{summary}}\n\n{{description}}\n{{files}}'
  } })
})
afterEach(() => { vi.restoreAllMocks() })

// Drive the view's own callbacks across React render passes without a browser or Git.
type Props = {
  children?: ReactNode; className?: string; open?: boolean; checked?: boolean
  onClick?: () => void; onCancel?: () => void; onConfirm?: () => void
  onChange?: (event: { target: { checked: boolean } }) => void
}
function controls(node: ReactNode): Props[] {
  return Children.toArray(node).flatMap((child): Props[] => {
    if (!isValidElement<Props>(child)) return []
    if (child.type === ConfirmDialog && !child.props.open) return []
    return [child.props, ...controls(child.props.children)]
  })
}
function interact(...steps: ((items: Props[]) => void)[]): void {
  function Harness() {
    effects.length = 0
    const items = controls(ChangesView())
    steps.shift()?.(items)
    return null
  }
  renderToStaticMarkup(createElement(Harness))
  expect(steps).toHaveLength(0)
}

it.each([['Manual', 'Notes'], ['Manual', ''], ['', 'Notes']])('requires confirmation before replacing %s / %s', (summary, description) => {
  useRepoStore.getState().setCommitDraft({ summary, description })
  interact(
    (items) => items.find((p) => p.className?.includes('btn-agent-icon'))!.onClick!(),
    (items) => items.find((p) => p.open && p.onConfirm)!.onCancel!()
  )
  expect(config).not.toHaveBeenCalled()
  expect(useRepoStore.getState()).toMatchObject({ commitSummary: summary, commitDescription: description })
})

it('only writes a raw draft after confirmation', async () => {
  interact(
    (items) => items.find((p) => p.className?.includes('btn-agent-icon'))!.onClick!(),
    (items) => {
      expect(config).not.toHaveBeenCalled()
      items.find((p) => p.open && p.onConfirm)!.onConfirm!()
    }
  )
  await vi.waitFor(() => expect(useRepoStore.getState().commitSummary).toBe('Generated'))
  expect(generate).toHaveBeenCalledWith({}, 'mock', expect.objectContaining({ branch: 'feature', statusLines: 'M  a.ts', diff: 'diff' }), 'ja', DEFAULT_APP_SETTINGS.commitMaxLength)
})

it.each(['edit', 'switch back'])('discards delayed AI output after %s', async (change) => {
  let finish!: (value: { summary: string; description: string }) => void
  generate.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  useRepoStore.getState().setCommitDraft({ summary: '', description: '' })
  interact((items) => items.find((p) => p.className?.includes('btn-agent-icon'))!.onClick!())
  const cleanup = effects.map((effect) => effect())
  try {
    await vi.waitFor(() => expect(generate).toHaveBeenCalledOnce())
    if (change === 'edit') useRepoStore.getState().setCommitDraft({ description: 'Edited' })
    else {
      useRepoStore.setState({ currentRepoPath: 'C:/another' })
      useRepoStore.setState({ currentRepoPath: 'C:/repo' })
    }
    finish({ summary: 'Stale', description: 'Stale' })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(useRepoStore.getState()).toMatchObject({ commitSummary: '', commitDescription: change === 'edit' ? 'Edited' : '' })
  } finally {
    for (const dispose of cleanup) dispose?.()
  }
})

it('generates with repository preferences and applies its template to the submitted draft', async () => {
  saveProjectCommitPreferences('C:/repo', { commitLanguage: 'es', commitTemplate: 'Team {{summary}}', commitMaxLength: 140 })
  useRepoStore.getState().setCommitDraft({ summary: '', description: '' })
  interact((items) => items.find((p) => p.className?.includes('btn-agent-icon'))!.onClick!())
  await vi.waitFor(() => expect(useRepoStore.getState().commitSummary).toBe('Generated'))
  expect(config).toHaveBeenCalledWith('C:/repo')
  expect(generate).toHaveBeenCalledWith({}, 'mock', expect.anything(), 'es', 140)
  interact((items) => items.find((p) => p.className?.includes('btn-primary min-w-0'))!.onClick!())
  await vi.waitFor(() => expect(commitChanges).toHaveBeenCalledWith('Team Generated', 'Body'))
})

it('restores template use when changing repositories', () => {
  interact(
    (items) => items.find((p) => p.checked === true)!.onChange!({ target: { checked: false } }),
    () => {
      const cleanup = effects.map((effect) => effect())
      try {
        useRepoStore.setState({ currentRepoPath: 'C:/another' })
      } finally {
        for (const dispose of cleanup) dispose?.()
      }
    },
    (items) => expect(items.some((p) => p.checked === true)).toBe(true)
  )
})

it.each([true, false])('submits the displayed preview with template enabled = %s', async (enabled) => {
  const summary = enabled ? '[feature] Manual' : 'Manual'
  const description = enabled ? 'Notes\na.ts' : 'Notes'
  interact(
    (items) => items.find((p) => p.checked === true)!.onChange!({ target: { checked: enabled } }),
    (items) => {
      expect(useRepoStore.getState().commitSummary).toBe('Manual')
      items.find((p) => p.className?.includes('btn-primary min-w-0'))!.onClick!()
    }
  )
  await vi.waitFor(() => expect(commitChanges).toHaveBeenCalledWith(summary, description))
  expect(generate).not.toHaveBeenCalled()
})
