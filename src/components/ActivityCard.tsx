import { Layers, Lock, MessageCircle } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useTypes } from '../lib/queries'
import { formatDuration, timeAgo } from '../lib/time'
import type { Activity } from '../lib/types'
import { MediaTile } from './Media'
import { SnapButton } from './Snap'
import { Avatar, displayName } from './ui'

export function ActivityCard({ activity: a }: { activity: Activity }) {
  const { byId } = useTypes()
  const nav = useNavigate()
  const type = byId.get(a.type_id)
  const commentCount = a.comments[0]?.count ?? 0
  const first = a.media[0]

  return (
    <article className="card cursor-pointer overflow-hidden transition active:scale-[0.995]" onClick={() => nav(`/a/${a.id}`)}>
      <div className="flex items-center gap-3 px-4 pt-4">
        <Avatar profile={a.profile} link />
        <div className="min-w-0 flex-1">
          <Link to={`/u/${a.profile.username}`} onClick={(e) => e.stopPropagation()} className="block truncate text-[15px] font-semibold">
            {displayName(a.profile)}
          </Link>
          <div className="flex items-center gap-1.5 text-[13px] text-stone-500">
            <span>{timeAgo(a.started_at)}</span>
            {a.visibility === 'private' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-px text-[11px] font-medium text-stone-600">
                <Lock className="h-2.5 w-2.5" /> Only you
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="px-4 pt-3">
        <h3 className="text-[22px] leading-[1.15] font-semibold">{a.title || 'Untitled session'}</h3>
        {a.description && <p className="mt-1.5 line-clamp-3 text-[15px] leading-relaxed whitespace-pre-line text-stone-600">{a.description}</p>}

        <div className="mt-4 flex gap-8">
          <div>
            <div className="eyebrow">Time</div>
            <div className="display text-2xl">{formatDuration(a.duration_seconds)}</div>
          </div>
          <div>
            <div className="eyebrow">Type</div>
            <div className="display text-2xl">
              <span className="mr-1 text-xl">{type?.emoji}</span>
              {type?.name}
            </div>
          </div>
        </div>

        {a.activity_tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {a.activity_tags.map(({ tag }) => (
              <span key={tag.id} className="tag">
                #{tag.name}
              </span>
            ))}
          </div>
        )}
      </div>

      {first && (
        <div className="relative mx-3 mt-4 overflow-hidden rounded-tile">
          <MediaTile media={first} className="aspect-[4/3] w-full" />
          {a.media.length > 1 && (
            <span className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-full bg-ink/60 px-2 py-0.5 text-xs font-medium text-white backdrop-blur">
              <Layers className="h-3 w-3" /> {a.media.length}
            </span>
          )}
        </div>
      )}

      <div className="flex items-center gap-1 px-2 pt-2 pb-2">
        <SnapButton activity={a} />
        <Link
          to={`/a/${a.id}#comments`}
          onClick={(e) => e.stopPropagation()}
          className="flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-stone-500 transition hover:bg-stone-900/5"
        >
          <MessageCircle className="h-5 w-5" /> {commentCount > 0 ? commentCount : 'Comment'}
        </Link>
      </div>
    </article>
  )
}
