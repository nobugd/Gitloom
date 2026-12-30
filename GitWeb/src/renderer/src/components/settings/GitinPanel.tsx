import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, CircleDot, Clock, Palette, Pipette, Plus, Shuffle, Smile, Sparkles, Trash2 } from 'lucide-react'
import {
  createGitinHandover,
  GitinFace,
  HANDOVER_MS,
  rollRandomGitinShift,
  useGitin,
  type GitinHandoverState
} from '../Gitin'
import { bloubPalette, bloubShape, isPale, useBloubTheme } from '../BloubFace'
import TimePicker from '../TimePicker'
import { GitinLookPicker, GitinMaterialPicker } from './ChoicePickers'
import { useAppSettingsStore } from '../../store/appSettingsStore'
import { useT } from '../../lib/i18n'
import {
  DEFAULT_APP_SETTINGS,
  MAX_GITIN_RANDOM_DAYS,
  MAX_GITIN_SHIFTS,
  MIN_GITIN_RANDOM_DAYS,
  sanitizeHexColor,
  type GitinLook,
  type GitinMaterialId,
  type GitinShiftMode,
  type GitinShiftSlot
} from '../../../../shared/settings'
import {
  formatShiftRange,
  nextRandomHandoverDate,
  parseTimeMinutes,
  pickRandomGitinLook,
  resolveActiveGitinAppearance,
  resolvePreviousShiftSlot,
  resolveScheduledShiftIndex,
  sortShiftSlots,
  suggestNewShiftSlot
} from '../../../../shared/gitinShift'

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

const RANDOM_DAY_PRESETS = [1, 2, 3, 7] as const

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
        <label
          className={`gitin-swatch is-custom${custom && isPale(value) ? ' is-pale' : ''}`}
          title={t.custom}
          data-checked={custom || undefined}
          style={custom ? { background: value } : undefined}
        >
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

