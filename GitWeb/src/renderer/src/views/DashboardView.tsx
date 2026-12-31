import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useElementSize } from '../lib/useElementSize'
import {
  AlertTriangle,
  CalendarDays,
  ChartColumnStacked,
  ChartLine,
  FileCode2,
  GitBranch,
  Loader2,
  Minus,
  RefreshCw,
  Tag,
  TrendingDown,
  TrendingUp
} from 'lucide-react'
import { useRepoStore } from '../store/repoStore'
import type { BranchOverview, CommitSummary, RepoChurn, TagInfo } from '../../../shared/git'
import { BranchList, ChurnChart, ContributionCalendar, Hotspots, RecentCommits } from '../components/RepoInsights'
import EmptyState from '../components/EmptyState'
import type { Messages } from '../../../shared/i18n'
import { useFormatters, useT } from '../lib/i18n'

type DashboardMessages = Messages['dashboard']

// ---------------------------------------------------------------------------
// Data shaping
// ---------------------------------------------------------------------------

type Period = '7d' | '30d' | '90d' | '12m' | 'all'

const PERIODS: Period[] = ['7d', '30d', '90d', '12m', 'all']

const DAY = 86_400_000
const PERIOD_DAYS: Record<Exclude<Period, 'all'>, number> = { '7d': 7, '30d': 30, '90d': 91, '12m': 364 }
// Enough history for a year of a busy repo without making the log call slow.
const LOG_LIMIT = 5000

// Heatmap rows start on Monday, the way a work week reads.
const HEATMAP_ROWS = [1, 2, 3, 4, 5, 6, 0]

// Sentinels, translated only when shown.
const IMAGES = '\u0000images'
const OTHER = '\u0000other'
const OTHER_AUTHOR = '\u0000otherAuthor'

const LANGUAGES: Record<string, string> = {
  ts: 'TypeScript',
  tsx: 'TypeScript',
  mts: 'TypeScript',
  cts: 'TypeScript',
  js: 'JavaScript',
  jsx: 'JavaScript',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  css: 'CSS',
  scss: 'CSS',
  sass: 'CSS',
  less: 'CSS',
  html: 'HTML',
  htm: 'HTML',
  md: 'Markdown',
  mdx: 'Markdown',
  json: 'JSON',
  yml: 'YAML',
  yaml: 'YAML',
  toml: 'TOML',
  xml: 'XML',
  py: 'Python',
  cs: 'C#',
  xaml: 'XAML',
  csproj: 'MSBuild',
  sln: 'MSBuild',
  props: 'MSBuild',
  java: 'Java',
  kt: 'Kotlin',
  go: 'Go',
  rs: 'Rust',
  rb: 'Ruby',
  php: 'PHP',
  swift: 'Swift',
  c: 'C',
  h: 'C',
  cpp: 'C++',
  cc: 'C++',
  hpp: 'C++',
  sh: 'Shell',
  bash: 'Shell',
  ps1: 'PowerShell',
  bat: 'Batch',
  cmd: 'Batch',
  sql: 'SQL',
  vue: 'Vue',
  svelte: 'Svelte',
  dart: 'Dart',
  png: IMAGES,
  jpg: IMAGES,
  jpeg: IMAGES,
  gif: IMAGES,
  svg: IMAGES,
  webp: IMAGES,
  ico: IMAGES
}

const MAX_LANGUAGE_SLOTS = 7

interface Bin {
  start: number
  end: number
  count: number
  label: string
  /** Long form for the tooltip. */
  title: string
  /** Commits per contributor key inside this bin, for stacked bars. */
  authorCounts: Map<string, number>
}

function startOfDay(ts: number): number {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** Local midnight `n` calendar days away — DST-safe, unlike adding n × 24h. */
function addDays(ts: number, n: number): number {
  const d = new Date(ts)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime()
}

function dayKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

function formatDay(t: DashboardMessages, ts: number): string {
  const d = new Date(ts)
  return t.day(d.getDate(), t.months[d.getMonth()])
}

function relativeTime(t: DashboardMessages, ts: number, now: number): string {
  // Rounded: across a DST change two local midnights are 23h or 25h apart.
  const days = Math.round((startOfDay(now) - startOfDay(ts)) / DAY)
  if (days <= 0) return t.today
  if (days === 1) return t.yesterday
  if (days < 30) return t.daysAgo(days)
  if (days < 365) return t.monthsAgo(Math.min(11, Math.floor(days / 30)))
  return t.yearsAgo(Math.floor(days / 365))
}

function buildBins(t: DashboardMessages, times: number[], period: Period, now: number): Bin[] {
  const today = startOfDay(now)
  const bins: Bin[] = []
  const MONTHS = t.months

  if (period === '7d' || period === '30d') {
    const days = period === '7d' ? 7 : 30
    for (let i = days - 1; i >= 0; i--) {
      const start = addDays(today, -i)
      bins.push({ start, end: addDays(start, 1), count: 0, label: formatDay(t, start), title: formatDay(t, start), authorCounts: new Map() })
    }
  } else if (period === '90d' || period === '12m') {
    const weeks = period === '90d' ? 13 : 52
    const lastStart = addDays(today, -6)
    for (let i = weeks - 1; i >= 0; i--) {
      const start = addDays(lastStart, -7 * i)
      bins.push({
        start,
        end: addDays(start, 7),
        count: 0,
        label: formatDay(t, start),
        title: t.weekOf(formatDay(t, start)),
        authorCounts: new Map()
      })
    }
  } else {
    const oldest = times.length ? Math.min(...times) : now
    const first = new Date(oldest)
    const cursor = new Date(first.getFullYear(), first.getMonth(), 1)
    const end = new Date(new Date(now).getFullYear(), new Date(now).getMonth() + 1, 1)
    // Always at least two points so the line has somewhere to go.
    if ((end.getFullYear() - cursor.getFullYear()) * 12 + end.getMonth() - cursor.getMonth() < 2) {
      cursor.setMonth(cursor.getMonth() - 1)
    }
    // cursor advances through setMonth() at the bottom, which the rule can't see.
    // oxlint-disable-next-line no-unmodified-loop-condition
    while (cursor < end) {
      const start = cursor.getTime()
      const next = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)
      // "ago/26", not "ago 26": the daily view labels read "26 ago" (day 26).
      const label = `${MONTHS[cursor.getMonth()]}/${String(cursor.getFullYear()).slice(2)}`
      bins.push({ start, end: next.getTime(), count: 0, label, title: t.monthOf(MONTHS[cursor.getMonth()], cursor.getFullYear()), authorCounts: new Map() })
      cursor.setMonth(cursor.getMonth() + 1)
    }
  }

  for (const time of times) {
    // Bins are contiguous and sorted, so a binary search would do — but even
    // 5 000 commits × 52 bins is trivial, and the linear scan stays obvious.
    for (const bin of bins) {
      if (time >= bin.start && time < bin.end) {
        bin.count++
        break
      }
    }
  }
  return bins
}

