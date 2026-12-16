// Pure stat calculations for the profile Progress tab. All dates are YYYY-MM-DD keys in the profile's timezone.
import type { StatRow } from './types'
import { addDays, dayKey, keyToDate, weekKey } from './time'

export type Period = 'week' | 'month' | 'year' | 'all'

export interface PeriodTotals {
  seconds: number
  sessions: number
  activeDays: number
  avgSession: number
}

export interface PeriodSummary {
  current: PeriodTotals
  /** Same span of the previous period (e.g. Nov 1–15 when today is Dec 15). Null for 'all'. */
  previous: PeriodTotals | null
  start: string
  end: string
}

const daysBetween = (a: string, b: string) => Math.round((keyToDate(b).getTime() - keyToDate(a).getTime()) / 86_400_000)

function totals(rows: StatRow[], days: string[], from: string, to: string): PeriodTotals {
  let seconds = 0
  let sessions = 0
  const active = new Set<string>()
  rows.forEach((r, i) => {
    const d = days[i]
    if (d < from || d > to) return
    seconds += r.duration_seconds
    sessions++
    active.add(d)
  })
  return { seconds, sessions, activeDays: active.size, avgSession: sessions ? Math.round(seconds / sessions) : 0 }
}

function lastDayOfMonth(key: string) {
  const d = keyToDate(key.slice(0, 7) + '-01')
  d.setUTCMonth(d.getUTCMonth() + 1)
  d.setUTCDate(0)
  return d.toISOString().slice(0, 10)
}

export function periodSummary(rows: StatRow[], tz: string, period: Period, today = dayKey(new Date(), tz)): PeriodSummary {
  const days = rows.map((r) => dayKey(r.started_at, tz))
  if (period === 'all') {
    const first = days.reduce((m, d) => (d < m ? d : m), today)
    return { current: totals(rows, days, '0000-00-00', '9999-99-99'), previous: null, start: first, end: today }
  }
  let start: string
  let prevStart: string
  let prevCap: string
  if (period === 'week') {
    start = weekKey(today)
    prevStart = addDays(start, -7)
    prevCap = addDays(start, -1)
  } else if (period === 'month') {
    start = today.slice(0, 7) + '-01'
    const p = keyToDate(start)
    p.setUTCMonth(p.getUTCMonth() - 1)
    prevStart = p.toISOString().slice(0, 10)
    prevCap = lastDayOfMonth(prevStart)
  } else {
    start = today.slice(0, 4) + '-01-01'
    prevStart = `${Number(today.slice(0, 4)) - 1}-01-01`
    prevCap = `${Number(today.slice(0, 4)) - 1}-12-31`
  }
  const elapsed = daysBetween(start, today)
  const prevEndRaw = addDays(prevStart, elapsed)
  const prevEnd = prevEndRaw > prevCap ? prevCap : prevEndRaw
  return {
    current: totals(rows, days, start, today),
    previous: totals(rows, days, prevStart, prevEnd),
    start,
    end: today,
  }
}

export interface Bests {
  longestSession: StatRow | null
  bestDay: { key: string; seconds: number } | null
  bestWeek: { key: string; seconds: number } | null
  longestDailyStreak: number
  longestWeeklyStreak: number
  firstDay: string | null
  totalSessions: number
}

function longestRun(keys: string[], step: number) {
  const sorted = [...new Set(keys)].sort()
  let best = 0
  let run = 0
  let prev: string | null = null
  for (const k of sorted) {
    run = prev && addDays(prev, step) === k ? run + 1 : 1
    best = Math.max(best, run)
    prev = k
  }
  return best
}

export function personalBests(rows: StatRow[], tz: string): Bests {
  const perDay = new Map<string, number>()
  const perWeek = new Map<string, number>()
  let longestSession: StatRow | null = null
  let firstDay: string | null = null
  for (const r of rows) {
    const d = dayKey(r.started_at, tz)
    perDay.set(d, (perDay.get(d) ?? 0) + r.duration_seconds)
    const w = weekKey(d)
    perWeek.set(w, (perWeek.get(w) ?? 0) + r.duration_seconds)
    if (!longestSession || r.duration_seconds > longestSession.duration_seconds) longestSession = r
    if (!firstDay || d < firstDay) firstDay = d
  }
  const top = (m: Map<string, number>) =>
    [...m.entries()].reduce<{ key: string; seconds: number } | null>((b, [key, seconds]) => (!b || seconds > b.seconds ? { key, seconds } : b), null)
  return {
    longestSession,
    bestDay: top(perDay),
    bestWeek: top(perWeek),
    longestDailyStreak: longestRun([...perDay.keys()], 1),
    longestWeeklyStreak: longestRun([...perWeek.keys()], 7),
    firstDay,
    totalSessions: rows.length,
  }
}

export const DAYPARTS = [
  { id: 'morning', label: 'Morning', hours: '5am–12pm' },
  { id: 'afternoon', label: 'Afternoon', hours: '12–5pm' },
  { id: 'evening', label: 'Evening', hours: '5–9pm' },
  { id: 'night', label: 'Night', hours: '9pm–5am' },
] as const

const hourFormatters = new Map<string, Intl.DateTimeFormat>()
function hourIn(iso: string, tz: string) {
  let f = hourFormatters.get(tz)
  if (!f) {
    try {
      f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' })
    } catch {
      f = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', hourCycle: 'h23' })
    }
    hourFormatters.set(tz, f)
  }
  return Number(f.format(new Date(iso)))
}

/** Seconds by weekday (0 = Monday) and by part of day, using each session's start time. */
export function rhythm(rows: StatRow[], tz: string) {
  const weekday = Array<number>(7).fill(0)
  const daypart = Array<number>(4).fill(0)
  for (const r of rows) {
    const d = keyToDate(dayKey(r.started_at, tz))
    weekday[(d.getUTCDay() + 6) % 7] += r.duration_seconds
    const h = hourIn(r.started_at, tz)
    daypart[h >= 5 && h < 12 ? 0 : h >= 12 && h < 17 ? 1 : h >= 17 && h < 21 ? 2 : 3] += r.duration_seconds
  }
  return { weekday, daypart }
}

/** Seconds and session counts per tag, most time first. */
export function tagTotals(rows: StatRow[]) {
  const m = new Map<number, { seconds: number; sessions: number }>()
  for (const r of rows)
    for (const t of r.activity_tags) {
      const e = m.get(t.tag_id) ?? { seconds: 0, sessions: 0 }
      e.seconds += r.duration_seconds
      e.sessions++
      m.set(t.tag_id, e)
    }
  return [...m.entries()].map(([tagId, v]) => ({ tagId, ...v })).sort((a, b) => b.seconds - a.seconds)
}
