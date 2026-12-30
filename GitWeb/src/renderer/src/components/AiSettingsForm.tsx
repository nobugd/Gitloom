import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Bot, Check, CheckCircle2, KeyRound, Loader2, Lock, RotateCcw, SquareTerminal, XCircle } from 'lucide-react'
import {
  DEFAULT_MAX_DIFF_CHARS,
  HARNESS_IDS,
  HARNESS_NAMES,
  isHarnessProvider,
  normalizeMaxDiffChars,
  REASONING_EFFORT_LEVELS,
  SYSTEM_SAMPLING,
  type AiProvider,
  type AiSettings,
  type DetectedHarness,
  type ReasoningEffort,
  type SamplingMode,
  type SamplingParams,
  type SamplingProfile
} from '../../../shared/ai'
import { credentialKey, useAiStore } from '../store/aiStore'
import { modelChoices } from '../lib/ai/modelChoices'
import { apiProviderOptions, providerName } from '../lib/ai/providerOptions'
import { AiChoiceTile } from './settings/ChoicePickers'
import SectionHint from './SectionHint'
import Combobox from './Combobox'
import type { Messages } from '../../../shared/i18n'
import type { Locale } from '../../../shared/i18n/locales'
import { useLocale, useT } from '../lib/i18n'
import { useAiUi } from '../lib/useAiUi'

type AiSettingsMessages = Messages['aiSettings']

function reasoningOptions(t: AiSettingsMessages): { value: ReasoningEffort; label: string }[] {
  return REASONING_EFFORT_LEVELS.map((level) => ({ value: level, label: t.reasoning[level] }))
}

function concurrencyOptions(t: AiSettingsMessages): { value: string; label: string }[] {
  return [
    { value: '0', label: t.doNotUse },
    ...Array.from({ length: 8 }, (_, index) => ({ value: String(index + 1), label: String(index + 1) }))
  ]
}

const INVESTIGATION_CONTEXT_OPTIONS = [
  { value: '32768', label: '32k' },
  { value: '65536', label: '64k' },
  { value: '98304', label: '96k' },
  { value: '131072', label: '128k' }
]

const localHints = {
  'pt-BR': {
    found: 'Encontrado no computador',
    checking: 'Verificando…',
    model: 'Informe provedor/modelo ou deixe em branco para usar o padrão do OpenCode. Salvar não envia mensagens.',
    missing: 'Os módulos marcados como não instalados localmente precisam da CLI instalada e adicionada ao PATH.',
    rescan: 'Verificar novamente'
  },
  en: {
    found: 'Found on this computer',
    checking: 'Checking…',
    model: 'Enter provider/model or leave blank for the OpenCode default. Saving sends no messages.',
    missing: 'Modules marked as not installed locally need their CLI installed and added to PATH.',
    rescan: 'Scan again'
  },
  es: {
    found: 'Encontrado en este equipo',
    checking: 'Comprobando…',
    model: 'Escribe proveedor/modelo o deja el campo vacío para usar el predeterminado de OpenCode. Guardar no envía mensajes.',
    missing: 'Los módulos marcados como no instalados localmente necesitan su CLI instalada y añadida al PATH.',
    rescan: 'Volver a buscar'
  },
  'zh-CN': {
    found: '已在本机找到',
    checking: '检测中…',
    model: '输入提供商/模型，留空则使用 OpenCode 默认模型。保存设置不会发送消息。',
    missing: '标记为“本地未安装”的模块需要先安装对应 CLI 并加入 PATH。',
    rescan: '重新检测'
  }
} satisfies Record<Locale, { found: string; checking: string; model: string; missing: string; rescan: string }>

/**
 * A labelled control with an optional hint. The hint sits outside the <label>
 * so it doesn't become part of the control's accessible name ("API key Guardada
 * no cofre…"); pass `hintId` and point the control's aria-describedby at it.
 */
function Field({
  label,
  children,
  hint,
  hintId
}: {
  label: string
  children: ReactNode
  hint?: string
  hintId?: string
}): JSX.Element {
  return (
    <div className="flex flex-col gap-1.5 text-caption text-secondary-text">
      <label className="flex flex-col gap-1.5">
        {label}
        {children}
      </label>
      {hint ? (
        <span id={hintId} className="text-tertiary-text">
          {hint}
        </span>
      ) : null}
    </div>
  )
}

const SAMPLING_MODES: SamplingMode[] = ['system', 'user', 'none']