interface Contributor {
  key: string
  name: string
  count: number
}

interface AuthorSlot {
  key: string
  name: string
  color: string
}

function contributorIdentity(commit: CommitSummary): { key: string; name: string } {
  const name = commit.authorName.trim() || commit.authorEmail.trim() || '?'
  const key = (commit.authorEmail.trim() || commit.authorName.trim() || '?').toLowerCase()
  return { key, name }
}

interface LanguageShare {
  name: string
  files: number
  share: number
  /** CSS colour reference — a categorical slot, or the neutral "other". */
  color: string
}

interface Stats {
  total: number
  previous: number | null
  bins: Bin[]
  heatmap: number[][]
  heatmapMax: number
  contributors: Contributor[]
  authorSlots: AuthorSlot[]
  contributorCount: number
  activeDays: number
  longestStreak: number
  perWeek: number
  lastCommit: CommitSummary | null
}

function computeStats(
  t: DashboardMessages,
  commits: CommitSummary[],
  period: Period,
  now: number,
  truncated: boolean
): Stats {
  const times = commits.map((c) => Date.parse(c.date)).filter((time) => Number.isFinite(time))
  const bins = buildBins(t, times, period, now)
  const periodStart = bins[0]?.start ?? now
  const periodEnd = bins[bins.length - 1]?.end ?? now

  const inPeriod = commits.filter((c) => {
    const time = Date.parse(c.date)
    return time >= periodStart && time < periodEnd
  })

  let previous: number | null = null
  if (period !== 'all') {
    const previousStart = addDays(periodStart, -PERIOD_DAYS[period])
    // When the log hit LOG_LIMIT, the previous window may reach past the oldest
    // fetched commit; comparing against a partial count would fake a jump.
    const oldest = times.length ? Math.min(...times) : now
    previous =
      truncated && previousStart < oldest ? null : times.filter((time) => time >= previousStart && time < periodStart).length
  }

  const heatmap = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
  const people = new Map<string, Contributor>()
  const days = new Set<string>()
  for (const c of inPeriod) {
    const time = Date.parse(c.date)
    const d = new Date(time)
    heatmap[d.getDay()][d.getHours()]++
    days.add(dayKey(time))
    const author = contributorIdentity(c)
    const entry = people.get(author.key)
    if (entry) entry.count++
    else people.set(author.key, { key: author.key, name: author.name, count: 1 })
    const bin = bins.find((b) => time >= b.start && time < b.end)
    if (bin) bin.authorCounts.set(author.key, (bin.authorCounts.get(author.key) ?? 0) + 1)
  }

  // Longest run of consecutive calendar days with at least one commit.
  let longestStreak = 0
  let run = 0
  for (let day = startOfDay(periodStart); day < periodEnd; day = addDays(day, 1)) {
    if (days.has(dayKey(day))) {
      run++
      longestStreak = Math.max(longestStreak, run)
    } else {
      run = 0
    }
  }

  const weeks = Math.max(1, (Math.min(periodEnd, now) - periodStart) / (7 * DAY))
  const contributors = [...people.values()].sort((a, b) => b.count - a.count)
  const topAuthors = contributors.slice(0, 8)
  const authorSlots: AuthorSlot[] = topAuthors.map((person, i) => ({
    key: person.key,
    name: person.name,
    color: `var(--viz-${i + 1})`
  }))
  if (contributors.length > topAuthors.length) {
    authorSlots.push({ key: OTHER_AUTHOR, name: t.other, color: 'var(--viz-other)' })
  }

  return {
    total: inPeriod.length,
    previous,
    bins,
    heatmap,
    heatmapMax: Math.max(0, ...heatmap.flat()),
    contributors: contributors.slice(0, 6),
    authorSlots,
    contributorCount: contributors.length,
    activeDays: days.size,
    longestStreak,
    perWeek: inPeriod.length / weeks,
    lastCommit: commits[0] ?? null
  }
}

function computeLanguages(files: string[]): LanguageShare[] {
  const counts = new Map<string, number>()
  for (const file of files) {
    const base = file.split('/').pop() ?? file
    const dot = base.lastIndexOf('.')
    const ext = dot > 0 ? base.slice(dot + 1).toLowerCase() : ''
    const lang = LANGUAGES[ext] ?? OTHER
    counts.set(lang, (counts.get(lang) ?? 0) + 1)
  }
  const total = files.length || 1
  const named = [...counts.entries()].filter(([name]) => name !== OTHER).sort((a, b) => b[1] - a[1])
  const top = named.slice(0, MAX_LANGUAGE_SLOTS)
  const rest = named.slice(MAX_LANGUAGE_SLOTS).reduce((sum, [, n]) => sum + n, 0) + (counts.get(OTHER) ?? 0)

  // The language set only changes when files do, never with the period filter,
  // so rank-ordered slots stay attached to the same language while viewing.
  const shares: LanguageShare[] = top.map(([name, n], i) => ({
    name,
    files: n,
    share: n / total,
    color: `var(--viz-${i + 1})`
  }))
  if (rest > 0) shares.push({ name: OTHER, files: rest, share: rest / total, color: 'var(--viz-other)' })
  return shares
}

// Even steps only, so the middle gridline (max / 2) is always a whole number
// of commits — never a "2,5" tick on a count axis.
function niceMax(value: number): number {
  if (value <= 4) return 4
  const magnitude = 10 ** Math.floor(Math.log10(value))
  for (const step of [2, 4, 6, 8, 10]) {
    const candidate = step * magnitude
    if (candidate >= value) return candidate
  }
  return 10 * magnitude
}

function percent(share: number): string {
  if (share > 0 && share < 0.01) return '<1%'
  return `${Math.round(share * 100)}%`
}

