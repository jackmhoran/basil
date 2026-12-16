import { Lock, MessageCircle } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { formatDuration, timeAgo } from '../lib/time'
import type { Activity } from '../lib/types'
import { TypeLabel } from './brand'
import { AudioPlayer, MediaTile } from './Media'
import { ProjectPill } from './ProjectBits'
import { ShareButton } from './Share'
import { SnapButton } from './Snap'
import { Avatar, displayName } from './ui'

/**
 * A post in the feed. The layout adapts to what was posted:
 * - no media      → the time is the headline (big number)
 * - one photo/video → stats, then the photo inset
 * - one audio clip  → stats, then an inline waveform player
 * - several items   → stats, then a scrollable media strip
 *
 * `hideProject` drops the project pill, e.g. on the project's own page.
 */
export function ActivityCard({ activity: a, hideProject = false }: { activity: Activity; hideProject?: boolean }) {
  const nav = useNavigate()
  const commentCount = a.comments[0]?.count ?? 0
  const media = a.media
  const single = media.length === 1 ? media[0] : null
  const project = !hideProject && a.project ? <ProjectPill project={a.project} className="mt-2" /> : null
  const tags = a.activity_tags.length > 0 && (
    <div className="flex flex-wrap gap-1.5">
      {a.activity_tags.map(({ tag }) => (
        <span key={tag.id} className="tag">
          #{tag.name}
        </span>
      ))}
    </div>
  )

  return (
    <article className="card cursor-pointer p-4 transition active:scale-[0.995]" onClick={() => nav(`/a/${a.id}`)}>
      <header className="flex items-center gap-2.5">
        <Avatar profile={a.profile} link size={32} />
        <div className="min-w-0 flex-1 leading-tight">
          <Link to={`/u/${a.profile.username}`} onClick={(e) => e.stopPropagation()} className="block truncate text-sm font-semibold">
            {displayName(a.profile)}
          </Link>
          <div className="flex items-center gap-1.5 text-xs text-stone-500">
            {timeAgo(a.started_at)}
            {a.visibility === 'private' && (
              <span className="inline-flex items-center gap-1">
                · <Lock className="h-3 w-3" /> Only you
              </span>
            )}
          </div>
        </div>
        <TypeLabel typeId={a.type_id} className="rounded-full bg-paper px-2.5 py-1 text-xs font-medium" />
      </header>

      {media.length === 0 ? (
        <>
          <div className="display mt-4 text-[52px] leading-[0.9]">{formatDuration(a.duration_seconds)}</div>
          <h3 className="mt-2.5 font-sans text-[17px] leading-snug font-semibold tracking-[-0.02em]">{a.title || 'Untitled session'}</h3>
          {project}
          {a.description && <p className="mt-1 line-clamp-3 text-sm leading-relaxed whitespace-pre-line text-stone-500">{a.description}</p>}
          {tags && <div className="mt-3">{tags}</div>}
        </>
      ) : (
        <>
          <h3 className="mt-3 font-sans text-[17px] leading-snug font-semibold tracking-[-0.02em]">{a.title || 'Untitled session'}</h3>
          {project}
          {a.description && <p className="mt-1 line-clamp-2 text-sm leading-relaxed whitespace-pre-line text-stone-500">{a.description}</p>}
          <div className="mt-3 flex items-end gap-6">
            <div>
              <div className="eyebrow">Time</div>
              <div className="display text-[24px] leading-tight">{formatDuration(a.duration_seconds)}</div>
            </div>
            {media.length > 1 && (
              <div>
                <div className="eyebrow">Items</div>
                <div className="display text-[24px] leading-tight">{media.length}</div>
              </div>
            )}
            {tags && <div className="mb-1 min-w-0 flex-1">{tags}</div>}
          </div>

          {single?.kind === 'audio' && <AudioPlayer media={single} className="mt-3" />}
          {single && single.kind !== 'audio' && (
            <div className="mt-3 overflow-hidden rounded-tile">
              <MediaTile media={single} className="aspect-[4/3] w-full" />
            </div>
          )}
          {media.length > 1 && (
            <div className="no-scrollbar -mx-4 mt-3 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4" onClick={(e) => e.stopPropagation()}>
              {media.map((m) => (
                <Link key={m.id} to={`/a/${a.id}`} className="shrink-0 snap-start overflow-hidden rounded-tile">
                  <MediaTile media={m} className={m.kind === 'audio' ? 'h-36 w-20' : 'h-36 w-36'} />
                </Link>
              ))}
            </div>
          )}
        </>
      )}

      <footer className="mt-4 flex items-center gap-1.5">
        <SnapButton activity={a} />
        <Link
          to={`/a/${a.id}#comments`}
          onClick={(e) => e.stopPropagation()}
          className="flex h-9 items-center gap-1.5 rounded-full bg-paper px-3 text-[13px] font-medium text-stone-700 transition active:scale-95"
        >
          <MessageCircle className="h-4 w-4" /> {commentCount > 0 ? commentCount : 'Comment'}
        </Link>
        {a.visibility !== 'private' && (
          <ShareButton
            path={`/a/${a.id}`}
            title={a.title || 'Untitled session'}
            text={`${displayName(a.profile)}'s session on Basil`}
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-full bg-paper text-stone-700 transition active:scale-95"
          />
        )}
      </footer>
    </article>
  )
}
