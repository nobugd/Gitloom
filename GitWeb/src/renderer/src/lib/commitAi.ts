import { isHarnessProvider, resolveActiveConfig } from '../../../shared/ai'
import { aiNotConfiguredMessage } from '../../../shared/aiPrompts'
import { credentialKey, getActiveAiConfig, isAiConfigured, useAiStore } from '../store/aiStore'
import { readProjectPreferences, useProjectHosting } from '../store/projectHostingStore'
import { getLocale } from './i18n'

export function useCommitAiAvailable(): boolean {
  const provider = useProjectHosting().preferences.commitAi
  return useAiStore(({ settings, apiKey }) => {
    if (!settings || !provider || provider === settings.activeProvider) return isAiConfigured(settings, apiKey)
    return isHarnessProvider(provider) || !!settings.providers[provider]?.model.trim()
  })
}

export async function getCommitAiConfig(repoPath: string) {
  const provider = readProjectPreferences(repoPath).commitAi
  if (!provider) return getActiveAiConfig()
  if (!useAiStore.getState().settings) await useAiStore.getState().loadSettings()
  const current = useAiStore.getState().settings
  if (!current || !Object.hasOwn(current.providers, provider)) throw new Error(aiNotConfiguredMessage(getLocale()))
  if (current.activeProvider === provider) return getActiveAiConfig()
  const settings = { ...current, activeProvider: provider }
  const apiKey = isHarnessProvider(provider) ? '' : await window.api.secrets.get(credentialKey(provider)) ?? ''
  if (!isAiConfigured(settings, apiKey)) throw new Error(aiNotConfiguredMessage(getLocale()))
  return { settings, apiKey, config: resolveActiveConfig(settings) }
}
