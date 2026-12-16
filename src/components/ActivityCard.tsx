import { Clock, Layers, Lock, MessageCircle } from 'lucide-react'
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
    <article className="card overflow-hidden" onClick={() => nav(`/a/${a.id}`)}>
      <div className="flex items-center gap-3 px-4 pt-4">
        <Avatar profile={a.profile} link />
        <div className="min-w-0 flex-1">
          <Link to={`/u/${a.profile.username}`} onClick={(e) => e.stopPropagation()} className="block truncate font-semibold">
            {displayName(a.profile)}
          </Link>
          <div className="flex items-center gap-1 text-xs text-stone-500">
            <span>{timeAgo(a.started_at)}</span>
            {a.visibility === 'private' && (
              <>
                <span>·</span>
                <Lock className="h-3 w-3" /> <span>Only you</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="px-4 pt-3">
        <h3 className="text-lg leading-snug font-bold">{a.title || 'Untitled session'}</h3>
        {a.description && <p className="mt-1 line-clamp-3 text-sm whitespace-pre-line text-stone-600">{a.description}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="flex items-center gap-1 font-medium">
            <span>{type?.emoji}</span> {type?.name}
          </span>
          <span className="flex items-center gap-1 font-medium">
            <Clock className="h-4 w-4 text-stone-400" /> {formatDuration(a.duration_seconds)}
          </span>
        </div>
        {a.activity_tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {a.activity_tags.map(({ tag }) => (
              <span key={tag.id} className="rounded-full bg-basil-50 px-2 py-0.5 text-xs font-medium text-basil-800">
                #{tag.name}
              </span>
            ))}
          </div>
        )}
      </div>

      {first && (
        <div className="relative mt-3">
          <MediaTile media={first} className="aspect-[4/3] w-full" />
          {a.media.length > 1 && (
            <span className="absolute top-2 right-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-xs font-medium text-white">
              <Layers className="h-3 w-3" /> {a.media.length}
            </span>
          )}
        </div>
      )}

      <div className="flex items-center gap-2 border-t border-stone-100 px-2 py-1.5">
        <SnapButton activity={a} />
        <Link
          to={`/a/${a.id}#comments`}
          onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-medium text-stone-500"
        >
          <MessageCircle className="h-5 w-5" /> {commentCount > 0 ? commentCount : 'Comment'}
        </Link>
      </div>
    </article>
  )
}
