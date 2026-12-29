import { resolveLocale, type Locale } from './locales'

export interface Formatters {
  number: (value: number) => string
  decimal: (value: number) => string
  dateTime: (value: string | number | Date) => string
  date: (value: string | number | Date, options?: Intl.DateTimeFormatOptions) => string
}

const formatterCache = new Map<Locale, Formatters>()

export function getFormatters(locale: Locale): Formatters {
  locale = resolveLocale([locale])
  let formatters = formatterCache.get(locale)
  if (!formatters) {
    const nf = new Intl.NumberFormat(locale)
    const nf1 = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
    const dtf = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'medium' })
    formatters = {
      number: (value) => nf.format(value),
      decimal: (value) => nf1.format(value),
      dateTime: (value) => dtf.format(new Date(value)),
      date: (value, options) => new Intl.DateTimeFormat(locale, options).format(new Date(value))
    }
    formatterCache.set(locale, formatters)
  }
  return formatters
}
