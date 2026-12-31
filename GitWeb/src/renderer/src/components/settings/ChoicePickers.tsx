import type { ReactNode } from 'react'
import { Check, Monitor } from 'lucide-react'
import { selectDarkSurface, SurfaceSwatch } from '../DarkSurfaceButton'
import { GitinFace } from '../Gitin'
import { bloubShape } from '../BloubFace'
import { useWorkbenchLayoutStore } from '../../store/workbenchLayoutStore'
import { useAppSettingsStore } from '../../store/appSettingsStore'
import { switchThemeWithTransition } from '../../lib/theme'
import { useT } from '../../lib/i18n'
import {
  CODE_MINIMAP_STYLES,
  DARK_SURFACES,
  type DarkSurface,
  DEFAULT_APP_SETTINGS,
  GITIN_LOOKS,
  GITIN_MATERIALS,
  type ColorSchemePreference,
  type GitinLook,
  type GitinMaterialId
} from '../../../../shared/settings'
import { LOCALE_NATIVE_NAMES, SUPPORTED_LOCALES, type LanguagePreference } from '../../../../shared/i18n/locales'

// The tile pickers shared by Settings and the welcome screen.

function TileCheck(): JSX.Element {
  return (
    <span className="choice-check" aria-hidden>
      <Check size={11} strokeWidth={3} />
    </span>
  )
}

/** A miniature of the app in one theme: top bar, sidebar and the lane motif. */
function ThemeMock({ variant, surface }: { variant: 'dark' | 'light'; surface?: DarkSurface }): JSX.Element {
  return (
    <span data-preview-surface={surface} className={`theme-mock is-${variant}`} aria-hidden>
      <span className="tm-top">
        <i />
        <i />
      </span>
      <span className="tm-body">
        <span className="tm-side">
          <i className="is-active" />
          <i />
          <i />
          <i />
        </span>
        <span className="tm-main">
          <svg viewBox="0 0 120 54" preserveAspectRatio="xMidYMid meet" className="h-full w-full">
            <path d="M 8 27 L 40 27 C 52 27, 48 12, 62 12 L 108 12" className="tm-lane is-remote" />
            <path d="M 40 27 C 52 27, 48 42, 62 42 L 96 42" className="tm-lane is-local" />
            <circle cx="40" cy="27" r="3.4" className="tm-node" />
            <circle cx="80" cy="12" r="3.4" className="tm-node is-remote" />
            <circle cx="94" cy="12" r="3.4" className="tm-node is-remote" />
            <circle cx="78" cy="42" r="3.4" className="tm-node is-local" />
          </svg>
        </span>
      </span>
    </span>
  )
}

// 主题与背景共用选中标记、标题和键盘可访问的单选卡片。
function ThemeTile({ active, label, onSelect, children }: {
  active: boolean
  label: string
  onSelect: (origin: HTMLButtonElement) => void
  children: ReactNode
}): JSX.Element {
  return (
    <button type="button" role="radio" aria-checked={active} className="choice-tile"
      onClick={(e) => onSelect(e.currentTarget)}>
      {children}
      <span className="flex items-center justify-between gap-2 px-1 pt-2.5">
        <span className="text-body font-medium text-primary-text">{label}</span>
        <TileCheck />
      </span>
    </button>
  )
}

