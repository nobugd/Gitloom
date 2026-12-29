import { describe, expect, it } from 'vitest'
import { commitTimestamp } from '../src/renderer/src/lib/commitTimestamp'

const now = new Date(2026, 0, 1, 0, 5)
const labels = { today: '今天', yesterday: '昨天' }
const calendar = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
const format = (date: Date) => commitTimestamp(date.toISOString(), now, labels, calendar)

describe('history timestamps', () => {
  it('shows local time and uses the previous calendar day across a year boundary', () => {
    expect(format(now)).toBe('今天 00:05')
    expect(format(new Date(2025, 11, 31, 23, 59))).toBe('昨天 23:59')
  })

  it('shows the full date for older commits and future dates', () => {
    expect(format(new Date(2025, 11, 30, 8, 9))).toBe('2025/12/30 08:09')
    expect(format(new Date(2026, 0, 2, 0, 1))).toBe('2026/01/02 00:01')
  })

  it('preserves unreadable dates', () => {
    expect(commitTimestamp('unknown', now, labels, calendar)).toBe('unknown')
  })
})