function initials(name: string): string {
  const parts = name.replace(/[<>@].*$/, '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  return ((parts[0][0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

// Monotone cubic interpolation (Fritsch–Carlson): smooth, but never dips below
// zero between two points, so the curve can't invent negative commits.
interface MonotoneCubic {
  x1: number
  y1: number
  x2: number
  y2: number
  x: number
  y: number
}

function monotoneCubics(points: [number, number][]): MonotoneCubic[] {
  const n = points.length
  if (n < 2) return []
  const dx: number[] = []
  const slope: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx[i] = points[i + 1][0] - points[i][0]
    slope[i] = (points[i + 1][1] - points[i][1]) / dx[i]
  }
  const tangent: number[] = [slope[0]]
  for (let i = 1; i < n - 1; i++) tangent[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2
  tangent[n - 1] = slope[n - 2]
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      tangent[i] = 0
      tangent[i + 1] = 0
      continue
    }
    const a = tangent[i] / slope[i]
    const b = tangent[i + 1] / slope[i]
    const h = a * a + b * b
    if (h > 9) {
      const s = 3 / Math.sqrt(h)
      tangent[i] = s * a * slope[i]
      tangent[i + 1] = s * b * slope[i]
    }
  }
  return points.slice(0, -1).map((point, i) => {
    const h = dx[i] / 3
    const next = points[i + 1]
    return {
      x1: point[0] + h,
      y1: point[1] + tangent[i] * h,
      x2: next[0] - h,
      y2: next[1] - tangent[i + 1] * h,
      x: next[0],
      y: next[1]
    }
  })
}

