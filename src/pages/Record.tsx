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

  const running = !!t?.runningSince
  const side = 'flex h-14 w-14 flex-col items-center justify-center rounded-full bg-surface text-stone-600 shadow-card transition active:scale-95'

  return (
    <div className="flex min-h-[calc(100dvh-12.5rem)] flex-col px-4 pt-2">
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
        {types.map((ty) => (
          <button key={ty.id} onClick={() => pickType(ty.id)} className={activeType === ty.id ? 'chip-on' : 'chip-off'}>
            <span className="text-base">{ty.emoji}</span>
            {ty.name}
          </button>
        ))}
      </div>

      <div className="flex flex-1 flex-col items-center justify-center py-10">
        <p className={clsx('eyebrow mb-3 flex items-center gap-2', running && 'text-basil-700')}>
          {running && <span className="h-2 w-2 animate-pulse rounded-full bg-basil-500" />}
          {!t ? 'Ready when you are' : running ? 'Recording' : 'Paused'}
        </p>
        <div className={clsx('display text-[84px] leading-none transition-colors', running ? 'text-ink' : 'text-stone-300')}>
          {formatClock(timer.elapsed(t))}
        </div>
      </div>

      <div className="flex items-center justify-center gap-8 pb-8">
        {!t && (
          <button
            onClick={() => timer.start(activeType)}
            className="display flex h-28 w-28 items-center justify-center rounded-full bg-basil-500 text-2xl text-white shadow-glow transition active:scale-95"
          >
            Start
          </button>
        )}
        {t && (
          <>
            <button onClick={() => confirm('Discard this session?') && timer.clear()} className={side} aria-label="Discard">
              <Trash2 className="h-5 w-5" />
            </button>
            {running ? (
              <button
                onClick={() => timer.pause()}
                className="flex h-28 w-28 items-center justify-center rounded-full bg-ink text-paper shadow-float transition active:scale-95"
                aria-label="Pause"
              >
                <Pause className="h-10 w-10 fill-current" />
              </button>
            ) : (
              <button
                onClick={() => timer.resume()}
                className="flex h-28 w-28 items-center justify-center rounded-full bg-basil-500 text-white shadow-glow transition active:scale-95"
                aria-label="Resume"
              >
                <Play className="ml-1 h-10 w-10 fill-current" />
              </button>
            )}
            <button
              onClick={() => {
                timer.pause()
                nav('/new', { state: { fromTimer: true } })
              }}
              className={clsx(side, 'gap-0.5 text-[10px] font-semibold text-ink')}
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
          <Link to="/new" state={{ typeId: activeType }} className="font-semibold text-ink underline decoration-basil-400 decoration-2 underline-offset-4">
            Log it manually
          </Link>
        </p>
      )}
    </div>
  )
}
