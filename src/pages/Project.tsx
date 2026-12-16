import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AudioLines, ChevronRight, Folder, FolderSearch, Images, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ActivityCard } from '../components/ActivityCard'
import { BackButton } from '../components/BackButton'
import { TypeLabel } from '../components/brand'
import { AudioPlayer, MediaTile } from '../components/Media'
import { ProjectHero } from '../components/ProjectBits'
import { ShareButton } from '../components/Share'
import { Avatar, displayName, Empty, ErrorNote, LoadMore, PageSpinner } from '../components/ui'
import { deleteProject, fetchProject, fetchProjectMedia, fetchProjects, updateProject } from '../lib/api'
import { useMe } from '../lib/auth'
import { useActivityList } from '../lib/queries'
import type { Media, Project as ProjectT, ProfileLite } from '../lib/types'

type ProjectWithOwner = ProjectT & { profile: ProfileLite }
type ProjectFile = Media & { activity: { id: string; title: string; started_at: string } }

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

export function Project() {
  const { id } = useParams()
  const q = useQuery({ queryKey: ['project', id], queryFn: () => fetchProject(id!) })
  if (q.isPending) return <PageSpinner />
  if (q.error) return <ErrorNote error={q.error} />
  if (!q.data)
    return (
      <div className="px-4 pt-2">
        <BackButton />
        <Empty icon={<FolderSearch className="h-7 w-7" />} title="Project not found">
          It may have been deleted, or it belongs to a private account you don’t follow.
        </Empty>
      </div>
    )
  return <ProjectView key={q.data.id} project={q.data} />
}

function ProjectView({ project: p }: { project: ProjectWithOwner }) {
  const me = useMe()
  const mine = p.user_id === me.id
  const [renaming, setRenaming] = useState(false)
  // Totals come from the owner's project list (shared with their Projects tab), which carries each project's visible sessions.
  const summaries = useQuery({ queryKey: ['projects', p.user_id], queryFn: () => fetchProjects(p.user_id) })
  const sessions = summaries.data?.find((s) => s.id === p.id)?.activities ?? []
  const owner = p.profile

  return (
    <div className="pb-4">
      <div className="flex items-center justify-between px-4 pt-2">
        <BackButton fallback={owner ? `/u/${owner.username}?view=projects` : '/'} />
        <div className="flex items-center gap-1">
          <ShareButton path={`/p/${p.id}`} title={p.name} text={`${displayName(owner)}’s project on Basil`} className="icon-btn" />
          {mine && <OwnerMenu project={p} onRename={() => setRenaming(true)} />}
        </div>
      </div>

      <div className="px-4 pt-2">
        <div className="eyebrow flex items-center gap-1.5">
          <Folder className="h-3 w-3" strokeWidth={2.25} /> Project
        </div>
        {renaming ? (
          <RenameForm project={p} onDone={() => setRenaming(false)} />
        ) : (
          <h1 className="mt-1 text-[30px] leading-[1.1] font-semibold break-words">{p.name}</h1>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {owner && (
            <Link to={`/u/${owner.username}`} className="inline-flex min-w-0 items-center gap-2 rounded-full bg-surface py-1 pr-3 pl-1 shadow-card">
              <Avatar profile={owner} size={24} />
              <span className="truncate text-sm font-medium">{displayName(owner)}</span>
            </Link>
          )}
          {p.type_id && <TypeLabel typeId={p.type_id} className="rounded-full bg-surface px-3 py-1.5 text-xs font-medium shadow-card" />}
        </div>
      </div>

      <div className="px-3 pt-4">
        <ProjectHero project={p} sessions={sessions} />
      </div>

      <Files projectId={p.id} mine={mine} />
      <Sessions projectId={p.id} count={summaries.data ? sessions.length : null} />
    </div>
  )
}

function OwnerMenu({ project: p, onRename }: { project: ProjectWithOwner; onRename: () => void }) {
  const me = useMe()
  const nav = useNavigate()
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const del = useMutation({
    mutationFn: () => deleteProject(p.id),
    onSuccess: () => {
      nav(`/u/${me.username}?view=projects`, { replace: true })
      qc.removeQueries({ queryKey: ['project', p.id] })
      qc.removeQueries({ queryKey: ['projectMedia', p.id] })
      void qc.invalidateQueries({ queryKey: ['projects'] })
      void qc.invalidateQueries({ queryKey: ['activities'] })
      void qc.invalidateQueries({ queryKey: ['activity'] })
    },
  })

  return (
    <div className="relative">
      <button className="icon-btn" onClick={() => setOpen(!open)} aria-label="More" aria-expanded={open}>
        <MoreHorizontal className="h-5 w-5" />
      </button>
      {open && (
        <>
          <button type="button" aria-label="Close menu" className="fixed inset-0 z-10 cursor-default" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-1 w-48 overflow-hidden rounded-2xl bg-surface p-1 shadow-float">
            <button
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-stone-100"
              onClick={() => {
                setOpen(false)
                onRename()
              }}
            >
              <Pencil className="h-4 w-4" /> Rename
            </button>
            <button
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
              disabled={del.isPending}
              onClick={() => {
                setOpen(false)
                if (confirm(`Delete “${p.name}”? Its sessions and files are kept; they just won’t belong to a project anymore.`)) del.mutate()
              }}
            >
              <Trash2 className="h-4 w-4" /> Delete project
            </button>
          </div>
        </>
      )}
      {del.error && (
        <div className="absolute right-0 z-20 mt-1 w-64">
          <ErrorNote error={del.error} />
        </div>
      )}
    </div>
  )
}

function RenameForm({ project: p, onDone }: { project: ProjectWithOwner; onDone: () => void }) {
  const qc = useQueryClient()
  const [name, setName] = useState(p.name)
  const clean = name.trim()
  const save = useMutation({
    mutationFn: () => updateProject(p.id, { name: clean }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['project', p.id] })
      void qc.invalidateQueries({ queryKey: ['projects'] })
      void qc.invalidateQueries({ queryKey: ['activities'] })
      void qc.invalidateQueries({ queryKey: ['activity'] })
      onDone()
    },
  })
  return (
    <form
      className="mt-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (clean === p.name) onDone()
        else if (clean) save.mutate()
      }}
    >
      <input
        className="input text-xl font-semibold"
        aria-label="Project name"
        autoFocus
        maxLength={80}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onDone()}
      />
      <div className="mt-2 flex gap-2">
        <button className="btn-primary btn-sm" disabled={!clean || save.isPending}>
          Save
        </button>
        <button type="button" className="btn-ghost btn-sm" onClick={onDone}>
          Cancel
        </button>
      </div>
      {save.error && (
        <div className="mt-2">
          <ErrorNote error={save.error} />
        </div>
      )}
    </form>
  )
}

