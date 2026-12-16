import { TypeMark } from '../components/brand'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { ImagePlus, Lock, Music, Pause, Play, SearchX, Users, X } from 'lucide-react'
import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { MediaTile } from '../components/Media'
import { TagPicker } from '../components/TagPicker'
import { Empty, ErrorNote, PageSpinner, Spinner } from '../components/ui'

const VideoEditor = lazy(() => import('../components/VideoEditor').then((m) => ({ default: m.VideoEditor })))
import { addMediaRows, setMediaLabel, createActivity, fetchActivity, removeMedia, updateActivity, type ActivityInput } from '../lib/api'
import { BackButton } from '../components/BackButton'
import { ProjectPicker } from '../components/ProjectPicker'
import { useMe } from '../lib/auth'
import { kindOf, LIMITS, uploadActivityFile, validateFile } from '../lib/media'
import { useTypes } from '../lib/queries'
import { defaultTitle, toLocalInput } from '../lib/time'
import { timer } from '../lib/timer'
import type { Activity, Media, Visibility } from '../lib/types'

interface NewFile {
  id: string
  file: File
  preview: string
  label?: string
  poster?: string | null
}

export function NewActivity() {
  const loc = useLocation()
  const fromTimer = Boolean((loc.state as { fromTimer?: boolean } | null)?.fromTimer)
  const typeHint = (loc.state as { typeId?: string } | null)?.typeId
  const projectHint = (loc.state as { projectId?: string | null } | null)?.projectId ?? null
  const t = fromTimer ? timer.elapsed() : 0
  const snapshot = useMemo(() => {
    const s = JSON.parse(localStorage.getItem('basil.timer') ?? 'null') as { typeId: string; startedAt: string; projectId?: string | null } | null
    return fromTimer && s ? s : null
  }, [fromTimer])

  return (
    <ActivityForm
      fromTimer={fromTimer && !!snapshot}
      initial={{
        type_id: snapshot?.typeId ?? typeHint ?? localStorage.getItem('basil.lastType') ?? 'music',
        title: '',
        description: '',
        started_at: snapshot?.startedAt ?? new Date(Date.now() - 30 * 60_000).toISOString(),
        duration_seconds: snapshot ? Math.max(60, Math.round(t / 60000) * 60) : 30 * 60,
        visibility: 'public',
        project_id: snapshot ? (snapshot.projectId ?? null) : projectHint,
      }}
      initialTags={[]}
    />
  )
}

export function EditActivity() {
  const { id } = useParams()
  const me = useMe()
  const q = useQuery({ queryKey: ['activity', id], queryFn: () => fetchActivity(id!) })
  if (q.isPending) return <PageSpinner />
  if (!q.data || q.data.user_id !== me.id) return <Empty icon={<SearchX className="h-7 w-7" />} title="Activity not found" />
  const a = q.data
  return (
    <ActivityForm
      existing={a}
      initial={{
        type_id: a.type_id,
        title: a.title,
        description: a.description,
        started_at: a.started_at,
        duration_seconds: a.duration_seconds,
        visibility: a.visibility,
        project_id: a.project_id,
      }}
      initialTags={a.activity_tags.map((t) => t.tag.id)}
    />
  )
}

