import { useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { Bell, Check, MessageCircle, UserPlus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BackButton } from '../components/BackButton'
import { FollowButton } from '../components/FollowButton'
import { PushOptIn } from '../components/PushOptIn'
import { invalidateFollows, useFollowStatus } from '../lib/follows'
import { SnapIcon } from '../components/Snap'
import { Avatar, displayName, Empty, ErrorNote, PageSpinner } from '../components/ui'
import { acceptFollower, fetchNotifications, markNotificationsRead, removeFollower } from '../lib/api'
import { useMe } from '../lib/auth'
import { clearBadge } from '../lib/push'
import { timeAgo } from '../lib/time'
import type { AppNotification, NotificationKind } from '../lib/types'

const BADGE: Record<NotificationKind, { cls: string; icon: React.ReactNode }> = {
  snap: { cls: 'bg-basil-600', icon: <SnapIcon className="h-3 w-3" /> },
  comment: { cls: 'bg-cobalt', icon: <MessageCircle className="h-3 w-3" strokeWidth={2.5} /> },
  follow: { cls: 'bg-ochre', icon: <UserPlus className="h-3 w-3" strokeWidth={2.5} /> },
  follow_request: { cls: 'bg-ochre', icon: <UserPlus className="h-3 w-3" strokeWidth={2.5} /> },
  follow_accept: { cls: 'bg-basil-600', icon: <Check className="h-3 w-3" strokeWidth={3} /> },
}

function ActorAvatar({ n }: { n: AppNotification }) {
  const badge = BADGE[n.kind]
  return (
    <span className="relative shrink-0">
      <Avatar profile={n.actor} size={40} />
      <span className={clsx('absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full text-white ring-2 ring-surface', badge.cls)}>{badge.icon}</span>
    </span>
  )
}

function RequestRow({ n }: { n: AppNotification }) {
  const me = useMe()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  async function act(accept: boolean) {
    setBusy(true)
    try {
      if (accept) await acceptFollower(me.id, n.actor.id)
      else await removeFollower(me.id, n.actor.id)
      await invalidateFollows(qc)
    } finally {
      setBusy(false)
    }
  }
  return (
    <li className="flex items-start gap-3 px-4 py-3.5">
      <Link to={`/u/${n.actor.username}`}>
        <ActorAvatar n={n} />
      </Link>
      <div className="min-w-0 flex-1 text-[15px] leading-snug">
        <Link to={`/u/${n.actor.username}`} className="block">
          <span className="font-semibold">{displayName(n.actor)}</span> wants to follow you
          <span className="mt-1 block truncate font-mono text-[11px] text-stone-500">
            @{n.actor.username} · {timeAgo(n.created_at)}
          </span>
        </Link>
        <div className="mt-2.5 flex gap-2">
          <button className="btn-primary btn-sm flex-1" disabled={busy} onClick={() => act(true)}>
            Accept
          </button>
          <button className="btn-secondary btn-sm flex-1" disabled={busy} onClick={() => act(false)}>
            Decline
          </button>
        </div>
      </div>
    </li>
  )
}

function Row({ n, unread }: { n: AppNotification; unread: boolean }) {
  const followStatus = useFollowStatus(n.actor.id)
  const who = <span className="font-semibold">{displayName(n.actor)}</span>
  const title = n.activity?.title || 'Untitled session'
  const to = n.activity && (n.kind === 'snap' || n.kind === 'comment') ? `/a/${n.activity.id}` : `/u/${n.actor.username}`
  // Keep the button after tapping so it reads "Requested" (or Following, for public accounts) instead of vanishing.
  const [tapped, setTapped] = useState(false)
  const showFollowBack = n.kind === 'follow' && (followStatus === 'none' || followStatus === 'pending' || (tapped && followStatus === 'accepted'))
  return (
    <li className={clsx('relative', unread && 'bg-basil-50/60')}>
      <Link to={to} className={clsx('flex items-start gap-3 px-4 py-3.5', showFollowBack && 'pr-32')}>
        <ActorAvatar n={n} />
        <span className="min-w-0 flex-1 text-[15px] leading-snug">
          {n.kind === 'snap' && (
            <>
              {who} snapped <span className="font-medium">{title}</span>
            </>
          )}
          {n.kind === 'comment' && (
            <>
              {who} commented on <span className="font-medium">{title}</span>
              {n.comment && <span className="mt-1.5 line-clamp-2 rounded-tile bg-paper px-3 py-2 text-sm text-stone-700">{n.comment.body}</span>}
            </>
          )}
          {n.kind === 'follow' && <>{who} started following you</>}
          {n.kind === 'follow_accept' && <>{who} accepted your follow request</>}
          <span className="mt-1 block font-mono text-[11px] text-stone-500">{timeAgo(n.created_at)}</span>
        </span>
        {unread && !showFollowBack && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-basil-600" aria-label="New" />}
      </Link>
      {showFollowBack && (
        <span className="absolute top-1/2 right-4 -translate-y-1/2">
          <span onClickCapture={() => setTapped(true)}>
            <FollowButton profile={n.actor} followBack />
          </span>
        </span>
      )}
    </li>
  )
}

export function Notifications() {
  const me = useMe()
  const qc = useQueryClient()
  const list = useQuery({ queryKey: ['notifications', 'list', me.id], queryFn: () => fetchNotifications(me.id) })

  // Remember what was unread when the page opened, so it stays highlighted after we mark it read.
  const [fresh, setFresh] = useState<Set<number> | null>(null)
  const marked = useRef(false)
  useEffect(() => {
    if (!list.data || marked.current) return
    marked.current = true
    const unread = list.data.filter((n) => !n.read_at).map((n) => n.id)
    setFresh(new Set(unread))
    void clearBadge()
    if (unread.length)
      void markNotificationsRead(me.id).then(() => {
        qc.setQueryData(['notifications', 'unread', me.id], 0)
      })
  }, [list.data, me.id, qc])

  if (list.isPending) return <PageSpinner />
  const items = list.data ?? []
  const requests = items.filter((n) => n.kind === 'follow_request')
  const rest = items.filter((n) => n.kind !== 'follow_request')
  const isNew = (n: AppNotification) => fresh?.has(n.id) ?? !n.read_at
  const groups = [
    { label: 'New', items: rest.filter(isNew) },
    { label: 'Earlier', items: rest.filter((n) => !isNew(n)) },
  ].filter((g) => g.items.length)

  return (
    <div className="px-3 pt-1 pb-4">
      <BackButton />
      <h1 className="mt-1 px-1 pb-3 text-[26px] font-semibold">Notifications</h1>
      <PushOptIn className="mb-4" />
      <ErrorNote error={list.error} />
      {!items.length && !list.error && (
        <Empty icon={<Bell className="h-7 w-7" />} title="All quiet">
          Follow requests, snaps and comments show up here.
        </Empty>
      )}
      <div className="space-y-4">
        {requests.length > 0 && (
          <section>
            <h2 className="eyebrow flex items-center gap-2 px-1 pb-2">
              Follow requests <span className="rounded-full bg-ochre px-1.5 py-px text-[10px] text-white">{requests.length}</span>
            </h2>
            <ul className="card divide-y divide-stone-200/70 overflow-hidden">
              {requests.map((n) => (
                <RequestRow key={n.id} n={n} />
              ))}
            </ul>
          </section>
        )}
        {groups.map((g) => (
          <section key={g.label}>
            <h2 className="eyebrow px-1 pb-2">{g.label}</h2>
            <ul className="card divide-y divide-stone-200/70 overflow-hidden">
              {g.items.map((n) => (
                <Row key={n.id} n={n} unread={isNew(n)} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
