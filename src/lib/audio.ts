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
}

let snapshot: { current: string | null; playing: boolean } = { current, playing }
export function useAudioPlayer() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => {
      if (snapshot.current !== current || snapshot.playing !== playing) snapshot = { current, playing }
      return snapshot
    },
  )
}
