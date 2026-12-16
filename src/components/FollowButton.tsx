import { useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { useState } from 'react'
import { setFollow } from '../lib/api'
import { invalidateFollows, useFollowStatus } from '../lib/follows'
import { useMe } from '../lib/auth'

/** Follow / Requested / Following. Private accounts get a request; tapping again cancels or unfollows. */
export function FollowButton({ profile, className, followBack = false }: { profile: { id: string; is_private?: boolean }; className?: string; followBack?: boolean }) {
  const me = useMe()
  const qc = useQueryClient()
  const status = useFollowStatus(profile.id)
  const [busy, setBusy] = useState(false)
  if (profile.id === me.id) return null

  async function toggle(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (status === 'accepted' && profile.is_private !== false && !confirm('Unfollow? You’ll need to request again to see their sessions.')) return
    setBusy(true)
    try {
      await setFollow(me.id, profile.id, status === 'none')
      await invalidateFollows(qc)
    } finally {
      setBusy(false)
    }
  }

  const label = status === 'accepted' ? 'Following' : status === 'pending' ? 'Requested' : followBack ? 'Follow back' : 'Follow'
  return (
    <button
      onClick={toggle}
      disabled={busy || status === undefined}
      className={clsx(status === 'none' ? 'btn-primary' : 'btn-secondary', 'btn-sm', className)}
      aria-label={status === 'pending' ? 'Requested, tap to cancel' : undefined}
    >
      {label}
    </button>
  )
}
