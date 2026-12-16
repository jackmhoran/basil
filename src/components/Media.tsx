import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { AudioLines, Pause, Play } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { audioPlayer, useAudioPlayer } from '../lib/audio'
import { cachedSignedUrl, signedUrl } from '../lib/media'
import type { Media } from '../lib/types'

export function useMediaUrl(path: string | undefined) {
  const q = useQuery({
    queryKey: ['signed', path],
    queryFn: () => signedUrl(path!),
    enabled: !!path,
    staleTime: 50 * 60_000,
    gcTime: 55 * 60_000,
    initialData: path ? (cachedSignedUrl(path) ?? undefined) : undefined,
  })
  return q.data ?? null
}

export function AudioButton({ media, size = 'md' }: { media: Media; size?: 'sm' | 'md' }) {
  const url = useMediaUrl(media.path)
  const { current, playing } = useAudioPlayer()
  const isPlaying = current === media.id && playing
  const dim = size === 'sm' ? 'h-10 w-10' : 'h-14 w-14'
  return (
    <button
      type="button"
      disabled={!url}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        if (url) audioPlayer.toggle(media.id, url)
      }}
      className={clsx(dim, 'flex shrink-0 items-center justify-center rounded-full bg-basil-600 text-white transition active:scale-95')}
      aria-label={isPlaying ? 'Pause' : 'Play'}
    >
      {isPlaying ? <Pause className="h-[42%] w-[42%] fill-current" /> : <Play className="ml-0.5 h-[42%] w-[42%] fill-current" />}
    </button>
  )
}

/** Deterministic fake waveform so a clip always draws the same shape. */
function waveform(seed: string, n: number) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return Array.from({ length: n }, () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0
    return 25 + (h % 76)
  })
}

const fmtSecs = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function useAudioDuration(url: string | null) {
  const [d, setD] = useState<number | null>(null)
  useEffect(() => {
    if (!url) return
    const a = new Audio()
    a.preload = 'metadata'
    const on = () => setD(Number.isFinite(a.duration) ? a.duration : null)
    a.addEventListener('loadedmetadata', on)
    a.src = url
    return () => {
      a.removeEventListener('loadedmetadata', on)
      a.src = ''
    }
  }, [url])
  return d
}

/** Inline player: play button, tappable waveform, time. Used for audio posts. Shows the clip's label above the waveform when it has one. */
export function AudioPlayer({ media, className, showLabel = true }: { media: Media; className?: string; showLabel?: boolean }) {
  const url = useMediaUrl(media.path)
  const { current, progress } = useAudioPlayer()
  const duration = useAudioDuration(url)
  const bars = useMemo(() => waveform(media.id, 40), [media.id])
  const p = current === media.id ? progress : 0
  const label = showLabel ? media.label?.trim() : ''
  const wave = (
    <button
      type="button"
      aria-label="Seek"
      disabled={!url}
      className={clsx('flex items-center gap-[2px]', label ? 'h-6 w-full' : 'h-8 flex-1')}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        if (url) audioPlayer.seek(media.id, url, Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)))
      }}
    >
      {bars.map((h, i) => (
        <span
          key={i}
          className={clsx('flex-1 rounded-full transition-colors', i / bars.length < p ? 'bg-basil-600' : 'bg-basil-200')}
          style={{ height: `${h}%` }}
        />
      ))}
    </button>
  )
  return (
    <div className={clsx('flex items-center gap-3 rounded-tile bg-basil-50 p-2.5 pr-3.5', className)} onClick={(e) => e.stopPropagation()}>
      <AudioButton media={media} size="sm" />
      {label ? (
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] leading-tight font-semibold text-basil-900" title={label}>
            {label}
          </div>
          <div className="mt-1 flex">{wave}</div>
        </div>
      ) : (
        wave
      )}
      <span className="w-9 text-right font-mono text-[11px] text-basil-800 tabular-nums">
        {duration ? fmtSecs(p > 0 ? p * duration : duration) : ''}
      </span>
    </div>
  )
}

/** Square-ish preview tile for the media strip and the gallery. */
export function MediaTile({ media, className }: { media: Media; className?: string }) {
  const url = useMediaUrl(media.kind === 'audio' ? undefined : media.path)
  if (media.kind === 'audio') {
    return (
      <div className={clsx('flex flex-col items-center justify-center gap-2 bg-basil-50 text-basil-700', className)}>
        <AudioButton media={media} size="sm" />
        <AudioLines className="h-4 w-4" />
      </div>
    )
  }
  if (!url) return <div className={clsx('animate-pulse bg-stone-200', className)} />
  if (media.kind === 'video') {
    return (
      <div className={clsx('relative bg-ink', className)}>
        <video src={`${url}#t=0.1`} preload="metadata" muted playsInline className="h-full w-full object-cover" />
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-ink shadow-float">
            <Play className="ml-0.5 h-4 w-4 fill-current" />
          </div>
        </div>
      </div>
    )
  }
  return <img src={url} alt="" loading="lazy" className={clsx('object-cover', className)} />
}

/** Full-size media for the activity page. */
export function MediaFull({ media }: { media: Media }) {
  const url = useMediaUrl(media.path)
  if (media.kind === 'audio') {
    const label = media.label?.trim()
    return (
      <div className="flex aspect-[4/3] w-full flex-col justify-center gap-3 bg-basil-50 p-5">
        {label && (
          <div className="min-w-0 px-1">
            <div className="font-mono text-[10px] font-medium tracking-[0.06em] text-basil-700 uppercase">Audio</div>
            <p className="mt-0.5 truncate text-lg leading-tight font-semibold tracking-[-0.02em] text-basil-950" title={label}>
              {label}
            </p>
          </div>
        )}
        <AudioPlayer media={media} showLabel={false} className="w-full bg-surface" />
      </div>
    )
  }
  if (!url) return <div className="aspect-square w-full animate-pulse bg-stone-200" />
  if (media.kind === 'image') return <img src={url} alt="" className="max-h-[75vh] w-full object-contain" />
  return <video src={url} controls playsInline className="max-h-[75vh] w-full bg-black" />
}
