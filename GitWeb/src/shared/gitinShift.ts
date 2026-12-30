import {
  DEFAULT_APP_SETTINGS,
  GITIN_LOOKS,
  GITIN_RANDOM_HANDOVER_HOUR,
  MIN_GITIN_RANDOM_DAYS,
  type AppSettings,
  type GitinLook,
  type GitinMaterialId,
  type GitinShiftMode,
  type GitinShiftSlot
} from './settings'

export interface GitinAppearance {
  look: GitinLook
  material: GitinMaterialId
}

export type GitinShiftSettingsSlice = Pick<
  AppSettings,
  'gitinLook' | 'gitinMaterial' | 'gitinShiftMode' | 'gitinShifts' | 'gitinRandomIntervalDays' | 'gitinRandomLook' | 'gitinRandomLastDate'
>

const DAY_MS = 86_400_000

/** Parses strict `HH:MM` (00:00–23:59) into minutes since midnight. */
export function parseTimeMinutes(time: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time.trim())
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour > 23 || minute > 59) return null
  return hour * 60 + minute
}

export function formatMinutesTime(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440
  const hour = Math.floor(normalized / 60)
  const minute = normalized % 60
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

/** Chronologically sorted copy of shift slots. */
export function sortShiftSlots(slots: readonly GitinShiftSlot[]): GitinShiftSlot[] {
  return [...slots].sort((a, b) => (parseTimeMinutes(a.startTime) ?? 0) - (parseTimeMinutes(b.startTime) ?? 0))
}

/** Display range (`start` → `end`) for a slot inside a chronologically sorted list. */
export function formatShiftRange(sortedSlots: readonly GitinShiftSlot[], index: number): { start: string; end: string } {
  const current = sortedSlots[index]
  if (!current) return { start: '00:00', end: '00:00' }
  const next = sortedSlots[(index + 1) % sortedSlots.length]
  return { start: current.startTime, end: next ? next.startTime : current.startTime }
}

/** The shift slot immediately preceding `index` in a chronologically sorted list (wrapping from 0 to last). */
export function resolvePreviousShiftSlot(sortedSlots: readonly GitinShiftSlot[], index: number): GitinShiftSlot | null {
  if (sortedSlots.length <= 1 || index < 0 || index >= sortedSlots.length) return null
  return sortedSlots[(index - 1 + sortedSlots.length) % sortedSlots.length]
}

/** Index of the active shift slot in a chronologically sorted list at `now`. */
export function resolveScheduledShiftIndex(sortedSlots: readonly GitinShiftSlot[], now: Date): number {
  if (sortedSlots.length === 0) return -1
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  let active = sortedSlots.length - 1
  for (let i = 0; i < sortedSlots.length; i++) {
    const start = parseTimeMinutes(sortedSlots[i].startTime)
    if (start !== null && start <= nowMinutes) active = i
  }
  return active
}

export function resolveScheduledShift(slots: readonly GitinShiftSlot[], now: Date): GitinShiftSlot | null {
  const sorted = sortShiftSlots(slots)
  const index = resolveScheduledShiftIndex(sorted, now)
  return index >= 0 ? sorted[index] : null
}

function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parseDateKeyUtcMs(key: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key.trim())
  if (!match) return null
  const y = Number(match[1])
  const m = Number(match[2])
  const d = Number(match[3])
  const utc = Date.UTC(y, m - 1, d)
  const check = new Date(utc)
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null
  return utc
}

/**
 * Local shift-day key (`YYYY-MM-DD`) where each shift day starts at `handoverHour`:00
 * (default 07:00). Times before 07:00 belong to the previous calendar day's shift.
 */
export function getShiftDayKey(now: Date, handoverHour = GITIN_RANDOM_HANDOVER_HOUR): string {
  const shifted = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (now.getHours() < handoverHour) shifted.setDate(shifted.getDate() - 1)
  return formatLocalDateKey(shifted)
}

