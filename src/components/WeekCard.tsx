import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchStatRows } from '../lib/api'
import { useMe } from '../lib/auth'
import { addDays, dayKey, formatDuration, keyToDate } from '../lib/time'

const INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
/** Height of the bar area in px; the busiest day fills it. */
const BAR_MAX = 52
const BAR_MIN = 6

function weekdayName(key: string) {
  return keyToDate(key).toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' })
}

/** Big total with smaller units: "3h 20m" → 3 h 20 m. */
function Total({ seconds }: { seconds: number | null }) {
  if (seconds === null) return <span className="display text-[34px] leading-none text-stone-300">–</span>
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const parts: [number, string][] = h ? (m ? [[h, 'h'], [m, 'm']] : [[h, 'h']]) : [[m, 'm']]
  return (
    <span className="display flex items-baseline gap-1.5 text-[34px] leading-none">
      {parts.map(([n, unit]) => (
        <span key={unit}>
          {n}
          <span className="ml-0.5 text-lg text-stone-400">{unit}</span>
        </span>
      ))}
    </span>
  )
}

/** The signed-in user's last 7 days (oldest left, today right): which days were logged and how much. */
export function WeekCard() {
  const me = useMe()
  const stats = useQuery({ queryKey: ['stats', me.id], queryFn: () => fetchStatRows(me.id) })

  // Read the clock once per mount (the card remounts whenever you come back to the feed).
  const [now] = useState(() => new Date())
  const today = dayKey(now, me.timezone)
  const keys = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  const byDay = new Map(keys.map((k) => [k, 0]))
  let sessions = 0
  for (const r of stats.data ?? []) {
    const k = dayKey(r.started_at, me.timezone)
    const cur = byDay.get(k)
    if (cur === undefined) continue
    byDay.set(k, cur + r.duration_seconds)
    sessions++
  }
  const total = [...byDay.values()].reduce((a, b) => a + b, 0)
  const activeDays = [...byDay.values()].filter((s) => s > 0).length
  const max = Math.max(...byDay.values(), 1)
  const loaded = stats.isSuccess

  return (
    <Link to={`/u/${me.username}`} className="card block p-4 transition active:scale-[0.99]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Last 7 days</p>
          <div className="mt-2">
            <Total seconds={loaded ? total : null} />
          </div>
          <p className="mt-1.5 text-[13px] text-stone-500">
            {!loaded
              ? '\u00a0'
              : sessions === 0
                ? 'Nothing logged yet. Tap + to add a session.'
                : `${sessions} ${sessions === 1 ? 'session' : 'sessions'} · ${activeDays} of 7 days`}
          </p>
        </div>
        <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-stone-400" aria-hidden="true" />
      </div>

      <ol className="mt-4 grid grid-cols-7 gap-1">
        {keys.map((k) => {
          const secs = byDay.get(k) ?? 0
          const isToday = k === today
          const height = secs > 0 ? Math.max(BAR_MIN, Math.round((secs / max) * BAR_MAX)) : 0
          return (
            <li key={k} className="flex flex-col items-center">
              <span className="sr-only">
                {isToday ? 'Today' : weekdayName(k)}: {secs > 0 ? formatDuration(secs) : 'nothing logged'}
              </span>
              <div aria-hidden="true" className="flex w-full flex-col items-center justify-end" style={{ height: BAR_MAX + 16 }}>
                {secs > 0 ? (
                  <>
                    <span className={clsx('mb-1 font-mono text-[10px] leading-none tracking-tight whitespace-nowrap', isToday ? 'font-semibold text-ink' : 'text-stone-500')}>
                      {formatDuration(secs)}
                    </span>
                    <span className="w-full max-w-7 rounded-md bg-basil-600" style={{ height }} />
                  </>
                ) : (
                  <span className={clsx('mb-0.5 h-1.5 w-1.5 rounded-full', loaded ? 'bg-stone-300' : 'animate-pulse bg-stone-200')} />
                )}
              </div>
              <span
                aria-hidden="true"
                className={clsx(
                  'mt-2 flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px] leading-none font-medium',
                  isToday ? 'bg-ink text-paper' : 'text-stone-400',
                )}
              >
                {INITIALS[keyToDate(k).getUTCDay()]}
              </span>
            </li>
          )
        })}
      </ol>
    </Link>
  )
}
