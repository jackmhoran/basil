import clsx from 'clsx'
import { Home, Search, User } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router-dom'
import { useMe } from '../lib/auth'
import { useTypes } from '../lib/queries'
import { formatClock } from '../lib/time'
import { timer, useTimer } from '../lib/timer'

export function Logo({ className }: { className?: string }) {
  return (
    <span className={clsx('flex items-center gap-1.5 text-xl font-black tracking-tight text-basil-600', className)}>
      <svg viewBox="0 0 64 64" className="h-6 w-6">
        <rect width="64" height="64" rx="14" fill="currentColor" />
        <path d="M15 49C13 30 27 14 50 14c2 22-14 37-35 35z" fill="#fff" /><path d="M16 48L40 24" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      basil
    </span>
  )
}

function RecordIcon() {
  return (
    <span className="relative flex h-6 w-6 items-center justify-center">
      <span className="h-6 w-6 rounded-full border-[3px] border-current" />
      <span className="absolute h-2.5 w-2.5 rounded-full bg-current" />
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
      className="fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md items-center justify-between rounded-full bg-stone-900 px-4 py-2.5 text-white shadow-lg"
    >
      <span className="flex items-center gap-2 text-sm">
        <span className={clsx('h-2.5 w-2.5 rounded-full', t.runningSince ? 'animate-pulse bg-basil-400' : 'bg-amber-400')} />
        {byId.get(t.typeId)?.emoji} {t.runningSince ? 'Recording' : 'Paused'}
      </span>
      <span className="font-mono text-lg font-semibold tabular-nums">{formatClock(timer.elapsed(t))}</span>
    </Link>
  )
}

export function Layout() {
  const me = useMe()
  const tab = ({ isActive }: { isActive: boolean }) =>
    clsx('flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium', isActive ? 'text-basil-600' : 'text-stone-500')

  return (
    <div className="mx-auto min-h-dvh max-w-xl">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-stone-200 bg-white/90 px-4 backdrop-blur">
        <Link to="/">
          <Logo />
        </Link>
      </header>
      <main className="pb-36">
        <Outlet />
      </main>
      <TimerPill />
      <ScrollRestoration getKey={(loc) => loc.pathname} />
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white">
        <div className="mx-auto flex max-w-xl items-stretch">
          <NavLink to="/" end className={tab}>
            <Home className="h-6 w-6" /> Feed
          </NavLink>
          <NavLink to="/people" className={tab}>
            <Search className="h-6 w-6" /> People
          </NavLink>
          <NavLink to="/record" className={tab}>
            {({ isActive }) => (
              <>
                <span className={clsx(isActive ? 'text-basil-600' : 'text-basil-600')}>
                  <RecordIcon />
                </span>
                Record
              </>
            )}
          </NavLink>
          <NavLink to={`/u/${me.username}`} className={tab}>
            <User className="h-6 w-6" /> You
          </NavLink>
        </div>
      </nav>
    </div>
  )
}
