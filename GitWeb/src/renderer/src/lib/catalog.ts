import type { Messages } from '../../../shared/i18n'
import type { Locale } from '../../../shared/i18n/locales'
import { getMainMessages } from '../../../shared/i18n/mainOnly'

export const catalogs = new Map<Locale, Messages>()

// 每种语言用独立的模块查询参数，避免打包器把同一文件的四个导出合并进共享块。
// 先装好整份字典再发布设置，组件和非 React 调用方都能同步取词。
export async function loadLocale(locale: Locale): Promise<void> {
  if (catalogs.has(locale)) return
  const { default: modules } = await import(`./locale-${locale}.ts`)
  const entries = Object.entries(modules).map(([path, messages]) => [path.slice(path.lastIndexOf('/') + 1, -3), messages])
  catalogs.set(locale, { ...Object.fromEntries(entries), main: getMainMessages(locale) } as Messages)
}