function ActivityForm({
  initial,
  initialTags,
  existing,
  fromTimer,
}: {
  initial: ActivityInput
  initialTags: number[]
  existing?: Activity
  fromTimer?: boolean
}) {
  const me = useMe()
  const nav = useNavigate()
  const qc = useQueryClient()
  const { types, byId } = useTypes()

  const [typeId, setTypeId] = useState(initial.type_id)
  const [tagIds, setTagIds] = useState<number[]>(initialTags)
  const [title, setTitle] = useState(initial.title)
  const [description, setDescription] = useState(initial.description)
  const [startedAt, setStartedAt] = useState(toLocalInput(new Date(initial.started_at)))
  const [hours, setHours] = useState(Math.floor(initial.duration_seconds / 3600))
  const [minutes, setMinutes] = useState(Math.floor((initial.duration_seconds % 3600) / 60))
  const [visibility, setVisibility] = useState<Visibility>(initial.visibility)
  const [keptMedia, setKeptMedia] = useState<Media[]>(existing?.media ?? [])
  const [projectId, setProjectId] = useState<string | null>(initial.project_id)
  const [labels, setLabels] = useState<Record<string, string>>(() => Object.fromEntries((existing?.media ?? []).map((m) => [m.id, m.label ?? ''])))
  const [files, setFiles] = useState<NewFile[]>([])
  const [videoQueue, setVideoQueue] = useState<File[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)

  const typeName = byId.get(typeId)?.name ?? 'Creative'
  const placeholderTitle = defaultTitle(new Date(startedAt), typeName)
  const total = keptMedia.length + files.length + videoQueue.length

  function addFiles(list: FileList | null) {
    if (!list) return
    const errs: string[] = []
    const next: NewFile[] = []
    for (const file of Array.from(list)) {
      if (total + next.length >= LIMITS.maxFiles) {
        errs.push(`Up to ${LIMITS.maxFiles} files per post`)
        break
      }
      const err = validateFile(file)
      if (err) errs.push(err)
      else next.push({ id: crypto.randomUUID(), file, preview: URL.createObjectURL(file), label: kindOf(file) === 'audio' ? file.name.replace(/\.[^.]+$/, '').slice(0, 80) : undefined })
    }
    // Videos go through the trim/crop/compress editor first, one at a time.
    const videos = next.filter((n) => kindOf(n.file) === 'video')
    videos.forEach((v) => URL.revokeObjectURL(v.preview))
    setVideoQueue((q) => [...q, ...videos.map((v) => v.file)])
    setFiles((f) => [...f, ...next.filter((n) => kindOf(n.file) !== 'video')])
    setError(errs.length ? errs.join('\n') : null)
  }

  function finishVideo(out: File | null, poster: string | null = null) {
    if (out) setFiles((f) => [...f, { id: crypto.randomUUID(), file: out, preview: URL.createObjectURL(out), poster }])
    setVideoQueue((q) => q.slice(1))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const duration = hours * 3600 + minutes * 60
    if (duration <= 0) return setError('Add how long you spent')
    if (duration > 86400) return setError('Max 24 hours per activity')
    const input: ActivityInput = {
      type_id: typeId,
      title: title.trim() || placeholderTitle,
      description: description.trim(),
      started_at: new Date(startedAt).toISOString(),
      duration_seconds: duration,
      visibility,
      project_id: projectId,
    }
    try {
      setBusy('Saving…')
      let id: string
      if (existing) {
        id = existing.id
        await updateActivity(id, input, tagIds)
        const removed = existing.media.filter((m) => !keptMedia.some((k) => k.id === m.id))
        if (removed.length) await removeMedia(removed.map((m) => m.id), removed.map((m) => m.path))
        for (const m of keptMedia) if ((labels[m.id] ?? '').trim() !== (m.label ?? '')) await setMediaLabel(m.id, labels[m.id] ?? '')
      } else {
        id = await createActivity(me.id, input, tagIds)
      }
      const startPos = keptMedia.reduce((mx, m) => Math.max(mx, m.position + 1), 0)
      const rows = []
      for (const [i, f] of files.entries()) {
        setBusy(`Uploading ${i + 1} of ${files.length}…`)
        const up = await uploadActivityFile(me.id, id, f.file)
        rows.push({ activity_id: id, user_id: me.id, kind: up.kind, path: up.path, mime: up.mime, position: startPos + i, label: (f.label ?? '').trim().slice(0, 80) })
      }
      await addMediaRows(rows)
      if (fromTimer) timer.clear()
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['activities'] }),
        qc.invalidateQueries({ queryKey: ['stats'] }),
        qc.invalidateQueries({ queryKey: ['activity', id] }),
        qc.invalidateQueries({ queryKey: ['projects'] }),
        qc.invalidateQueries({ queryKey: ['project'] }),
        qc.invalidateQueries({ queryKey: ['projectMedia'] }),
      ])
      nav(`/a/${id}`, { replace: true })
    } catch (err) {
      setError(err)
    } finally {
      setBusy(null)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6 p-4">
      {videoQueue[0] && (
        <Suspense fallback={<div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950"><Spinner className="h-8 w-8 text-white" /></div>}>
          <VideoEditor key={`${videoQueue[0].name}-${videoQueue.length}`} file={videoQueue[0]} onDone={finishVideo} onCancel={() => finishVideo(null)} />
        </Suspense>
      )}
      <div>
        <BackButton fallback={existing ? `/a/${existing.id}` : fromTimer ? '/record' : '/'} label={fromTimer ? 'Timer' : 'Back'} />
        <h1 className="mt-1 text-[28px] leading-tight font-semibold">{existing ? 'Edit activity' : fromTimer ? 'Nice session! Post it' : 'Log a session'}</h1>
      </div>

      <div>
        <label className="label">Type</label>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          {types.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                if (t.id !== typeId) setTagIds([])
                setTypeId(t.id)
              }}
              className={typeId === t.id ? 'chip-on' : 'chip-off'}
            >
              <TypeMark typeId={t.id} />
              {t.name}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="label">Project</label>
        <ProjectPicker
          value={projectId}
          onChange={setProjectId}
          typeId={typeId}
          onType={(id) => {
            if (id !== typeId) setTagIds([])
            setTypeId(id)
          }}
        />
      </div>

      <div>
        <label className="label">Tags</label>
        <TagPicker typeId={typeId} value={tagIds} onChange={setTagIds} />
      </div>

      <div>
        <label className="label" htmlFor="title">Title</label>
        <input id="title" className="input" placeholder={placeholderTitle} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
      </div>

      <div>
        <label className="label" htmlFor="desc">Description</label>
        <textarea
          id="desc"
          className="input min-h-24"
          placeholder="What did you work on? How did it go?"
          value={description}
          maxLength={5000}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="label" htmlFor="start">Started</label>
          <input id="start" type="datetime-local" className="input" value={startedAt} onChange={(e) => setStartedAt(e.target.value)} required />
        </div>
        <div>
          <label className="label">Hours</label>
          <input type="number" inputMode="numeric" min={0} max={24} className="input" value={hours} onChange={(e) => setHours(Math.max(0, +e.target.value || 0))} />
        </div>
        <div>
          <label className="label">Minutes</label>
          <input type="number" inputMode="numeric" min={0} max={59} className="input" value={minutes} onChange={(e) => setMinutes(Math.min(59, Math.max(0, +e.target.value || 0)))} />
        </div>
      </div>

      <div>
        <label className="label">Media</label>
        {(keptMedia.some((m) => m.kind === 'audio') || files.some((f) => kindOf(f.file) === 'audio')) && (
          <ul className="mb-2 space-y-2">
            {keptMedia
              .filter((m) => m.kind === 'audio')
              .map((m) => (
                <AudioRow
                  key={m.id}
                  label={labels[m.id] ?? ''}
                  placeholder="Name this audio"
                  onLabel={(v) => setLabels((l) => ({ ...l, [m.id]: v }))}
                  onRemove={() => setKeptMedia((k) => k.filter((x) => x.id !== m.id))}
                />
              ))}
            {files
              .filter((f) => kindOf(f.file) === 'audio')
              .map((f) => (
                <AudioRow
                  key={f.id}
                  label={f.label ?? ''}
                  placeholder={f.file.name}
                  onLabel={(v) => setFiles((fs) => fs.map((x) => (x.id === f.id ? { ...x, label: v } : x)))}
                  onRemove={() => {
                    URL.revokeObjectURL(f.preview)
                    setFiles((fs) => fs.filter((x) => x.id !== f.id))
                  }}
                />
              ))}
          </ul>
        )}
        <div className="grid grid-cols-3 gap-2">
          {keptMedia.filter((m) => m.kind !== 'audio').map((m) => (
            <div key={m.id} className="relative aspect-square overflow-hidden rounded-tile bg-stone-200">
              <MediaTile media={m} className="h-full w-full" />
              <RemoveBtn onClick={() => setKeptMedia((k) => k.filter((x) => x.id !== m.id))} />
            </div>
          ))}
          {files.filter((f) => kindOf(f.file) !== 'audio').map((f) => {
            const kind = kindOf(f.file)
            return (
              <div key={f.id} className="relative flex aspect-square items-center justify-center overflow-hidden rounded-tile bg-stone-200">
                {kind === 'image' && <img src={f.preview} className="h-full w-full object-cover" alt="" />}
                {kind === 'video' && <VideoThumb src={f.preview} poster={f.poster} />}
                <RemoveBtn
                  onClick={() => {
                    URL.revokeObjectURL(f.preview)
                    if (f.poster) URL.revokeObjectURL(f.poster)
                    setFiles((fs) => fs.filter((x) => x.id !== f.id))
                  }}
                />
              </div>
            )
          })}
          {total < LIMITS.maxFiles && (
            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-tile border-2 border-dashed border-stone-300 text-xs font-medium text-stone-500 transition hover:border-basil-400 hover:text-basil-700">
              <ImagePlus className="h-6 w-6" />
              Add
              <input type="file" multiple accept="image/*,video/*,audio/*" className="hidden" onChange={(e) => (addFiles(e.target.files), (e.target.value = ''))} />
            </label>
          )}
        </div>
        <p className="mt-1 text-xs text-stone-400">Photos, video or audio. Up to {LIMITS.maxFiles}.</p>
      </div>

      <div>
        <label className="label">Who can see this</label>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ['public', Users, me.is_private ? 'Followers' : 'Everyone', me.is_private ? 'People you’ve accepted' : 'Feed + profile'],
              ['private', Lock, 'Only you', 'Still counts for streaks'],
            ] as const
          ).map(([v, Icon, label, sub]) => (
            <button
              key={v}
              type="button"
              onClick={() => setVisibility(v)}
              className={clsx(
                'flex items-start gap-2.5 rounded-tile p-3.5 text-left transition',
                visibility === v ? 'bg-ink text-paper shadow-float' : 'bg-surface shadow-[inset_0_0_0_1px_var(--color-line)]',
              )}
            >
              <Icon className={clsx('mt-0.5 h-4 w-4', visibility === v ? 'text-basil-300' : 'text-stone-400')} />
              <span>
                <span className="block text-sm font-semibold">{label}</span>
                <span className={clsx('block text-xs', visibility === v ? 'text-stone-300' : 'text-stone-500')}>{sub}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <ErrorNote error={error} />

      <div className="flex gap-2">
        <button type="button" className="btn-secondary flex-1" onClick={() => nav(-1)} disabled={!!busy}>
          Cancel
        </button>
        <button className="btn-primary flex-[2]" disabled={!!busy || videoQueue.length > 0}>
          {busy ? (
            <>
              <Spinner className="h-4 w-4 text-white" /> {busy}
            </>
          ) : existing ? (
            'Save changes'
          ) : (
            'Post activity'
          )}
        </button>
      </div>
    </form>
  )
}

