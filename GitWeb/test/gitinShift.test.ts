import { describe, expect, it } from 'vitest'
import {
  daysBetweenDateKeys,
  formatShiftRange,
  getShiftDayKey,
  isRandomShiftDue,
  nextRandomHandoverDate,
  nextShiftTickDelayMs,
  parseTimeMinutes,
  pickRandomGitinLook,
  resolveActiveGitinAppearance,
  resolvePreviousShiftSlot,
  resolveScheduledShift,
  sortShiftSlots,
  suggestNewShiftSlot
} from '../src/shared/gitinShift'
import { DEFAULT_APP_SETTINGS, GITIN_LOOKS, type GitinShiftSlot } from '../src/shared/settings'

const SAMPLE_SLOTS: GitinShiftSlot[] = [
  { id: 'night', startTime: '20:00', look: 'ghost', material: 'matrix' },
  { id: 'morning', startTime: '07:00', look: 'pearl', material: 'flat' },
  { id: 'afternoon', startTime: '14:00', look: 'cloud', material: 'plush' }
]

describe('Gitin scheduled shifts', () => {
  it('按开始时间排序并在跨午夜时段正确回绕到前一晚班次', () => {
    const sorted = sortShiftSlots(SAMPLE_SLOTS)
    expect(sorted.map((s) => s.id)).toEqual(['morning', 'afternoon', 'night'])
    expect(formatShiftRange(sorted, 0)).toEqual({ start: '07:00', end: '14:00' })
    expect(formatShiftRange(sorted, 1)).toEqual({ start: '14:00', end: '20:00' })
    expect(formatShiftRange(sorted, 2)).toEqual({ start: '20:00', end: '07:00' })
    expect(resolvePreviousShiftSlot(sorted, 0)?.id).toBe('night')
    expect(resolvePreviousShiftSlot(sorted, 1)?.id).toBe('morning')
    expect(resolvePreviousShiftSlot(sorted, 2)?.id).toBe('afternoon')
    expect(resolvePreviousShiftSlot([sorted[0]], 0)).toBeNull()

    expect(resolveScheduledShift(SAMPLE_SLOTS, new Date(2026, 11, 30, 6, 59))?.id).toBe('night')
    expect(resolveScheduledShift(SAMPLE_SLOTS, new Date(2026, 11, 30, 7, 0))?.id).toBe('morning')
    expect(resolveScheduledShift(SAMPLE_SLOTS, new Date(2026, 11, 30, 13, 59))?.id).toBe('morning')
    expect(resolveScheduledShift(SAMPLE_SLOTS, new Date(2026, 11, 30, 14, 0))?.id).toBe('afternoon')
    expect(resolveScheduledShift(SAMPLE_SLOTS, new Date(2026, 11, 30, 23, 30))?.id).toBe('night')
    expect(resolveScheduledShift(SAMPLE_SLOTS, new Date(2026, 11, 31, 2, 15))?.id).toBe('night')
  })

  it('校验 HH:MM 格式并能生成不冲突的新班次', () => {
    expect(parseTimeMinutes('00:00')).toBe(0)
    expect(parseTimeMinutes('23:59')).toBe(1439)
    expect(parseTimeMinutes('24:00')).toBeNull()
    expect(parseTimeMinutes('7:00')).toBeNull()

    const created = suggestNewShiftSlot(SAMPLE_SLOTS)
    expect(SAMPLE_SLOTS.some((s) => s.startTime === created.startTime)).toBe(false)
    expect(SAMPLE_SLOTS.some((s) => s.look === created.look)).toBe(false)
    expect(SAMPLE_SLOTS.some((s) => s.id === created.id)).toBe(false)
  })
})

