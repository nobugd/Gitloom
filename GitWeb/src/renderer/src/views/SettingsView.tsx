import { useEffect, useId, useRef, useState } from 'react'
import { m } from 'motion/react'
import {
  ArrowLeft,
  Bot,
  Check,
  ChevronRight,
  FileKey,
  FolderSync,
  FolderTree,
  HeartHandshake,
  IdCard,
  ListChecks,
  Stethoscope,
  Info,
  Languages,
  Monitor,
  Palette,
  RefreshCw,
  ScanSearch,
  Settings2,
  ShieldBan,
  ShieldCheck,
  SlidersHorizontal,
  Smile,
  TriangleAlert,
  UploadCloud,
  X
} from 'lucide-react'
import { useAppSettingsStore } from '../store/appSettingsStore'
import { useRepoStore } from '../store/repoStore'
import { DEFAULT_APP_SETTINGS, PROJECT_CO_AUTHOR_TRAILER } from '../../../shared/settings'
import type { SensitiveCheckMode, SensitiveKind } from '../../../shared/sensitiveFiles'
import SettingRow from '../components/settings/SettingRow'
import IdentityPanel from '../components/settings/IdentityPanel'
import AiRulesPanel from '../components/settings/AiRulesPanel'
import GitinPanel from '../components/settings/GitinPanel'
import GithubAccountSection from '../components/settings/GithubAccountSection'
import { DarkSurfacePicker, LanguagePicker, MinimapStylePicker, ThemePicker, WorkbenchHeaderStylePicker } from '../components/settings/ChoicePickers'
import DiagnosticsPanel from '../components/settings/DiagnosticsPanel'
import ReorganizeReposDialog from '../components/ReorganizeReposDialog'
import AiSettingsForm from '../components/AiSettingsForm'
import { AI_SETTINGS_SECTION_ID, useSettingsTabStore, type SettingsTab } from '../lib/openAiSettings'
import { NARROW_LAYOUT_QUERY, useMediaQuery } from '../lib/useMediaQuery'
import { useLocale, useT } from '../lib/i18n'
import CommitPreferences from '../components/settings/CommitPreferences'
import ProjectHostingSettings from '../components/settings/ProjectHostingSettings'
import { usePublicGithub } from '../store/projectHostingStore'



