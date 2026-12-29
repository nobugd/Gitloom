import { create } from 'zustand'
import { useRepoStore, type ViewName } from '../store/repoStore'

export const AI_SETTINGS_SECTION_ID = 'configuracoes-ia'

export type SettingsTab = 'general' | 'identity' | 'ai' | 'aiRules' | 'gitin' | 'appearance' | 'security' | 'diagnostics'
type ReturnView = Exclude<ViewName, 'settings' | 'about'>

/** The Settings tab on screen and the view to return to when Settings folds back. */
export const useSettingsTabStore = create<{
  tab: SettingsTab
  returnView: ReturnView
  setTab: (tab: SettingsTab) => void
  setReturnView: (view: ReturnView) => void
}>((set) => ({
  tab: 'general',
  returnView: 'changes',
  setTab: (tab) => set({ tab }),
  setReturnView: (returnView) => set({ returnView })
}))

function rememberReturnView(): void {
  const current = useRepoStore.getState().view
  if (current !== 'settings' && current !== 'about') {
    useSettingsTabStore.getState().setReturnView(current)
  }
}

/** Opens Settings on a given tab. */
export function openSettings(tab: SettingsTab): void {
  rememberReturnView()
  useSettingsTabStore.getState().setTab(tab)
  useRepoStore.getState().setView('settings')
}

/** Toggles Settings open or folds it back to the view the user came from. */
export function toggleSettings(): void {
  const repo = useRepoStore.getState()
  if (repo.view === 'settings') {
    repo.setView(useSettingsTabStore.getState().returnView)
    return
  }
  rememberReturnView()
  repo.setView('settings')
}

/** Opens Settings on the AI tab. */
export function openAiSettings(): void {
  openSettings('ai')
}
