import { TypeLabel } from '../components/brand'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Calendar, Clock, Lock, MessageCircle, MoreHorizontal, Pencil, SearchX, Send, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { MediaFull } from '../components/Media'
import { ProjectPill } from '../components/ProjectBits'
import { BackButton } from '../components/BackButton'
import { FollowButton } from '../components/FollowButton'
import { useFollowStatus } from '../lib/follows'
import { ReportSheet } from '../components/ReportSheet'
import { SafetyMenu } from '../components/SafetyMenu'
import { ShareButton } from '../components/Share'
import { SnapButton } from '../components/Snap'
import { Avatar, displayName, Empty, ErrorNote, PageSpinner } from '../components/ui'
import { addComment, deleteActivity, deleteComment, fetchActivity, fetchActivityOwner, fetchComments, fetchSnappers } from '../lib/api'
import { useMe } from '../lib/auth'
import { formatDateTime, formatDuration, timeAgo } from '../lib/time'
import type { Activity, Comment } from '../lib/types'

export function ActivityDetail() {
  const { id } = useParams()
  const q = useQuery({ queryKey: ['activity', id], queryFn: () => fetchActivity(id!) })
  if (q.isPending) return <PageSpinner />
  if (q.error) return <ErrorNote error={q.error} />
  if (!q.data) return <Hidden id={id!} />
  return <Detail a={q.data} />
}

/** A link to a session you can't see: say whose it is and offer a follow request. */
function Hidden({ id }: { id: string }) {
  const owner = useQuery({ queryKey: ['activityOwner', id], queryFn: () => fetchActivityOwner(id) })
  const status = useFollowStatus(owner.data?.id ?? '')
  if (owner.isPending) return <PageSpinner />
  if (!owner.data) return <Empty icon={<SearchX className="h-7 w-7" />} title="Session not found">It may have been deleted.</Empty>
  const p = owner.data
  return (
    <div className="px-3 pt-2">
      <BackButton />
      <div className="card mt-2 flex flex-col items-center px-6 py-10 text-center">
        <Avatar profile={p} size={64} link />
        <Link to={`/u/${p.username}`} className="mt-3 text-lg font-semibold">
          {displayName(p)}
        </Link>
        <p className="font-mono text-[11px] text-stone-500">@{p.username}</p>
        <p className="mt-4 flex items-center gap-1.5 text-sm font-medium text-ink">
          <Lock className="h-4 w-4 text-stone-400" /> This session is private
        </p>
        <p className="mt-1 max-w-64 text-sm text-stone-500">
          {status === 'pending'
            ? 'Request sent. You’ll be able to open it once they accept.'
            : status === 'accepted'
              ? 'They’ve kept this one to themselves.'
              : 'Follow them to see their sessions. They’ll get a request.'}
        </p>
        {status !== 'accepted' && <FollowButton profile={p} className="mt-5 min-w-32" />}
      </div>
    </div>
  )
}

