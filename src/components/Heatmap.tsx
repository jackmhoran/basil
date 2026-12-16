import { useEffect, useMemo, useRef, useState } from 'react'
import { addDays, dayKey, formatDuration, weekKey } from '../lib/time'

const WEEKS = 53
// Sequential: one hue (basil), light -> dark. Level 0 = no activity.
const LEVELS = ['bg-stone-200/80', 'bg-basil-200', 'bg-basil-400', 'bg-basil-600', 'bg-basil-800']
const DAY_LABELS = ['Mon', '', 'Wed', '', 'Fri', '', '']

function level(seconds: number) {
  if (seconds <= 0) return 0
  if (seconds < 30 * 60) return 1
  if (seconds < 60 * 60) return 2
  if (seconds < 2 * 3600) return 3
  return 4
}

/** GitHub-style daily grid. `perDay` maps YYYY-MM-DD (in tz) to seconds. */
export function Heatmap({ perDay, tz }: { perDay: Map<string, number>; tz: string }) {
  const today = dayKey(new Date(), tz)
  const scroller = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState<string | null>(null)

  const columns = useMemo(() => {
    const start = addDays(weekKey(today), -7 * (WEEKS - 1))
    return Array.from({ length: WEEKS }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => {
        const key = addDays(start, w * 7 + d)
        return { key, future: key > today, seconds: perDay.get(key) ?? 0 }
      }),
    )
  }, [perDay, today])

  useEffect(() => {
    scroller.current?.scrollTo({ left: scroller.current.scrollWidth })
  }, [])

  const activeDays = [...perDay.keys()].filter((k) => k >= columns[0][0].key).length
  const sel = selected ? { key: selected, seconds: perDay.get(selected) ?? 0 } : null

  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between">
        <span className="eyebrow">Last 12 months</span>
        <span className="eyebrow text-ink">
          {activeDays} active {activeDays === 1 ? 'day' : 'days'}
        </span>
      </div>
      <div className="flex gap-1">
        <div className="grid shrink-0 grid-rows-7 gap-[3px] pt-4 text-[9px] leading-[11px] text-stone-400">
          {DAY_LABELS.map((l, i) => (
            <span key={i} className="h-[11px]">{l}</span>
          ))}
        </div>
        <div ref={scroller} className="no-scrollbar overflow-x-auto">
          <div className="flex h-4 gap-[3px] text-[9px] text-stone-400">
            {columns.map((col, i) => {
              const first = col[0].key
              const showMonth = i === 0 || first.slice(5, 7) !== columns[i - 1][0].key.slice(5, 7)
              return (
                <span key={first} className="w-[11px] shrink-0 overflow-visible whitespace-nowrap">
                  {showMonth ? new Date(first + 'T00:00:00Z').toLocaleString(undefined, { month: 'short', timeZone: 'UTC' }) : ''}
                </span>
              )
            })}
          </div>
          <div className="flex gap-[3px]">
            {columns.map((col) => (
              <div key={col[0].key} className="grid grid-rows-7 gap-[3px]">
                {col.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    disabled={c.future}
                    onClick={() => setSelected(c.key === selected ? null : c.key)}
                    title={`${c.key}: ${c.seconds ? formatDuration(c.seconds) : 'no activity'}`}
                    className={`h-[11px] w-[11px] rounded-full ${c.future ? 'bg-transparent' : LEVELS[level(c.seconds)]} ${
                      c.key === selected ? 'ring-2 ring-ink ring-offset-1' : ''
                    }`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between text-xs text-stone-500">
        <span className="min-h-4">
          {sel
            ? `${new Date(sel.key + 'T00:00:00Z').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })} · ${
                sel.seconds ? formatDuration(sel.seconds) : 'no activity'
              }`
            : 'Tap a day for details'}
        </span>
        <span className="flex items-center gap-1">
          Less
          {LEVELS.map((l) => (
            <span key={l} className={`h-[10px] w-[10px] rounded-full ${l}`} />
          ))}
          More
        </span>
      </div>
    </div>
  )
}