export function addDaysToDateKey(dateKey: string, days: number): string | null {
  const utc = parseDateKeyUtcMs(dateKey)
  if (utc === null || !Number.isFinite(days)) return null
  const next = new Date(utc + Math.round(days) * DAY_MS)
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`
}

export function daysBetweenDateKeys(fromKey: string, toKey: string): number | null {
  const fromUtc = parseDateKeyUtcMs(fromKey)
  const toUtc = parseDateKeyUtcMs(toKey)
  if (fromUtc === null || toUtc === null) return null
  return Math.round((toUtc - fromUtc) / DAY_MS)
}

/** True when random mode has passed its `intervalDays` cycle at 07:00 local time. */
export function isRandomShiftDue(lastDate: string | null, intervalDays: number, now: Date): boolean {
  if (!lastDate) return false
  const diff = daysBetweenDateKeys(lastDate, getShiftDayKey(now))
  if (diff === null) return false
  return diff >= Math.max(MIN_GITIN_RANDOM_DAYS, Math.round(intervalDays))
}

/** Local `YYYY-MM-DD` of the next scheduled 07:00 random handover. */
export function nextRandomHandoverDate(lastDate: string | null, intervalDays: number, now: Date): string {
  const step = Math.max(MIN_GITIN_RANDOM_DAYS, Math.round(intervalDays))
  const todayShift = getShiftDayKey(now)
  const anchor = lastDate && parseDateKeyUtcMs(lastDate) !== null ? lastDate : todayShift
  const next = addDaysToDateKey(anchor, step)
  if (!next) return todayShift
  const diff = daysBetweenDateKeys(todayShift, next)
  if (diff !== null && diff <= 0) return addDaysToDateKey(todayShift, step) ?? todayShift
  return next
}

/** Uniformly picks a Gitin look different from `exclude`. */
export function pickRandomGitinLook(exclude: GitinLook, rng: () => number = Math.random): GitinLook {
  const pool = GITIN_LOOKS.filter((look) => look !== exclude)
  if (pool.length === 0) return exclude
  const raw = rng()
  const clamped = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999) : 0
  return pool[Math.floor(clamped * pool.length)]
}

/** Resolves the currently active Gitin appearance from app settings at `now`. */
export function resolveActiveGitinAppearance(
  settings: Partial<GitinShiftSettingsSlice> | null | undefined,
  now: Date = new Date()
): GitinAppearance {
  const fallbackLook = settings?.gitinLook ?? DEFAULT_APP_SETTINGS.gitinLook
  const fallbackMaterial = settings?.gitinMaterial ?? DEFAULT_APP_SETTINGS.gitinMaterial
  const mode: GitinShiftMode = settings?.gitinShiftMode ?? DEFAULT_APP_SETTINGS.gitinShiftMode

  if (mode === 'schedule') {
    const slot = resolveScheduledShift(settings?.gitinShifts ?? DEFAULT_APP_SETTINGS.gitinShifts, now)
    if (slot) return { look: slot.look, material: slot.material }
  }
  if (mode === 'random') {
    return { look: settings?.gitinRandomLook ?? fallbackLook, material: fallbackMaterial }
  }
  return { look: fallbackLook, material: fallbackMaterial }
}

const SUGGESTED_TIMES = ['09:00', '12:00', '16:00', '18:00', '21:00', '00:00', '06:00', '10:30']

/** Creates a new non-colliding shift slot to append in Settings. */
export function suggestNewShiftSlot(existing: readonly GitinShiftSlot[]): GitinShiftSlot {
  const usedTimes = new Set(existing.map((slot) => slot.startTime))
  let startTime = SUGGESTED_TIMES.find((time) => !usedTimes.has(time))
  if (!startTime) {
    for (let m = 0; m < 1440; m += 30) {
      const candidate = formatMinutesTime(m)
      if (!usedTimes.has(candidate)) {
        startTime = candidate
        break
      }
    }
  }
  const usedLooks = new Set(existing.map((slot) => slot.look))
  const look = GITIN_LOOKS.find((item) => !usedLooks.has(item)) ?? GITIN_LOOKS[existing.length % GITIN_LOOKS.length]
  const usedIds = new Set(existing.map((slot) => slot.id))
  let seq = existing.length + 1
  while (usedIds.has(`shift-${seq}`)) seq += 1
  return {
    id: `shift-${seq}`,
    startTime: startTime ?? '12:00',
    look,
    material: 'flat'
  }
}

/**
 * Delay (ms) until the next shift check: wakes promptly at the next boundary,
 * capped at 30s so sleep/wake or system clock adjustments are caught quickly.
 */
export function nextShiftTickDelayMs(mode: GitinShiftMode, slots: readonly GitinShiftSlot[], now: Date = new Date()): number {
  const MAX_POLL_MS = 30_000
  const MIN_POLL_MS = 1_000
  const currentSecMs = now.getSeconds() * 1000 + now.getMilliseconds()
  const nowMinutes = now.getHours() * 60 + now.getMinutes()

  const targets: number[] = []
  if (mode === 'schedule') {
    for (const slot of slots) {
      const m = parseTimeMinutes(slot.startTime)
      if (m !== null) targets.push(m)
    }
  } else if (mode === 'random') {
    targets.push(GITIN_RANDOM_HANDOVER_HOUR * 60)
  }

  let bestMs = MAX_POLL_MS
  for (const targetMin of targets) {
    let deltaMin = targetMin - nowMinutes
    if (deltaMin <= 0) deltaMin += 1440
    const deltaMs = deltaMin * 60_000 - currentSecMs + 150
    if (deltaMs < bestMs) bestMs = deltaMs
  }
  return Math.max(MIN_POLL_MS, Math.min(MAX_POLL_MS, bestMs))
}
