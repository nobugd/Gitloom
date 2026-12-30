import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m } from 'motion/react'
import { ChevronDown, Clock } from 'lucide-react'
import { useClickOutside } from '../lib/useClickOutside'
import { prefersReducedMotion } from '../lib/disintegrate'
import { opensUpward } from '../lib/dropdownPlacement'
import { parseTimeMinutes } from '../../../shared/gitinShift'

const HOURS = Array.from({ length: 24 }, (_, i) => i)
const MINUTES = Array.from({ length: 60 }, (_, i) => i)
const QUICK_MINUTES = [0, 15, 30, 45] as const

const PANEL_WIDTH = 224
const PANEL_ESTIMATED_HEIGHT = 286
const VIEWPORT_MARGIN = 8
const ROW_HEIGHT = 28

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function splitTime(value: string): { hour: number; minute: number } {
  const total = parseTimeMinutes(value) ?? 0
  return { hour: Math.floor(total / 60), minute: total % 60 }
}

interface PanelCoords {
  left: number
  top?: number
  bottom?: number
  upward: boolean
}

function measurePanel(anchor: HTMLElement): PanelCoords {
  const rect = anchor.getBoundingClientRect()
  const above = rect.top - VIEWPORT_MARGIN
  const below = window.innerHeight - rect.bottom - VIEWPORT_MARGIN
  const upward = opensUpward(above, below, PANEL_ESTIMATED_HEIGHT)
  // Align right edge with trigger when possible so shift rows stay visually anchored.
  const preferredLeft = rect.right - PANEL_WIDTH
  const left = Math.max(VIEWPORT_MARGIN, Math.min(preferredLeft, window.innerWidth - PANEL_WIDTH - VIEWPORT_MARGIN))
  return upward
    ? { left, bottom: window.innerHeight - rect.top + 6, upward }
    : { left, top: rect.bottom + 6, upward }
}

interface TimePickerProps {
  value: string
  onChange: (value: string) => void
  ariaLabel: string
  hourLabel: string
  minuteLabel: string
  /** Times (HH:MM) already occupied by other slots; prevented from selection. */
  disabledTimes?: ReadonlySet<string>
  disabled?: boolean
  className?: string
}

/**
 * Custom 24-hour time picker matching Gitloom's floating popover style.
 * The entire trigger pill is clickable; opening reveals smooth hour/minute columns
 * plus one-click quarter-hour shortcuts.
 */