function GeneralPanel(): JSX.Element {
  const settings = useAppSettingsStore((s) => s.settings)
  const updateSettings = useAppSettingsStore((s) => s.updateSettings)
  const setView = useRepoStore((s) => s.setView)
  const t = useT().settings
  const locale = useLocale()
  const [reorganizeOpen, setReorganizeOpen] = useState(false)
  const repoPath = useRepoStore((s) => s.currentRepoPath)
  const publicGithub = usePublicGithub()

  return (
    <>
      {publicGithub && <GithubAccountSection />}
      {repoPath && <ProjectHostingSettings />}

      <section className="flex flex-col gap-2.5">
        <h2 className="settings-heading">{t.commit.heading}</h2>
        <div className="settings-group">
          <SettingRow
            icon={UploadCloud}
            tone="blue"
            label={t.commit.autoPush}
            description={t.commit.autoPushHint}
            checked={settings?.commitAndPush ?? false}
            onChange={(checked) => updateSettings({ commitAndPush: checked })}
          />
          <SettingRow
            icon={HeartHandshake}
            tone="orange"
            label={t.commit.coAuthor}
            description={t.commit.coAuthorHint}
            checked={settings?.coAuthorProject ?? false}
            onChange={(checked) => updateSettings({ coAuthorProject: checked })}
          >
            {/* The exact trailer, so nobody has to guess what goes into their commits. */}
            <p className="mt-2 text-label font-normal text-tertiary-text">{t.commit.coAuthorPreview}</p>
            <code
              className={`mt-1 block truncate rounded-md border border-default-border bg-midnight-base px-2.5 py-1.5 font-mono text-caption transition-opacity duration-200 ${
                (settings?.coAuthorProject ?? false) ? 'text-primary-text' : 'text-tertiary-text line-through opacity-60'
              }`}
              title={PROJECT_CO_AUTHOR_TRAILER}
            >
              {PROJECT_CO_AUTHOR_TRAILER}
            </code>
          </SettingRow>
        </div>
      </section>

      {settings && (
        <section className="flex flex-col gap-2.5">
          <h2 className="settings-heading">{t.commit.preferencesHeading}</h2>
          <div className="settings-group">
            <CommitPreferences key={repoPath} repoPath={repoPath} settings={settings} locale={locale} onSave={updateSettings} />
          </div>
        </section>
      )}

      <section className="flex flex-col gap-2.5">
        <h2 className="settings-heading">{t.clone.heading}</h2>
        <div className="settings-group">
          <SettingRow
            icon={FolderTree}
            tone="green"
            label={t.clone.organizeByOwner}
            description={t.clone.organizeByOwnerHint}
            checked={settings?.cloneOrganizeByOwner ?? false}
            onChange={(checked) => updateSettings({ cloneOrganizeByOwner: checked })}
          />
          <div className="settings-row flex items-center gap-3.5">
            <span className="settings-icon is-blue">
              <FolderSync size={16} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-body font-semibold text-primary-text">{t.reorganize.rowLabel}</div>
              <p className="mt-0.5 text-caption text-secondary-text">{t.reorganize.rowHint}</p>
            </div>
            <button type="button" onClick={() => setReorganizeOpen(true)} className="btn-secondary shrink-0">
              {t.reorganize.open}
            </button>
          </div>
        </div>
        <ReorganizeReposDialog open={reorganizeOpen} onClose={() => setReorganizeOpen(false)} />
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="settings-heading">{t.refresh.heading}</h2>
        <div className="settings-group">
          <SettingRow
            icon={RefreshCw}
            tone="blue"
            label={t.refresh.auto}
            description={t.refresh.autoHint}
            checked={settings?.autoRefreshRepos ?? DEFAULT_APP_SETTINGS.autoRefreshRepos}
            onChange={(checked) => updateSettings({ autoRefreshRepos: checked })}
          />
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="settings-heading">{t.app.heading}</h2>
        <div className="settings-group">
          <button type="button" onClick={() => setView('about')} className="settings-row settings-link flex w-full items-center gap-3.5 text-left">
            <span className="settings-icon is-neutral">
              <Info size={16} aria-hidden />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-body font-semibold text-primary-text">{t.app.about}</span>
              <span className="text-caption text-secondary-text">{t.app.aboutHint}</span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-tertiary-text" aria-hidden />
          </button>
        </div>
      </section>
    </>
  )
}

