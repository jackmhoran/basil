import clsx from 'clsx'
import { Pause, Play, Square, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTypes } from '../lib/queries'
import { formatClock } from '../lib/time'
import { timer, useTimer } from '../lib/timer'

const LAST_TYPE = 'basil.lastType'

export function Record() {
  const t = useTimer()
  const nav = useNavigate()
  const { types } = useTypes()
  const [typeId, setTypeId] = useState(() => localStorage.getItem(LAST_TYPE) ?? 'music')
  const [, tick] = useState(0)

  useEffect(() => {
    if (!t?.runningSince) return
    const id = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(id)
  }, [t?.runningSince])

  const activeType = t?.typeId ?? typeId
  const pickType = (id: string) => {
    localStorage.setItem(LAST_TYPE, id)
    setTypeId(id)
    if (t) timer.setType(id)
  }

  return (
    <div className="flex min-h-[calc(100dvh-12.5rem)] flex-col px-4 pt-4">
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
        {types.map((ty) => (
          <button
            key={ty.id}
            onClick={() => pickType(ty.id)}
            className={clsx(
              'flex shrink-0 flex-col items-center gap-1 rounded-2xl border px-3 py-2 text-xs font-medium',
              activeType === ty.id ? 'border-basil-600 bg-basil-50 text-basil-800' : 'border-stone-200 bg-white text-stone-600',
            )}
          >
            <span className="text-2xl">{ty.emoji}</span>
            {ty.name}
          </button>
        ))}
      </div>

      <div className="flex flex-1 flex-col items-center justify-center py-10">
        <p className="mb-2 text-sm font-medium tracking-wide text-stone-500 uppercase">
          {!t ? 'Ready' : t.runningSince ? 'Recording' : 'Paused'}
        </p>
        <div className={clsx('font-mono text-7xl font-bold tabular-nums', t?.runningSince ? 'text-stone-900' : 'text-stone-400')}>
          {formatClock(timer.elapsed(t))}
        </div>
      </div>

      <div className="flex items-center justify-center gap-6 pb-8">
        {!t && (
          <button
            onClick={() => timer.start(activeType)}
            className="flex h-24 w-24 items-center justify-center rounded-full bg-basil-600 text-lg font-bold text-white shadow-lg shadow-basil-600/30 active:scale-95"
          >
            Start
          </button>
        )}
        {t && (
          <>
            <button
              onClick={() => confirm('Discard this session?') && timer.clear()}
              className="flex h-14 w-14 items-center justify-center rounded-full border border-stone-300 bg-white text-stone-500"
              aria-label="Discard"
            >
              <Trash2 className="h-5 w-5" />
            </button>
            {t.runningSince ? (
              <button
                onClick={() => timer.pause()}
                className="flex h-24 w-24 items-center justify-center rounded-full bg-stone-900 text-white shadow-lg active:scale-95"
                aria-label="Pause"
              >
                <Pause className="h-9 w-9 fill-current" />
              </button>
            ) : (
              <button
                onClick={() => timer.resume()}
                className="flex h-24 w-24 items-center justify-center rounded-full bg-basil-600 text-white shadow-lg active:scale-95"
                aria-label="Resume"
              >
                <Play className="ml-1 h-9 w-9 fill-current" />
              </button>
            )}
            <button
              onClick={() => {
                timer.pause()
                nav('/new', { state: { fromTimer: true } })
              }}
              className="flex h-14 w-14 flex-col items-center justify-center rounded-full border border-stone-300 bg-white text-[10px] font-semibold text-stone-700"
              aria-label="Finish"
            >
              <Square className="h-4 w-4 fill-current" />
              Finish
            </button>
          </>
        )}
      </div>
      {!t && (
        <p className="pb-6 text-center text-sm text-stone-500">
          Forgot to hit start?{' '}
          <Link to="/new" state={{ typeId: activeType }} className="font-semibold text-basil-700">
            Log a session manually
          </Link>
        </p>
      )}
    </div>
  )
}