export default function TimePicker({
  value,
  onChange,
  ariaLabel,
  hourLabel,
  minuteLabel,
  disabledTimes,
  disabled = false,
  className
}: TimePickerProps): JSX.Element {
  const dialogId = useId()
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState<PanelCoords | null>(null)
  const [draft, setDraft] = useState(() => splitTime(value))
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const hourColRef = useRef<HTMLDivElement>(null)
  const minuteColRef = useRef<HTMLDivElement>(null)
  const openedValueRef = useRef(value)
  const outsideRefs = useMemo(() => [triggerRef, panelRef], [])

  const close = useCallback(() => setOpen(false), [])
  useClickOutside(outsideRefs, close)

  const reduced = prefersReducedMotion()
  const parsed = splitTime(value)
  const shownHour = open ? draft.hour : parsed.hour
  const shownMinute = open ? draft.minute : parsed.minute

  function openPicker(): void {
    if (disabled) return
    openedValueRef.current = value
    setDraft(splitTime(value))
    if (triggerRef.current) setCoords(measurePanel(triggerRef.current))
    setOpen(true)
  }

  function togglePicker(): void {
    if (open) setOpen(false)
    else openPicker()
  }

  function selectHour(hour: number): void {
    const candidate = `${pad2(hour)}:${pad2(draft.minute)}`
    setDraft({ hour, minute: draft.minute })
    if (!disabledTimes?.has(candidate)) onChange(candidate)
  }

  function selectMinute(minute: number, closeAfter = false): void {
    const candidate = `${pad2(draft.hour)}:${pad2(minute)}`
    if (disabledTimes?.has(candidate)) return
    setDraft({ hour: draft.hour, minute })
    onChange(candidate)
    if (closeAfter) {
      setOpen(false)
      triggerRef.current?.focus()
    }
  }

  // Keep the popover anchored on resize or outer container scroll.
  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return
    const anchor = triggerRef.current
    const sync = (): void => setCoords(measurePanel(anchor))
    sync()
    function onScroll(event: Event): void {
      if (panelRef.current && event.target instanceof Node && panelRef.current.contains(event.target)) return
      sync()
    }
    window.addEventListener('resize', sync)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('resize', sync)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open])

  // Center the active hour and minute smoothly when the popover opens.
  useLayoutEffect(() => {
    if (!open) return
    const initial = splitTime(openedValueRef.current)
    const centerRow = (col: HTMLDivElement | null, index: number): void => {
      if (!col) return
      col.scrollTop = Math.max(0, index * ROW_HEIGHT - col.clientHeight / 2 + ROW_HEIGHT / 2)
    }
    centerRow(hourColRef.current, initial.hour)
    centerRow(minuteColRef.current, initial.minute)
  }, [open])

  useEffect(() => {
    if (!open) return
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      triggerRef.current?.focus()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [open])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        onClick={(e) => {
          e.stopPropagation()
          togglePicker()
        }}
        className={`inline-flex h-8 cursor-pointer select-none items-center gap-2 rounded-md border px-2.5 font-mono text-caption tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-command-blue/40 disabled:cursor-not-allowed disabled:opacity-40 ${
          open
            ? 'border-command-blue/70 bg-obsidian-panel text-primary-text ring-2 ring-command-blue/15'
            : 'border-default-border bg-coal-raised text-primary-text hover:border-command-blue/45 hover:bg-hover-overlay'
        } ${className ?? ''}`}
      >
        <Clock size={13} className={`shrink-0 ${open ? 'text-command-blue' : 'text-secondary-text'}`} aria-hidden />
        <span className="font-medium tracking-tight">
          {pad2(shownHour)}:{pad2(shownMinute)}
        </span>
        <ChevronDown
          size={12}
          className={`shrink-0 text-tertiary-text transition-transform duration-150 ${open ? 'rotate-180 text-primary-text' : ''}`}
          aria-hidden
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <m.div
                ref={panelRef}
                id={dialogId}
                role="dialog"
                aria-label={ariaLabel}
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: coords.upward ? 4 : -4, scale: 0.98 }}
                animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: coords.upward ? 3 : -3, scale: 0.98 }}
                transition={{ duration: 0.12, ease: 'easeOut' }}
                style={{
                  left: coords.left,
                  top: coords.top,
                  bottom: coords.bottom,
                  width: PANEL_WIDTH
                }}
                onMouseDown={(e) => e.stopPropagation()}
                className="fixed z-[95] rounded-lg border border-default-border bg-obsidian-panel p-2 shadow-floating"
              >
                <div className="mb-1.5 grid grid-cols-2 gap-1.5 px-1 text-center text-[11px] font-medium text-tertiary-text">
                  <span>{hourLabel}</span>
                  <span>{minuteLabel}</span>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div
                    ref={hourColRef}
                    className="time-picker-col flex h-[184px] flex-col gap-0.5 overflow-y-auto rounded-md border border-default-border/70 bg-coal-raised/70 p-1"
                  >
                    {HOURS.map((hour) => {
                      const active = hour === draft.hour
                      return (
                        <button
                          key={hour}
                          type="button"
                          onClick={() => selectHour(hour)}
                          className={`flex h-7 shrink-0 cursor-pointer items-center justify-center rounded-sm font-mono text-caption tabular-nums transition-colors duration-75 ${
                            active
                              ? 'bg-command-blue font-semibold text-white'
                              : 'text-secondary-text hover:bg-hover-overlay hover:text-primary-text'
                          }`}
                        >
                          {pad2(hour)}
                        </button>
                      )
                    })}
                  </div>

                  <div
                    ref={minuteColRef}
                    className="time-picker-col flex h-[184px] flex-col gap-0.5 overflow-y-auto rounded-md border border-default-border/70 bg-coal-raised/70 p-1"
                  >
                    {MINUTES.map((minute) => {
                      const candidate = `${pad2(draft.hour)}:${pad2(minute)}`
                      const occupied = Boolean(disabledTimes?.has(candidate))
                      const active = minute === draft.minute && !occupied
                      return (
                        <button
                          key={minute}
                          type="button"
                          disabled={occupied}
                          onClick={() => selectMinute(minute, true)}
                          className={`flex h-7 shrink-0 items-center justify-center rounded-sm font-mono text-caption tabular-nums transition-colors duration-75 ${
                            occupied
                              ? 'cursor-not-allowed text-tertiary-text/45 line-through'
                              : active
                                ? 'cursor-pointer bg-command-blue font-semibold text-white'
                                : 'cursor-pointer text-secondary-text hover:bg-hover-overlay hover:text-primary-text'
                          }`}
                        >
                          {pad2(minute)}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="mt-2 grid grid-cols-4 gap-1 border-t border-default-border/70 pt-2">
                  {QUICK_MINUTES.map((minute) => {
                    const candidate = `${pad2(draft.hour)}:${pad2(minute)}`
                    const occupied = Boolean(disabledTimes?.has(candidate))
                    const active = minute === draft.minute && !occupied
                    return (
                      <button
                        key={minute}
                        type="button"
                        disabled={occupied}
                        onClick={() => selectMinute(minute, true)}
                        className={`h-7 rounded-sm font-mono text-[11.5px] tabular-nums transition-colors duration-75 ${
                          occupied
                            ? 'cursor-not-allowed text-tertiary-text/40 line-through'
                            : active
                              ? 'cursor-pointer bg-command-blue-soft font-semibold text-command-blue'
                              : 'cursor-pointer bg-coal-raised text-secondary-text hover:bg-hover-overlay hover:text-primary-text'
                        }`}
                      >
                        :{pad2(minute)}
                      </button>
                    )
                  })}
                </div>
              </m.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  )
}
