import clsx from 'clsx'
import { Moon, Sun, Sunrise, Sunset, TrendingDown, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTags, useTypes } from '../lib/queries'
import { DAYPARTS, periodSummary, personalBests, rhythm, tagTotals, type Period, type PeriodTotals } from '../lib/stats'
import { dayKey, formatDuration, keyToDate } from '../lib/time'
import type { StatRow } from '../lib/types'
import { HeroTile, TypeMark, typeColor } from './brand'

const fmtDay = (key: string, year = false) =>
  keyToDate(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: year ? 'numeric' : undefined, timeZone: 'UTC' })

const hoursShort = (s: number) => (s >= 36_000 ? `${Math.round(s / 3600)}h` : formatDuration(s))

// --- Period summary -------------------------------------------------------------------

const PERIODS: { id: Period; short: string; vs: string }[] = [
  { id: 'week', short: 'W', vs: 'last week' },
  { id: 'month', short: 'M', vs: 'last month' },
  { id: 'year', short: 'Y', vs: 'last year' },
  { id: 'all', short: 'All', vs: '' },
]

/** Big number split for the hero: "10h" large, "5m" small. */
function heroParts(seconds: number): [string, string] {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (h) return [`${h}h`, m ? `${m}m` : '']
  return [`${m}m`, '']
}

export function PeriodHero({ rows, tz, className }: { rows: StatRow[]; tz: string; className?: string }) {
  const [period, setPeriod] = useState<Period>('month')
  const s = useMemo(() => periodSummary(rows, tz, period), [rows, tz, period])
  const p = PERIODS.find((x) => x.id === period)!
  const label =
    period === 'all'
      ? s.current.sessions
        ? `Since ${fmtDay(s.start, true)}`
        : 'All time'
      : period === 'week'
        ? 'This week'
        : period === 'month'
          ? keyToDate(s.start).toLocaleDateString(undefined, { month: 'long', timeZone: 'UTC' })
          : s.start.slice(0, 4)
  const [big, small] = heroParts(s.current.seconds)
  const diff = s.previous ? s.current.seconds - s.previous.seconds : 0
  const stats: { key: keyof PeriodTotals; label: string; fmt: (n: number) => string }[] = [
    { key: 'sessions', label: 'Sessions', fmt: String },
    { key: 'activeDays', label: 'Active days', fmt: String },
    { key: 'avgSession', label: 'Avg session', fmt: (n) => (n ? formatDuration(n) : '–') },
  ]

  return (
    <HeroTile className={clsx('p-4', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-medium tracking-[0.06em] text-white/75 uppercase">{label}</span>
        <div className="flex rounded-full bg-black/10 p-0.5">
          {PERIODS.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => setPeriod(x.id)}
              className={clsx('h-6 rounded-full px-2.5 text-[11px] font-semibold transition', period === x.id ? 'bg-white text-basil-800' : 'text-white/75')}
            >
              {x.short}
            </button>
          ))}
        </div>
      </div>
      <div className="display mt-4 text-[68px] leading-[0.88] tracking-[-0.05em]">
        {big}
        {small && <span className="text-[30px] text-white/65"> {small}</span>}
      </div>
      {s.previous && (
        <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium">
          {diff === 0 ? (
            `Same as this point ${p.vs}`
          ) : (
            <>
              {diff > 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
              {formatDuration(Math.abs(diff))} {diff > 0 ? 'more' : 'less'} than {p.vs}
            </>
          )}
        </div>
      )}
      <div className="mt-4 grid grid-cols-3 border-t border-white/15 pt-3">
        {stats.map((st) => (
          <div key={st.key}>
            <div className="display text-xl leading-tight">{st.fmt(s.current[st.key])}</div>
            <div className="text-[11px] text-white/70">{st.label}</div>
          </div>
        ))}
      </div>
    </HeroTile>
  )
}

// --- Personal bests -------------------------------------------------------------------

export function BestTiles({ rows, tz }: { rows: StatRow[]; tz: string }) {
  const b = useMemo(() => personalBests(rows, tz), [rows, tz])
  if (!b.longestSession) return null
  const longestDay = dayKey(b.longestSession.started_at, tz)
  const tiles = [
    { label: 'Longest session', value: formatDuration(b.longestSession.duration_seconds), sub: fmtDay(longestDay, true), to: `/a/${b.longestSession.id}` },
    { label: 'Biggest day', value: formatDuration(b.bestDay!.seconds), sub: fmtDay(b.bestDay!.key, true) },
    { label: 'Biggest week', value: formatDuration(b.bestWeek!.seconds), sub: `Week of ${fmtDay(b.bestWeek!.key)}` },
    { label: 'Sessions', value: String(b.totalSessions), sub: `Since ${fmtDay(b.firstDay!, true)}` },
    { label: 'Best day streak', value: `${b.longestDailyStreak}`, sub: b.longestDailyStreak === 1 ? 'day' : 'days in a row' },
    { label: 'Best week streak', value: `${b.longestWeeklyStreak}`, sub: b.longestWeeklyStreak === 1 ? 'week' : 'weeks in a row' },
  ]
  return (
    <>
      <h3 className="eyebrow col-span-2 px-1 pt-3">Personal bests</h3>
      {tiles.map((t) => {
        const body = (
          <>
            <div className="eyebrow">{t.label}</div>
            <div className="display mt-1.5 text-[26px] leading-none">{t.value}</div>
            <div className="mt-1 text-[11px] text-stone-500">{t.sub}</div>
          </>
        )
        return t.to ? (
          <Link key={t.label} to={t.to} className="card p-4 transition active:scale-[0.98]">
            {body}
          </Link>
        ) : (
          <div key={t.label} className="card p-4">
            {body}
          </div>
        )
      })}
    </>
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
    <section className="card col-span-2 p-4">
      <h3 className="eyebrow">Your rhythm</h3>
      <p className="mt-1 mb-3 text-sm text-stone-500">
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

function RankedBar({
  label,
  seconds,
  max,
  share,
  onClick,
  sub,
  color,
}: {
  label: React.ReactNode
  seconds: number
  max: number
  share: number
  onClick: () => void
  sub?: string
  color?: string
}) {
  return (
    <li>
      <button type="button" onClick={onClick} className="block w-full rounded-lg py-1 text-left active:bg-stone-100">
        <div className="flex items-baseline justify-between gap-2 text-sm">
          <span className="truncate">{label}</span>
          <span className="shrink-0 tabular-nums">
            <b className="font-semibold">{hoursShort(seconds)}</b> <span className="text-xs text-stone-400">{share}%</span>
          </span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper">
            <div className="h-full rounded-full bg-basil-500" style={{ width: `${Math.max(2, (seconds / max) * 100)}%`, background: color }} />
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
    <section className="card col-span-2 p-4">
      <h3 className="eyebrow mb-2">Time by type</h3>
      <ul className="space-y-1.5">
        {list.map(([id, v]) => (
          <RankedBar
            key={id}
            label={
              <span className="inline-flex items-center gap-2">
                <TypeMark typeId={id} />
                {byId.get(id)?.name ?? id}
              </span>
            }
            color={typeColor(id)}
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
    <section className="card col-span-2 p-4">
      <h3 className="eyebrow">Top tags</h3>
      <p className="mt-1 mb-2 text-sm text-stone-500">Tap one to see only those sessions.</p>
      <ul className="space-y-1.5">
        {list.map((t) => {
          const tag = byId.get(t.tagId)!
          return (
            <RankedBar
              key={t.tagId}
              label={<span className="text-stone-800">#{tag.name}</span>}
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
