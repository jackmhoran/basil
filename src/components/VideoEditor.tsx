import clsx from 'clsx'
import { Pause, Play, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { VIDEO_MAX_SECONDS } from '../lib/media'
import type { Crop } from '../lib/video'
import { Spinner } from './ui'

const MAX_CLIP = VIDEO_MAX_SECONDS
const MIN_CLIP = 1
const UPLOAD_MAX = 25 * 1024 * 1024

const ASPECTS = [
  { id: 'original', label: 'Original', ratio: null },
  { id: '1:1', label: 'Square', ratio: 1 },
  { id: '4:5', label: '4:5', ratio: 4 / 5 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
] as const
type AspectId = (typeof ASPECTS)[number]['id']

function fmt(t: number) {
  const m = Math.floor(t / 60)
  const s = t - m * 60
  return `${m}:${s.toFixed(1).padStart(4, '0')}`
}

function cropFor(w: number, h: number, ratio: number | null, offset: number): Crop | null {
  if (!ratio) return null
  const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2)
  if (w / h > ratio) {
    const cw = even(h * ratio)
    return { left: even((w - cw) * offset), top: 0, width: cw, height: even(h) }
  }
  const ch = even(w / ratio)
  return { left: 0, top: even((h - ch) * offset), width: even(w), height: ch }
}

type Phase = { kind: 'edit' } | { kind: 'working'; progress: number } | { kind: 'error'; message: string }

/**
 * Full-screen editor shown when a video is attached: trim start/end, crop the frame,
 * then compress on-device. Calls onDone with a small MP4 ready to upload.
 */
export function VideoEditor({
  file,
  onDone,
  onCancel,
}: {
  file: File
  onDone: (f: File, poster: string | null) => void
  onCancel: () => void
}) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])

  const video = useRef<HTMLVideoElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const abort = useRef<AbortController | null>(null)
  const [meta, setMeta] = useState<{ w: number; h: number; duration: number } | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [start, setStart] = useState(0)
  const [end, setEnd] = useState(0)
  const [aspect, setAspect] = useState<AspectId>('original')
  const [offset, setOffset] = useState(0.5)
  const [playing, setPlaying] = useState(false)
  const [now, setNow] = useState(0)
  const [phase, setPhase] = useState<Phase>({ kind: 'edit' })
  const [supported, setSupported] = useState<boolean | null>(null)

  useEffect(() => {
    let alive = true
    import('../lib/video')
      .then((m) => m.canCompressVideo())
      .then((ok) => alive && setSupported(ok))
      .catch(() => alive && setSupported(false))
    return () => {
      alive = false
      abort.current?.abort()
    }
  }, [])

  const ratio = ASPECTS.find((a) => a.id === aspect)!.ratio
  const crop = meta ? cropFor(meta.w, meta.h, ratio, offset) : null
  const length = end - start
  useEffect(() => {
    const v = video.current
    if (url && v && v.readyState >= 1 && !meta) onLoaded()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url])

  function onLoaded() {
    const v = video.current
    if (!v || !v.videoWidth) return
    const duration = Number.isFinite(v.duration) ? v.duration : 0
    setMeta({ w: v.videoWidth, h: v.videoHeight, duration })
    setStart(0)
    setEnd(Math.min(duration, MAX_CLIP))
  }

  // Loop playback inside the trimmed range.
  function onTime() {
    const v = video.current!
    setNow(v.currentTime)
    if (v.currentTime >= end - 0.05 || v.currentTime < start - 0.25) v.currentTime = start
  }

  function togglePlay() {
    const v = video.current
    if (!v) return
    if (v.paused) {
      if (v.currentTime < start || v.currentTime >= end) v.currentTime = start
      void v.play()
    } else v.pause()
  }

  function setStartClamped(s: number) {
    const ns = Math.min(Math.max(0, s), end - MIN_CLIP)
    setStart(ns)
    if (end - ns > MAX_CLIP) setEnd(ns + MAX_CLIP)
    if (video.current) video.current.currentTime = ns
  }
  function setEndClamped(e: number) {
    const ne = Math.max(Math.min(meta?.duration ?? e, e), start + MIN_CLIP)
    setEnd(ne)
    if (ne - start > MAX_CLIP) setStart(ne - MAX_CLIP)
    if (video.current) video.current.currentTime = Math.max(start, ne - 0.1)
  }

  // Drag the crop box along its free axis.
  const drag = useRef<{ x: number; y: number; offset: number } | null>(null)
  function onPointerDown(e: React.PointerEvent) {
    if (!crop) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, offset }
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!drag.current || !crop || !meta || !frame.current) return
    const rect = frame.current.getBoundingClientRect()
    const horizontal = crop.width < meta.w
    const free = horizontal ? rect.width * (1 - crop.width / meta.w) : rect.height * (1 - crop.height / meta.h)
    if (free <= 0) return
    const delta = horizontal ? e.clientX - drag.current.x : e.clientY - drag.current.y
    setOffset(Math.min(1, Math.max(0, drag.current.offset + delta / free)))
  }

  /** Grab the first frame of the chosen range (cropped) as a JPEG thumbnail for the post form. */
  async function capturePoster(): Promise<string | null> {
    const v = video.current
    if (!v || !meta) return null
    try {
      if (Math.abs(v.currentTime - start) > 0.05) {
        await new Promise<void>((res) => {
          v.addEventListener('seeked', () => res(), { once: true })
          v.currentTime = start
          setTimeout(res, 1500)
        })
      }
      const src = crop ?? { left: 0, top: 0, width: meta.w, height: meta.h }
      const scale = Math.min(1, 480 / Math.max(src.width, src.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(src.width * scale)
      canvas.height = Math.round(src.height * scale)
      canvas.getContext('2d')!.drawImage(v, src.left, src.top, src.width, src.height, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.8))
      return blob ? URL.createObjectURL(blob) : null
    } catch {
      return null
    }
  }

  async function finish() {
    if (!meta) return
    video.current?.pause()
    const poster = await capturePoster()
    if (!supported) {
      onDone(file, poster)
      return
    }
    abort.current = new AbortController()
    setPhase({ kind: 'working', progress: 0 })
    try {
      const { compressVideo } = await import('../lib/video')
      const out = await compressVideo(
        file,
        { start, end, crop },
        meta.w,
        meta.h,
        (p) => setPhase({ kind: 'working', progress: p }),
        abort.current.signal,
      )
      onDone(out, poster)
    } catch (e) {
      if (poster) URL.revokeObjectURL(poster)
      if (abort.current?.signal.aborted) setPhase({ kind: 'edit' })
      else setPhase({ kind: 'error', message: e instanceof Error ? e.message : 'Could not convert this video' })
    }
  }

  const pct = (t: number) => (meta?.duration ? (t / meta.duration) * 100 : 0)
  const tooBig = supported === false && file.size > UPLOAD_MAX
  const working = phase.kind === 'working'

  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col bg-stone-950 pt-[env(safe-area-inset-top)] text-white">
      <div className="flex h-14 shrink-0 items-center justify-between px-2">
        <button type="button" className="btn text-stone-300" onClick={onCancel} disabled={working}>
          Cancel
        </button>
        <span className="text-sm font-semibold">Edit video</span>
        <button
          type="button"
          className="btn bg-basil-500 text-white"
          onClick={finish}
          disabled={!meta || working || supported === null || tooBig}
        >
          {supported === false ? 'Use as is' : 'Done'}
        </button>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center px-4">
        <div
          ref={frame}
          className="relative max-h-full max-w-full overflow-hidden rounded-lg bg-black"
          style={meta ? { aspectRatio: `${meta.w} / ${meta.h}`, height: meta.h >= meta.w ? '100%' : undefined, width: meta.w > meta.h ? '100%' : undefined } : { width: '100%', aspectRatio: '16 / 9' }}
        >
          <video
            ref={video}
            src={url ? `${url}#t=0.001` : undefined}
            playsInline
            preload="auto"
            className="absolute inset-0 h-full w-full object-contain"
            onLoadedMetadata={onLoaded}
            onError={() => setLoadError(true)}
            onTimeUpdate={onTime}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
          />
          {crop && meta && (
            <div
              className="absolute cursor-grab touch-none rounded-sm border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.6)] active:cursor-grabbing"
              style={{
                left: `${(crop.left / meta.w) * 100}%`,
                top: `${(crop.top / meta.h) * 100}%`,
                width: `${(crop.width / meta.w) * 100}%`,
                height: `${(crop.height / meta.h) * 100}%`,
              }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
            >
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                {Array.from({ length: 9 }, (_, i) => (
                  <span key={i} className="border border-white/20" />
                ))}
              </div>
            </div>
          )}
          {meta && (
            <button
              type="button"
              onClick={togglePlay}
              className="absolute bottom-3 left-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/60"
              aria-label={playing ? 'Pause' : 'Play'}
            >
              {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
            </button>
          )}
          {!meta && !loadError && (
            <div className="absolute inset-0 flex items-center justify-center">
              <Spinner className="h-8 w-8 text-white" />
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 space-y-4 px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {loadError && (
          <p className="rounded-lg bg-red-500/20 px-3 py-2 text-sm text-red-200">
            This browser can't open this video format. Try exporting it as MP4, or use Safari or Chrome.
          </p>
        )}
        {supported === false && (
          <p className="rounded-lg bg-amber-500/20 px-3 py-2 text-sm text-amber-100">
            {tooBig
              ? "This browser can't edit video, and this file is too large to upload. Try the latest Safari or Chrome."
              : "This browser can't edit video, so it'll be uploaded as is."}
          </p>
        )}

        {meta && meta.duration > 0 && (
          <div>
            <div className="mb-2 flex items-baseline justify-between text-xs text-stone-400">
              <span className="tabular-nums">
                {fmt(start)} – {fmt(end)}
              </span>
              <span className="font-semibold text-white tabular-nums">{length.toFixed(1)}s</span>
            </div>
            <div className="relative h-11">
              <div className="absolute inset-x-0 top-1/2 h-11 -translate-y-1/2 rounded-lg bg-stone-800" />
              <div
                className="absolute top-1/2 h-11 -translate-y-1/2 rounded-lg border-2 border-basil-400 bg-basil-500/25"
                style={{ left: `${pct(start)}%`, width: `${pct(end) - pct(start)}%` }}
              />
              <div className="absolute top-0 h-11 w-0.5 bg-white" style={{ left: `${pct(now)}%` }} />
              <input
                type="range"
                className="range-dual"
                min={0}
                max={meta.duration}
                step={0.1}
                value={start}
                disabled={!supported || working}
                onChange={(e) => setStartClamped(+e.target.value)}
                aria-label="Trim start"
              />
              <input
                type="range"
                className="range-dual"
                min={0}
                max={meta.duration}
                step={0.1}
                value={end}
                disabled={!supported || working}
                onChange={(e) => setEndClamped(+e.target.value)}
                aria-label="Trim end"
              />
            </div>
            {meta.duration > MAX_CLIP && <p className="mt-1 text-xs text-stone-400">Clips can be up to {MAX_CLIP}s. Drag the handles to choose a part.</p>}
          </div>
        )}

        {supported !== false && (
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {ASPECTS.map((a) => (
              <button
                key={a.id}
                type="button"
                disabled={working}
                onClick={() => {
                  setAspect(a.id)
                  setOffset(0.5)
                }}
                className={clsx(
                  'chip',
                  aspect === a.id ? 'border-basil-400 bg-basil-500 text-white' : 'border-stone-700 bg-stone-900 text-stone-300',
                )}
              >
                {a.label}
              </button>
            ))}
          </div>
        )}

        {crop && <p className="text-xs text-stone-400">Drag the box to frame your shot.</p>}
      </div>

      {phase.kind !== 'edit' && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-black/80 px-8 text-center">
          {phase.kind === 'working' ? (
            <>
              <p className="font-semibold">Preparing video… {Math.round(phase.progress * 100)}%</p>
              <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-stone-700">
                <div className="h-full origin-left bg-basil-400" style={{ transform: `scaleX(${phase.progress})` }} />
              </div>
              <p className="text-xs text-stone-400">Keep this screen open.</p>
              <button type="button" className="btn text-stone-300" onClick={() => abort.current?.abort()}>
                <X className="h-4 w-4" /> Stop
              </button>
            </>
          ) : (
            <>
              <p className="text-red-200">{phase.message}</p>
              <button type="button" className="btn bg-white text-stone-900" onClick={() => setPhase({ kind: 'edit' })}>
                Back
              </button>
            </>
          )}
        </div>
      )}
    </div>
  ,
    document.body,
  )
}