function Files({ projectId, mine }: { projectId: string; mine: boolean }) {
  const q = useQuery({ queryKey: ['projectMedia', projectId], queryFn: () => fetchProjectMedia(projectId) })
  const files = q.data ?? []
  const audio = files.filter((m) => m.kind === 'audio')
  const visual = files.filter((m) => m.kind !== 'audio')
  const images = visual.filter((m) => m.kind === 'image').length
  const videos = visual.length - images
  const counts = [
    audio.length && `${audio.length} audio`,
    images && `${images} ${images === 1 ? 'photo' : 'photos'}`,
    videos && `${videos} ${videos === 1 ? 'video' : 'videos'}`,
  ].filter(Boolean)

  return (
    <section className="px-3 pt-6">
      <SectionHead title="Files" meta={q.isSuccess ? (counts.length ? counts.join(' · ') : 'None yet') : undefined} />
      {q.isPending && <PageSpinner />}
      <ErrorNote error={q.error} />
      {q.isSuccess && files.length === 0 && (
        <div className="card flex flex-col items-center px-6 py-8 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-paper text-stone-500">
            <Images className="h-5 w-5" />
          </div>
          <p className="font-semibold">No files yet</p>
          <p className="mt-1 max-w-64 text-sm text-stone-500">
            {mine ? 'Audio, photos and video you add to this project’s sessions collect here.' : 'Audio, photos and video from this project’s sessions collect here.'}
          </p>
        </div>
      )}

      {audio.length > 0 && (
        <div className="card p-2">
          <div className="eyebrow flex items-center gap-1.5 px-2 pt-1.5 pb-1">
            <AudioLines className="h-3 w-3" /> Audio · {audio.length}
          </div>
          <ul className="divide-y divide-stone-200/70">
            {audio.map((m) => (
              <AudioRow key={m.id} file={m} />
            ))}
          </ul>
        </div>
      )}

      {visual.length > 0 && (
        <div className={audio.length ? 'mt-2' : undefined}>
          <div className="grid grid-cols-3 gap-1.5">
            {visual.map((m) => (
              <Link key={m.id} to={`/a/${m.activity.id}`} className="relative block aspect-square overflow-hidden rounded-tile bg-stone-200">
                <MediaTile media={m} className="h-full w-full" />
                <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-1.5 pt-4 pb-1 text-[10px] font-medium text-white">
                  {m.label?.trim() || m.activity.title || 'Untitled'}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

function AudioRow({ file: m }: { file: ProjectFile }) {
  const label = m.label?.trim()
  const session = m.activity.title || 'Untitled session'
  return (
    <li className="px-2 py-2.5">
      <div className="flex items-baseline justify-between gap-3 px-0.5">
        <span className="min-w-0 truncate text-[15px] font-semibold tracking-[-0.01em]">{label || session}</span>
        <span className="shrink-0 font-mono text-[11px] text-stone-500">{fmtDay(m.activity.started_at)}</span>
      </div>
      <Link to={`/a/${m.activity.id}`} className="mt-0.5 flex w-fit max-w-full items-center gap-0.5 px-0.5 text-xs text-stone-500 hover:text-ink">
        <span className="truncate">{label ? session : 'Open session'}</span>
        <ChevronRight className="h-3 w-3 shrink-0" />
      </Link>
      <AudioPlayer media={m} showLabel={false} className="mt-2" />
    </li>
  )
}

function Sessions({ projectId, count }: { projectId: string; count: number | null }) {
  const list = useActivityList(['project', projectId], { projectId })
  return (
    <section className="px-3 pt-6">
      <SectionHead title="Sessions" meta={count === null ? undefined : String(count)} />
      {list.isPending && <PageSpinner />}
      <ErrorNote error={list.error} />
      {list.isSuccess && list.items.length === 0 && <p className="card px-4 py-6 text-center text-sm text-stone-500">No sessions you can see yet.</p>}
      <div className="space-y-3">
        {list.items.map((a) => (
          <ActivityCard key={a.id} activity={a} hideProject />
        ))}
      </div>
      <LoadMore hasNext={!!list.hasNextPage} loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()} />
    </section>
  )
}

function SectionHead({ title, meta }: { title: string; meta?: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between px-1">
      <h2 className="text-xl font-semibold">{title}</h2>
      {meta && <span className="eyebrow">{meta}</span>}
    </div>
  )
}
