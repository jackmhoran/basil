import clsx from 'clsx'
import { Bell, Home, Search, UserRound } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router-dom'
import { useMe } from '../lib/auth'
import { logoGeometry } from './logoGeometry'
import { TypeMark } from './brand'
import { formatClock } from '../lib/time'
import { timer, useTimer } from '../lib/timer'
import { useUnreadCount } from '../lib/queries'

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
      className="fixed inset-x-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-sm items-center justify-between rounded-full bg-surface/90 py-1.5 pr-1.5 pl-4 shadow-float backdrop-blur-xl"
    >
      <span className="flex items-center gap-2 text-sm font-medium">
        <span className="relative flex h-2.5 w-2.5">
          {t.runningSince && <span className="absolute inset-0 animate-ping rounded-full bg-basil-400 opacity-60" />}
          <span className={clsx('relative h-2.5 w-2.5 rounded-full', t.runningSince ? 'bg-basil-500' : 'bg-ember-400')} />
        </span>
        <TypeMark typeId={t.typeId} />
        {t.runningSince ? 'Recording' : 'Paused'}
      </span>
      <span className="display rounded-full bg-basil-600 px-3 py-1 text-lg text-white">{formatClock(timer.elapsed(t))}</span>
    </Link>
  )
}

function DockLink({ to, end, label, children }: { to: string; end?: boolean; label: string; children: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      end={end}
      aria-label={label}
      className={({ isActive }) => clsx('flex h-full flex-1 items-center justify-center transition-colors', isActive ? 'text-ink' : 'text-stone-400 hover:text-stone-600')}
    >
      {children}
    </NavLink>
  )
}

function BellLink() {
  const unread = useUnreadCount().data ?? 0
  return (
    <NavLink
      to="/notifications"
      aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
      className={({ isActive }) => clsx('icon-btn relative bg-surface shadow-card', isActive ? 'text-ink' : 'text-stone-600')}
    >
      <Bell className="h-[18px] w-[18px]" strokeWidth={2} />
      {unread > 0 && (
        <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-basil-600 px-1 font-mono text-[10px] font-semibold text-white ring-2 ring-paper">
          {unread > 9 ? '9+' : unread}
        </span>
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
        <BellLink />
      </header>
      <main className="pb-40">
        <Outlet />
      </main>
      <TimerPill />
      <ScrollRestoration getKey={(loc) => loc.pathname} />
      <nav className="fixed inset-x-0 bottom-[max(0.875rem,env(safe-area-inset-bottom))] z-30 px-4">
        <div className="mx-auto flex max-w-sm items-center gap-2">
          <div className="flex h-14 flex-1 items-center rounded-full bg-surface/85 px-2 shadow-float backdrop-blur-xl backdrop-saturate-150">
            <DockLink to="/" end label="Feed">
              <Home className="h-[22px] w-[22px]" strokeWidth={2} />
            </DockLink>
            <DockLink to="/people" label="People">
              <Search className="h-[22px] w-[22px]" strokeWidth={2} />
            </DockLink>
            <DockLink to={`/u/${me.username}`} label="Your profile">
              <UserRound className="h-[22px] w-[22px]" strokeWidth={2} />
            </DockLink>
          </div>
          <NavLink
            to="/record"
            aria-label="Record"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-basil-600 shadow-glow transition active:scale-95"
          >
            <span className="h-4 w-4 rounded-full bg-white" />
          </NavLink>
        </div>
      </nav>
    </div>
  )
}