export function WorkbenchHeaderStylePicker(): JSX.Element {
  const t = useT().settings.appearance
  const active = useWorkbenchLayoutStore((s) => s.headerStyle)
  const setStyle = useWorkbenchLayoutStore((s) => s.setHeaderStyle)
  return (
    <div role="radiogroup" aria-label={t.headerStyle} className="grid gap-2.5 sm:grid-cols-2">
      {(['unified', 'stacked'] as const).map((style) => {
        // 双行预览只下移分支和同步操作，左侧工具栏始终紧贴标签栏。
        const stacked = style === 'stacked'
        const stage = stacked ? 18 : 10
        return (
          <button key={style} type="button" role="radio" aria-checked={active === style}
            onClick={() => setStyle(style)} className="choice-tile gap-1">
            <svg aria-hidden viewBox="0 0 148 46" className="mb-1 h-20 w-full rounded-md bg-[var(--wb-frame-bg)] text-secondary-text">
              <g fill="var(--wb-island-bg)" stroke="var(--wb-island-border)" strokeWidth=".7">
                <rect x=".5" y=".5" width="147" height={stacked ? 8 : 9} rx="1" />
                <rect x="10" y={stage + 1} width="38" height={44 - stage} rx="2" />
                <rect x="50" y={stage + 1} width="97" height={44 - stage} rx="2" />
              </g>
              <path stroke="currentColor" strokeWidth="3" d="M3 5h4 M11 5h14 M30 5h19 M53 5h14 M135 5h9 M3 15h4 M3 23h4 M3 31h4" />
              <path stroke="currentColor" strokeWidth="3" d={stacked ? 'M12 14h21 M37 14h5 M124 14h6' : 'M75 5h21 M100 5h5 M120 5h6'} />
            </svg>
            <span className="flex w-full items-center justify-between text-body font-medium">{t[style]}<TileCheck /></span>
            <span className="text-caption text-secondary-text">{stacked ? t.stackedHint : t.unifiedHint}</span>
          </button>
        )
      })}
    </div>
  )
}

export function MinimapStylePicker(): JSX.Element {
  const t = useT().settings.appearance
  const active = useAppSettingsStore((s) => s.settings?.minimapStyle ?? DEFAULT_APP_SETTINGS.minimapStyle)
  const updateSettings = useAppSettingsStore((s) => s.updateSettings)
  return (
    <div role="radiogroup" aria-label={t.minimapStyle} className="grid gap-2.5 sm:grid-cols-2">
      {CODE_MINIMAP_STYLES.map((style) => {
        const wide = style === 'wide'
        return (
          <button
            key={style}
            type="button"
            role="radio"
            aria-checked={active === style}
            onClick={() => void updateSettings({ minimapStyle: style })}
            className="choice-tile gap-1"
          >
            <svg aria-hidden viewBox="0 0 148 58" className="mb-1 h-20 w-full rounded-md border border-default-border bg-midnight-base">
              <g stroke="var(--color-tertiary-text)" strokeOpacity=".35" strokeWidth="2" strokeLinecap="round">
                <path d="M10 12h34 M10 19h52 M18 26h42 M10 33h28 M18 40h56 M10 47h38" />
              </g>
              <g strokeWidth="2" strokeLinecap="round">
                <path d="M10 26h42" stroke="var(--color-success-green)" />
                <path d="M10 40h56" stroke="var(--color-diff-hunk-ink)" />
              </g>
              {wide ? (
                <>
                  <rect x="104" y="4" width="38" height="50" rx="3" fill="var(--color-obsidian-panel)" stroke="var(--color-default-border)" />
                  <g stroke="var(--color-tertiary-text)" strokeOpacity=".45" strokeWidth="2" strokeLinecap="round">
                    <path d="M108 11h10 M115 16h18 M108 21h14 M111 26h22 M108 31h12 M115 36h20 M108 41h16 M111 46h10" />
                  </g>
                  <path d="M138 26v10" stroke="var(--color-success-green)" strokeWidth="3" strokeLinecap="round" />
                  <path d="M108 38v5 M122 38v5" stroke="var(--color-danger-red)" strokeWidth="2" strokeLinecap="round" />
                  <rect x="106" y="12" width="34" height="30" rx="2" fill="var(--color-command-blue)" fillOpacity=".12" stroke="var(--color-command-blue)" strokeOpacity=".45" />
                </>
              ) : (
                <>
                  <path d="M141 10v12" stroke="var(--color-success-green)" strokeWidth="4" strokeLinecap="round" />
                  <path d="M141 27v10" stroke="var(--color-diff-hunk-ink)" strokeWidth="4" strokeLinecap="round" />
                  <path d="M141 42v7" stroke="var(--color-danger-red)" strokeWidth="4" strokeLinecap="round" />
                  <rect x="137" y="14" width="8" height="32" rx="2" fill="var(--color-command-blue)" fillOpacity=".08" stroke="var(--color-command-blue)" strokeOpacity=".35" />
                </>
              )}
            </svg>
            <span className="flex w-full items-center justify-between text-body font-medium">
              {wide ? t.minimapWide : t.minimapEdge}<TileCheck />
            </span>
            <span className="text-caption text-secondary-text">{wide ? t.minimapWideHint : t.minimapEdgeHint}</span>
          </button>
        )
      })}
    </div>
  )
}