function RemoveBtn({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white" aria-label="Remove">
      <X className="h-3.5 w-3.5" />
    </button>
  )
}

/** Video tile on the post form: shows the first frame; tap to play/pause the clip inline. */
function VideoThumb({ src, poster }: { src: string; poster?: string | null }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  return (
    <button
      type="button"
      className="absolute inset-0"
      aria-label={playing ? 'Pause video' : 'Play video'}
      onClick={() => {
        const v = ref.current
        if (!v) return
        if (v.paused) void v.play()
        else v.pause()
      }}
    >
      <video
        ref={ref}
        src={`${src}#t=0.001`}
        poster={poster ?? undefined}
        preload="metadata"
        playsInline
        loop
        className="h-full w-full object-cover"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white">
          {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
        </span>
      </span>
    </button>
  )
}

function AudioRow({ label, placeholder, onLabel, onRemove }: { label: string; placeholder: string; onLabel: (v: string) => void; onRemove: () => void }) {
  return (
    <li className="flex items-center gap-2 rounded-tile bg-basil-50 py-1.5 pr-1.5 pl-3">
      <Music className="h-4 w-4 shrink-0 text-basil-600" />
      <input
        className="min-w-0 flex-1 bg-transparent py-1.5 text-[15px] font-medium outline-none placeholder:font-normal placeholder:text-stone-400"
        value={label}
        maxLength={80}
        placeholder={placeholder}
        aria-label="Audio name"
        onChange={(e) => onLabel(e.target.value)}
      />
      <button type="button" onClick={onRemove} className="icon-btn h-8 w-8 text-stone-500" aria-label="Remove audio">
        <X className="h-4 w-4" />
      </button>
    </li>
  )
}