describe('Gitin 07:00 random shift rotation', () => {
  it('以早上 07:00 作为值班日分界（含跨年边界）', () => {
    expect(getShiftDayKey(new Date(2026, 11, 30, 6, 59))).toBe('2026-12-29')
    expect(getShiftDayKey(new Date(2026, 11, 30, 7, 0))).toBe('2026-12-30')
    expect(getShiftDayKey(new Date(2027, 0, 1, 6, 30))).toBe('2026-12-31')
    expect(getShiftDayKey(new Date(2027, 0, 1, 7, 0))).toBe('2027-01-01')
    expect(daysBetweenDateKeys('2026-12-30', '2027-01-02')).toBe(3)
  })

  it('支持每天与自定义天数间隔，并在 07:00 准时触发换班', () => {
    // Daily (interval = 1)
    expect(isRandomShiftDue('2026-12-30', 1, new Date(2026, 11, 30, 23, 59))).toBe(false)
    expect(isRandomShiftDue('2026-12-30', 1, new Date(2026, 11, 31, 6, 59))).toBe(false)
    expect(isRandomShiftDue('2026-12-30', 1, new Date(2026, 11, 31, 7, 0))).toBe(true)

    // Every 3 days
    expect(isRandomShiftDue('2026-12-30', 3, new Date(2027, 0, 1, 10, 0))).toBe(false)
    expect(isRandomShiftDue('2026-12-30', 3, new Date(2027, 0, 2, 6, 59))).toBe(false)
    expect(isRandomShiftDue('2026-12-30', 3, new Date(2027, 0, 2, 7, 0))).toBe(true)

    // Next handover date preview
    expect(nextRandomHandoverDate('2026-12-30', 1, new Date(2026, 11, 30, 14, 0))).toBe('2026-12-31')
    expect(nextRandomHandoverDate('2026-12-29', 1, new Date(2026, 11, 30, 6, 15))).toBe('2026-12-30')
    expect(nextRandomHandoverDate('2026-12-30', 3, new Date(2026, 11, 30, 14, 0))).toBe('2027-01-02')
  })

  it('随机抽取的新形象永不与当前形象重复', () => {
    for (const current of GITIN_LOOKS) {
      expect(pickRandomGitinLook(current, () => 0)).not.toBe(current)
      expect(pickRandomGitinLook(current, () => 0.5)).not.toBe(current)
      expect(pickRandomGitinLook(current, () => 0.9999)).not.toBe(current)
    }
  })

  it('根据模式正确解析当前值班形象与下一次轮询延迟', () => {
    const off = resolveActiveGitinAppearance(
      { ...DEFAULT_APP_SETTINGS, gitinShiftMode: 'off', gitinLook: 'spark', gitinMaterial: 'sticker' },
      new Date(2026, 11, 30, 15, 0)
    )
    expect(off).toEqual({ look: 'spark', material: 'sticker' })

    const scheduled = resolveActiveGitinAppearance(
      { ...DEFAULT_APP_SETTINGS, gitinShiftMode: 'schedule', gitinShifts: SAMPLE_SLOTS },
      new Date(2026, 11, 30, 15, 0)
    )
    expect(scheduled).toEqual({ look: 'cloud', material: 'plush' })

    const random = resolveActiveGitinAppearance(
      { ...DEFAULT_APP_SETTINGS, gitinShiftMode: 'random', gitinRandomLook: 'octopus', gitinMaterial: 'plush' },
      new Date(2026, 11, 30, 15, 0)
    )
    expect(random).toEqual({ look: 'octopus', material: 'plush' })

    // 5 seconds before 14:00 boundary -> wakes promptly (~5150ms)
    const nearSchedule = nextShiftTickDelayMs('schedule', SAMPLE_SLOTS, new Date(2026, 11, 30, 13, 59, 55, 0))
    expect(nearSchedule).toBeGreaterThanOrEqual(5000)
    expect(nearSchedule).toBeLessThanOrEqual(5500)

    // 4 seconds before 07:00 random boundary -> wakes promptly (~4150ms)
    const nearRandom = nextShiftTickDelayMs('random', SAMPLE_SLOTS, new Date(2026, 11, 30, 6, 59, 56, 0))
    expect(nearRandom).toBeGreaterThanOrEqual(4000)
    expect(nearRandom).toBeLessThanOrEqual(4500)
  })
})
