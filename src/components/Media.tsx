import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { Music, Pause, Play } from 'lucide-react'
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
      className={clsx(dim, 'flex items-center justify-center rounded-full bg-white text-basil-700 shadow-md transition active:scale-95')}
      aria-label={isPlaying ? 'Pause' : 'Play'}
    >
      {isPlaying ? <Pause className="h-1/2 w-1/2 fill-current" /> : <Play className="ml-0.5 h-1/2 w-1/2 fill-current" />}
    </button>
  )
}

/** Square-ish preview tile for feed cards and the gallery. */
export function MediaTile({ media, className }: { media: Media; className?: string }) {
  const url = useMediaUrl(media.kind === 'audio' ? undefined : media.path)
  if (media.kind === 'audio') {
    return (
      <div className={clsx('relative flex items-center justify-center bg-gradient-to-br from-basil-500 to-basil-800', className)}>
        <Music className="absolute top-2 left-2 h-4 w-4 text-white/70" />
        <Bars />
        <div className="absolute">
          <AudioButton media={media} />
        </div>
      </div>
    )
  }
  if (!url) return <div className={clsx('animate-pulse bg-stone-200', className)} />
  if (media.kind === 'video') {
    return (
      <div className={clsx('relative bg-black', className)}>
        <video src={`${url}#t=0.1`} preload="metadata" muted playsInline className="h-full w-full object-cover" />
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-black/40">
            <Play className="ml-0.5 h-6 w-6 fill-white text-white" />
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
  if (!url) return <div className="aspect-square w-full animate-pulse bg-stone-200" />
  if (media.kind === 'image') return <img src={url} alt="" className="max-h-[75vh] w-full object-contain" />
  if (media.kind === 'video') return <video src={url} controls playsInline className="max-h-[75vh] w-full bg-black" />
  return (
    <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-4 bg-gradient-to-br from-basil-500 to-basil-800 p-6">
      <Music className="h-10 w-10 text-white/80" />
      <audio src={url} controls className="w-full" />
    </div>
  )
}

function Bars() {
  const heights = [30, 55, 40, 75, 50, 90, 60, 35, 70, 45, 80, 40, 55, 30]
  return (
    <div className="flex h-1/2 w-3/4 items-center justify-center gap-[3px] opacity-30">
      {heights.map((h, i) => (
        <span key={i} className="w-1 rounded-full bg-white" style={{ height: `${h}%` }} />
      ))}
    </div>
  )
}
