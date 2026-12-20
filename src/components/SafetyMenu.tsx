import { Ban, Flag, MoreHorizontal } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useBlock } from '../lib/safety'
import type { ProfileLite } from '../lib/types'
import { ReportSheet } from './ReportSheet'
import { ErrorNote } from './ui'

const ITEM = 'flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-medium disabled:opacity-40'

/** The ⋯ button on someone else's profile or session: Report and Block. Blocking goes back to the feed. */
export function SafetyMenu({
  kind,
  targetId,
  person,
  className = 'icon-btn',
}: {
  kind: 'activity' | 'profile'
  targetId: string
  person: Pick<ProfileLite, 'id' | 'username'>
  className?: string
}) {
  const nav = useNavigate()
  const { block, busy, error } = useBlock()
  const [open, setOpen] = useState(false)
  const [reporting, setReporting] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menuId = useId()
  // The page we're on is theirs and is about to disappear.
  const leave = () => void nav('/', { replace: true })

  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      trigger.current?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={root} className="relative shrink-0">
      <button
        ref={trigger}
        type="button"
        className={className}
        aria-label="More"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen(!open)}
      >
        <MoreHorizontal className="h-5 w-5" />
      </button>
      {open && (
        <div id={menuId} className="absolute right-0 z-20 mt-1 w-56 overflow-hidden rounded-2xl bg-surface p-1 shadow-float">
          <button
            type="button"
            className={`${ITEM} hover:bg-stone-100`}
            onClick={() => {
              setOpen(false)
              setReporting(true)
            }}
          >
            <Flag className="h-4 w-4 shrink-0" /> {kind === 'activity' ? 'Report session' : 'Report account'}
          </button>
          <button type="button" className={`${ITEM} text-red-600 hover:bg-red-50`} disabled={busy} onClick={() => void block(person, leave)}>
            <Ban className="h-4 w-4 shrink-0" /> <span className="truncate">Block @{person.username}</span>
          </button>
          <ErrorNote error={error} />
        </div>
      )}
      {reporting && (
        <ReportSheet
          kind={kind}
          targetId={targetId}
          person={person}
          onBlocked={leave}
          onClosed={() => {
            setReporting(false)
            trigger.current?.focus()
          }}
        />
      )}
    </div>
  )
}
