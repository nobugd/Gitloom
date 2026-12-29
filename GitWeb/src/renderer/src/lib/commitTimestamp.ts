/** History uses local calendar days, even across a year or DST boundary. */
export function commitTimestamp(
  iso: string,
  now: Date,
  labels: { today: string; yesterday: string },
  calendar: Intl.DateTimeFormat
): string {
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return iso
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  const day = date.toDateString()
  const label = day === now.toDateString() ? labels.today : day === yesterday.toDateString() ? labels.yesterday : calendar.format(date)
  return `${label} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}
