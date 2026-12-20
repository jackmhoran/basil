import clsx from 'clsx'
import { Bell, Home, PenLine, Plus, Search, Timer, UserRound } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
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
      className="hide-on-keyboard fixed inset-x-4 bottom-[calc(max(0.875rem,env(safe-area-inset-bottom))+5rem)] z-30 mx-auto flex max-w-sm items-center justify-between rounded-full bg-surface/90 py-1.5 pr-1.5 pl-4 shadow-float backdrop-blur-xl"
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

function AddMenuItem({
  to,
  icon,
  title,
  description,
  accent,
  onSelect,
}: {
  to: string
  icon: React.ReactNode
  title: string
  description: string
  accent?: boolean
  onSelect: () => void
}) {
  return (
    <li>
      <Link to={to} onClick={onSelect} className="flex items-center gap-3 rounded-tile p-2.5 transition hover:bg-stone-900/[0.04] active:bg-stone-900/[0.06]">
        <span className={clsx('flex h-10 w-10 shrink-0 items-center justify-center rounded-tile', accent ? 'bg-basil-50 text-basil-700' : 'bg-paper text-ink')}>{icon}</span>
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold">{title}</span>
          <span className="block truncate text-[13px] text-stone-500">{description}</span>
        </span>
      </Link>
    </li>
  )
}

/** The green plus at the end of the dock. Opens a small menu: start (or reopen) the timer, or log a past session by hand. */
function AddButton() {
  const t = useTimer()
  const loc = useLocation()
  const menuId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  // Tie "open" to the current location so any navigation closes the menu without an effect.
  const [openAt, setOpenAt] = useState<string | null>(null)
  const open = openAt === loc.key
  const close = () => setOpenAt(null)

  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpenAt(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpenAt(null)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={rootRef} className="shrink-0">
      {open && (
        <div
          id={menuId}
          className="absolute right-0 bottom-full mb-2.5 w-72 origin-bottom-right rounded-card bg-surface p-1.5 shadow-float transition duration-150 ease-out starting:translate-y-1 starting:scale-95 starting:opacity-0"
        >
          <ul>
            <AddMenuItem
              to="/record"
              accent
              onSelect={close}
              icon={<Timer className="h-5 w-5" strokeWidth={2} />}
              title={t ? 'Open timer' : 'Start timer'}
              description={t ? 'Back to your session in progress' : 'Time a session as you practice'}
            />
            <AddMenuItem to="/new" onSelect={close} icon={<PenLine className="h-5 w-5" strokeWidth={2} />} title="Log manually" description="Add a session you already did" />
          </ul>
        </div>
      )}
      <button
        ref={buttonRef}
        type="button"
        aria-label="Add"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpenAt(open ? null : loc.key)}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-basil-600 text-white shadow-glow transition hover:bg-basil-700 active:scale-95"
      >
        <Plus className={clsx('h-7 w-7 transition-transform duration-200', open && 'rotate-45')} strokeWidth={2.25} />
      </button>
    </div>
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
      <header className="sticky top-0 z-20 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between bg-paper/80 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150">
        <Link to="/">
          <Logo />
        </Link>
        <BellLink />
      </header>
      <main className="pb-44">
        <Outlet />
      </main>
      <TimerPill />
      <ScrollRestoration getKey={(loc) => loc.pathname} />
      <nav className="hide-on-keyboard fixed inset-x-0 bottom-[max(0.875rem,env(safe-area-inset-bottom))] z-30 px-4">
        <div className="relative mx-auto flex h-[68px] max-w-sm items-center rounded-full bg-surface/85 py-1.5 pr-1.5 pl-2 shadow-float backdrop-blur-xl backdrop-saturate-150">
          <DockLink to="/" end label="Feed">
            <Home className="h-[22px] w-[22px]" strokeWidth={2} />
          </DockLink>
          <DockLink to="/people" label="People">
            <Search className="h-[22px] w-[22px]" strokeWidth={2} />
          </DockLink>
          <DockLink to={`/u/${me.username}`} label="Your profile">
            <UserRound className="h-[22px] w-[22px]" strokeWidth={2} />
          </DockLink>
          <AddButton />
        </div>
      </nav>
    </div>
  )
}