function AppearancePanel(): JSX.Element {
  const settings = useAppSettingsStore((s) => s.settings)
  const updateSettings = useAppSettingsStore((s) => s.updateSettings)
  const t = useT().settings.appearance

  return (
    <>
      <section className="flex flex-col gap-2.5">
        <h2 className="settings-heading">
          <Monitor size={14} aria-hidden /> {t.theme}
        </h2>
        <ThemePicker value={settings?.colorScheme ?? 'system'} onChange={(colorScheme) => void updateSettings({ colorScheme })} />
        <p className="text-caption text-tertiary-text">{t.themeHint}</p>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="settings-heading">{t.headerStyle}</h2>
        <WorkbenchHeaderStylePicker />
        <p className="text-caption text-tertiary-text">{t.headerStyleHint}</p>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="settings-heading">{t.darkSurface}</h2>
        <DarkSurfacePicker />
        <p className="text-caption text-tertiary-text">{t.darkSurfaceHint}</p>
        <div
          aria-hidden
          className="mt-1 overflow-hidden rounded-[10px] border border-[var(--wb-island-border)] p-1.5"
          style={{ background: 'var(--wb-frame-bg)' }}
        >
          <div
            className="overflow-hidden rounded-[7px] border border-[var(--wb-island-border)] font-mono text-[12px] leading-[1.68]"
            style={{ background: 'var(--wb-island-bg)', color: 'var(--color-code-ink)' }}
          >
            <div className="flex items-center justify-between border-b border-[var(--wb-island-border)] px-3 py-1 font-sans text-[11px] text-secondary-text">
              <span className="font-mono text-primary-text">config.ts</span>
              <span className="tabular-nums">
                <span className="text-diff-add-ink">+1</span> <span className="text-danger-red">-1</span>
              </span>
            </div>
            <div className="py-1">
              <div className="flex px-2.5">
                <span className="w-6 shrink-0 select-none pr-2 text-right tabular-nums text-diff-gutter-ink">1</span>
                <span className="truncate">
                  <span style={{ color: 'var(--syntax-keyword)' }}>export const</span>{' '}
                  <span style={{ color: 'var(--syntax-type)' }}>MODES</span> = [
                </span>
              </div>
              <div className="flex px-2.5" style={{ background: 'color-mix(in srgb, var(--color-danger-red) 7%, var(--wb-island-bg))' }}>
                <span className="w-6 shrink-0 select-none pr-2 text-right tabular-nums text-diff-gutter-ink">2</span>
                <span className="truncate">
                  {'  { '}
                  <span style={{ color: 'var(--syntax-attr)' }}>label</span>:{' '}
                  <span style={{ color: 'var(--syntax-string)' }}>&apos;11STRING&apos;</span>
                  {' },'}
                </span>
              </div>
              <div className="flex px-2.5" style={{ background: 'color-mix(in srgb, var(--color-success-green) 6%, var(--wb-island-bg))' }}>
                <span className="w-6 shrink-0 select-none pr-2 text-right tabular-nums text-diff-gutter-ink">2</span>
                <span className="truncate">
                  {'  { '}
                  <span style={{ color: 'var(--syntax-attr)' }}>label</span>:{' '}
                  <span style={{ color: 'var(--syntax-string)' }}>&apos;字符串&apos;</span>
                  {' }, '}
                  <span className="italic" style={{ color: 'var(--syntax-comment)' }}>{'// diff preview'}</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="settings-heading">{t.minimapStyle}</h2>
        <MinimapStylePicker />
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="settings-heading">
          <Languages size={14} aria-hidden /> {t.language}
        </h2>
        <LanguagePicker value={settings?.language ?? 'system'} onChange={(language) => void updateSettings({ language })} />
        <p className="text-caption text-tertiary-text">{t.languageHint}</p>
      </section>
    </>
  )
}

const CHECKED_NAMES = ['.env', '.env.*', '*.pem', '*.key', '*.ppk', 'id_rsa', 'id_ed25519', '*.p12', '*.pfx', '*.jks', 'credentials.json', 'secrets.yml', '.git-credentials', '.netrc']
const CHECKED_CONTENT: SensitiveKind[] = [
  'privateKey',
  'githubToken',
  'gitlabToken',
  'awsKey',
  'openaiKey',
  'anthropicKey',
  'googleKey',
  'slackToken',
  'stripeKey',
  'npmToken',
  'genericSecret'
]

function SecurityPanel(): JSX.Element {
  const settings = useAppSettingsStore((s) => s.settings)
  const updateSettings = useAppSettingsStore((s) => s.updateSettings)
  const all = useT()
  const t = all.settings.security
  const enabled = settings?.sensitiveCheck ?? DEFAULT_APP_SETTINGS.sensitiveCheck
  const mode = settings?.sensitiveCheckMode ?? DEFAULT_APP_SETTINGS.sensitiveCheckMode

  const modes: { value: SensitiveCheckMode; icon: typeof UploadCloud; label: string; hint: string; tone: string }[] = [
    { value: 'warn', icon: TriangleAlert, label: t.warn, hint: t.warnHint, tone: 'text-warning-amber' },
    { value: 'block', icon: ShieldBan, label: t.block, hint: t.blockHint, tone: 'text-danger-red' }
  ]

  return (
    <>
      <section className="flex flex-col gap-2.5">
        <h2 className="settings-heading">{t.heading}</h2>
        <div className="settings-group">
          <SettingRow
            icon={ShieldCheck}
            tone="green"
            label={t.check}
            description={t.checkHint}
            checked={enabled}
            onChange={(checked) => updateSettings({ sensitiveCheck: checked })}
          />
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="settings-heading">{t.modeHeading}</h2>
        <div role="radiogroup" aria-label={t.modeAria} aria-disabled={!enabled} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {modes.map((option) => {
            const Icon = option.icon
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={mode === option.value}
                disabled={!enabled}
                onClick={() => updateSettings({ sensitiveCheckMode: option.value })}
                className="choice-tile is-compact text-left"
              >
                <span className="flex items-start justify-between gap-2">
                  <Icon size={20} className={option.tone} aria-hidden />
                  <span className="choice-check" aria-hidden>
                    <Check size={11} strokeWidth={3} />
                  </span>
                </span>
                <span className="mt-3 block text-body font-semibold text-primary-text">{option.label}</span>
                <span className="mt-0.5 block text-caption text-secondary-text">{option.hint}</span>
              </button>
            )
          })}
        </div>
        {!enabled && <p className="text-caption text-tertiary-text">{t.offHint}</p>}
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="settings-heading">{t.coverageHeading}</h2>
        <div className="settings-group">
          <div className="settings-row flex items-start gap-3.5">
            <span className="settings-icon is-neutral">
              <FileKey size={16} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-body font-semibold text-primary-text">{t.byName}</div>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {CHECKED_NAMES.map((name) => (
                  <li key={name} className="rounded-pill border border-default-border bg-midnight-base px-2 py-0.5 font-mono text-caption text-primary-text">
                    {name}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="settings-row flex items-start gap-3.5">
            <span className="settings-icon is-neutral">
              <ScanSearch size={16} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-body font-semibold text-primary-text">{t.byContent}</div>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {CHECKED_CONTENT.map((kind) => (
                  <li key={kind} className="rounded-pill border border-default-border bg-coal-raised px-2 py-0.5 text-caption text-secondary-text">
                    {all.security.kinds[kind]}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
        <p className="text-caption text-tertiary-text">{t.exempt}</p>
      </section>
    </>
  )
}

