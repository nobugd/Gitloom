import { create } from 'zustand'
import { DEFAULT_APP_SETTINGS, type AppSettings } from '../../../shared/settings'
import { loadLocale } from '../lib/catalog'
import { effectiveLocale, resolveLocale, type Locale } from '../../../shared/i18n/locales'

const DEFAULTS: AppSettings = DEFAULT_APP_SETTINGS

interface AppSettingsState {
  settings: AppSettings | null
  // OS language as main resolves it. Seeded from navigator so the first paint
  // is already in roughly the right language before the IPC answer arrives.
  systemLocale: Locale
  loadSettings: () => Promise<void>
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>
}

// Bumps on every load/update so an in-flight get() cannot overwrite a newer
// toggle the user just made (classic SettingsView mount race).
let settingsEpoch = 0
let languageEpoch = 0

export const useAppSettingsStore = create<AppSettingsState>((set, get) => {
  // 设置读取、保存和失败回滚都可能带回另一种语言。等待字典后再检查版本，
  // 防止旧请求覆盖用户刚刚提交的设置。
  async function applySettings(settings: AppSettings, epoch: number, systemLocale = get().systemLocale): Promise<void> {
    if (epoch !== settingsEpoch) return
    await loadLocale(effectiveLocale(settings.language ?? 'system', systemLocale))
    if (epoch === settingsEpoch) set({ settings, systemLocale })
  }

  return {
    settings: null,
    systemLocale: resolveLocale(navigator.languages),

    loadSettings: async () => {
      const epoch = ++settingsEpoch
      const [settings, systemLocale] = await Promise.all([
        window.api.settings.get(),
        window.api.settings.getSystemLocale().catch(() => get().systemLocale)
      ])
      try {
        await applySettings(settings, epoch, systemLocale)
      } catch (err) {
        // 仅首次启动回退到英语，保留其余设置，不把临时语言写回磁盘。
        if (get().settings || effectiveLocale(settings.language, systemLocale) === 'en') throw err
        await applySettings({ ...settings, language: 'en' }, epoch, systemLocale)
      }
    },

    updateSettings: async (partial) => {
      if (partial.language) {
        // 快速连续切换时只保存最后一次选择，其他设置仍可即时更新。
        const request = ++languageEpoch
        await loadLocale(effectiveLocale(partial.language, get().systemLocale))
        if (request !== languageEpoch) return
      }
      const epoch = ++settingsEpoch
      set((state) => ({
        settings: { ...(state.settings ?? DEFAULTS), ...partial }
      }))
      try {
        await applySettings(await window.api.settings.setAppSettings(partial), epoch)
      } catch (err) {
        if (epoch !== settingsEpoch) return
        await applySettings(await window.api.settings.get(), epoch)
        throw err
      }
    }
  }
})
