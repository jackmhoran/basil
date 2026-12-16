import clsx from 'clsx'
import { CalendarDays, Clock, Flame, Moon, Sun, Sunrise, Sunset, Timer, TrendingDown, TrendingUp, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTags, useTypes } from '../lib/queries'
import { DAYPARTS, periodSummary, personalBests, rhythm, tagTotals, type Period, type PeriodTotals } from '../lib/stats'
import { dayKey, formatDuration, keyToDate } from '../lib/time'
import type { StatRow } from '../lib/types'

const fmtDay = (key: string, year = false) =>
  keyToDate(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: year ? 'numeric' : undefined, timeZone: 'UTC' })

const hoursShort = (s: number) => (s >= 36_000 ? `${Math.round(s / 3600)}h` : formatDuration(s))

// --- Period summary -------------------------------------------------------------------

const PERIODS: { id: Period; label: string; vs: string }[] = [
  { id: 'week', label: 'Week', vs: 'last week' },
  { id: 'month', label: 'Month', vs: 'last month' },
  { id: 'year', label: 'Year', vs: 'last year' },
  { id: 'all', label: 'All time', vs: '' },
]

function Delta({ now, before, time }: { now: number; before: number; time?: boolean }) {
  const diff = now - before
  if (diff === 0 || (now === 0 && before === 0)) return <span className="text-[11px] text-stone-400">same</span>
  const up = diff > 0
  const Icon = up ? TrendingUp : TrendingDown
  return (
    <span className={clsx('inline-flex items-center gap-0.5 text-[11px] font-medium', up ? 'text-basil-700' : 'text-stone-500')}>
      <Icon className="h-3 w-3" />
      {time ? formatDuration(Math.abs(diff)) : Math.abs(diff)}
    </span>
  )
}