type SettingsNavGroup = {
  id: 'workspace' | 'ai' | 'app'
  tabs: { id: SettingsTab; icon: typeof UploadCloud }[]
}

const TAB_GROUPS: SettingsNavGroup[] = [
  {
    id: 'workspace',
    tabs: [
      { id: 'general', icon: SlidersHorizontal },
      { id: 'identity', icon: IdCard },
      { id: 'security', icon: ShieldCheck }
    ]
  },
  {
    id: 'ai',
    tabs: [
      { id: 'ai', icon: Bot },
      { id: 'aiRules', icon: ListChecks },
      { id: 'gitin', icon: Smile }
    ]
  },
  {
    id: 'app',
    tabs: [
      { id: 'appearance', icon: Palette },
      { id: 'diagnostics', icon: Stethoscope }
    ]
  }
]

const TABS = TAB_GROUPS.flatMap((g) => g.tabs)

function SettingsView({ onClose }: { onClose?: () => void } = {}): JSX.Element {
  const loadSettings = useAppSettingsStore((s) => s.loadSettings)
  const setView = useRepoStore((s) => s.setView)
  const currentRepoPath = useRepoStore((s) => s.currentRepoPath)
  const tab = useSettingsTabStore((s) => s.tab)
  const setTab = useSettingsTabStore((s) => s.setTab)
  const narrow = useMediaQuery(NARROW_LAYOUT_QUERY)
  const baseId = useId()
  const scrollRef = useRef<HTMLDivElement>(null)
  const prevTabRef = useRef<SettingsTab>(tab)
  const tabRefs = useRef<Partial<Record<SettingsTab, HTMLButtonElement | null>>>({})
  const messages = useT()
  const t = messages.settings

  const groupLabels: Record<SettingsNavGroup['id'], string> = {
    workspace: t.tabs.groupWorkspace,
    ai: t.tabs.groupAi,
    app: t.tabs.groupApp
  }

  const tabText: Record<SettingsTab, { label: string; hint: string; description: string }> = {
    general: { label: t.tabs.general, hint: t.tabs.generalHint, description: t.tabs.generalHint },
    ai: { label: t.tabs.ai, hint: t.tabs.aiHint, description: t.ai.hint },
    appearance: { label: t.tabs.appearance, hint: t.tabs.appearanceHint, description: t.tabs.appearanceHint },
    security: { label: t.tabs.security, hint: t.tabs.securityHint, description: t.tabs.securityHint },
    identity: { label: t.tabs.identity, hint: t.tabs.identityHint, description: t.tabs.identityHint },
    aiRules: { label: t.tabs.aiRules, hint: t.tabs.aiRulesHint, description: t.tabs.aiRulesHint },
    gitin: { label: t.tabs.gitin, hint: t.tabs.gitinHint, description: t.tabs.gitinHint },
    diagnostics: { label: t.tabs.diagnostics, hint: t.tabs.diagnosticsHint, description: t.tabs.diagnosticsHint }
  }

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  // Each settings tab starts at the top; reset scroll whenever tab changes.
  useEffect(() => {
    if (prevTabRef.current === tab) return
    prevTabRef.current = tab
    scrollRef.current?.scrollTo({ top: 0 })
  }, [tab])

  // Arrow keys move between tabs and select them (automatic activation);
  // Home/End jump to the ends.
  function handleTabKeyDown(e: React.KeyboardEvent): void {
    const prev = narrow ? 'ArrowLeft' : 'ArrowUp'
    const next = narrow ? 'ArrowRight' : 'ArrowDown'
    const index = TABS.findIndex((x) => x.id === tab)
    let target: number | null = null
    if (e.key === prev) target = (index - 1 + TABS.length) % TABS.length
    else if (e.key === next) target = (index + 1) % TABS.length
    else if (e.key === 'Home') target = 0
    else if (e.key === 'End') target = TABS.length - 1
    if (target === null) return
    e.preventDefault()
    const id = TABS[target].id
    setTab(id)
    tabRefs.current[id]?.focus()
  }

  const tabId = (id: SettingsTab): string => `${baseId}-tab-${id}`
  const panelId = `${baseId}-panel`
  const ActiveIcon = TABS.find((item) => item.id === tab)?.icon ?? Settings2

  const heading = (
    <h1 className="flex items-center gap-2 text-title font-semibold tracking-[-0.015em] text-primary-text">
      {!currentRepoPath && !onClose && (
        <button type="button" onClick={() => setView('changes')} className="btn-ghost -ml-2 px-2" title={t.backToStart} aria-label={t.backToStart}>
          <ArrowLeft size={16} aria-hidden />
        </button>
      )}
      <Settings2 size={16} className="text-secondary-text" aria-hidden /> {t.title}
    </h1>
  )

  const closeButton = onClose ? (
    <button
      type="button"
      onClick={onClose}
      title={messages.common.close}
      aria-label={messages.common.close}
      className="flex size-7 shrink-0 items-center justify-center rounded-md text-tertiary-text transition-colors hover:bg-hover-overlay hover:text-primary-text"
    >
      <X size={15} aria-hidden />
    </button>
  ) : null

  const panelContent = (
    <div
      id={panelId}
      role="tabpanel"
      aria-labelledby={tabId(tab)}
      className={narrow ? 'flex min-w-0 flex-col gap-5' : 'flex min-w-0 flex-col gap-5 px-7 py-6'}
    >
      <header className="settings-panel-header flex items-start gap-3">
        <span className="settings-icon is-blue mt-0.5">
          <ActiveIcon size={15} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-primary-text">{tabText[tab].label}</h2>
          <p className="mt-0.5 text-caption text-secondary-text">{tabText[tab].description}</p>
        </div>
        {!narrow && closeButton}
      </header>

      {tab === 'general' && <GeneralPanel />}
      {tab === 'ai' && (
        <section id={AI_SETTINGS_SECTION_ID}>
          <AiSettingsForm />
        </section>
      )}
      {tab === 'gitin' && <GitinPanel />}
      {tab === 'appearance' && <AppearancePanel />}
      {tab === 'security' && <SecurityPanel />}
      {tab === 'identity' && <IdentityPanel />}
      {tab === 'aiRules' && <AiRulesPanel />}
      {tab === 'diagnostics' && <DiagnosticsPanel />}
    </div>
  )

  if (narrow) {
    return (
      <div ref={scrollRef} className="settings-scroll h-full overflow-y-auto">
        <div className="flex w-full flex-col gap-4 px-5 py-5">
          <div className="flex items-center justify-between gap-2">
            {heading}
            {closeButton}
          </div>
          <div
            role="tablist"
            tabIndex={-1}
            aria-label={t.tabs.label}
            aria-orientation="horizontal"
            onKeyDown={handleTabKeyDown}
            className="flex gap-1 overflow-x-auto border-b border-default-border"
          >
            {TABS.map(({ id, icon: Icon }) => {
              const selected = tab === id
              return (
                <button
                  key={id}
                  ref={(el) => {
                    tabRefs.current[id] = el
                  }}
                  id={tabId(id)}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={panelId}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setTab(id)}
                  aria-current={selected ? 'page' : undefined}
                  className={`tab-indicator flex shrink-0 items-center gap-1.5 px-2.5 py-2 text-caption transition-colors duration-100 ${
                    selected ? 'font-medium text-primary-text' : 'text-secondary-text hover:text-primary-text'
                  }`}
                >
                  <Icon size={14} aria-hidden />
                  {tabText[id].label}
                </button>
              )
            })}
          </div>
          {panelContent}
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full overflow-hidden">
      <aside className="flex h-full w-[216px] shrink-0 flex-col gap-4 overflow-y-auto border-r border-default-border/70 bg-obsidian-panel/45 px-3.5 py-5">
        <div className="px-2">{heading}</div>
        <div
          role="tablist"
          tabIndex={-1}
          aria-label={t.tabs.label}
          aria-orientation="vertical"
          onKeyDown={handleTabKeyDown}
          className="flex flex-col"
        >
          {TAB_GROUPS.map((group) => (
            <div key={group.id} className="settings-nav-group flex flex-col gap-0.5">
              <div className="settings-nav-eyebrow" aria-hidden>
                {groupLabels[group.id]}
              </div>
              <div className="flex flex-col gap-0.5 pl-1.5">
                {group.tabs.map(({ id, icon: Icon }) => {
                  const selected = tab === id
                  return (
                    <button
                      key={id}
                      ref={(el) => {
                        tabRefs.current[id] = el
                      }}
                      id={tabId(id)}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      aria-controls={panelId}
                      tabIndex={selected ? 0 : -1}
                      title={tabText[id].hint}
                      onClick={() => setTab(id)}
                      className={`nl-nav-item relative h-[34px] gap-2.5 rounded-[7px] px-2.5 py-0 ${selected ? 'is-active !bg-transparent' : ''}`}
                    >
                      {selected && (
                        <m.span
                          layoutId="settings-nav-active"
                          transition={{ type: 'spring', stiffness: 500, damping: 38, mass: 0.7 }}
                          aria-hidden
                          className="pointer-events-none absolute inset-0 rounded-[7px] bg-active-overlay shadow-[inset_0_0_0_1px_var(--color-default-border)]"
                        />
                      )}
                      {selected && (
                        <span
                          aria-hidden
                          className="pointer-events-none absolute left-0 top-2 bottom-2 z-10 w-[2.5px] rounded-full bg-command-blue"
                        />
                      )}
                      <Icon
                        size={15}
                        aria-hidden
                        className={`relative z-10 shrink-0 transition-colors duration-150 ${
                          selected ? 'text-command-blue' : 'text-tertiary-text'
                        }`}
                      />
                      <span
                        className={`relative z-10 truncate text-[13px] ${
                          selected ? 'font-medium text-primary-text' : 'text-secondary-text'
                        }`}
                      >
                        {tabText[id].label}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </aside>

      <div ref={scrollRef} className="settings-scroll h-full min-w-0 flex-1 overflow-y-auto">
        {panelContent}
      </div>
    </div>
  )
}

export default SettingsView
