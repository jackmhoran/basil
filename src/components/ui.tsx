import clsx from 'clsx'
import { Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { avatarUrl } from '../lib/media'
import type { ProfileLite } from '../lib/types'

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx('animate-spin text-basil-600', className ?? 'h-6 w-6')} />
}

export function PageSpinner() {
  return (
    <div className="flex justify-center py-16">
      <Spinner />
    </div>
  )
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      {icon && <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-surface text-basil-600 shadow-card">{icon}</div>}
      <p className="font-display text-xl font-semibold tracking-tight">{title}</p>
      {children && <div className="mt-1.5 max-w-xs text-sm text-stone-500">{children}</div>}
    </div>
  )
}

export function Avatar({ profile, size = 40, link = false }: { profile: ProfileLite | null | undefined; size?: number; link?: boolean }) {
  const url = avatarUrl(profile?.avatar_path)
  const letter = (profile?.display_name || profile?.username || '?').charAt(0).toUpperCase()
  const el = url ? (
    <img src={url} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <div
      className="flex shrink-0 items-center justify-center rounded-full bg-basil-100 font-display font-semibold text-basil-800"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {letter}
    </div>
  )
  return link && profile ? <Link to={`/u/${profile.username}`}>{el}</Link> : el
}

export function displayName(p: ProfileLite | null | undefined) {
  return p?.display_name || p?.username || 'Someone'
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null
  return <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error instanceof Error ? error.message : String(error)}</p>
}

export function LoadMore({ hasNext, loading, onClick }: { hasNext: boolean; loading: boolean; onClick: () => void }) {
  if (!hasNext) return null
  return (
    <div className="flex justify-center py-4">
      <button className="btn-secondary" onClick={onClick} disabled={loading}>
        {loading ? <Spinner className="h-4 w-4" /> : null} Load more
      </button>
    </div>
  )
}