export function DarkSurfacePicker(): JSX.Element {
  const t = useT().settings.appearance
  const active = useAppSettingsStore((s) => s.settings?.darkSurface ?? 'graphite')
  return (
    <div role="radiogroup" aria-label={t.darkSurface} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
      {DARK_SURFACES.map((surface) => (
        <button
          key={surface}
          type="button"
          role="radio"
          aria-checked={active === surface}
          onClick={(e) => selectDarkSurface(surface, e.currentTarget)}
          className="choice-tile is-compact flex-row items-center gap-3 px-3 py-2.5 text-left"
        >
          <SurfaceSwatch surface={surface} className="h-7 w-11" />
          <span className="min-w-0 flex-1 truncate text-body font-medium text-primary-text">{t.surfaces[surface]}</span>
          <TileCheck />
        </button>
      ))}
    </div>
  )
}

export function ThemePicker({
  value,
  onChange
}: {
  value: ColorSchemePreference
  onChange: (value: ColorSchemePreference) => void
}): JSX.Element {
  const darkSurface = useAppSettingsStore((s) => s.settings?.darkSurface ?? 'graphite')
  const tAll = useT().settings
  const t = tAll.appearance
  const options: { value: ColorSchemePreference; label: string }[] = [
    { value: 'system', label: t.themeSystem },
    { value: 'dark', label: t.themeDark },
    { value: 'light', label: t.themeLight }
  ]
  return (
    <div role="radiogroup" aria-label={tAll.themeAria} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {options.map((option) => (
        <ThemeTile key={option.value} active={value === option.value} label={option.label}
          onSelect={(origin) => switchThemeWithTransition(option.value, origin, () => onChange(option.value), darkSurface)}>
          {option.value === 'system' ? (
            <span className="theme-mock-split" aria-hidden>
              <ThemeMock variant="dark" surface={darkSurface} />
              <span className="theme-mock-half">
                <ThemeMock variant="light" />
              </span>
            </span>
          ) : (
            <ThemeMock variant={option.value} surface={option.value === 'dark' ? darkSurface : undefined} />
          )}
        </ThemeTile>
      ))}
    </div>
  )
}

const LANGUAGE_SAMPLES: Record<string, string> = { 'pt-BR': 'Olá', en: 'Hello', es: 'Hola', 'zh-CN': '你好' }

/** withSystem adds the "follow the OS" tile Settings offers; the welcome screen asks for a language. */
export function LanguagePicker({
  value,
  onChange,
  withSystem = true
}: {
  value: LanguagePreference
  onChange: (value: LanguagePreference) => void
  withSystem?: boolean
}): JSX.Element {
  const tAll = useT().settings
  const options: { value: LanguagePreference; label: string }[] = [
    ...(withSystem ? [{ value: 'system' as const, label: tAll.appearance.languageSystem }] : []),
    ...SUPPORTED_LOCALES.map((locale) => ({ value: locale, label: LOCALE_NATIVE_NAMES[locale] }))
  ]
  return (
    <div
      role="radiogroup"
      aria-label={tAll.languageAria}
      className={withSystem ? 'grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5' : 'grid grid-cols-2 gap-3 sm:grid-cols-4'}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className="choice-tile is-compact text-left"
          title={option.value === 'system' ? tAll.followsSystem : undefined}
        >
          <span className="flex items-start justify-between gap-2">
            <span className="language-sample">
              {option.value === 'system' ? <Monitor size={20} aria-hidden /> : LANGUAGE_SAMPLES[option.value]}
            </span>
            <TileCheck />
          </span>
          <span className="mt-3 block truncate text-body font-medium text-primary-text">{option.label}</span>
        </button>
      ))}
    </div>
  )
}

