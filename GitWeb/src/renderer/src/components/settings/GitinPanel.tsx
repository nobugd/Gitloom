import type { ReactNode } from 'react'
import { Check, CircleDot, Palette, Pipette, Smile } from 'lucide-react'
import { GitinFace } from '../Gitin'
import { bloubPalette, bloubShape, isPale, useBloubTheme } from '../BloubFace'
import { GitinLookPicker } from './ChoicePickers'
import { useAppSettingsStore } from '../../store/appSettingsStore'
import { useT } from '../../lib/i18n'
import { DEFAULT_APP_SETTINGS, sanitizeHexColor } from '../../../../shared/settings'

// null is the app's own blue, which follows the theme.
const COLORS = [
  { id: 'default', value: null },
  { id: 'cyan', value: '#1fb8d8' },
  { id: 'green', value: '#2fbf71' },
  { id: 'violet', value: '#8b6cf6' },
  { id: 'pink', value: '#ec5c9a' },
  { id: 'orange', value: '#f2873a' }
] as const

// Pale shades by default, so the eyes keep standing out; null is the look's own body.
const BODY_COLORS = [
  { id: 'default', value: null },
  { id: 'mint', value: '#bfeadb' },
  { id: 'sky', value: '#c4dcf7' },
  { id: 'lavender', value: '#d8cdf6' },
  { id: 'peach', value: '#f6d3bf' },
  { id: 'graphite', value: '#3b4150' }
] as const

/** One row of colour swatches plus a custom colour, for the eyes or the body. */
function ColorRow({
  icon,
  heading,
  aria,
  hint,
  options,
  names,
  value,
  fallback,
  onChange
}: {
  icon: ReactNode
  heading: string
  aria: string
  hint: string
  options: readonly { id: string; value: string | null }[]
  names: Record<string, string>
  value: string | null
  /** What the "default" swatch shows. */
  fallback: string
  onChange: (value: string | null) => void
}): JSX.Element {
  const t = useT().settings.gitin
  const custom = value !== null && !options.some((c) => c.value === value)
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="settings-heading">
        {icon} {heading}
      </h2>
      <div role="radiogroup" aria-label={aria} className="flex flex-wrap items-center gap-2.5">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            aria-label={names[option.id]}
            title={names[option.id]}
            onClick={() => onChange(option.value)}
            className={`gitin-swatch${isPale(option.value ?? fallback) ? ' is-pale' : ''}`}
            style={{ background: option.value ?? fallback }}
          >
            <Check size={13} strokeWidth={3} aria-hidden />
          </button>
        ))}
        <label className={`gitin-swatch is-custom${custom && isPale(value) ? ' is-pale' : ''}`} title={t.custom} data-checked={custom || undefined} style={custom ? { background: value } : undefined}>
          <input
            type="color"
            role="radio"
            aria-checked={custom}
            aria-label={t.custom}
            value={value ?? '#479ffa'}
            onChange={(e) => {
              const picked = sanitizeHexColor(e.target.value)
              if (picked) onChange(picked)
            }}
          />
          {custom ? <Check size={13} strokeWidth={3} aria-hidden /> : <Pipette size={13} aria-hidden />}
        </label>
      </div>
      <p className="text-caption text-tertiary-text">{hint}</p>
    </section>
  )
}

/** Gitin's own tab: how it looks and the colour of its light, previewed on both themes. */
export default function GitinPanel(): JSX.Element {
  const t = useT().settings.gitin
  const settings = useAppSettingsStore((s) => s.settings)
  const updateSettings = useAppSettingsStore((s) => s.updateSettings)
  const look = settings?.gitinLook ?? DEFAULT_APP_SETTINGS.gitinLook
  const bloub = bloubShape(look)
  const theme = useBloubTheme()
  const palette = bloub && bloubPalette(bloub, theme, settings?.gitinBodyColor ?? null)
  const color = settings?.gitinColor ?? null

  return (
    <>
      <div className="gitin-preview" aria-hidden>
        <span className="gitin-preview-half is-dark">
          <GitinFace size={64} theme="dark" gaze live />
          <span>{t.previewDark}</span>
        </span>
        <span className="gitin-preview-half is-light">
          <GitinFace size={64} theme="light" gaze live />
          <span>{t.previewLight}</span>
        </span>
      </div>

      <section className="flex flex-col gap-2.5">
        <h2 className="settings-heading">
          <Smile size={14} aria-hidden /> {t.look}
        </h2>
        <GitinLookPicker value={look} onChange={(gitinLook) => void updateSettings({ gitinLook })} />
      </section>

      <ColorRow
        icon={<Palette size={14} aria-hidden />}
        heading={t.color}
        aria={t.colorAria}
        hint={bloub ? t.bloubColorHint : t.colorHint}
        options={COLORS}
        names={bloub ? { ...t.colors, default: t.auto } : t.colors}
        value={color}
        fallback={palette?.eyes ?? 'var(--color-command-blue)'}
        onChange={(value) => void updateSettings({ gitinColor: value })}
      />
      <ColorRow
        icon={<CircleDot size={14} aria-hidden />}
        heading={t.bodyColor}
        aria={t.bodyColorAria}
        hint={t.bodyColorHint}
        options={BODY_COLORS}
        names={t.bodyColors}
        value={settings?.gitinBodyColor ?? null}
        fallback={palette?.original ?? (look === 'glass' ? '#171c27' : '#eef1f7')}
        onChange={(value) => void updateSettings({ gitinBodyColor: value })}
      />
    </>
  )
}