export function PeriodSummaryCard({ rows, tz }: { rows: StatRow[]; tz: string }) {
  const [period, setPeriod] = useState<Period>('month')
  const s = useMemo(() => periodSummary(rows, tz, period), [rows, tz, period])
  const p = PERIODS.find((x) => x.id === period)!
  const stats: { key: keyof PeriodTotals; label: string; fmt: (n: number) => string; time?: boolean }[] = [
    { key: 'sessions', label: 'Sessions', fmt: String },
    { key: 'activeDays', label: 'Active days', fmt: String },
    { key: 'avgSession', label: 'Avg session', fmt: (n) => (n ? formatDuration(n) : '–'), time: true },
  ]
  const subtitle =
    period === 'all'
      ? s.current.sessions
        ? `Since ${fmtDay(s.start, true)}`
        : 'Nothing yet'
      : period === 'week'
        ? `Since Monday, ${fmtDay(s.start)}`
        : period === 'month'
          ? keyToDate(s.start).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })
          : s.start.slice(0, 4)

  return (
    <section className="card p-4">
      <div className="mb-4 grid grid-cols-4 gap-1 rounded-full bg-stone-100 p-1 text-xs font-semibold">
        {PERIODS.map((x) => (
          <button
            key={x.id}
            type="button"
            onClick={() => setPeriod(x.id)}
            className={clsx('rounded-full py-1.5 transition', period === x.id ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500')}
          >
            {x.label}
          </button>
        ))}
      </div>
      <div className="flex items-end justify-between gap-2">
        <div>
          <div className="text-xs text-stone-500">{subtitle}</div>
          <div className="text-3xl font-bold tracking-tight tabular-nums">{s.current.seconds ? formatDuration(s.current.seconds) : '0m'}</div>
        </div>
        {s.previous && (
          <div className="pb-1 text-right">
            <Delta now={s.current.seconds} before={s.previous.seconds} time />
            <div className="text-[11px] text-stone-400">vs this point {p.vs}</div>
          </div>
        )}
      </div>
      <div className="mt-4 grid grid-cols-3 divide-x divide-stone-200 border-t border-stone-200 pt-3">
        {stats.map((st) => (
          <div key={st.key} className="px-2 first:pl-0">
            <div className="text-lg font-bold tabular-nums">{st.fmt(s.current[st.key])}</div>
            <div className="text-[11px] text-stone-500">{st.label}</div>
            {s.previous && <Delta now={s.current[st.key]} before={s.previous[st.key]} time={st.time} />}
          </div>
        ))}
      </div>
    </section>
  )
}

// --- Personal bests -------------------------------------------------------------------

export function BestsCard({ rows, tz }: { rows: StatRow[]; tz: string }) {
  const b = useMemo(() => personalBests(rows, tz), [rows, tz])
  if (!b.longestSession) return null
  const longestDay = dayKey(b.longestSession.started_at, tz)
  const tiles = [
    {
      icon: Timer,
      label: 'Longest session',
      value: formatDuration(b.longestSession.duration_seconds),
      sub: fmtDay(longestDay, true),
      to: `/a/${b.longestSession.id}`,
    },
    { icon: CalendarDays, label: 'Biggest day', value: formatDuration(b.bestDay!.seconds), sub: fmtDay(b.bestDay!.key, true) },
    { icon: Clock, label: 'Biggest week', value: formatDuration(b.bestWeek!.seconds), sub: `Week of ${fmtDay(b.bestWeek!.key)}` },
    { icon: Flame, label: 'Best day streak', value: `${b.longestDailyStreak} day${b.longestDailyStreak === 1 ? '' : 's'}` },
    { icon: Flame, label: 'Best week streak', value: `${b.longestWeeklyStreak} wk${b.longestWeeklyStreak === 1 ? '' : 's'}` },
    { icon: Trophy, label: 'Sessions logged', value: String(b.totalSessions), sub: `Since ${fmtDay(b.firstDay!, true)}` },
  ]
  return (
    <section className="card p-4">
      <h3 className="mb-3 text-sm font-semibold">Personal bests</h3>
      <div className="grid grid-cols-2 gap-2">
        {tiles.map((t) => {
          const body = (
            <>
              <div className="flex items-center gap-1.5 text-[11px] text-stone-500">
                <t.icon className="h-3.5 w-3.5 text-basil-600" />
                {t.label}
              </div>
              <div className="mt-0.5 text-lg font-bold tabular-nums">{t.value}</div>
              {t.sub && <div className="text-[11px] text-stone-400">{t.sub}</div>}
            </>
          )
          return t.to ? (
            <Link key={t.label} to={t.to} className="rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200 active:bg-stone-100">
              {body}
            </Link>
          ) : (
            <div key={t.label} className="rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
              {body}
            </div>
          )
        })}
      </div>
    </section>
  )
}

// --- Rhythm: weekday + time of day ------------------------------------------------------

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const DAYPART_ICONS = [Sunrise, Sun, Sunset, Moon]

export function RhythmCard({ rows, tz }: { rows: StatRow[]; tz: string }) {
  const r = useMemo(() => rhythm(rows, tz), [rows, tz])
  const top = r.weekday.indexOf(Math.max(...r.weekday))
  const [sel, setSel] = useState<number | null>(null)
  const shown = sel ?? top
  const maxDay = Math.max(1, ...r.weekday)
  const totalPart = r.daypart.reduce((a, b) => a + b, 0) || 1
  const maxPart = Math.max(...r.daypart)

  return (
    <section className="card p-4">
      <h3 className="text-sm font-semibold">Your rhythm</h3>
      <p className="mb-3 text-xs text-stone-500">
        {sel === null ? (
          <>
            You create most on <b className="text-stone-800">{WEEKDAYS[top]}s</b>
          </>
        ) : (
          <>
            {WEEKDAYS[shown]}s: <b className="text-stone-800">{formatDuration(r.weekday[shown])}</b> in total
          </>
        )}
      </p>
      <div className="flex h-24 items-end gap-1.5">
        {r.weekday.map((s, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setSel(sel === i ? null : i)}
            className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
            aria-label={`${WEEKDAYS[i]}: ${formatDuration(s)}`}
          >
            <div
              className={clsx('w-full rounded-t-[4px] transition', i === shown ? 'bg-basil-600' : 'bg-basil-300 group-hover:bg-basil-400')}
              style={{ height: s ? `${Math.max(4, (s / maxDay) * 100)}%` : 2, opacity: s ? 1 : 0.35 }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1 flex gap-1.5 text-center text-[10px] text-stone-400">
        {WEEKDAYS.map((d, i) => (
          <span key={d} className={clsx('flex-1', i === shown && 'font-semibold text-stone-700')}>
            {d[0]}
          </span>
        ))}
      </div>

      <div className="mt-5 space-y-2.5">
        {DAYPARTS.map((p, i) => {
          const Icon = DAYPART_ICONS[i]
          const pct = Math.round((r.daypart[i] / totalPart) * 100)
          return (
            <div key={p.id} className="flex items-center gap-3">
              <Icon className={clsx('h-4 w-4 shrink-0', r.daypart[i] === maxPart && maxPart > 0 ? 'text-basil-600' : 'text-stone-400')} />
              <div className="w-24 shrink-0">
                <div className="text-sm leading-tight">{p.label}</div>
                <div className="text-[10px] text-stone-400">{p.hours}</div>
              </div>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100">
                <div className="h-full rounded-full bg-basil-500" style={{ width: `${pct}%` }} />
              </div>
              <span className="w-9 shrink-0 text-right text-xs font-medium tabular-nums">{pct}%</span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

// --- Ranked bars: time by type, top tags ------------------------------------------------

function RankedBar({ label, seconds, max, share, onClick, sub }: { label: React.ReactNode; seconds: number; max: number; share: number; onClick: () => void; sub?: string }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="block w-full rounded-lg py-1 text-left active:bg-stone-50">
        <div className="flex items-baseline justify-between gap-2 text-sm">
          <span className="truncate">{label}</span>
          <span className="shrink-0 tabular-nums">
            <b className="font-semibold">{hoursShort(seconds)}</b> <span className="text-xs text-stone-400">{share}%</span>
          </span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-100">
            <div className="h-full rounded-full bg-basil-500" style={{ width: `${Math.max(2, (seconds / max) * 100)}%` }} />
          </div>
          {sub && <span className="w-16 shrink-0 text-right text-[10px] text-stone-400">{sub}</span>}
        </div>
      </button>
    </li>
  )
}

export function TypeBreakdownCard({ rows, onPick }: { rows: StatRow[]; onPick: (typeId: string) => void }) {
  const { byId } = useTypes()
  const list = useMemo(() => {
    const m = new Map<string, { seconds: number; sessions: number }>()
    for (const r of rows) {
      const e = m.get(r.type_id) ?? { seconds: 0, sessions: 0 }
      e.seconds += r.duration_seconds
      e.sessions++
      m.set(r.type_id, e)
    }
    return [...m.entries()].sort((a, b) => b[1].seconds - a[1].seconds)
  }, [rows])
  if (list.length < 2) return null
  const total = list.reduce((s, [, v]) => s + v.seconds, 0) || 1
  const max = list[0][1].seconds
  return (
    <section className="card p-4">
      <h3 className="mb-2 text-sm font-semibold">Time by type</h3>
      <ul className="space-y-1.5">
        {list.map(([id, v]) => (
          <RankedBar
            key={id}
            label={
              <>
                {byId.get(id)?.emoji} {byId.get(id)?.name ?? id}
              </>
            }
            seconds={v.seconds}
            max={max}
            share={Math.round((v.seconds / total) * 100)}
            sub={`${v.sessions} session${v.sessions === 1 ? '' : 's'}`}
            onClick={() => onPick(id)}
          />
        ))}
      </ul>
    </section>
  )
}

export function TopTagsCard({ rows, onPick }: { rows: StatRow[]; onPick: (typeId: string, tagId: number) => void }) {
  const { byId } = useTags()
  const list = useMemo(() => tagTotals(rows).filter((t) => byId.has(t.tagId)).slice(0, 8), [rows, byId])
  if (!list.length) return null
  const total = rows.reduce((s, r) => s + r.duration_seconds, 0) || 1
  const max = list[0].seconds
  return (
    <section className="card p-4">
      <h3 className="text-sm font-semibold">Top tags</h3>
      <p className="mb-2 text-xs text-stone-500">Tap one to see only those sessions.</p>
      <ul className="space-y-1.5">
        {list.map((t) => {
          const tag = byId.get(t.tagId)!
          return (
            <RankedBar
              key={t.tagId}
              label={<span className="text-basil-800">#{tag.name}</span>}
              seconds={t.seconds}
              max={max}
              share={Math.round((t.seconds / total) * 100)}
              sub={`${t.sessions} session${t.sessions === 1 ? '' : 's'}`}
              onClick={() => onPick(tag.type_id, t.tagId)}
            />
          )
        })}
      </ul>
    </section>
  )
}