const SAMPLING_FIELDS: { key: keyof SamplingParams; label: string }[] = [
  { key: 'temperature', label: 'temperature' },
  { key: 'topP', label: 'top_p' },
  { key: 'topK', label: 'top_k' },
  { key: 'minP', label: 'min_p' },
  { key: 'presencePenalty', label: 'presence_penalty' },
  { key: 'repetitionPenalty', label: 'repetition_penalty' }
]

const SAMPLING_COLUMNS: { key: keyof SamplingProfile }[] = [{ key: 'thinking' }, { key: 'nonThinking' }]

// Keeps the typed text locally so a cell can be cleared or start with "-" / "0."
// mid-edit; only a finite number reaches the draft, and blur restores the last
// valid value if the text was left incomplete.
function SamplingNumberInput({
  value,
  onChange,
  ariaLabel
}: {
  value: number
  onChange: (value: number) => void
  ariaLabel: string
}): JSX.Element {
  const [text, setText] = useState(String(value))
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setText(String(value))
  }, [value])

  return (
    <input
      type="text"
      inputMode="decimal"
      value={text}
      onFocus={() => {
        focused.current = true
      }}
      onChange={(e) => {
        setText(e.target.value)
        const parsed = Number(e.target.value.replace(',', '.'))
        if (e.target.value.trim() !== '' && Number.isFinite(parsed)) onChange(parsed)
      }}
      onBlur={() => {
        focused.current = false
        setText(String(value))
      }}
      aria-label={ariaLabel}
      className="field h-8 w-full py-0 text-right tabular-nums"
    />
  )
}

function copyOfSystemSampling(): SamplingProfile {
  return { thinking: { ...SYSTEM_SAMPLING.thinking }, nonThinking: { ...SYSTEM_SAMPLING.nonThinking } }
}

function sameProfile(a: SamplingProfile, b: SamplingProfile): boolean {
  return SAMPLING_COLUMNS.every((c) => SAMPLING_FIELDS.every((f) => a[c.key][f.key] === b[c.key][f.key]))
}

