import clsx from 'clsx'
import { useQuery } from '@tanstack/react-query'
import { Flame, Pause, PenLine, Play, Square, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { HeroTile, TypeMark } from '../components/brand'
import { ProjectPicker } from '../components/ProjectPicker'
import { fetchStatRows } from '../lib/api'
import { useMe } from '../lib/auth'
import { useMyProjects, useTypes } from '../lib/queries'
import { computeStreaks, dayKey, formatClock, formatDuration } from '../lib/time'
import { timer, useTimer } from '../lib/timer'

const LAST_TYPE = 'basil.lastType'

export function Record() {
  const t = useTimer()
  const nav = useNavigate()
  const { types, byId } = useTypes()
  const me = useMe()
  const tz = me.timezone || 'UTC'
  const stats = useQuery({ queryKey: ['stats', me.id], queryFn: () => fetchStatRows(me.id) })
  const { todaySeconds, streaks } = useMemo(() => {
    const rows = stats.data ?? []
    const today = dayKey(new Date(), tz)
    return {
      todaySeconds: rows.filter((r) => dayKey(r.started_at, tz) === today).reduce((a, r) => a + r.duration_seconds, 0),
      streaks: computeStreaks(new Set(rows.map((r) => dayKey(r.started_at, tz))), tz),
    }
  }, [stats.data, tz])
  const [typeId, setTypeId] = useState(() => localStorage.getItem(LAST_TYPE) ?? 'music')
  const [projectId, setProjectId] = useState<string | null>(null)
  const projects = useMyProjects()
  const [, tick] = useState(0)

  useEffect(() => {
    if (!t?.runningSince) return
    const id = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(id)
  }, [t?.runningSince])

  const activeType = t?.typeId ?? typeId
  const activeProject = t ? (t.projectId ?? null) : projectId
  const projectName = projects.data?.find((p) => p.id === activeProject)?.name
  const pickProject = (id: string | null) => {
    setProjectId(id)
    if (t) timer.setProject(id)
  }
  const pickType = (id: string) => {
    localStorage.setItem(LAST_TYPE, id)
    setTypeId(id)
    if (t) timer.setType(id)
  }

  const running = !!t?.runningSince
  const elapsed = timer.elapsed(t)
  const status = !t ? 'Ready' : running ? 'Recording' : 'Paused'
  const small = 'flex flex-col items-center gap-1.5 text-[10px] font-medium text-white/75'
  const smallBtn = 'flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white transition active:scale-95'

  return (
    <div className="space-y-3 px-3 pt-1 pb-4">
      <div className="flex items-center px-1">
        <h1 className="flex-1 font-sans text-[26px] font-semibold tracking-[-0.035em]">Record</h1>
        <Link to="/new" state={{ typeId: activeType, projectId: activeProject }} className="chip-off h-8 text-[13px]">
          <PenLine className="h-3.5 w-3.5" /> Log manually
        </Link>
      </div>

      <div className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-4">
        {types.map((ty) => (
          <button key={ty.id} onClick={() => pickType(ty.id)} className={activeType === ty.id ? 'chip-on' : 'chip-off'}>
            <TypeMark typeId={ty.id} />
            {ty.name}
          </button>
        ))}
      </div>

      <div className="px-1">
        <div className="eyebrow mb-1.5">Project</div>
        <ProjectPicker value={activeProject} onChange={pickProject} typeId={activeType} onType={pickType} />
      </div>

      <HeroTile square className="flex min-h-[340px] flex-col items-center justify-center px-6 py-8 text-center">
        <p className="flex items-center gap-2 font-mono text-[10px] font-medium tracking-[0.06em] text-white/75 uppercase">
          {running && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />}
          {status} · {byId.get(activeType)?.name ?? ''}
        </p>
        {projectName && <p className="mt-1 max-w-full truncate text-sm font-medium text-white/90">{projectName}</p>}
        <div className={clsx('display mt-2 text-[88px] leading-none tracking-[-0.05em] transition-opacity', t && !running && 'opacity-60')}>
          {formatClock(elapsed)}
        </div>

        <div className="mt-9 flex items-center gap-7">
          {!t ? (
            <button
              onClick={() => timer.start(activeType, activeProject)}
              className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-basil-600 shadow-float transition active:scale-95"
              aria-label="Start"
            >
              <Play className="ml-1 h-8 w-8 fill-current" />
            </button>
          ) : (
            <>
              <span className={small}>
                <button onClick={() => confirm('Discard this session?') && timer.clear()} className={smallBtn} aria-label="Discard">
                  <Trash2 className="h-5 w-5" />
                </button>
                Discard
              </span>
              <button
                onClick={() => (running ? timer.pause() : timer.resume())}
                className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-basil-600 shadow-float transition active:scale-95"
                aria-label={running ? 'Pause' : 'Resume'}
              >
                {running ? <Pause className="h-8 w-8 fill-current" /> : <Play className="ml-1 h-8 w-8 fill-current" />}
              </button>
              <span className={small}>
                <button
                  onClick={() => {
                    timer.pause()
                    nav('/new', { state: { fromTimer: true } })
                  }}
                  className={smallBtn}
                  aria-label="Finish"
                >
                  <Square className="h-4 w-4 fill-current" />
                </button>
                Finish
              </span>
            </>
          )}
        </div>
      </HeroTile>

      <div className="grid grid-cols-2 gap-2">
        <div className="card p-4">
          <div className="eyebrow">Today</div>
          <div className="display mt-1 text-[28px] leading-tight">{formatDuration(todaySeconds + Math.floor(elapsed / 1000))}</div>
        </div>
        <div className="card p-4">
          <div className="eyebrow flex items-center gap-1">
            Day streak <Flame className={clsx('h-3 w-3', streaks.daily ? 'text-ember-500' : 'text-stone-300', streaks.activeToday && 'fill-ember-400')} />
          </div>
          <div className="display mt-1 text-[28px] leading-tight">
            {streaks.daily} {streaks.daily === 1 ? 'day' : 'days'}
          </div>
          <div className="text-[11px] text-stone-500">
            {streaks.activeToday ? 'Kept today' : streaks.daily ? 'Record today to keep it' : 'Start one today'}
          </div>
        </div>
      </div>
    </div>
  )
}
