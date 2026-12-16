import clsx from 'clsx'
import { Home, Search } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router-dom'
import { useMe } from '../lib/auth'
import { logoGeometry } from './logoGeometry'
import { Avatar } from './ui'
import { useTypes } from '../lib/queries'
import { formatClock } from '../lib/time'
import { timer, useTimer } from '../lib/timer'

/** The Basil mark: a circle with a leaf cut out of it. Drawn in currentColor; the cutout is transparent. */
export function LogoMark({ className }: { className?: string }) {
  const id = 'logo-' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const g = logoGeometry
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
        <rect width="100" height="100" fill="#fff" />
        <path d={g.leaf} fill="#000" />
        <line {...{ x1: g.stem.x1, y1: g.stem.y1, x2: g.stem.x2, y2: g.stem.y2 }} stroke="#000" strokeWidth={g.stem.width} strokeLinecap="round" />
        <line {...{ x1: g.vein.x1, y1: g.vein.y1, x2: g.vein.x2, y2: g.vein.y2 }} stroke="#fff" strokeWidth={g.vein.width} strokeLinecap="round" />
      </mask>
      <circle cx={g.circle.cx} cy={g.circle.cy} r={g.circle.r} fill="currentColor" mask={`url(#${id})`} />
    </svg>
  )
}

export function Logo({ className, large = false }: { className?: string; large?: boolean }) {
  return (
    <span className={clsx('flex items-center gap-1 font-display font-bold tracking-[-0.04em] text-basil-600', large ? 'text-3xl' : 'text-xl', className)} aria-label="Basil">
      <LogoMark className="h-[1.3em] w-[1.3em]" />
      <span aria-hidden="true">basil</span>
    </span>
  )
}

function TimerPill() {
  const t = useTimer()
  const { byId } = useTypes()
  const [, tick] = useState(0)
  const loc = useLocation()
  useEffect(() => {
    if (!t?.runningSince) return
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [t?.runningSince])
  if (!t || loc.pathname === '/record' || loc.pathname === '/new') return null
  return (
    <Link
      to="/record"
      className="fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-sm items-center justify-between rounded-full bg-surface py-2 pr-2 pl-4 shadow-float"
    >
      <span className="flex items-center gap-2 text-sm font-medium">
        <span className="relative flex h-2.5 w-2.5">
          {t.runningSince && <span className="absolute inset-0 animate-ping rounded-full bg-basil-400 opacity-60" />}
          <span className={clsx('relative h-2.5 w-2.5 rounded-full', t.runningSince ? 'bg-basil-500' : 'bg-ember-400')} />
        </span>
        {byId.get(t.typeId)?.emoji} {t.runningSince ? 'Recording' : 'Paused'}
      </span>
      <span className="display rounded-full bg-ink px-3 py-1 text-lg text-paper">{formatClock(timer.elapsed(t))}</span>
    </Link>
  )
}

function DockLink({ to, end, label, children }: { to: string; end?: boolean; label: string; children: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      end={end}
      aria-label={label}
      className={({ isActive }) =>
        clsx('relative flex h-12 flex-1 items-center justify-center transition-colors', isActive ? 'text-paper' : 'text-stone-400 hover:text-stone-200')
      }
    >
      {({ isActive }) => (
        <>
          {children}
          <span className={clsx('absolute bottom-1 h-1 w-1 rounded-full bg-basil-400 transition-opacity', isActive ? 'opacity-100' : 'opacity-0')} />
        </>
      )}
    </NavLink>
  )
}

export function Layout() {
  const me = useMe()
  return (
    <div className="mx-auto min-h-dvh max-w-xl">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between bg-paper/80 px-4 backdrop-blur-xl backdrop-saturate-150">
        <Link to="/">
          <Logo />
        </Link>
      </header>
      <main className="pb-40">
        <Outlet />
      </main>
      <TimerPill />
      <ScrollRestoration getKey={(loc) => loc.pathname} />
      <nav className="fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 px-4">
        <div className="mx-auto flex max-w-sm items-center gap-2.5">
          <div className="flex h-16 flex-1 items-center rounded-full bg-ink/95 px-3 shadow-float backdrop-blur-xl">
            <DockLink to="/" end label="Feed">
              <Home className="h-[22px] w-[22px]" strokeWidth={2.2} />
            </DockLink>
            <DockLink to="/people" label="People">
              <Search className="h-[22px] w-[22px]" strokeWidth={2.2} />
            </DockLink>
            <DockLink to={`/u/${me.username}`} label="Your profile">
              <span className="rounded-full ring-2 ring-current ring-offset-2 ring-offset-ink">
                <Avatar profile={me} size={22} />
              </span>
            </DockLink>
          </div>
          <NavLink
            to="/record"
            aria-label="Record"
            className={({ isActive }) =>
              clsx(
                'flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-basil-500 text-white shadow-glow transition active:scale-95',
                isActive && 'bg-basil-600',
              )
            }
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full border-[2.5px] border-white">
              <span className="h-3 w-3 rounded-full bg-white" />
            </span>
          </NavLink>
        </div>
      </nav>
    </div>
  )
}
