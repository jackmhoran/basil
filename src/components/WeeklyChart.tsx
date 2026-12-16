import { useMemo, useState } from 'react'
import { addDays, formatDuration } from '../lib/time'

/** Week-over-week time spent. Single series -> no legend; tap a bar for its value. */
export function WeeklyChart({ perWeek, thisWeek, weeks = 12 }: { perWeek: Map<string, number>; thisWeek: string; weeks?: number }) {
  const data = useMemo(
    () =>
      Array.from({ length: weeks }, (_, i) => {
        const key = addDays(thisWeek, -7 * (weeks - 1 - i))
        return { key, seconds: perWeek.get(key) ?? 0 }
      }),
    [perWeek, thisWeek, weeks],
  )
  const [selected, setSelected] = useState<string>(thisWeek)
  const max = Math.max(3600, ...data.map((d) => d.seconds))
  const sel = data.find((d) => d.key === selected) ?? data[data.length - 1]
  const fmtWeek = (k: string) => new Date(k + 'T00:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })

  return (
    <div>
      <div className="mb-3 text-sm">
        <span className="text-stone-500">{sel.key === thisWeek ? 'This week' : `Week of ${fmtWeek(sel.key)}`}</span>
        <div className="text-2xl font-bold tabular-nums">{sel.seconds ? formatDuration(sel.seconds) : '0m'}</div>
      </div>
      <div className="relative flex h-32 items-end gap-[2px] border-b border-stone-300">
        <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-stone-200" />
        <span className="pointer-events-none absolute -top-2 right-0 bg-white pl-1 text-[10px] text-stone-400">{formatDuration(max)}</span>
        {data.map((d) => (
          <button
            key={d.key}
            type="button"
            onClick={() => setSelected(d.key)}
            className="group flex h-full flex-1 items-end"
            aria-label={`Week of ${fmtWeek(d.key)}: ${formatDuration(d.seconds)}`}
          >
            <div
              className={`w-full rounded-t-[4px] transition ${
                d.key === sel.key ? 'bg-basil-600' : 'bg-basil-300 group-hover:bg-basil-400'
              }`}
              style={{ height: d.seconds ? `${Math.max(3, (d.seconds / max) * 100)}%` : 0 }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-stone-400">
        <span>{fmtWeek(data[0].key)}</span>
        <span>This week</span>
      </div>
    </div>
  )
}
