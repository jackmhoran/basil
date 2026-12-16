import { useSyncExternalStore } from 'react'

/** One shared <audio> element so only one preview plays at a time. */
const el = typeof Audio !== 'undefined' ? new Audio() : null
let current: string | null = null
let playing = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

el?.addEventListener('ended', () => {
  playing = false
  emit()
})
el?.addEventListener('pause', () => {
  playing = false
  emit()
})
el?.addEventListener('play', () => {
  playing = true
  emit()
})
// Progress (0..1) of the current clip, for waveform players. Throttled by the browser (~4/s).
let progress = 0
el?.addEventListener('timeupdate', () => {
  progress = el.duration ? el.currentTime / el.duration : 0
  emit()
})
el?.addEventListener('ended', () => {
  progress = 0
  emit()
})

export const audioPlayer = {
  toggle(id: string, url: string) {
    if (!el) return
    if (current === id && playing) {
      el.pause()
      return
    }
    if (current !== id) {
      current = id
      el.src = url
    }
    void el.play()
    emit()
  },
  stop() {
    el?.pause()
  },
  /** Jump to a fraction (0..1) of the clip, starting it if it isn't the current one. */
  seek(id: string, url: string, fraction: number) {
    if (!el) return
    const go = () => {
      if (el.duration) el.currentTime = fraction * el.duration
      void el.play()
    }
    if (current !== id) {
      current = id
      el.src = url
      el.addEventListener('loadedmetadata', go, { once: true })
      emit()
    } else go()
  },
}

let snapshot: { current: string | null; playing: boolean; progress: number } = { current, playing, progress }
export function useAudioPlayer() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => {
      if (snapshot.current !== current || snapshot.playing !== playing || snapshot.progress !== progress) snapshot = { current, playing, progress }
      return snapshot
    },
  )
}