// Sampling profile picker: the system profile is shown read-only, the user
// profile is the same grid with editable cells, and "sem padrão" sends nothing.
function SamplingSection({
  mode,
  userSampling,
  onModeChange,
  onUserSamplingChange
}: {
  mode: SamplingMode
  userSampling: SamplingProfile
  onModeChange: (mode: SamplingMode) => void
  onUserSamplingChange: (profile: SamplingProfile) => void
}): JSX.Element {
  const modeHintId = useId()
  const t = useT().aiSettings
  const profile = mode === 'user' ? userSampling : SYSTEM_SAMPLING

  function setValue(column: keyof SamplingProfile, key: keyof SamplingParams, value: number): void {
    if (!Number.isFinite(value)) return
    onUserSamplingChange({ ...userSampling, [column]: { ...userSampling[column], [key]: value } })
  }

  return (
    <div className="flex flex-col gap-2 border-t border-default-border pt-3">
      <Field
        label={t.sampling}
        hint={t.samplingHint}
        hintId={modeHintId}
      >
        <Combobox
          value={mode}
          onChange={(v) => onModeChange(v as SamplingMode)}
          options={SAMPLING_MODES.map((value) => ({ value, label: t.samplingMode[value] }))}
          ariaLabel={t.sampling}
          ariaDescribedBy={modeHintId}
        />
      </Field>

      {mode === 'none' ? (
        <p className="text-caption text-tertiary-text">
          {t.samplingNone}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-caption">
            <thead>
              <tr>
                <th className="py-1 pr-2 text-left font-normal text-tertiary-text">{t.parameter}</th>
                {SAMPLING_COLUMNS.map((c) => (
                  <th key={c.key} className="py-1 pl-2 text-right font-normal text-tertiary-text">
                    {t.samplingColumn[c.key]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SAMPLING_FIELDS.map((f) => (
                <tr key={f.key}>
                  <td className="py-1 pr-2 font-mono text-secondary-text">{f.label}</td>
                  {SAMPLING_COLUMNS.map((c) => (
                    <td key={c.key} className="py-1 pl-2">
                      {mode === 'user' ? (
                        <SamplingNumberInput
                          value={profile[c.key][f.key]}
                          onChange={(v) => setValue(c.key, f.key, v)}
                          ariaLabel={`${f.label} — ${t.samplingColumn[c.key]}`}
                        />
                      ) : (
                        <span className="block text-right font-mono tabular-nums text-primary-text">{profile[c.key][f.key]}</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {mode === 'user' && (
        <button
          type="button"
          onClick={() => onUserSamplingChange(copyOfSystemSampling())}
          disabled={sameProfile(userSampling, SYSTEM_SAMPLING)}
          className="flex items-center gap-1 self-start text-caption text-secondary-text transition-opacity hover:text-primary-text hover:opacity-80 disabled:opacity-30"
        >
          <RotateCcw size={11} /> {t.copyFromSystem}
        </button>
      )}
    </div>
  )
}

// Same look as the checks in Settings › Diagnostics: a tinted icon tile, a title, the detail below.
function TestResultCard({
  result,
  provider,
  harness,
  t
}: {
  result: { ok: true; model: string } | { ok: false; message: string }
  provider: string
  harness: boolean
  t: AiSettingsMessages
}): JSX.Element {
  const Icon = result.ok ? CheckCircle2 : XCircle
  return (
    <div
      role={result.ok ? 'status' : 'alert'}
      className={`flex items-start gap-3 rounded-[10px] border border-default-border bg-coal-raised p-3 ${
        result.ok ? '' : 'shadow-[inset_3px_0_0_var(--color-danger-red)]'
      }`}
    >
      <span
        className={`flex size-[30px] shrink-0 items-center justify-center rounded-[8px] ${
          result.ok ? 'bg-success-green-soft text-success-green' : 'bg-danger-red-soft text-danger-red'
        }`}
      >
        <Icon size={15} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-body font-semibold text-primary-text">{result.ok ? t.testOk : t.testFailed}</p>
        <p className="mt-0.5 break-words text-caption text-secondary-text">
          {result.ok ? t.testOkDetail(provider, result.model || (harness ? t.harnessDefaultModel : '')) : result.message}
        </p>
      </div>
    </div>
  )
}

function AiSettingsForm(): JSX.Element | null {
  const settings = useAiStore((s) => s.settings)
  const models = useAiStore((s) => s.models)
  const isBusy = useAiStore((s) => s.isBusy)
  const testResult = useAiStore((s) => s.testResult)
  const saveSettings = useAiStore((s) => s.saveSettings)
  const testConnection = useAiStore((s) => s.testConnection)
  const loadModels = useAiStore((s) => s.loadModels)
  const loadSettings = useAiStore((s) => s.loadSettings)
  const updateInvestigation = useAiStore((s) => s.updateInvestigationSettings)
  const t = useT().aiSettings

  const hints = localHints[useLocale()]
  const { chatModelEmpty } = useAiUi()
  const [rescanning, setRescanning] = useState(false)
  const modelHintId = useId()
  const [modelError, setModelError] = useState<string | null>(null)
  const [draft, setDraft] = useState<AiSettings | null>(settings)
  const [settingsError, setSettingsError] = useState<string | null>(null)
  const [apiKeyDraft, setApiKeyDraft] = useState('')
  const [savedFlash, setSavedFlash] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [testing, setTesting] = useState(false)
  // null while the detection runs, so a harness is not reported missing before it is looked for.
  const [harnesses, setHarnesses] = useState<DetectedHarness[] | null>(null)
  const apiKeyHintId = useId()
  const baseUrlHintId = useId()
  const maxDiffHintId = useId()
  const effortHintId = useId()

  useEffect(() => {
    if (!settings) {
      void loadSettings().catch((err) => {
        setSettingsError(err instanceof Error ? err.message : String(err))
      })
    }
  }, [settings, loadSettings])

  function detectHarnesses(): void {
    void window.api.ai.detectHarnesses()
      .then(setHarnesses)
      .catch(() => setHarnesses((current) => current ?? []))
      .finally(() => setRescanning(false))
  }

  useEffect(detectHarnesses, [])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- seeds the editable draft once settings arrive from the store
    if (settings) setDraft((current) => current ?? settings)
  }, [settings])

  // Keyed on the provider alone: the key reloads when it changes, not on every edit to the draft.
  const activeProvider = draft?.activeProvider
  useEffect(() => {
    if (!activeProvider) return
    // A result from the previous provider would be read as this one's.
    useAiStore.setState({ testResult: null })
    window.api.secrets.get(credentialKey(activeProvider)).then((key) => setApiKeyDraft(key ?? '')).catch(() => setApiKeyDraft(''))
  }, [activeProvider])

  if (!draft) {
    return (
      <div className="flex min-h-56 items-center justify-center" role="status" aria-live="polite">
        {settingsError ? (
          <div className="flex flex-col items-center gap-3 text-center">
            <p className="text-danger-red">{settingsError}</p>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setSettingsError(null)
                void loadSettings().catch((err) => {
                  setSettingsError(err instanceof Error ? err.message : String(err))
                })
              }}
            >
              <RotateCcw size={14} aria-hidden /> {t.loadModels}
            </button>
          </div>
        ) : (
          <p className="flex items-center gap-2 text-secondary-text">
            <Loader2 size={16} className="animate-spin" aria-hidden /> {t.detecting}
          </p>
        )}
      </div>
    )
  }

  function update<K extends keyof AiSettings>(key: K, value: AiSettings[K]): void {
    setDraft((d) => (d ? { ...d, [key]: value } : d))
  }

  function persistInvestigation<K extends 'investigationConcurrency' | 'investigationContextTokens'>(
    key: K,
    value: AiSettings[K]
  ): void {
    update(key, value)
    void updateInvestigation({ [key]: value })
  }

  // Picking one also remembers it, so coming back from an installed program lands on it again.
  function pickKeyProvider(provider: AiProvider): void {
    setDraft((d) => (d ? { ...d, activeProvider: provider, keyProvider: provider } : d))
  }

  function updateProvider(field: 'model' | 'apiBaseUrl', value: string): void {
    setDraft((d) =>
      d
        ? { ...d, providers: { ...d.providers, [d.activeProvider]: { ...d.providers[d.activeProvider], [field]: value } } }
        : d
    )
  }

  async function handleSave(): Promise<void> {
    if (!draft) return
    if (!isHarnessProvider(draft.activeProvider)) await window.api.secrets.save(credentialKey(draft.activeProvider), apiKeyDraft)
    const model = draft.providers[draft.activeProvider].model.trim()
    if (draft.activeProvider === 'opencode') updateProvider('model', model)
    await saveSettings(draft.activeProvider === 'opencode'
      ? { ...draft, providers: { ...draft.providers, opencode: { ...draft.providers.opencode, model } } }
      : draft)
    // saveSettings applies the floor; show the value that was really saved.
    setDraft((d) => (d ? { ...d, maxDiffChars: normalizeMaxDiffChars(d.maxDiffChars) } : d))
    setSavedFlash(true)
    setTimeout(() => setSavedFlash(false), 1500)
  }

  async function handleTest(): Promise<void> {
    setTesting(true)
    try {
      await handleSave()
      await testConnection()
    } finally {
      setTesting(false)
    }
  }

  async function handleLoadModels(): Promise<void> {
    await handleSave()
    setModelError(null)
    await loadModels()
    const result = useAiStore.getState()
    setModelError(result.error ?? (result.models.length ? null : chatModelEmpty))
  }

  const activeProviderConfig = draft.providers[draft.activeProvider]
  const activeHarness = isHarnessProvider(draft.activeProvider) ? draft.activeProvider : null
  const detectedHarness = harnesses?.find((h) => h.id === activeHarness)
  const openCodeUnavailable = activeHarness === 'opencode' && !detectedHarness
  const providerModels = settings?.activeProvider === draft.activeProvider ? models : []
  const modelOptions = modelChoices(providerModels, activeProviderConfig.model, activeHarness !== null).map((m) => ({
    value: m,
    label: m || t.harnessDefaultModel
  }))

  const hasMissingHarness = harnesses !== null && HARNESS_IDS.some((id) => !harnesses.some((h) => h.id === id))

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2.5">
        <h2 className="settings-heading">
          <Bot size={14} aria-hidden /> {t.whichAi}
          {activeHarness && detectedHarness && (
            <SectionHint label={t.harnessHelp}>
              {/* Plain text: the heading's weight and case would carry into the tooltip. */}
              <span className="block font-normal normal-case tracking-normal">
                <span className="block font-semibold text-primary-text">
                  {HARNESS_NAMES[activeHarness]} <span className="font-normal text-tertiary-text">{detectedHarness.version}</span>
                </span>
                <span className="mt-2 flex flex-col gap-1.5">
                  {t.harnessNotes(HARNESS_NAMES[activeHarness]).map((note) => (
                    <span key={note} className="block">
                      {note}
                    </span>
                  ))}
                </span>
                <span className="mt-2 block border-t border-default-border pt-2 text-tertiary-text">
                  {t.harnessFoundAt} <span className="break-all font-mono">{detectedHarness.path}</span>
                </span>
              </span>
            </SectionHint>
          )}
        </h2>
        <div role="radiogroup" aria-label={t.whichAi} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {HARNESS_IDS.map((id) => {
            const found = harnesses?.find((h) => h.id === id)
            return (
              <AiChoiceTile
                key={id}
                checked={draft.activeProvider === id}
                icon={<SquareTerminal size={18} aria-hidden />}
                name={HARNESS_NAMES[id]}
                detail={
                  found ? (
                    found.version || hints.found
                  ) : harnesses === null ? (
                    hints.checking
                  ) : (
                    <span
                      className="mt-0.5 inline-flex w-fit items-center rounded-pill border border-default-border bg-coal-raised px-2 py-0.5 text-label text-tertiary-text"
                      title={t.harnessMissing(HARNESS_NAMES[id])}
                    >
                      {t.notFound}
                    </span>
                  )
                }
                disabled={harnesses !== null && !found}
                onPick={() => update('activeProvider', id)}
              />
            )
          })}
          <AiChoiceTile
            // Alone on its row, it takes the whole row.
            className={HARNESS_IDS.length % 2 === 0 ? 'sm:col-span-2' : undefined}
            checked={!activeHarness}
            icon={<KeyRound size={18} aria-hidden />}
            name={t.useApiKey}
            detail={t.useApiKeyHint}
            onPick={() => update('activeProvider', draft.keyProvider)}
          />
        </div>
        {hasMissingHarness && (
          <div className="flex items-center gap-2 text-caption text-secondary-text" role="status">
            <span>{hints.missing}</span>
            <button
              type="button"
              className="btn-secondary shrink-0"
              disabled={rescanning}
              onClick={() => {
                setRescanning(true)
                setModelError(null)
                detectHarnesses()
              }}
            >
              <RotateCcw size={13} aria-hidden /> {rescanning ? hints.checking : hints.rescan}
            </button>
          </div>
        )}
        {activeHarness && harnesses && !detectedHarness && (
          <p className="text-caption text-tertiary-text">{t.harnessMissing(HARNESS_NAMES[activeHarness])}</p>
        )}
      </section>

      <div className="flex flex-col gap-3 rounded-lg border border-default-border bg-obsidian-panel p-4">
        {!activeHarness && (
          <>
            <Field label={t.provider}>
              <Combobox
                value={draft.activeProvider}
                onChange={(v) => pickKeyProvider(v as AiProvider)}
                options={apiProviderOptions(t)}
                ariaLabel={t.providerAria}
              />
            </Field>

            <Field label={t.apiKey} hint={t.apiKeyHint} hintId={apiKeyHintId}>
              <div className="relative">
                <input
                  type="password"
                  aria-describedby={apiKeyHintId}
                  value={apiKeyDraft}
                  onChange={(e) => setApiKeyDraft(e.target.value)}
                  placeholder="sk-…"
                  className="field pr-8"
                  autoComplete="off"
                />
                <span
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-tertiary-text"
                  title={t.apiKeyStored}
                  aria-hidden
                >
                  <Lock size={13} />
                </span>
              </div>
            </Field>

            <Field
              label={t.baseUrl}
              hint={t.baseUrlHint}
              hintId={baseUrlHintId}
            >
              <input
                type="text"
                aria-describedby={baseUrlHintId}
                placeholder="https://…"
                title={t.baseUrlTitle}
                value={activeProviderConfig.apiBaseUrl}
                onChange={(e) => updateProvider('apiBaseUrl', e.target.value)}
                className="field"
              />
            </Field>
            {draft.activeProvider === 'magpie' && (
              <p className="text-caption text-tertiary-text">{t.magpieHint}</p>
            )}
          </>
        )}

        <div className="flex flex-col gap-1.5 text-caption text-secondary-text">
          <span>{t.model}</span>
          <div className="flex gap-2">
            <Combobox
              className="flex-1"
              value={activeProviderConfig.model}
              onChange={(v) => updateProvider('model', v)}
              disabled={modelOptions.length === 0}
              placeholder={t.loadModelsPlaceholder}
              ariaLabel={t.modelAria}
              options={modelOptions}
            />
            <button
              type="button"
              onClick={() => void handleLoadModels()}
              disabled={isBusy || openCodeUnavailable}
              title={t.loadModels}
              aria-label={t.loadModels}
              className="btn-ghost shrink-0 border border-default-border px-2.5"
            >
              <RotateCcw size={13} className={isBusy ? 'animate-spin' : ''} aria-hidden />
            </button>
          </div>
          {activeHarness === 'opencode' && (
            <>
              <input
                type="text"
                className="field"
                aria-label={t.modelAria}
                aria-describedby={modelHintId}
                placeholder={t.harnessDefaultModel}
                value={activeProviderConfig.model}
                onChange={(e) => updateProvider('model', e.target.value)}
              />
              <span id={modelHintId}>{hints.model}</span>
            </>
          )}
          {activeHarness !== 'opencode' && modelError && <p role="alert">{modelError}</p>}
        </div>

        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="flex items-center justify-between border-t border-default-border pt-3 text-caption text-secondary-text hover:text-primary-text"
          aria-expanded={showAdvanced}
        >
          <span className="text-label uppercase tracking-wide text-tertiary-text">{t.advanced}</span>
          <span>{showAdvanced ? t.hide : t.show}</span>
        </button>

        {showAdvanced && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-caption text-secondary-text">{t.modelBehavior}</span>
              <button
                type="button"
                onClick={() => update('maxDiffChars', DEFAULT_MAX_DIFF_CHARS)}
                disabled={draft.maxDiffChars === DEFAULT_MAX_DIFF_CHARS}
                className="flex items-center gap-1 text-caption text-secondary-text transition-opacity hover:text-primary-text hover:opacity-80 disabled:opacity-30"
              >
                <RotateCcw size={11} /> {t.default}
              </button>
            </div>

            <Field label={t.diffLimit} hint={t.diffLimitHint} hintId={maxDiffHintId}>
              <input
                type="text"
                aria-describedby={maxDiffHintId}
                inputMode="numeric"
                value={draft.maxDiffChars}
                onChange={(e) => update('maxDiffChars', Number(e.target.value) || 0)}
                className="field"
              />
            </Field>

            <Field label={t.reasoningEffort} hint={t.reasoningEffortHint} hintId={effortHintId}>
              <Combobox
                value={draft.reasoningEffort}
                onChange={(v) => update('reasoningEffort', v as ReasoningEffort)}
                options={reasoningOptions(t)}
                ariaLabel={t.reasoningEffort}
                ariaDescribedBy={effortHintId}
              />
            </Field>

            <SamplingSection
              mode={draft.samplingMode}
              userSampling={draft.userSampling}
              onModeChange={(m) => update('samplingMode', m)}
              onUserSamplingChange={(p) => update('userSampling', p)}
            />
          </>
        )}

        <div className="flex items-start gap-3 border-t border-default-border pt-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-coal-raised text-secondary-text">
            <Bot size={17} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-title font-semibold text-primary-text">{t.investigation}</div>
            <p className="mt-0.5 text-caption text-secondary-text">{t.investigationHint}</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-caption text-secondary-text">
                {t.concurrency}
                <Combobox
                  value={String(draft.investigationConcurrency)}
                  onChange={(value) => persistInvestigation('investigationConcurrency', Number(value))}
                  options={concurrencyOptions(t)}
                  ariaLabel={t.concurrency}
                />
              </label>
              <label className="flex flex-col gap-1 text-caption text-secondary-text">
                {t.contextTokens}
                <Combobox
                  value={String(draft.investigationContextTokens)}
                  onChange={(value) => persistInvestigation('investigationContextTokens', Number(value))}
                  options={INVESTIGATION_CONTEXT_OPTIONS}
                  ariaLabel={t.contextAria}
                />
              </label>
            </div>
          </div>
        </div>

        {/* Last, under everything they act on: Save keeps the whole form. */}
        <div className="flex gap-2 border-t border-default-border pt-3">
          <button type="button" onClick={() => void handleSave()} disabled={isBusy} className="btn-primary flex-1 justify-center">
            {savedFlash ? <Check size={14} /> : null} {savedFlash ? t.saved : t.save}
          </button>
          <button
            type="button"
            onClick={() => void handleTest()}
            disabled={isBusy || openCodeUnavailable}
            className="btn-secondary flex-1 justify-center"
          >
            {testing ? <Loader2 size={14} className="animate-spin" aria-hidden /> : null}
            {testing ? t.testing : t.testConnection}
          </button>
        </div>
        {testResult && !testing && (
          <TestResultCard
            result={testResult}
            provider={providerName(t, draft.activeProvider)}
            harness={isHarnessProvider(draft.activeProvider)}
            t={t}
          />
        )}
      </div>
    </div>
  )
}

export default AiSettingsForm
