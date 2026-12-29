import type { Locale } from './i18n/locales'

export interface CommitTemplateInput {
  summary: string
  description: string
  branch: string
  files: readonly string[]
  /** Local calendar date captured when preparing a preview. */
  date?: string
}

export type TemplateError = 'missingSummary' | 'invalidPlaceholder' | 'tooLong' | 'invalidLayout'

const placeholder = /\{\{(summary|description|branch|date|files|count)\}\}/g

/**
 * Starter template every commit language begins with: the model already writes
 * the summary and bullet body in the chosen language, so the scaffold itself
 * adds no type prefix the summary does not carry.
 */
export const DEFAULT_COMMIT_TEMPLATE = '{{summary}}\n\n{{description}}'

/** The template actually applied: an explicit saved one wins over the starter. */
export function effectiveCommitTemplate(template: string): string {
  return template.trim() ? template : DEFAULT_COMMIT_TEMPLATE
}

function normalize(text: string): string {
  return text.replace(/\r\n?/g, '\n').trim()
}

export function validateCommitTemplate(template: string): TemplateError | null {
  if (Array.from(template).length > 4000) return 'tooLong'
  const text = normalize(template)
  if (!text) return null
  if (text.includes('\0') || /\{\{|\}\}/.test(text.replace(placeholder, ''))) return 'invalidPlaceholder'
  const [subject] = text.split('\n', 1)
  if (!subject.includes('{{summary}}')) return 'missingSummary'
  if (subject.includes('{{description}}') || subject.includes('{{files}}') ||
      text.indexOf('{{summary}}') !== text.lastIndexOf('{{summary}}') ||
      text.indexOf('{{description}}') !== text.lastIndexOf('{{description}}')) return 'invalidLayout'
  return null
}

function localDate(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Only substitute the original template. A filename or user text can itself contain braces or $&. */
export function renderCommitTemplate(template: string, input: CommitTemplateInput): { summary: string; description: string } {
  const summary = normalize(input.summary)
  const description = normalize(input.description)
  const text = normalize(template)
  // Empty merge messages belong to Git. Invalid persisted templates must not damage a draft.
  if (!text || !summary || validateCommitTemplate(template)) return { summary, description }
  const values: Record<string, string> = {
    summary,
    description,
    branch: input.branch,
    date: input.date ?? localDate(),
    files: input.files.join('\n'),
    count: String(input.files.length)
  }
  const expand = (line: string) => line.replace(placeholder, (_, key: string) => values[key]).trim()
  const [first, ...rest] = text.split('\n')
  // The model now writes its own conventional header ("feat(scope): …"); a
  // saved template's literal type prefix would duplicate it ("feat: feat(scope): …").
  const summaryAt = first.indexOf('{{summary}}')
  const hasOwnHeader = /^[a-z]+(\([^)]*\))?:\s+\S/.test(summary)
  const firstLine = hasOwnHeader && /\w+(\([^)]*\))?:\s*$/.test(first.slice(0, summaryAt))
    ? first.slice(summaryAt)
    : first
  // A "- {{description}}" line would double the bullet the body already starts with.
  const bodyText = rest.join('\n').replace(/^([ \t]*)-\s+(?=\{\{description\}\})/m, '$1')
  const rendered = expand(description.startsWith('- ') ? bodyText : rest.join('\n'))
  return {
    summary: expand(firstLine),
    description: text.includes('{{description}}') ? rendered : [rendered, description].filter(Boolean).join('\n\n')
  }
}

const languages: Record<string, string> = {
  'zh-CN': 'Simplified Chinese (zh-CN)',
  'zh-TW': 'Traditional Chinese (zh-TW)',
  en: 'English',
  'pt-BR': 'Brazilian Portuguese (pt-BR)',
  es: 'Spanish (es)',
  ja: 'Japanese',
  ko: 'Korean',
  fr: 'French',
  de: 'German'
}

/** Accept a short language name or tag, never an extra block of model instructions. */
export function commitLanguageName(preference: string, locale: Locale): string {
  const name = preference.trim()
  if (!name || name === 'system' || Array.from(name).length > 48 || !/^[\p{L}\p{M}][\p{L}\p{M}\p{N} .()（）_-]*$/u.test(name)) {
    return languages[locale]
  }
  return Object.hasOwn(languages, name) ? languages[name] : name
}
