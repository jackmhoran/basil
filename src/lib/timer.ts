import { useSyncExternalStore } from 'react'

export interface TimerState {
  typeId: string
  projectId?: string | null
  startedAt: string // ISO of first start
  accumulatedMs: number
  runningSince: number | null // epoch ms
}

const KEY = 'basil.timer'
const listeners = new Set<() => void>()
let state: TimerState | null = read()

function read(): TimerState | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as TimerState) : null
  } catch {
    return null
  }
}

function write(next: TimerState | null) {
  state = next
  if (next) localStorage.setItem(KEY, JSON.stringify(next))
  else localStorage.removeItem(KEY)
  listeners.forEach((l) => l())
}

window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
    state = read()
    listeners.forEach((l) => l())
  }
})

export const timer = {
  start(typeId: string, projectId: string | null = null) {
    write({ typeId, projectId, startedAt: new Date().toISOString(), accumulatedMs: 0, runningSince: Date.now() })
  },
  pause() {
    if (!state?.runningSince) return
    write({ ...state, accumulatedMs: state.accumulatedMs + Date.now() - state.runningSince, runningSince: null })
  },
  resume() {
    if (!state || state.runningSince) return
    write({ ...state, runningSince: Date.now() })
  },
  setType(typeId: string) {
    if (state) write({ ...state, typeId })
  },
  setProject(projectId: string | null) {
    if (state) write({ ...state, projectId })
  },
  clear() {
    write(null)
  },
  elapsed(s: TimerState | null = state): number {
    if (!s) return 0
    return s.accumulatedMs + (s.runningSince ? Date.now() - s.runningSince : 0)
  },
}

export function useTimer(): TimerState | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}
