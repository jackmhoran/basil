import clsx from 'clsx'
import type { ReactNode } from 'react'
import { useTypes } from '../lib/queries'

/**
 * Activity types are marked with simple Bauhaus shapes instead of emoji.
 * Each type gets one shape and one color; unknown types fall back to "other".
 */
const MARKS: Record<string, { color: string; shape: ReactNode }> = {
  music: { color: 'var(--color-basil-600)', shape: <circle cx="8" cy="8" r="7" /> },
  writing: { color: 'var(--color-ochre)', shape: <rect x="1.5" y="1.5" width="13" height="13" /> },
  drawing: { color: 'var(--color-ember-500)', shape: <path d="M8 1 15.2 14.5H.8Z" /> },
  painting: { color: 'var(--color-cobalt)', shape: <path d="M.8 12.5a7.2 7.2 0 0 1 14.4 0Z" /> },
  film: { color: 'var(--color-ink)', shape: <circle cx="8" cy="8" r="5.4" fill="none" stroke="currentColor" strokeWidth="3.2" /> },
  photography: { color: 'var(--color-cobalt)', shape: <path d="M8 .6 15.4 8 8 15.4.6 8Z" /> },
  design: { color: 'var(--color-ochre)', shape: <path d="M1.5 14.5V1.5a13 13 0 0 1 13 13Z" /> },
  dance: { color: 'var(--color-basil-600)', shape: <rect x=".8" y="4.4" width="14.4" height="7.2" rx="3.6" /> },
  craft: { color: 'var(--color-ember-500)', shape: <path d="M5.8 1h4.4v4.8H15v4.4h-4.8V15H5.8v-4.8H1V5.8h4.8Z" /> },
  other: { color: 'var(--color-stone-400)', shape: <path d="M8 0l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" /> },
}

export function typeColor(typeId: string | null | undefined) {
  return (MARKS[typeId ?? ''] ?? MARKS.other).color
}

export function TypeMark({ typeId, className }: { typeId: string | null | undefined; className?: string }) {
  const m = MARKS[typeId ?? ''] ?? MARKS.other
  return (
    <svg viewBox="0 0 16 16" className={clsx('inline-block shrink-0', className ?? 'h-2.5 w-2.5')} style={{ color: m.color }} fill="currentColor" aria-hidden="true">
      {m.shape}
    </svg>
  )
}

/** Shape + name, e.g. for chips and card headers. */
export function TypeLabel({ typeId, className }: { typeId: string; className?: string }) {
  const { byId } = useTypes()
  return (
    <span className={clsx('inline-flex items-center gap-1.5', className)}>
      <TypeMark typeId={typeId} />
      {byId.get(typeId)?.name ?? typeId}
    </span>
  )
}

/** The one loud green tile per screen. Faint Bauhaus shapes sit behind the content. */
export function HeroTile({ className, square = false, children }: { className?: string; square?: boolean; children: ReactNode }) {
  return (
    <section className={clsx('hero', className)}>
      <span aria-hidden="true" className="absolute -top-14 -right-12 -z-10 h-44 w-44 rounded-full bg-white/[0.06]" />
      {square && <span aria-hidden="true" className="absolute -bottom-8 -left-6 -z-10 h-24 w-24 bg-black/[0.08]" />}
      {children}
    </section>
  )
}