/** Gitin's own tab: how it looks, shift/random rotation, and colours, previewed on both themes. */
export default function GitinPanel(): JSX.Element {
  const t = useT().settings.gitin
  const ts = t.shift
  const settings = useAppSettingsStore((s) => s.settings)
  const updateSettings = useAppSettingsStore((s) => s.updateSettings)
  const activeLookFromStore = useGitin((s) => s.activeLook)
  const activeMaterialFromStore = useGitin((s) => s.activeMaterial)

  const fixedLook = settings?.gitinLook ?? DEFAULT_APP_SETTINGS.gitinLook
  const fixedMaterial = settings?.gitinMaterial ?? DEFAULT_APP_SETTINGS.gitinMaterial
  const shiftMode: GitinShiftMode = settings?.gitinShiftMode ?? DEFAULT_APP_SETTINGS.gitinShiftMode
  const sortedShifts = sortShiftSlots(settings?.gitinShifts ?? DEFAULT_APP_SETTINGS.gitinShifts)
  const randomIntervalDays = settings?.gitinRandomIntervalDays ?? DEFAULT_APP_SETTINGS.gitinRandomIntervalDays
  const randomLastDate = settings?.gitinRandomLastDate ?? null

  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(tick)
  }, [])
  const activeSlotIndex = resolveScheduledShiftIndex(sortedShifts, now)
  const resolvedAppearance = resolveActiveGitinAppearance(settings, now)
  const shownLook = activeLookFromStore ?? resolvedAppearance.look
  const shownMaterial = activeMaterialFromStore ?? resolvedAppearance.material

  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null)
  const [duplicateTimeId, setDuplicateTimeId] = useState<string | null>(null)
  const [rolling, setRolling] = useState(false)
  const [customDaysInput, setCustomDaysInput] = useState<string | null>(null)
  const [previewHandover, setPreviewHandover] = useState<GitinHandoverState | null>(null)
  const previewTimerRef = useRef(0)

  useEffect(() => () => window.clearTimeout(previewTimerRef.current), [])

  const effectiveSelectedSlot =
    sortedShifts.find((slot) => slot.id === selectedSlotId) ?? sortedShifts[Math.max(0, activeSlotIndex)] ?? sortedShifts[0]
  const selectedSlotIndex = effectiveSelectedSlot ? sortedShifts.findIndex((slot) => slot.id === effectiveSelectedSlot.id) : -1
  const selectedSlotRange = selectedSlotIndex >= 0 ? formatShiftRange(sortedShifts, selectedSlotIndex) : null

  // In schedule mode, the top preview shows the currently selected shift slot so editing & handover preview match it.
  const previewLook = shiftMode === 'schedule' && effectiveSelectedSlot ? effectiveSelectedSlot.look : shownLook
  const previewMaterial = shiftMode === 'schedule' && effectiveSelectedSlot ? effectiveSelectedSlot.material : shownMaterial
  const bloub = bloubShape(previewLook)
  const theme = useBloubTheme()
  const palette = bloub && bloubPalette(bloub, theme, settings?.gitinBodyColor ?? null)
  const color = settings?.gitinColor ?? null

  const modeHint = shiftMode === 'schedule' ? ts.hintSchedule : shiftMode === 'random' ? ts.hintRandom : ts.hintOff

  function clearPreviewHandover(): void {
    window.clearTimeout(previewTimerRef.current)
    setPreviewHandover(null)
  }

  function selectShiftSlot(slotId: string): void {
    clearPreviewHandover()
    setSelectedSlotId(slotId)
  }

  function saveShifts(next: GitinShiftSlot[]): void {
    setDuplicateTimeId(null)
    void updateSettings({ gitinShifts: sortShiftSlots(next) })
  }

  function updateSlotTime(slotId: string, nextTime: string): void {
    if (parseTimeMinutes(nextTime) === null) return
    if (sortedShifts.some((slot) => slot.id !== slotId && slot.startTime === nextTime)) {
      setDuplicateTimeId(slotId)
      return
    }
    saveShifts(sortedShifts.map((slot) => (slot.id === slotId ? { ...slot, startTime: nextTime } : slot)))
  }

  function updateSlotLook(slotId: string, look: GitinLook): void {
    clearPreviewHandover()
    saveShifts(sortedShifts.map((slot) => (slot.id === slotId ? { ...slot, look } : slot)))
  }

  function updateSlotMaterial(slotId: string, material: GitinMaterialId): void {
    clearPreviewHandover()
    saveShifts(sortedShifts.map((slot) => (slot.id === slotId ? { ...slot, material } : slot)))
  }

  function addShiftSlot(): void {
    if (sortedShifts.length >= MAX_GITIN_SHIFTS) return
    const created = suggestNewShiftSlot(sortedShifts)
    saveShifts([...sortedShifts, created])
    selectShiftSlot(created.id)
  }

  function removeShiftSlot(slotId: string): void {
    if (sortedShifts.length <= 1) return
    clearPreviewHandover()
    const remaining = sortedShifts.filter((slot) => slot.id !== slotId)
    saveShifts(remaining)
    if (selectedSlotId === slotId) setSelectedSlotId(remaining[0]?.id ?? null)
  }

  function previewScheduleHandover(): void {
    if (!effectiveSelectedSlot || selectedSlotIndex < 0) return
    const prevSlot = resolvePreviousShiftSlot(sortedShifts, selectedSlotIndex)
    const to = { look: effectiveSelectedSlot.look, material: effectiveSelectedSlot.material }
    const from = prevSlot
      ? { look: prevSlot.look, material: prevSlot.material }
      : { look: pickRandomGitinLook(to.look), material: to.material }
    window.clearTimeout(previewTimerRef.current)
    const next = createGitinHandover(from, to)
    setPreviewHandover(next)
    previewTimerRef.current = window.setTimeout(() => {
      setPreviewHandover((current) => (current?.id === next.id ? null : current))
    }, HANDOVER_MS)
  }

  async function handleRollNow(): Promise<void> {
    if (rolling) return
    setRolling(true)
    try {
      await rollRandomGitinShift()
    } finally {
      setRolling(false)
    }
  }

  function handleRandomDaysChange(raw: number): void {
    if (!Number.isFinite(raw)) return
    const clamped = Math.min(MAX_GITIN_RANDOM_DAYS, Math.max(MIN_GITIN_RANDOM_DAYS, Math.round(raw)))
    setCustomDaysInput(null)
    void updateSettings({ gitinRandomIntervalDays: clamped })
  }

  const nextRandomDate = nextRandomHandoverDate(randomLastDate, randomIntervalDays, now)

  return (
    <>
      <div className="gitin-preview" aria-hidden>
        <span className="gitin-preview-half is-dark">
          <GitinFace
            size={64}
            theme="dark"
            gaze
            live
            look={shiftMode === 'schedule' ? previewLook : undefined}
            material={shiftMode === 'schedule' ? previewMaterial : undefined}
            staticPreview={false}
            handoverOverride={shiftMode === 'schedule' ? previewHandover : null}
          />
          <span>{t.previewDark}</span>
        </span>
        <span className="gitin-preview-half is-light">
          <GitinFace
            size={64}
            theme="light"
            gaze
            live
            look={shiftMode === 'schedule' ? previewLook : undefined}
            material={shiftMode === 'schedule' ? previewMaterial : undefined}
            staticPreview={false}
            handoverOverride={shiftMode === 'schedule' ? previewHandover : null}
          />
          <span>{t.previewLight}</span>
        </span>
      </div>

      <section className="flex flex-col gap-2.5">
        <h2 className="settings-heading">
          <Clock size={14} aria-hidden /> {ts.heading}
        </h2>
        <div role="radiogroup" aria-label={ts.aria} className="bloub-material-row">
          <div className="bloub-material-track w-full justify-between sm:w-auto sm:justify-start">
            {(
              [
                { value: 'off', label: ts.modeOff },
                { value: 'schedule', label: ts.modeSchedule },
                { value: 'random', label: ts.modeRandom }
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={shiftMode === option.value}
                className="bloub-material-option flex-1 sm:flex-none"
                onClick={() => {
                  clearPreviewHandover()
                  void updateSettings({ gitinShiftMode: option.value })
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
          {shiftMode === 'random' && (
            <span className="rounded-sm bg-coal-raised px-2 py-1 text-caption font-medium text-secondary-text">
              {ts.randomFixedTime}
            </span>
          )}
        </div>
        <p className="text-caption text-tertiary-text">{modeHint}</p>
      </section>

      {shiftMode === 'off' && (
        <section className="flex flex-col gap-2.5">
          <h2 className="settings-heading">
            <Smile size={14} aria-hidden /> {t.look}
          </h2>
          <GitinLookPicker value={fixedLook} onChange={(gitinLook) => void updateSettings({ gitinLook })} />
        </section>
      )}

      {shiftMode === 'schedule' && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            {sortedShifts.map((slot, index) => {
              const range = formatShiftRange(sortedShifts, index)
              const isActive = index === activeSlotIndex
              const isSelected = effectiveSelectedSlot?.id === slot.id
              const slotIsBloub = Boolean(bloubShape(slot.look))
              const otherTimes = new Set(sortedShifts.filter((item) => item.id !== slot.id).map((item) => item.startTime))
              return (
                <div
                  key={slot.id}
                  className={`flex flex-wrap items-center gap-3 rounded-md border px-3 py-2.5 transition-colors ${
                    isSelected
                      ? 'border-command-blue/60 bg-command-blue-soft/35'
                      : 'border-default-border bg-obsidian-panel hover:bg-hover-overlay/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectShiftSlot(slot.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-default-border/70 bg-coal-raised">
                      <GitinFace size={26} look={slot.look} material={slot.material} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-body font-medium text-primary-text">{t[slot.look]}</span>
                        {slotIsBloub && <span className="text-caption text-tertiary-text">{t[slot.material]}</span>}
                        {isActive && (
                          <span className="rounded-full bg-command-blue-soft px-2 py-0.5 text-[11px] font-medium text-command-blue">
                            {ts.onDuty}
                          </span>
                        )}
                      </span>
                      <span className="block text-caption text-secondary-text">{ts.slotRange(range.start, range.end)}</span>
                    </span>
                  </button>

                  <div className="flex items-center gap-2">
                    <TimePicker
                      value={slot.startTime}
                      ariaLabel={ts.slotTimeAria}
                      hourLabel={ts.timeHour}
                      minuteLabel={ts.timeMinute}
                      disabledTimes={otherTimes}
                      onChange={(nextTime) => updateSlotTime(slot.id, nextTime)}
                    />
                    <button
                      type="button"
                      className="btn-ghost size-8 p-0 text-secondary-text hover:text-danger-red disabled:opacity-35"
                      disabled={sortedShifts.length <= 1}
                      aria-label={ts.removeSlot}
                      title={ts.removeSlot}
                      onClick={() => removeShiftSlot(slot.id)}
                    >
                      <Trash2 size={14} aria-hidden />
                    </button>
                  </div>
                  {duplicateTimeId === slot.id && (
                    <p className="w-full text-caption text-danger-red">{ts.duplicateTime}</p>
                  )}
                </div>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-secondary h-8 gap-1.5 px-3 text-caption"
              disabled={sortedShifts.length >= MAX_GITIN_SHIFTS}
              onClick={addShiftSlot}
            >
              <Plus size={13} aria-hidden />
              <span>{ts.addSlot}</span>
            </button>
            <button type="button" className="btn-secondary h-8 gap-1.5 px-3 text-caption" onClick={previewScheduleHandover}>
              <Sparkles size={13} aria-hidden />
              <span>{ts.previewHandover}</span>
            </button>
          </div>

          {effectiveSelectedSlot && selectedSlotRange && (
            <div className="flex flex-col gap-2.5 pt-1">
              <h2 className="settings-heading">
                <Smile size={14} aria-hidden /> {ts.editingSlot(selectedSlotRange.start, selectedSlotRange.end)}
              </h2>
              <GitinLookPicker
                value={effectiveSelectedSlot.look}
                material={effectiveSelectedSlot.material}
                onChange={(nextLook) => updateSlotLook(effectiveSelectedSlot.id, nextLook)}
                onMaterialChange={(nextMaterial) => updateSlotMaterial(effectiveSelectedSlot.id, nextMaterial)}
              />
            </div>
          )}
        </section>
      )}

      {shiftMode === 'random' && (
        <section className="flex flex-col gap-3">
          <div className="bloub-material-row">
            <span className="text-caption font-medium text-secondary-text">{ts.randomInterval}</span>
            <div className="flex flex-wrap items-center gap-2">
              <div role="radiogroup" aria-label={ts.randomIntervalAria} className="bloub-material-track">
                {RANDOM_DAY_PRESETS.map((days) => (
                  <button
                    key={days}
                    type="button"
                    role="radio"
                    aria-checked={randomIntervalDays === days}
                    className="bloub-material-option"
                    onClick={() => handleRandomDaysChange(days)}
                  >
                    {days === 1 ? ts.randomDaily : ts.randomEveryDays(days)}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-1.5 text-caption text-secondary-text">
                <span>{ts.randomCustomDaysLabel}</span>
                <input
                  type="number"
                  min={MIN_GITIN_RANDOM_DAYS}
                  max={MAX_GITIN_RANDOM_DAYS}
                  value={customDaysInput ?? String(randomIntervalDays)}
                  onChange={(e) => {
                    const text = e.target.value
                    setCustomDaysInput(text)
                    const parsed = Number.parseInt(text, 10)
                    if (!Number.isNaN(parsed) && parsed >= MIN_GITIN_RANDOM_DAYS && parsed <= MAX_GITIN_RANDOM_DAYS) {
                      void updateSettings({ gitinRandomIntervalDays: parsed })
                    }
                  }}
                  onBlur={() => {
                    const parsed = Number.parseInt(customDaysInput ?? '', 10)
                    if (!Number.isNaN(parsed)) handleRandomDaysChange(parsed)
                    else setCustomDaysInput(null)
                  }}
                  className="h-8 w-16 rounded-sm border border-default-border bg-coal-raised px-2 text-center font-mono text-caption text-primary-text focus:border-command-blue focus:outline-none"
                />
                <span>{ts.randomDaysUnit}</span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-default-border bg-obsidian-panel px-3.5 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md border border-default-border/70 bg-coal-raised">
                <GitinFace size={30} look={shownLook} material={shownMaterial} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-body font-medium text-primary-text">{ts.randomCurrent(t[shownLook])}</p>
                <p className="text-caption text-secondary-text">{ts.randomNext(nextRandomDate)}</p>
              </div>
            </div>
            <button
              type="button"
              className="btn-secondary h-8 gap-1.5 px-3 text-caption"
              disabled={rolling}
              onClick={() => void handleRollNow()}
            >
              <Shuffle size={13} aria-hidden />
              <span>{ts.rollNow}</span>
            </button>
          </div>

          <GitinMaterialPicker value={fixedMaterial} onChange={(gitinMaterial) => void updateSettings({ gitinMaterial })} />
        </section>
      )}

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
        fallback={palette?.original ?? (previewLook === 'glass' ? '#171c27' : '#eef1f7')}
        onChange={(value) => void updateSettings({ gitinBodyColor: value })}
      />
    </>
  )
}
