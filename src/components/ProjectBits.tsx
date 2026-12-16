import clsx from 'clsx'
import { ChevronRight, Folder } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDuration, timeAgo } from '../lib/time'
import type { Project, ProjectLite, ProjectSummary } from '../lib/types'
import { HeroTile, TypeMark } from './brand'

/** Totals for a project from its (visible) sessions. */
function summarize(project: Project, sessions: { started_at: string; duration_seconds: number }[]) {
  let seconds = 0
  let first: string | null = null
  let last: string | null = null
  for (const s of sessions) {
    seconds += s.duration_seconds
    if (!first || s.started_at < first) first = s.started_at
    if (!last || s.started_at > last) last = s.started_at
  }
  // A session can be logged with a date before the project existed, so "started" is whichever came first.
  const started = first && new Date(first) < new Date(project.created_at) ? first : project.created_at
  return { seconds, sessions: sessions.length, last, started }
}

/** "Mar 3", or "Mar 3, 2025" outside the current year. */
function fmtDay(iso: string) {
  const d = new Date(iso)
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  })
}

/** Small folder pill linking to a project. Safe inside clickable cards. */
export function ProjectPill({ project, size = 'sm', className }: { project: ProjectLite; size?: 'sm' | 'md'; className?: string }) {
  return (
    <Link
      to={`/p/${project.id}`}
      onClick={(e) => e.stopPropagation()}
      className={clsx(
        'inline-flex max-w-full items-center gap-1.5 rounded-full bg-paper font-medium text-stone-700 transition hover:bg-stone-100 active:scale-[0.97]',
        size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-[13px]',
        className,
      )}
    >
      <Folder className={clsx('shrink-0 text-stone-500', size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4')} strokeWidth={2} />
      <span className="truncate">{project.name}</span>
    </Link>
  )
}

/** A project in a list (Profile → Projects): type shape, name, sessions and last worked on, total time. */
export function ProjectCard({ project }: { project: ProjectSummary }) {
  const s = summarize(project, project.activities)
  return (
    <Link to={`/p/${project.id}`} className="card flex items-center gap-3 p-4 transition active:scale-[0.995]">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-tile bg-paper">
        <TypeMark typeId={project.type_id} className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[16px] leading-tight font-semibold tracking-[-0.02em]">{project.name}</div>
        <div className="mt-1 truncate text-xs text-stone-500">
          {s.sessions === 1 ? '1 session' : `${s.sessions} sessions`}
          {s.last && ` · ${timeAgo(s.last)}`}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className="display text-[22px] leading-none">{s.seconds ? formatDuration(s.seconds) : '–'}</div>
        <div className="eyebrow mt-1">Total</div>
      </div>
      <ChevronRight className="-mr-1 h-4 w-4 shrink-0 text-stone-300" />
    </Link>
  )
}

/** The project page's one green tile: total time, then sessions, last worked on and started on. */
export function ProjectHero({ project, sessions, className }: { project: Project; sessions: { started_at: string; duration_seconds: number }[]; className?: string }) {
  const s = summarize(project, sessions)
  const stats = [
    { label: 'Sessions', value: String(s.sessions) },
    { label: 'Last worked on', value: s.last ? timeAgo(s.last) : '–' },
    { label: 'Started', value: fmtDay(s.started) },
  ]
  return (
    <HeroTile className={clsx('p-4', className)}>
      <span className="font-mono text-[10px] font-medium tracking-[0.06em] text-white/75 uppercase">Total time</span>
      <div className="display mt-3 text-[56px] leading-[0.9] tracking-[-0.05em]">{s.seconds ? formatDuration(s.seconds) : '0m'}</div>
      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/15 pt-3">
        {stats.map((st) => (
          <div key={st.label} className="min-w-0">
            <div className="display truncate text-lg leading-tight">{st.value}</div>
            <div className="truncate text-[11px] text-white/70">{st.label}</div>
          </div>
        ))}
      </div>
    </HeroTile>
  )
}
