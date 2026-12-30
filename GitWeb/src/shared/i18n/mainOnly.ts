import { SUPPORTED_LOCALES, type Locale } from './locales'
import main, { type MainMessages } from './messages/main'

// IPC 可能返回切换语言前生成的消息，匹配时只需要各语言的 main 字典。
export function getMainMessages(locale: Locale): MainMessages {
  return main[locale]
}

export function allMainTranslations<T>(pick: (messages: MainMessages) => T): T[] {
  return SUPPORTED_LOCALES.map((locale) => pick(main[locale]))
}
