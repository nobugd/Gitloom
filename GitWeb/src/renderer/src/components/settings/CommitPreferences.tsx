import { useId, useRef, useState } from 'react'
import { DEFAULT_COMMIT_TEMPLATE, renderCommitTemplate, validateCommitTemplate } from '../../../../shared/commitTemplate'
import { LOCALE_NATIVE_NAMES, type Locale } from '../../../../shared/i18n/locales'
import {
  DEFAULT_COMMIT_MAX_LENGTH,
  MAX_COMMIT_MAX_LENGTH,
  MIN_COMMIT_MAX_LENGTH
} from '../../../../shared/settings'
import { FolderGit2 } from 'lucide-react'
import { saveProjectCommitPreferences, useProjectCommitPreferences, validCommitLanguage, type Preferences } from '../../lib/projectCommitPreferences'
import SettingRow from './SettingRow'
import { messages } from './commitPreferencesMessages'

type Props = { settings: Preferences; locale: Locale; onSave: (patch: Preferences) => Promise<void> }

const languages = { ...LOCALE_NATIVE_NAMES, ja: '日本語' }
const tokens = ['summary', 'description', 'branch', 'date', 'files', 'count']
const presets = {
  branch: '[{{branch}}] {{summary}}\n\n{{description}}',
  files: '{{summary}}\n\n{{description}}\n\n{{date}} · {{branch}} ({{count}})\n{{files}}'
}
const chip = 'rounded-md border border-default-border px-2 py-1 text-label text-secondary-text transition-[background-color,color,scale] hover:bg-hover-overlay hover:text-primary-text active:scale-[0.96]'
const chipActive = 'rounded-md border border-command-blue/45 bg-command-blue-soft px-2 py-1 text-label font-medium text-command-blue transition-[background-color,color,scale] active:scale-[0.96]'

