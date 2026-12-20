import { useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useState } from 'react'
import { setSnap } from '../lib/api'
import { useMe } from '../lib/auth'
import { tapHaptic } from '../lib/native'
import type { Activity } from '../lib/types'

/** Finger snap: thumb pressed against the middle finger, other fingers curled, with spark lines. */
export function SnapIcon({ className }: { filled?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7.5 21.5v-3.2C5.6 17 4.5 15 4.5 12.8v-1a1.5 1.5 0 0 1 3 0" />
      <path d="M7.5 12V10a1.5 1.5 0 0 1 3 0v1.5" />
      <path d="M10.5 11V5.8a1.6 1.6 0 0 1 3-.8l.4.7" />
      <path d="M13.9 5.7l3.2 4.9c.6.9.8 2 .6 3l-.4 2.1a6 6 0 0 1-2.3 3.6v2.2" />
      <path d="M13.9 5.7c-.5 1.8-.3 3.6.7 5.3" />
      <path d="M15.5 2.6l.6-1.5M18.3 4.1l1.4-1M19.4 7.3H21" />
    </svg>
  )
}

/** onPage: sits on the paper page background (white pill) instead of inside a white card (paper pill). */
export function SnapButton({ activity, showCount = true, onPage = false }: { activity: Activity; showCount?: boolean; onPage?: boolean }) {
  const me = useMe()
  const qc = useQueryClient()
  const serverOn = activity.snaps.some((s) => s.user_id === me.id)
  const [on, setOn] = useState(serverOn)
  const [count, setCount] = useState(activity.snaps.length)
  const [pop, setPop] = useState(false)

  useEffect(() => {
    setOn(serverOn)
    setCount(activity.snaps.length)
  }, [serverOn, activity.snaps.length])

  async function toggle(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    const next = !on
    setOn(next)
    setCount((c) => c + (next ? 1 : -1))
    if (next) {
      setPop(true)
      tapHaptic()
      setTimeout(() => setPop(false), 300)
    }
    try {
      await setSnap(activity.id, me.id, next)
    } catch {
      setOn(!next)
      setCount((c) => c + (next ? -1 : 1))
    }
    void qc.invalidateQueries({ queryKey: ['activity', activity.id] })
    void qc.invalidateQueries({ queryKey: ['snappers', activity.id] })
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={clsx('flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition active:scale-95', on ? 'bg-basil-100 text-basil-800' : onPage ? 'bg-surface text-stone-700 shadow-card' : 'bg-paper text-stone-700')}
      aria-pressed={on}
      aria-label="Snap"
    >
      <SnapIcon className={clsx('h-4 w-4 transition-transform', pop && 'scale-125')} />
      {showCount && <span className="tabular-nums">{count > 0 ? count : 'Snap'}</span>}
    </button>
  )
}
