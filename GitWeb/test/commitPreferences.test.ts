import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import CommitPreferences, { validCommitLanguage } from '../src/renderer/src/components/settings/CommitPreferences'
import { messages } from '../src/renderer/src/components/settings/commitPreferencesMessages'
import { SUPPORTED_LOCALES, type Locale } from '../src/shared/i18n/locales'
import { commitLanguageName } from '../src/shared/commitTemplate'
import { DEFAULT_APP_SETTINGS } from '../src/shared/settings'

function render(locale: Locale, commitTemplate = '', commitLanguage = '', commitMaxLength = DEFAULT_APP_SETTINGS.commitMaxLength): string {
  const onSave = vi.fn(async () => {})
  const html = renderToStaticMarkup(createElement(CommitPreferences, {
    locale, settings: { commitLanguage, commitTemplate, commitMaxLength }, onSave
  }))
  expect(onSave).not.toHaveBeenCalled()
  return html
}

describe('commit preferences', () => {
  it.each(SUPPORTED_LOCALES)('renders localized defaults and a local preview in %s', (locale) => {
    const t = messages[locale]
    const html = render(locale)
    for (const label of [t.language, t.maxLength, t.template, t.follow, t.reset, t.preview, t.summary, t.description]) {
      expect(html).toContain(label)
    }
    expect(html).toContain(`disabled="">${t.save}</button>`)
    expect(html).toContain(`value="${DEFAULT_APP_SETTINGS.commitMaxLength}"`)
    expect(html).toContain('{{summary}}\n\n{{description}}')
    expect(DEFAULT_APP_SETTINGS).toMatchObject({ commitLanguage: '', commitTemplate: '', commitMaxLength: 100 })
  })

  it('rejects out-of-range commit length limits', () => {
    const html = render('en', '', '', 10)
    expect(html).toContain(messages.en.invalidMaxLength(50, 2000))
    expect(html).toContain(`disabled="">${messages.en.save}</button>`)
  })

  it('previews the Japanese sample when Japanese is selected', () => {
    const html = render('en', '', 'ja')
    expect(html).toContain(messages.ja.summary)
    expect(html).toContain(messages.ja.description)
  })

  it('previews the stored template with the selected sample and appended body', () => {
    const html = render('zh-CN', '[{{branch}}] {{summary}}\n\n{{count}}\n{{files}}', 'en')
    expect(html).toContain(`[feature/branches] ${messages.en.summary}`)
    expect(html).toContain(`2\nsrc/branch.ts\ntest/branch.test.ts\n\n${messages.en.description}`)
  })

  it.each(['', 'zh-CN', 'en', 'pt-BR', 'es', 'ja', ' 韩语 ', '한국어', '中文（繁體）', 'English (UK)', '字'.repeat(48)])('accepts %s', (name) => {
    expect(validCommitLanguage(name)).toBe(true)
    if (name) expect(commitLanguageName(name, 'en')).toBe(commitLanguageName(name, 'es'))
  })

  it.each(['system', '  ', 'en\n', 'en\t', '\u0085en', 'ja\u2028', '1en', 'en!', '字'.repeat(49)])('rejects %j', (name) => {
    expect(validCommitLanguage(name)).toBe(false)
    expect(render('en', '', name)).toContain(messages.en.invalidLanguage)
  })

  it('replaces the preview with actionable feedback for invalid templates', () => {
    for (const [template, error] of [['text', messages.en.missingSummary], ['{{unknown}}', messages.en.invalidPlaceholder],
      ['{{summary}}{{files}}', messages.en.invalidLayout], ['x'.repeat(4001), messages.en.tooLong]]) {
      const html = render('en', template)
      expect(html).toContain(error)
      expect(html).not.toContain(messages.en.preview)
    }
  })
})
