export const SUPPORTED_LOCALES = ['pt-BR', 'en', 'es', 'zh-CN'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

/** What the user picked in Settings; `system` follows the OS language list. */
export type LanguagePreference = 'system' | Locale

/** Each language named in itself, so anyone can find their own in the picker. */
export const LOCALE_NATIVE_NAMES: Record<Locale, string> = {
  'pt-BR': 'Português (Brasil)',
  en: 'English',
  es: 'Español',
  'zh-CN': '简体中文'
}

export const FALLBACK_LOCALE: Locale = 'en'

/** First supported OS or browser language, in preference order. */
export function resolveLocale(tags: readonly string[]): Locale {
  for (const tag of tags) {
    const [primary, variant] = tag.toLowerCase().split(/[-_]/)
    if (primary === 'zh' && (!variant || ['cn', 'hans', 'sg'].includes(variant))) return 'zh-CN'
    if (primary === 'pt') return 'pt-BR'
    if (primary === 'es') return 'es'
    if (primary === 'en') return 'en'
  }
  return FALLBACK_LOCALE
}

export function effectiveLocale(preference: LanguagePreference, systemLocale: Locale): Locale {
  return resolveLocale([preference === 'system' ? systemLocale : preference])
}
