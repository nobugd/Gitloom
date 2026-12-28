import { useId, useRef, useState } from 'react'
import { renderCommitTemplate, validateCommitTemplate } from '../../../../shared/commitTemplate'
import { LOCALE_NATIVE_NAMES, type Locale } from '../../../../shared/i18n/locales'
import type { AppSettings } from '../../../../shared/settings'
import { messages } from './commitPreferencesMessages'

type Preferences = Pick<AppSettings, 'commitTemplate' | 'commitLanguage'>
type Props = { settings: Preferences; locale: Locale; onSave: (patch: Preferences) => Promise<void> }

const languages = { ...LOCALE_NATIVE_NAMES, ja: '日本語' }
const tokens = ['summary', 'description', 'branch', 'date', 'files', 'count']
const presets = {
  branch: '[{{branch}}] {{summary}}\n\n{{description}}',
  files: '{{summary}}\n\n{{description}}\n\n{{date}} · {{branch}} ({{count}})\n{{files}}'
}
const chip = 'rounded-md border border-default-border px-2 py-1 text-label text-secondary-text hover:bg-hover-overlay hover:text-primary-text active:scale-[0.96]'

export function validCommitLanguage(value: string): boolean {
  const name = value.trim()
  return value === '' || (name !== 'system' && Array.from(value).length <= 48 &&
    !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(value) && /^[\p{L}\p{M}][\p{L}\p{M}\p{N} .()（）_-]*$/u.test(name))
}

export default function CommitPreferences({ settings, locale, onSave }: Props): JSX.Element {
  const t = messages[locale]
  const id = useId()
  const editor = useRef<HTMLTextAreaElement>(null)
  const [draft, setDraft] = useState<Partial<Preferences>>({})
  const [status, setStatus] = useState<'saving' | 'saved' | 'failed' | null>(null)
  const language = draft.commitLanguage ?? settings.commitLanguage
  const template = draft.commitTemplate ?? settings.commitTemplate
  const languageError = !validCommitLanguage(language)
  const error = validateCommitTemplate(template)
  const dirty = template !== settings.commitTemplate || language !== settings.commitLanguage
  const sample = Object.hasOwn(messages, language.trim()) ? messages[language.trim() as Locale] : t
  const preview = error ? null : renderCommitTemplate(template, {
    summary: sample.summary, description: sample.description, branch: 'feature/branches', files: ['src/branch.ts', 'test/branch.test.ts']
  })

  function edit(change: Partial<Preferences>): void {
    setDraft((current) => ({ ...current, ...change }))
    setStatus(null)
  }

  function insert(token: string): void {
    const field = editor.current!
    const start = field.selectionStart
    edit({ commitTemplate: template.slice(0, start) + token + template.slice(field.selectionEnd) })
    field.focus()
    requestAnimationFrame(() => field.setSelectionRange(start + token.length, start + token.length))
  }

  async function save(): Promise<void> {
    setStatus('saving')
    try {
      await onSave({ commitLanguage: language.trim(), commitTemplate: template })
      setDraft({})
      setStatus('saved')
    } catch {
      setStatus('failed')
    }
  }

  return (
    <fieldset className="settings-row flex min-w-0 flex-col gap-2 text-caption text-secondary-text" disabled={status === 'saving'}>
      <label className="font-semibold text-primary-text" htmlFor={`${id}-language`}>{t.language}</label>
      <div className="flex flex-wrap items-center gap-1.5">
        <textarea id={`${id}-language`} rows={1} wrap="off" spellCheck={false} placeholder={t.follow}
          className="field min-w-0 flex-1 basis-40 resize-none" value={language} aria-invalid={languageError}
          aria-describedby={`${id}-hint`} onChange={(e) => edit({ commitLanguage: e.target.value })} />
        <button type="button" className={chip} onClick={() => edit({ commitLanguage: '' })}>{t.follow}</button>
        {Object.entries(languages).map(([tag, name]) => (
          <button key={tag} type="button" className={chip} title={name} aria-label={name} aria-pressed={language === tag}
            onClick={() => edit({ commitLanguage: tag })}>{tag}</button>
        ))}
      </div>
      <p id={`${id}-hint`} aria-live="polite" className={languageError ? 'text-danger-red' : 'text-tertiary-text'}>
        {languageError ? t.invalidLanguage : t.languageHint}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <label className="mr-auto font-semibold text-primary-text" htmlFor={`${id}-template`}>{t.template}</label>
        {(['branch', 'files'] as const).map((key) => (
          <button key={key} type="button" className={chip} onClick={() => edit({ commitTemplate: presets[key] })}>{t[key]}</button>
        ))}
      </div>
      <textarea ref={editor} id={`${id}-template`} rows={4} spellCheck={false} placeholder={t.empty}
        className="field resize-y font-mono" value={template} aria-invalid={!!error} aria-describedby={`${id}-help`}
        onChange={(e) => edit({ commitTemplate: e.target.value })} />
      <div className="flex flex-wrap items-center gap-1.5">
        <span>{t.insert}</span>
        {tokens.map((key) => (
          <button type="button" key={key} className={`${chip} font-mono`} onClick={() => insert(`{{${key}}}`)}>{`{{${key}}}`}</button>
        ))}
        <span className="ml-auto tabular-nums">{Array.from(template).length}/4000</span>
      </div>
      <p id={`${id}-help`} aria-live="polite" className={error ? 'text-danger-red' : 'text-tertiary-text'}>{error ? t[error] : t.hint}</p>
      {preview && (
        <figure className="rounded-md border border-default-border bg-midnight-base px-3 py-2">
          <figcaption className="mb-1 text-label text-tertiary-text">{t.preview}</figcaption>
          <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-words font-mono"><strong className="text-primary-text">{preview.summary}</strong>{preview.description && `\n\n${preview.description}`}</pre>
        </figure>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary" onClick={() => edit({ commitTemplate: '', commitLanguage: '' })}>{t.reset}</button>
        <span role="status" className={`ml-auto ${status === 'failed' ? 'text-danger-red' : 'text-tertiary-text'}`}>
          {status ? t[status] : dirty && t.dirty}
        </span>
        <button type="button" className="btn-primary" disabled={!dirty || !!error || languageError} onClick={save}>{t.save}</button>
      </div>
    </fieldset>
  )
}
