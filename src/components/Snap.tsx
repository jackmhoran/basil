import { useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useEffect, useState } from 'react'
import { setSnap } from '../lib/api'
import { useMe } from '../lib/auth'
import type { Activity } from '../lib/types'

/** Two-finger "snap" glyph. */
export function SnapIcon({ filled, className }: { filled?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path
        d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5V4.5a1.5 1.5 0 0 1 3 0V11m0-4.5a1.5 1.5 0 0 1 3 0V13c0 4-2.5 7-6.5 7S5 17.5 5 14.5c0-1.2.5-2 1.5-2.5L8 11"
        fill={filled ? 'currentColor' : 'none'}
        fillOpacity={filled ? 0.2 : 0}
      />
      <path d="M19 3.5l1.5-1.5M20.5 7H22M17.5 1.5V0" />
    </svg>
  )
}

export function SnapButton({ activity, showCount = true }: { activity: Activity; showCount?: boolean }) {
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
      className={clsx('flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition active:scale-95', on ? 'bg-basil-100 text-basil-800' : 'bg-paper text-stone-700')}
      aria-pressed={on}
      aria-label="Snap"
    >
      <SnapIcon filled={on} className={clsx('h-4 w-4 transition-transform', pop && 'scale-125')} />
      {showCount && <span className="tabular-nums">{count > 0 ? count : 'Snap'}</span>}
    </button>
  )
}