export function GitinMaterialPicker({
  value,
  onChange
}: {
  value: GitinMaterialId
  onChange: (value: GitinMaterialId) => void
}): JSX.Element {
  const t = useT().settings.gitin
  return (
    <div role="radiogroup" aria-label={t.material} className="bloub-material-row">
      <span className="text-caption font-medium text-secondary-text">{t.material}</span>
      <div className="bloub-material-track">
        {GITIN_MATERIALS.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={option === value}
            className="bloub-material-option"
            onClick={() => onChange(option)}
          >
            {t[option]}
          </button>
        ))}
      </div>
    </div>
  )
}

/** 欢迎页和设置页共用造型选择器。经典造型保留深浅对照，Bloub 用紧凑的轮廓列表。 */
export function GitinLookPicker({
  value,
  onChange,
  material: materialOverride,
  onMaterialChange
}: {
  value: GitinLook
  onChange: (value: GitinLook) => void
  material?: GitinMaterialId
  onMaterialChange?: (value: GitinMaterialId) => void
}): JSX.Element {
  const t = useT().settings.gitin
  const savedMaterial = useAppSettingsStore((s) => s.settings?.gitinMaterial ?? DEFAULT_APP_SETTINGS.gitinMaterial)
  const updateSettings = useAppSettingsStore((s) => s.updateSettings)
  const material = materialOverride ?? savedMaterial
  const handleMaterial = onMaterialChange ?? ((gitinMaterial: GitinMaterialId) => void updateSettings({ gitinMaterial }))
  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label={t.lookAria} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {GITIN_LOOKS.filter((option) => !bloubShape(option)).map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={value === option}
            aria-label={t[option]}
            onClick={() => onChange(option)}
            className="choice-tile"
          >
            <span className="gitin-look-mock" aria-hidden>
              <span className="is-dark">
                <GitinFace size={34} look={option} />
              </span>
              <span className="is-light">
                <GitinFace size={34} look={option} />
              </span>
            </span>
            <span className="flex items-center justify-between gap-2 px-1 pt-2.5">
              <span className="text-body font-medium text-primary-text">{t[option]}</span>
              <TileCheck />
            </span>
          </button>
        ))}
        <div className="col-span-full grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-2.5">
          {GITIN_LOOKS.filter(bloubShape).map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={value === option}
              aria-label={t[option]}
              onClick={() => onChange(option)}
              className="choice-tile bloub-look-tile"
            >
              <span className="bloub-look-stage" aria-hidden>
                <GitinFace size={36} look={option} />
              </span>
              <span className="flex w-full items-center justify-between gap-1.5 px-0.5 pt-1.5">
                <span className="truncate text-caption font-medium text-primary-text">{t[option]}</span>
                <TileCheck />
              </span>
            </button>
          ))}
        </div>
      </div>
      {bloubShape(value) && <GitinMaterialPicker value={material} onChange={handleMaterial} />}
    </div>
  )
}

/** One AI to use, as a radio tile: an installed program or the API-key route. `detail` is its status line. */
export function AiChoiceTile({
  checked,
  icon,
  name,
  detail,
  disabled,
  className,
  onPick
}: {
  className?: string
  checked: boolean
  icon: ReactNode
  name: string
  detail: ReactNode
  disabled?: boolean
  onPick: () => void
}): JSX.Element {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      disabled={disabled}
      onClick={onPick}
      className={`choice-tile ai-choice-tile ${className ?? ''}`}
    >
      <span className="ai-choice-icon">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-primary-text">{name}</span>
        {typeof detail === 'string' ? <span className="block truncate text-caption text-secondary-text">{detail}</span> : detail}
      </span>
      <TileCheck />
    </button>
  )
}