function Detail({ a }: { a: Activity }) {
  const me = useMe()
  const nav = useNavigate()
  const qc = useQueryClient()
  const mine = a.user_id === me.id
  const [menu, setMenu] = useState(false)
  const [slide, setSlide] = useState(0)
  const strip = useRef<HTMLDivElement>(null)

  const del = useMutation({
    mutationFn: () => deleteActivity(a),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['activities'] })
      await qc.invalidateQueries({ queryKey: ['stats'] })
      void qc.invalidateQueries({ queryKey: ['projects'] })
      void qc.invalidateQueries({ queryKey: ['projectMedia'] })
      nav(`/u/${me.username}`, { replace: true })
    },
  })

  return (
    <div>
      <div className="px-4 pt-2">
        <BackButton />
      </div>
      <div className="flex items-center gap-3 px-4 pt-2">
        <Avatar profile={a.profile} link size={44} />
        <div className="min-w-0 flex-1">
          <Link to={`/u/${a.profile.username}`} className="block truncate font-semibold">
            {displayName(a.profile)}
          </Link>
          <div className="text-xs text-stone-500">@{a.profile.username}</div>
        </div>
        {a.visibility === 'public' && (
          <ShareButton path={`/a/${a.id}`} title={a.title || 'Untitled session'} text={`${displayName(a.profile)}'s session on Basil`} className="icon-btn" />
        )}
        {!mine && <SafetyMenu kind="activity" targetId={a.id} person={a.profile} />}
        {mine && (
          <div className="relative">
            <button className="icon-btn" onClick={() => setMenu(!menu)} aria-label="More">
              <MoreHorizontal className="h-5 w-5" />
            </button>
            {menu && (
              <div className="absolute right-0 z-10 mt-1 w-44 overflow-hidden rounded-2xl bg-surface p-1 shadow-float">
                <Link to={`/a/${a.id}/edit`} className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-stone-100">
                  <Pencil className="h-4 w-4" /> Edit
                </Link>
                <button
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50"
                  onClick={() => confirm('Delete this activity? This cannot be undone.') && del.mutate()}
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="px-4 pt-4">
        <h1 className="text-[30px] leading-[1.1] font-semibold">{a.title || 'Untitled session'}</h1>
        {a.project && <ProjectPill project={a.project} size="md" className="mt-2.5" />}
        <div className="card mt-4 grid grid-cols-3 divide-x divide-stone-200/70 py-3">
          <Stat label="Type" value={<TypeLabel typeId={a.type_id} />} />
          <Stat label="Time" value={formatDuration(a.duration_seconds)} icon={<Clock className="h-3.5 w-3.5" />} />
          <Stat
            label="Visibility"
            value={a.visibility === 'private' ? 'Only you' : a.profile.is_private === false ? 'Everyone' : 'Followers'}
            icon={a.visibility === 'private' ? <Lock className="h-3.5 w-3.5" /> : undefined}
          />
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-stone-500">
          <Calendar className="h-3.5 w-3.5" /> {formatDateTime(a.started_at)}
        </p>
        {a.activity_tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {a.activity_tags.map(({ tag }) => (
              <Link
                key={tag.id}
                to={`/u/${a.profile.username}?view=activities&type=${tag.type_id}&tag=${tag.id}`}
                className="tag"
              >
                #{tag.name}
              </Link>
            ))}
          </div>
        )}
        {a.description && <p className="mt-4 text-[16px] leading-relaxed whitespace-pre-line text-stone-700">{a.description}</p>}
      </div>

      {a.media.length > 0 && (
        <div className="mt-4">
          <div
            ref={strip}
            className="no-scrollbar mx-3 flex snap-x snap-mandatory overflow-x-auto rounded-card bg-stone-200"
            onScroll={(e) => setSlide(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          >
            {a.media.map((m) => (
              <div key={m.id} className="flex w-full shrink-0 snap-center items-center justify-center">
                <MediaFull media={m} />
              </div>
            ))}
          </div>
          {a.media.length > 1 && (
            <div className="mt-2 flex justify-center gap-1.5">
              {a.media.map((m, i) => (
                <button
                  key={m.id}
                  aria-label={`Show item ${i + 1}`}
                  onClick={() => strip.current?.scrollTo({ left: i * strip.current.clientWidth, behavior: 'smooth' })}
                  className={`h-1.5 rounded-full transition-all ${i === slide ? 'w-5 bg-ink' : 'w-1.5 bg-stone-300'}`}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <Snappers a={a} />
      <Comments a={a} />
      <ErrorNote error={del.error} />
    </div>
  )
}

function Stat({ label, value, icon }: { label: string; value: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="min-w-0 px-3">
      <div className="eyebrow">{label}</div>
      <div className="display mt-0.5 flex items-center gap-1 truncate text-lg">
        {icon}
        {value}
      </div>
    </div>
  )
}

/** Snap + comment actions, with who snapped alongside. */
function Snappers({ a }: { a: Activity }) {
  const q = useQuery({ queryKey: ['snappers', a.id], queryFn: () => fetchSnappers(a.id) })
  const people = q.data ?? []
  const commentCount = a.comments[0]?.count ?? 0
  return (
    <div className="mx-4 mt-4 flex items-center gap-2">
      <SnapButton activity={a} onPage />
      <button
        type="button"
        onClick={() => {
          document.getElementById('comments')?.scrollIntoView({ behavior: 'smooth' })
          document.querySelector<HTMLTextAreaElement>('#comments textarea')?.focus({ preventScroll: true })
        }}
        className="flex h-9 items-center gap-1.5 rounded-full bg-surface px-3 text-[13px] font-medium text-stone-700 shadow-card transition active:scale-95"
      >
        <MessageCircle className="h-4 w-4" /> {commentCount > 0 ? commentCount : 'Comment'}
      </button>
      {people.length > 0 && (
        <div className="ml-auto flex min-w-0 items-center gap-2">
          <div className="flex shrink-0 -space-x-2">
            {people.slice(0, 3).map((p) => (
              <div key={p.id} className="rounded-full ring-2 ring-paper">
                <Avatar profile={p} size={24} link />
              </div>
            ))}
          </div>
          <span className="truncate text-xs text-stone-500">
            {people.length === 1 ? `${displayName(people[0])} snapped` : `${displayName(people[0])} +${people.length - 1}`}
          </span>
        </div>
      )}
    </div>
  )
}

function Comments({ a }: { a: Activity }) {
  const me = useMe()
  const nav = useNavigate()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['comments', a.id], queryFn: () => fetchComments(a.id) })
  const [body, setBody] = useState('')
  const [reporting, setReporting] = useState<Comment | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (location.hash === '#comments') ref.current?.scrollIntoView()
  }, [])

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['comments', a.id] })
    void qc.invalidateQueries({ queryKey: ['activities'] })
  }
  const add = useMutation({
    mutationFn: () => addComment(a.id, me.id, body),
    onSuccess: () => {
      setBody('')
      refresh()
    },
  })
  const del = useMutation({ mutationFn: deleteComment, onSuccess: refresh })

  return (
    <div ref={ref} id="comments" className="px-4 py-4">
      <h2 className="mb-3 text-xl font-semibold">Comments</h2>
      {q.data?.length === 0 && <p className="mb-3 text-sm text-stone-500">No comments yet. Say something nice.</p>}
      <ul className="space-y-3">
        {q.data?.map((c) => (
          <li key={c.id} className="flex gap-2.5">
            <Avatar profile={c.profile} size={32} link />
            <div className="min-w-0 flex-1">
              <div className="rounded-2xl rounded-tl-md bg-surface px-3.5 py-2.5 shadow-card">
                <Link to={`/u/${c.profile.username}`} className="text-sm font-semibold">
                  {displayName(c.profile)}
                </Link>
                <p className="text-sm whitespace-pre-line text-stone-700">{c.body}</p>
              </div>
              <div className="mt-0.5 flex gap-3 pl-3 text-[11px] text-stone-400">
                <span>{timeAgo(c.created_at)}</span>
                {(c.user_id === me.id || a.user_id === me.id) && (
                  <button onClick={() => confirm('Delete comment?') && del.mutate(c.id)} className="hover:text-red-600">
                    Delete
                  </button>
                )}
                {c.user_id !== me.id && (
                  <button onClick={() => setReporting(c)} aria-haspopup="dialog" className="hover:text-stone-600">
                    Report
                  </button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <form
        className="mt-4 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (body.trim()) add.mutate()
        }}
      >
        <textarea
          className="input min-h-11 resize-none py-2.5"
          rows={1}
          placeholder="Add a comment…"
          maxLength={1000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <button className="btn-primary h-11 w-11 shrink-0 p-0" disabled={!body.trim() || add.isPending} aria-label="Send">
          <Send className="h-4 w-4" />
        </button>
      </form>
      <ErrorNote error={add.error ?? del.error} />
      {reporting && (
        <ReportSheet
          kind="comment"
          targetId={reporting.id}
          person={reporting.profile}
          onClosed={() => setReporting(null)}
          // Blocking the session's owner hides this page; blocking anyone else only hides their comments.
          onBlocked={() => reporting.user_id === a.user_id && void nav('/', { replace: true })}
        />
      )}
    </div>
  )
}