function monotonePath(points: [number, number][]): string {
  if (points.length === 0) return ''
  if (points.length === 1) return `M${points[0][0]},${points[0][1]}`
  let d = `M${points[0][0]},${points[0][1]}`
  for (const c of monotoneCubics(points)) d += `C${c.x1},${c.y1} ${c.x2},${c.y2} ${c.x},${c.y}`
  return d
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

function Tooltip({ x, y, children }: { x: number; y: number; children: React.ReactNode }): JSX.Element {
  return (
    <div
      role="presentation"
      className="pointer-events-none absolute z-20 min-w-28 -translate-x-1/2 -translate-y-full rounded-md border border-default-border bg-coal-raised px-2.5 py-1.5 text-caption shadow-floating"
      style={{ left: x, top: y - 10 }}
    >
      {children}
    </div>
  )
}

function Card({
  title,
  subtitle,
  action,
  children,
  className = ''
}: {
  title: string
  subtitle?: string
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}): JSX.Element {
  return (
    <section
      className={`nl-surface-card rise-in flex min-w-0 flex-col p-3.5 ${className}`}
    >
      <header className="mb-2.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-caption font-semibold text-primary-text">{title}</h2>
          {subtitle && <p className="mt-px text-meta text-tertiary-text">{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

function Delta({ current, previous, comparison }: { current: number; previous: number | null; comparison: string }): JSX.Element | null {
  const t = useT().dashboard
  if (previous === null) return null
  if (previous === 0 && current === 0) return null
  const change = previous === 0 ? null : (current - previous) / previous
  const up = current > previous
  const flat = current === previous
  const Icon = flat ? Minus : up ? TrendingUp : TrendingDown
  const text = change === null ? t.deltaNew : `${up ? '+' : ''}${Math.round(change * 100)}%`
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span
        className={`inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-caption font-semibold ${
          flat ? 'bg-hover-overlay text-secondary-text' : up ? 'bg-success-green-soft text-success-green' : 'bg-hover-overlay text-secondary-text'
        }`}
      >
        <Icon size={13} aria-hidden />
        {text}
      </span>
      <span className="text-caption text-tertiary-text">{comparison}</span>
    </div>
  )
}

type ActivityView = 'line' | 'bars'

function ActivityChart({ bins, mode, authorSlots }: { bins: Bin[]; mode: ActivityView; authorSlots: AuthorSlot[] }): JSX.Element {
  const [wrapRef, { width, height: measuredHeight }] = useElementSize<HTMLDivElement>()
  const t = useT().dashboard
  const fmt = useFormatters()
  const gradientId = useId()
  const barClipId = useId().replace(/:/g, '')
  const [active, setActive] = useState<number | null>(null)
  const height = Math.max(166, measuredHeight)
  const pad = { top: 18, right: 12, bottom: 22, left: 30 }
  const innerW = Math.max(0, width - pad.left - pad.right)
  const innerH = height - pad.top - pad.bottom
  const max = niceMax(Math.max(0, ...bins.map((b) => b.count)))
  const n = bins.length
  const x = (i: number): number =>
    mode === 'bars'
      ? pad.left + (n <= 0 ? 0 : ((i + 0.5) * innerW) / n)
      : pad.left + (n <= 1 ? innerW / 2 : (i * innerW) / (n - 1))
  const y = (v: number): number => pad.top + innerH - (v / max) * innerH
  const points: [number, number][] = bins.map((b, i) => [x(i), y(b.count)])
  const line = monotonePath(points)
  const baseY = pad.top + innerH
  const area = points.length ? `${line}L${points[points.length - 1][0]},${baseY}L${points[0][0]},${baseY}Z` : ''
  const ticks = [0, max / 2, max]
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(innerW / 90))))
  const peakIndex = bins.reduce((best, b, i) => (b.count > bins[best].count ? i : best), 0)
  const barSlot = n > 0 ? innerW / n : innerW
  const barW = Math.max(1, Math.min(22, barSlot * 0.68))

  const segmentsByBin = useMemo(() => {
    const topSlots = new Map(authorSlots.filter((slot) => slot.key !== OTHER_AUTHOR).map((slot) => [slot.key, slot]))
    const otherSlot = authorSlots.find((slot) => slot.key === OTHER_AUTHOR)
    return bins.map((bin) => {
      const counts = new Map<string, number>()
      for (const [key, count] of bin.authorCounts) {
        const slot = topSlots.get(key) ?? otherSlot
        if (!slot) continue
        counts.set(slot.key, (counts.get(slot.key) ?? 0) + count)
      }
      return authorSlots.flatMap((slot) => {
        const count = counts.get(slot.key) ?? 0
        return count > 0 ? [{ ...slot, count }] : []
      })
    })
  }, [authorSlots, bins])

  const pick = useCallback(
    (clientX: number, rect: DOMRect) => {
      if (n === 0) return
      const rel = clientX - rect.left - pad.left
      const ratio = Math.min(1, Math.max(0, rel / Math.max(1, innerW)))
      const i = mode === 'bars' ? Math.min(n - 1, Math.floor(ratio * n)) : Math.round(ratio * (n - 1))
      setActive(i)
    },
    [mode, n, innerW, pad.left]
  )

  return (
    <div ref={wrapRef} className="relative flex w-full flex-1 flex-col">
      {width > 0 && (
        // Explorable chart: focus it and the arrow keys move the readout. Still
        // announced as one picture with its summary, hence role="img".
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={t.chartAria}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          className="block outline-none focus-visible:rounded-md focus-visible:ring-2 focus-visible:ring-command-blue/50"
          onPointerMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((a) => a ?? n - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setActive((a) => Math.max(0, (a ?? n - 1) - 1))
            if (e.key === 'ArrowRight') setActive((a) => Math.min(n - 1, (a ?? 0) + 1))
          }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--viz-1)" stopOpacity="0.24" />
              <stop offset="100%" stopColor="var(--viz-1)" stopOpacity="0" />
            </linearGradient>
            {mode === 'bars' && bins.map((b, i) =>
              b.count > 0 && segmentsByBin[i]?.length ? (
                <clipPath key={b.start} id={`${barClipId}-${i}`}>
                  <rect x={x(i) - barW / 2} y={y(b.count)} width={barW} height={Math.max(0, baseY - y(b.count))} rx={Math.min(3, barW / 2)} />
                </clipPath>
              ) : null
            )}
          </defs>

          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} />
              <text x={pad.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="fill-tertiary-text text-meta tabular-nums">
                {fmt.number(tick)}
              </text>
            </g>
          ))}

          {bins.map((b, i) => {
            // Axis labels anchor to the plot edges (start at the left pad,
            // end at the right pad) so the neighbouring churn chart's date
            // row lines up with this one; interior labels sit on their bin.
            const labelX = i === 0 ? pad.left : i === n - 1 ? width - pad.right : x(i)
            // The last label is always drawn (right-aligned); a regular one too
            // close to it would print on top of it ("23 set" + "24 set").
            return (i % labelEvery === 0 && (i === n - 1 || x(n - 1) - x(i) >= 72)) || i === n - 1 ? (
              <text key={b.start} x={labelX} y={height - 8} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} className="fill-tertiary-text text-meta">
                {b.label}
              </text>
            ) : null
          })}

          {mode === 'line' ? (
            <>
              <path d={area} fill={`url(#${gradientId})`} className="animate-[viz-fade_700ms_ease-out_both]" />
              <path
                d={line}
                fill="none"
                stroke="var(--viz-1)"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray="1"
                className="animate-[viz-draw_1100ms_cubic-bezier(0.16,1,0.3,1)_both]"
              />
            </>
          ) : (
            <>
              {active !== null && bins[active] && (
                <rect x={x(active) - barSlot / 2} y={pad.top} width={barSlot} height={innerH} fill="var(--viz-grid)" />
              )}
              {bins.map((b, i) => {
                if (b.count <= 0 || !segmentsByBin[i]?.length) return null
                let cumulative = 0
                return (
                  <g
                    key={b.start}
                    clipPath={`url(#${barClipId}-${i})`}
                    className="transition-opacity duration-150"
                    style={{ opacity: active === null || active === i ? 1 : 0.38 }}
                  >
                    {segmentsByBin[i].map((segment) => {
                      const yTop = y(cumulative + segment.count)
                      const segmentHeight = Math.max(0.5, y(cumulative) - yTop)
                      cumulative += segment.count
                      return (
                        <rect
                          key={segment.key}
                          x={x(i) - barW / 2}
                          y={yTop}
                          width={barW}
                          height={segmentHeight}
                          fill={segment.color}
                          className="animate-[viz-fade_500ms_ease-out_both]"
                          style={{ animationDelay: `${Math.min(i, 40) * 8}ms` }}
                        />
                      )
                    })}
                  </g>
                )
              })}
            </>
          )}

          {bins[peakIndex]?.count > 0 && active === null && (
            <g className="animate-[viz-fade_400ms_ease-out_900ms_both]">
              {mode === 'line' && (
                <circle cx={x(peakIndex)} cy={y(bins[peakIndex].count)} r={4} fill="var(--viz-1)" stroke="var(--color-obsidian-panel)" strokeWidth={2} />
              )}
              <text
                x={x(peakIndex)}
                y={y(bins[peakIndex].count) - 10}
                // By pixels, not by index share: with few points ("Tudo" = 2 bins) the
                // share test missed the right edge and the label was cut off.
                textAnchor={x(peakIndex) > width - pad.right - 40 ? 'end' : x(peakIndex) < pad.left + 40 ? 'start' : 'middle'}
                className="fill-secondary-text text-meta font-medium"
              >
                {t.peak} · {fmt.number(bins[peakIndex].count)}
              </text>
            </g>
          )}

          {active !== null && bins[active] && mode === 'line' && (
            <g>
              <line x1={x(active)} x2={x(active)} y1={pad.top} y2={baseY} stroke="var(--viz-axis)" />
              <circle cx={x(active)} cy={y(bins[active].count)} r={5} fill="var(--viz-1)" stroke="var(--color-obsidian-panel)" strokeWidth={2} />
            </g>
          )}
        </svg>
      )}
      {active !== null && bins[active] && (
        <Tooltip x={x(active)} y={y(bins[active].count)}>
          <p className="text-body font-semibold tabular-nums text-primary-text">
            {fmt.number(bins[active].count)} {t.commitCount(bins[active].count)}
          </p>
          <p className="flex items-center gap-1.5 text-tertiary-text">
            {mode === 'line' && <span className="h-0.5 w-3 rounded-full bg-[var(--viz-1)]" aria-hidden />}
            {bins[active].title}
          </p>
          {segmentsByBin[active]?.length > 0 && (
            <ul className="mt-1.5 space-y-0.5 border-t border-default-border pt-1.5">
              {segmentsByBin[active].map((segment) => (
                <li key={segment.key} className="flex items-center justify-between gap-3 text-meta">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: segment.color }} aria-hidden />
                    <span className="max-w-[9rem] truncate text-secondary-text">{segment.name}</span>
                  </span>
                  <span className="tabular-nums text-primary-text">{segment.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Tooltip>
      )}
      <table className="sr-only">
        <caption>{t.commitsByPeriod}</caption>
        <tbody>
          {bins.map((b) => (
            <tr key={b.start}>
              <th scope="row">{b.title}</th>
              <td>{b.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Heatmap({ grid, max }: { grid: number[][]; max: number }): JSX.Element {
  const [hover, setHover] = useState<{ day: number; hour: number; x: number; y: number } | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const t = useT().dashboard
  const fmt = useFormatters()
  const level = (count: number): number => (count === 0 || max === 0 ? 0 : Math.min(5, Math.max(1, Math.ceil((count / max) * 5))))
  const fill = (lvl: number): string => (lvl === 0 ? 'var(--color-coal-raised)' : `var(--viz-seq-${lvl})`)

  return (
    <div ref={wrapRef} className="relative">
      <div className="grid grid-cols-[28px_repeat(24,minmax(0,1fr))] gap-[3px]" onPointerLeave={() => setHover(null)}>
        {HEATMAP_ROWS.map((day) => (
          <div key={day} className="contents">
            <span className="flex items-center text-meta text-tertiary-text">{t.weekdays[day]}</span>
            {grid[day].map((count, hour) => (
              <span
                key={hour}
                className="aspect-square min-h-3 rounded-[3px] transition-[transform,outline-color] duration-150 hover:scale-125 hover:outline hover:outline-2 hover:outline-offset-1 hover:outline-[var(--viz-axis)]"
                style={{ backgroundColor: fill(level(count)) }}
                onPointerEnter={(e) => {
                  const cell = e.currentTarget.getBoundingClientRect()
                  const box = wrapRef.current?.getBoundingClientRect()
                  if (!box) return
                  setHover({ day, hour, x: cell.left - box.left + cell.width / 2, y: cell.top - box.top })
                }}
              />
            ))}
          </div>
        ))}
        <span />
        {Array.from({ length: 24 }, (_, hour) => (
          <span key={hour} className="pt-1 text-center text-[10px] text-tertiary-text">
            {hour % 6 === 0 ? `${hour}h` : ''}
          </span>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-end gap-1.5 text-meta text-tertiary-text" aria-hidden>
        {t.less}
        {[0, 1, 2, 3, 4, 5].map((lvl) => (
          <span key={lvl} className="size-3 rounded-[3px]" style={{ backgroundColor: fill(lvl) }} />
        ))}
        {t.more}
      </div>

      {hover && (
        <Tooltip x={hover.x} y={hover.y}>
          <p className="text-body font-semibold tabular-nums text-primary-text">
            {fmt.number(grid[hover.day][hover.hour])} {t.commitCount(grid[hover.day][hover.hour])}
          </p>
          <p className="text-tertiary-text">
            {t.weekdaysLong[hover.day]}, {hover.hour}h–{hover.hour + 1}h
          </p>
        </Tooltip>
      )}

      <table className="sr-only">
        <caption>{t.commitsByWeekday}</caption>
        <tbody>
          {HEATMAP_ROWS.map((day) => (
            <tr key={day}>
              <th scope="row">{t.weekdaysLong[day]}</th>
              <td>{grid[day].reduce((a, b) => a + b, 0)} commits</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Contributors({ people, total }: { people: Contributor[]; total: number }): JSX.Element {
  const max = Math.max(1, ...people.map((p) => p.count))
  const t = useT().dashboard
  const fmt = useFormatters()
  if (people.length === 0) {
    return <p className="text-caption text-tertiary-text">{t.noCommitsInPeriod}</p>
  }
  return (
    <ol className="grid grid-cols-1 gap-2 @[520px]:grid-cols-2 @[860px]:grid-cols-4">
      {people.slice(0, 4).map((person, i) => (
        <li
          key={person.key}
          className="nl-surface-card flex flex-col gap-2 p-2.5"
          title={t.personCommits(person.name, person.count)}
        >
          <div className="flex items-center gap-2">
            <span
              className="flex size-7 shrink-0 items-center justify-center rounded-full text-meta font-semibold"
              style={{ backgroundColor: `var(--viz-${(i % 8) + 1})`, color: `var(--viz-${(i % 8) + 1}-ink)` }}
              aria-hidden
            >
              {initials(person.name)}
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-caption font-medium text-primary-text">{person.name}</span>
              <span className="text-meta tabular-nums text-tertiary-text">
                {fmt.number(person.count)} {t.commitCount(person.count)}
              </span>
            </div>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-hover-overlay">
            <div
              className="h-full origin-left rounded-full bg-primary-text/85 animate-[viz-grow-x_900ms_cubic-bezier(0.16,1,0.3,1)_both]"
              style={{ width: `${(person.count / max) * 100}%`, animationDelay: `${i * 60}ms` }}
            />
          </div>
          <div className="flex items-center justify-between text-meta tabular-nums text-tertiary-text">
            <span>{percent(person.count / Math.max(1, total))}</span>
            <span>{fmt.number(person.count)}</span>
          </div>
        </li>
      ))}
    </ol>
  )
}

/** Northline-style 24-hour vertical bar histogram computed from real heatmap data. */
function HourlyHistogram({ grid }: { grid: number[][] }): JSX.Element {
  const hourly = useMemo(() => {
    const sums = Array<number>(24).fill(0)
    for (let d = 0; d < 7; d++) {
      for (let h = 0; h < 24; h++) sums[h] += grid[d][h]
    }
    return sums
  }, [grid])
  const total = hourly.reduce((a, b) => a + b, 0)
  const max = Math.max(1, ...hourly)
  const nightCount = hourly.reduce((sum, v, h) => (h >= 18 || h < 6 ? sum + v : sum), 0)
  const peakHour = hourly.reduce((best, v, h) => (v > hourly[best] ? h : best), 0)
  const nightShare = total > 0 ? Math.round((nightCount / total) * 100) : 0

  return (
    <div className="flex items-end gap-3">
      <div className="shrink-0">
        <p className="nl-kpi-number text-primary-text">{nightShare}%</p>
        <p className="mt-0.5 text-meta tabular-nums text-tertiary-text">18h–06h · ↑{peakHour}h</p>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex h-14 items-end gap-[2.5px]" aria-hidden>
          {hourly.map((count, hour) => {
            const ratio = count / max
            const isPeak = ratio >= 0.65 && count > 0
            return (
              <span
                key={hour}
                title={`${hour}:00 — ${count}`}
                className={`min-w-0 flex-1 rounded-full transition-opacity ${
                  isPeak ? 'bg-primary-text' : count > 0 ? 'bg-primary-text/30' : 'bg-hover-overlay'
                }`}
                style={{ height: `${Math.max(10, Math.round(ratio * 100))}%` }}
              />
            )
          })}
        </div>
        <div className="flex justify-between text-[10px] tabular-nums text-tertiary-text">
          <span>0h</span>
          <span>9h</span>
          <span>18h</span>
          <span>23h</span>
        </div>
      </div>
    </div>
  )
}

function Languages({ shares, fileCount }: { shares: LanguageShare[]; fileCount: number }): JSX.Element {
  const [hover, setHover] = useState<number | null>(null)
  const t = useT().dashboard
  const displayName = (name: string): string => (name === OTHER ? t.other : name === IMAGES ? t.images : name)
  if (shares.length === 0) return <p className="text-caption text-tertiary-text">{t.noTrackedFiles}</p>
  return (
    // `relative` anchors the sr-only summary; without it the absolutely
    // positioned text escapes the scroll container and stretches the window.
    <div className="relative flex flex-col gap-3">
      <div className="flex h-2 w-full gap-[2px] overflow-hidden rounded-full" onPointerLeave={() => setHover(null)}>
        {shares.map((s, i) => (
          <span
            key={s.name}
            className="h-full min-w-[3px] origin-left transition-opacity duration-150 animate-[viz-grow-x_900ms_cubic-bezier(0.16,1,0.3,1)_both]"
            style={{
              width: `${s.share * 100}%`,
              backgroundColor: s.color,
              opacity: hover === null || hover === i ? 1 : 0.35,
              animationDelay: `${i * 50}ms`
            }}
            onPointerEnter={() => setHover(i)}
          />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-2 @[640px]:grid-cols-4">
        {shares.map((s, i) => (
          <li
            key={s.name}
            className={`flex min-w-0 items-center gap-2 transition-opacity duration-150 ${hover === null || hover === i ? '' : 'opacity-50'}`}
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover(null)}
          >
            <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: s.color }} aria-hidden />
            <span className="min-w-0 truncate text-caption text-primary-text">{displayName(s.name)}</span>
            <span className="ml-auto shrink-0 text-meta tabular-nums text-tertiary-text">
              {percent(s.share)}
            </span>
          </li>
        ))}
      </ul>
      <p className="sr-only">{t.totalFiles(fileCount)}</p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// View
// ---------------------------------------------------------------------------

interface RepoData {
  commits: CommitSummary[]
  files: string[]
  branches: BranchOverview[]
  tags: TagInfo[]
}

// Churn depends on the period too, so it has its own small cache keyed by both.
const churnCache = new Map<string, RepoChurn>()
const CHURN_LIMIT = 3000

// Views unmount on every tab switch, so without this each visit to the tab
// would rerun a 5 000-commit `git log` and a full `ls-files`. A short-lived
// per-repo cache shows the last result at once; the refresh button (or an
// expired entry) refetches in the background, keeping the frame.
const CACHE_TTL = 60_000
let cache: { path: string; data: RepoData; at: number } | null = null

function DashboardView(): JSX.Element {
  // Same name as the tab that opens this view ("Panel" in Spanish).
  const tabLabel = useT().topBar.tabs.dashboard
  const currentRepoPath = useRepoStore((s) => s.currentRepoPath)
  const branches = useRepoStore((s) => s.branches)
  const status = useRepoStore((s) => s.status)
  const stashCount = useRepoStore((s) => s.stashes.length)
  const [period, setPeriod] = useState<Period>('7d')
  const [activityView, setActivityView] = useState<ActivityView>('line')
  const [data, setData] = useState<RepoData | null>(() =>
    cache && cache.path === currentRepoPath ? cache.data : null
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const requestRef = useRef(0)
  const t = useT().dashboard
  const fmt = useFormatters()

  const load = useCallback(async () => {
    if (!currentRepoPath) return
    const request = ++requestRef.current
    setLoading(true)
    setError(null)
    try {
      const [commits, files, branchList, tags] = await Promise.all([
        window.api.git.log(currentRepoPath, LOG_LIMIT),
        window.api.git.listFiles(currentRepoPath).catch((): string[] => []),
        window.api.git.branchOverview(currentRepoPath).catch((): BranchOverview[] => []),
        window.api.git.listTags(currentRepoPath).catch((): TagInfo[] => []),
        useRepoStore.getState().refreshStashes()
      ])
      if (request !== requestRef.current) return
      const next = { commits, files, branches: branchList, tags }
      cache = { path: currentRepoPath, data: next, at: Date.now() }
      setData(next)
    } catch (err) {
      if (request === requestRef.current) setError(err instanceof Error ? err.message : String(err))
    } finally {
      if (request === requestRef.current) setLoading(false)
    }
  }, [currentRepoPath])

  useEffect(() => {
    const cached = cache && cache.path === currentRepoPath ? cache : null
    // oxlint-disable-next-line react/set-state-in-effect -- shows the cached data for this repository at once, then refreshes over IPC
    setData(cached ? cached.data : null)
    if (!cached || Date.now() - cached.at > CACHE_TTL) void load()
  }, [load, currentRepoPath])

  // oxlint-disable-next-line react/memo-dependencies, react/purity -- "now" is re-read only when new data arrives, so period stats hold still between loads
  const now = useMemo(() => Date.now(), [data]) // eslint-disable-line react-hooks/exhaustive-deps
  const stats = useMemo(
    () => (data ? computeStats(t, data.commits, period, now, data.commits.length >= LOG_LIMIT) : null),
    [t, data, period, now]
  )
  const languages = useMemo(() => (data ? computeLanguages(data.files) : []), [data])

  // Line churn for the selected period — fetched on its own so the rest of
  // the page never waits for a `log --numstat`.
  const churnKey = `${currentRepoPath}|${period}`
  const [churn, setChurn] = useState<RepoChurn | null>(() => churnCache.get(churnKey) ?? null)
  useEffect(() => {
    if (!currentRepoPath || !data) return
    // oxlint-disable-next-line react/set-state-in-effect -- shows the cached churn for this period at once, then refreshes over IPC
    setChurn(churnCache.get(churnKey) ?? null)
    let alive = true
    window.api.git
      .repoChurn(currentRepoPath, period === 'all' ? null : PERIOD_DAYS[period], CHURN_LIMIT)
      .then((result) => {
        churnCache.set(churnKey, result)
        if (alive) setChurn(result)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [currentRepoPath, period, churnKey, data])

  // The latest tag reachable from HEAD, and how many commits came after it.
  const release = useMemo(() => {
    if (!data || data.tags.length === 0) return null
    const position = new Map(data.commits.map((c, i) => [c.hash, i]))
    let best: { name: string; since: number } | null = null
    for (const tag of data.tags) {
      const index = position.get(tag.target)
      if (index !== undefined && (best === null || index < best.since)) best = { name: tag.name, since: index }
    }
    return best
  }, [data])

  const openInHistory = useCallback((hash: string) => {
    const store = useRepoStore.getState()
    store.setView('history')
    // History is on screen by now, so the failure goes to the app's banner, not this page.
    void store.focusCommitInHistory(hash).catch((err) => useRepoStore.setState({ error: err instanceof Error ? err.message : String(err) }))
  }, [])
  const periodInfo = t.period[period]

  const pending = status?.entries.length ?? 0
  const behind = status?.behind ?? 0
  const ahead = status?.ahead ?? 0
  const repoName = currentRepoPath?.split(/[\\/]/).filter(Boolean).pop() ?? ''
  const setView = useRepoStore((s) => s.setView)
  const topBarTabs = useT().topBar.tabs

  return (
    <div className="h-full overflow-y-auto">
      <div className="@container mx-auto flex w-full max-w-[1380px] flex-col gap-3.5 px-5 py-4">
        {/* Compact Northline Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-headline font-semibold text-primary-text">{tabLabel}</h1>
            <span className="truncate text-caption text-secondary-text">{repoName}</span>
            {status?.branch && (
              <span className="insight-chip is-blue">
                <GitBranch size={10} aria-hidden /> {status.branch}
              </span>
            )}
            {release && (
              <span className="insight-chip is-green" title={t.releaseTitle}>
                <Tag size={10} aria-hidden /> {t.releaseChip(release.name, release.since)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <div className="clone-segmented" role="radiogroup" aria-label={t.periodAria}>
              {PERIODS.map((p) => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={period === p}
                  onClick={() => setPeriod(p)}
                  className={`rounded-sm px-2.5 py-1 text-caption font-medium transition-colors duration-150 ${
                    period === p ? 'bg-active-overlay text-primary-text shadow-[var(--shadow-raised)]' : 'text-secondary-text hover:text-primary-text'
                  }`}
                >
                  {t.period[p].label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="btn-secondary size-[30px] px-0"
              aria-label={t.refresh}
              title={t.refresh}
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : undefined} aria-hidden />
            </button>
          </div>
        </header>

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-md border border-danger-red/30 bg-danger-red-soft px-3.5 py-2 text-caption text-danger-red">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden />
            {error}
          </div>
        )}

        {!stats && !error && (
          <div className="flex h-72 items-center justify-center gap-2 text-body text-secondary-text">
            <Loader2 size={15} className="animate-spin" aria-hidden /> {t.readingHistory}
          </div>
        )}

        {stats && data && data.commits.length === 0 && (
          <EmptyState icon={CalendarDays} title={t.noCommitsYet} hint={t.noCommitsYetHint} className="h-72 justify-center" />
        )}

        {stats && data && data.commits.length > 0 && (
          <div className={`grid grid-cols-1 gap-4 transition-opacity duration-200 @[980px]:grid-cols-[minmax(0,1fr)_292px] ${loading ? 'opacity-60' : ''}`}>
            {/* Main Telemetry Column */}
            <div className="flex min-w-0 flex-col gap-3.5">
              {/* Northline borderless KPI Strip */}
              <section className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-b border-default-border pb-3.5 @[560px]:grid-cols-5">
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-baseline gap-2">
                    <span className="nl-kpi-number text-primary-text">{fmt.number(stats.total)}</span>
                    <Delta current={stats.total} previous={stats.previous} comparison="" />
                  </div>
                  <span className="text-meta text-tertiary-text">{t.commits} · {period === 'all' ? t.allHistory : periodInfo.label}</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className={`nl-kpi-number ${pending > 0 ? 'text-warning-amber' : 'text-primary-text'}`}>
                    {fmt.number(pending)}
                  </span>
                  <span className="text-meta text-tertiary-text">
                    {t.pendingChanges} · {fmt.number(stashCount)} {t.stashesSaved(stashCount)}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="nl-kpi-number text-primary-text">{fmt.decimal(stats.perWeek)}</span>
                  <span className="text-meta text-tertiary-text">{t.perWeek}</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="nl-kpi-number text-primary-text">{fmt.number(stats.activeDays)}</span>
                  <span className="text-meta text-tertiary-text">
                    {t.activeDays} · {stats.longestStreak} {t.days(stats.longestStreak)}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="nl-kpi-number text-primary-text">{fmt.number(stats.contributorCount)}</span>
                  <span className="text-meta text-tertiary-text">
                    {t.contributors} · {fmt.number(branches.length)} {t.localBranches}
                  </span>
                </div>
              </section>

              {/* Activity + Code Churn side by side */}
              <div className="grid grid-cols-1 gap-3.5 @[720px]:grid-cols-2">
                <Card
                  title={t.activity}
                  subtitle={period === 'all' ? t.allHistory : t.lastPeriod(periodInfo.label)}
                  action={
                    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1.5">
                      {activityView === 'bars' && stats.authorSlots.length > 0 && (
                        <ul aria-label={t.contributors} className="flex flex-wrap items-center justify-end gap-x-2.5 gap-y-1">
                          {stats.authorSlots.map((slot) => (
                            <li key={slot.key} className="flex min-w-0 items-center gap-1.5 text-meta text-secondary-text">
                              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: slot.color }} aria-hidden />
                              <span className="max-w-[7rem] truncate">{slot.name}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    <div
                      role="radiogroup"
                      aria-label={t.activityViewAria}
                      className="flex shrink-0 items-center gap-0.5 rounded-md border border-default-border bg-midnight-base/70 p-0.5"
                    >
                      {(['line', 'bars'] as const).map((mode) => {
                        const Icon = mode === 'line' ? ChartLine : ChartColumnStacked
                        const label = mode === 'line' ? t.activityLine : t.activityBars
                        const active = activityView === mode
                        return (
                          <button
                            key={mode}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            aria-label={label}
                            title={label}
                            onClick={() => setActivityView(mode)}
                            className={`grid size-6 place-items-center rounded-[5px] transition-colors ${
                              active
                                ? 'bg-active-overlay text-primary-text shadow-[var(--shadow-raised)]'
                                : 'text-tertiary-text hover:text-primary-text'
                            }`}
                          >
                            <Icon size={12} aria-hidden />
                          </button>
                        )
                      })}
                    </div>
                    </div>
                  }
                >
                  <div className="flex flex-1 flex-col">
                    <ActivityChart key={`${period}-${activityView}`} bins={stats.bins} mode={activityView} authorSlots={stats.authorSlots} />
                  </div>
                </Card>
                <Card title={t.churnTitle} subtitle={t.churnHint}>
                  <div className="flex flex-1 flex-col justify-end">
                    {churn ? (
                      <ChurnChart key={period} points={churn.commits} bins={stats.bins} />
                    ) : (
                      <div className="flex h-40 items-center justify-center">
                        <Loader2 size={15} className="animate-spin text-tertiary-text" aria-hidden />
                      </div>
                    )}
                  </div>
                </Card>
              </div>

              {/* Contribution Calendar */}
              <Card
                title={t.calendarTitle}
                subtitle={t.calendarHint(fmt.number(data.commits.filter((c) => Date.parse(c.date) > now - 365 * DAY).length))}
              >
                <ContributionCalendar commits={data.commits} now={now} />
              </Card>

              {/* Top Contributors Load Cards (Northline bottom load strip) */}
              <section className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-caption font-semibold text-primary-text">{t.topContributors}</h2>
                  <span className="text-meta text-tertiary-text">{t.commitsInPeriod(fmt.number(stats.total))}</span>
                </div>
                <Contributors key={period} people={stats.contributors} total={stats.total} />
              </section>

              {/* Hotspots + Branches */}
              <div className="grid grid-cols-1 gap-3.5 @[720px]:grid-cols-2">
                <Card title={t.hotspotsTitle} subtitle={t.hotspotsHint}>
                  {churn ? (
                    <Hotspots key={period} items={churn.hotspots} />
                  ) : (
                    <div className="flex h-40 items-center justify-center">
                      <Loader2 size={15} className="animate-spin text-tertiary-text" aria-hidden />
                    </div>
                  )}
                </Card>
                <Card title={t.branchesTitle} subtitle={t.branchesHint(data.branches.length)}>
                  <BranchList branches={data.branches} now={now} />
                </Card>
              </div>

              {/* Heatmap + Languages */}
              <div className="grid grid-cols-1 gap-3.5 @[720px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
                <Card title={t.whenCommits} subtitle={t.whenCommitsHint}>
                  <Heatmap key={period} grid={stats.heatmap} max={stats.heatmapMax} />
                </Card>
                <Card title={t.languages} subtitle={t.languagesHint(fmt.number(data.files.length))} className="@container">
                  <Languages shares={languages} fileCount={data.files.length} />
                </Card>
              </div>

              <p className="flex items-center justify-center gap-1.5 pb-1 text-meta text-tertiary-text">
                <FileCode2 size={11} aria-hidden />
                {data.commits.length >= LOG_LIMIT
                  ? t.basedOnRecent(fmt.number(LOG_LIMIT))
                  : t.basedOnBranch}
                {churn?.truncated ? ` ${t.churnTruncated(fmt.number(CHURN_LIMIT))}` : ''}
              </p>
            </div>

            {/* Right Contextual Inspector Rail — sticky Northline Spotlight + Timeline + Histogram */}
            <aside className="flex min-w-0 flex-col gap-3.5 @[980px]:sticky @[980px]:top-4 @[980px]:self-start @[980px]:border-l @[980px]:border-default-border @[980px]:pl-4">
              {/* Signature Northline Dot-Matrix Obsidian Spotlight Card */}
              <section className="nl-alert-card flex flex-col gap-3 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-pill px-2 py-0.5 text-meta font-semibold ${
                      pending > 0 || behind > 0
                        ? 'bg-warning-amber-soft text-warning-amber'
                        : 'bg-success-green-soft text-success-green'
                    }`}
                  >
                    {pending > 0 ? t.pendingChanges : behind > 0 ? `↓${behind}` : status?.branch ?? repoName}
                  </span>
                  {stats.lastCommit && (
                    <span className="text-meta tabular-nums text-tertiary-text">
                      {relativeTime(t, Date.parse(stats.lastCommit.date), now)}
                    </span>
                  )}
                </div>

                <div>
                  <h2 className="text-title font-semibold text-primary-text">
                    {pending > 0
                      ? `${fmt.number(pending)} ${t.pendingChanges}`
                      : behind > 0
                        ? `${status?.branch ?? repoName} ↓${behind}`
                        : ahead > 0
                          ? `${status?.branch ?? repoName} ↑${ahead}`
                          : release
                            ? t.releaseChip(release.name, release.since)
                            : repoName}
                  </h2>
                  {stats.lastCommit && (
                    <p className="mt-1 line-clamp-2 text-caption text-secondary-text" title={stats.lastCommit.summary}>
                      {stats.lastCommit.summary}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setView(pending > 0 ? 'changes' : 'history')}
                    className="btn-primary h-7 px-3 text-caption"
                  >
                    {pending > 0 ? topBarTabs.changes : topBarTabs.history}
                  </button>
                  <button
                    type="button"
                    onClick={() => setView(pending > 0 ? 'history' : 'changes')}
                    className="btn-ghost h-7 px-2 text-caption text-secondary-text hover:text-primary-text"
                  >
                    {pending > 0 ? topBarTabs.history : topBarTabs.changes}
                  </button>
                </div>
              </section>

              {/* Recent Commits Vertical Timeline */}
              <section className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-caption font-semibold text-primary-text">{t.recentTitle}</h2>
                  <span className="text-meta text-tertiary-text">{t.recentHint}</span>
                </div>
                <RecentCommits commits={data.commits} now={now} onOpen={openInHistory} />
              </section>

              {/* Bottom 24h Vertical Bar Histogram */}
              <section className="border-t border-default-border pt-3">
                <h2 className="mb-2 text-caption font-semibold text-primary-text">{t.whenCommits}</h2>
                <HourlyHistogram grid={stats.heatmap} />
              </section>
            </aside>
          </div>
        )}
      </div>
    </div>
  )
}

export default DashboardView