export default function CommitPreferences({ repoPath, settings, locale, onSave }: Props & { repoPath?: string | null }): JSX.Element {
  const project = useProjectCommitPreferences(repoPath ?? null)
  const [failed, setFailed] = useState(false)
  const t = messages[locale]
  if (!repoPath) return <Editor settings={settings} locale={locale} onSave={onSave} />

  function toggle(enabled: boolean): void {
    if (!repoPath) return
    try {
      saveProjectCommitPreferences(repoPath, enabled ? settings : null)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }

  return (
    <>
      <SettingRow icon={FolderGit2} label={t.project} description={project ? t.localHint : t.globalHint}
        checked={!!project} onChange={toggle}>
        <p className="mt-1 break-all text-label text-tertiary-text">{repoPath}</p>
        {failed && <p role="alert" className="text-caption text-danger-red">{t.failed}</p>}
      </SettingRow>
      <Editor key={project ? 'project' : 'global'} settings={project ?? settings} locale={locale}
        onSave={project ? async (patch) => saveProjectCommitPreferences(repoPath, patch) : onSave} />
    </>
  )
}

function Editor({ settings, locale, onSave }: Props): JSX.Element {
  const t = messages[locale]
  const id = useId()
  const editor = useRef<HTMLTextAreaElement>(null)
  const [draft, setDraft] = useState<Partial<Preferences>>({})
  const [maxLengthDraft, setMaxLengthDraft] = useState<string | null>(null)
  const [status, setStatus] = useState<'saving' | 'saved' | 'failed' | null>(null)
  const language = draft.commitLanguage ?? settings.commitLanguage
  const savedTemplate = settings.commitTemplate || DEFAULT_COMMIT_TEMPLATE
  const template = draft.commitTemplate ?? savedTemplate
  const maxLengthText = maxLengthDraft ?? String(settings.commitMaxLength)
  const maxLengthValue = Number(maxLengthText)
  const maxLengthValid =
    maxLengthText.trim() !== '' &&
    Number.isInteger(maxLengthValue) &&
    maxLengthValue >= MIN_COMMIT_MAX_LENGTH &&
    maxLengthValue <= MAX_COMMIT_MAX_LENGTH
  const languageError = !validCommitLanguage(language)
  const error = validateCommitTemplate(template)
  const dirty =
    template !== savedTemplate ||
    language !== settings.commitLanguage ||
    maxLengthText.trim() !== String(settings.commitMaxLength)
  const sample = Object.hasOwn(messages, language.trim()) ? messages[language.trim() as keyof typeof messages] : t
  const preview = error ? null : renderCommitTemplate(template, {
    summary: sample.summary, description: sample.description, branch: 'feature/branches', files: ['src/branch.ts', 'test/branch.test.ts']
  })

  function edit(change: Partial<Preferences>): void {
    setDraft((current) => ({ ...current, ...change }))
    setStatus(null)
  }

  // Switching language fills the starter template unless the user customized it.
  function chooseLanguage(next: string): void {
    const untouched = template === '' || template === DEFAULT_COMMIT_TEMPLATE
    edit({ commitLanguage: next, ...(untouched ? { commitTemplate: DEFAULT_COMMIT_TEMPLATE } : {}) })
  }

  function insert(token: string): void {
    const field = editor.current!
    const start = field.selectionStart
    edit({ commitTemplate: template.slice(0, start) + token + template.slice(field.selectionEnd) })
    field.focus()
    requestAnimationFrame(() => field.setSelectionRange(start + token.length, start + token.length))
  }

  async function save(): Promise<void> {
    if (!maxLengthValid) return
    setStatus('saving')
    try {
      await onSave({
        commitLanguage: language.trim(),
        commitTemplate: template === DEFAULT_COMMIT_TEMPLATE ? '' : template,
        commitMaxLength: maxLengthValue
      })
      setDraft({})
      setMaxLengthDraft(null)
      setStatus('saved')
    } catch {
      setStatus('failed')
    }
  }

  return (
    <fieldset className="settings-row flex min-w-0 flex-col gap-2 text-caption text-secondary-text" disabled={status === 'saving'}>
      <label className="font-semibold text-primary-text" htmlFor={`${id}-language`}>{t.language}</label>
      <div className="flex flex-wrap items-center gap-1.5">
        <input id={`${id}-language`} type="text" spellCheck={false} placeholder={t.follow}
          className="field min-w-0 flex-1 basis-40" value={language} aria-invalid={languageError}
          aria-describedby={`${id}-hint`} onChange={(e) => chooseLanguage(e.target.value)} />
        <button type="button" className={language.trim() === '' ? chipActive : chip} aria-pressed={language.trim() === ''} onClick={() => chooseLanguage('')}>{t.follow}</button>
        {Object.entries(languages).map(([tag, name]) => (
          <button key={tag} type="button" className={language === tag ? chipActive : chip} title={name} aria-label={name} aria-pressed={language === tag}
            onClick={() => chooseLanguage(tag)}>{tag}</button>
        ))}
      </div>
      <p id={`${id}-hint`} aria-live="polite" className={languageError ? 'text-danger-red' : 'text-tertiary-text'}>
        {languageError ? t.invalidLanguage : t.languageHint}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <label className="mr-auto font-semibold text-primary-text" htmlFor={`${id}-max-length`}>{t.maxLength}</label>
        <input
          id={`${id}-max-length`}
          type="number"
          min={MIN_COMMIT_MAX_LENGTH}
          max={MAX_COMMIT_MAX_LENGTH}
          step={10}
          value={maxLengthText}
          aria-invalid={!maxLengthValid}
          aria-describedby={`${id}-max-hint`}
          onChange={(event) => {
            setMaxLengthDraft(event.target.value)
            setStatus(null)
          }}
          className="field w-24 text-right tabular-nums"
        />
      </div>
      <p id={`${id}-max-hint`} aria-live="polite" className={maxLengthValid ? 'text-tertiary-text' : 'text-danger-red'}>
        {maxLengthValid ? t.maxLengthHint : t.invalidMaxLength(MIN_COMMIT_MAX_LENGTH, MAX_COMMIT_MAX_LENGTH)}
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
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            edit({ commitLanguage: '', commitTemplate: DEFAULT_COMMIT_TEMPLATE })
            setMaxLengthDraft(String(DEFAULT_COMMIT_MAX_LENGTH))
          }}
        >{t.reset}</button>
        <span role="status" className={`ml-auto ${status === 'failed' ? 'text-danger-red' : 'text-tertiary-text'}`}>
          {status ? t[status] : dirty && t.dirty}
        </span>
        <button type="button" className="btn-primary" disabled={!dirty || !!error || languageError || !maxLengthValid} onClick={save}>{t.save}</button>
      </div>
    </fieldset>
  )
}
