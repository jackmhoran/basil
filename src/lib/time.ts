const dayFormatters = new Map<string, Intl.DateTimeFormat>()

/** YYYY-MM-DD for a date in a given IANA timezone. */
export function dayKey(date: Date | string, tz: string): string {
  let f = dayFormatters.get(tz)
  if (!f) {
    try {
      f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
    } catch {
      f = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' })
    }
    dayFormatters.set(tz, f)
  }
  return f.format(typeof date === 'string' ? new Date(date) : date)
}

/** Parse a YYYY-MM-DD key into a UTC-midnight Date for calendar math. */
export function keyToDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export function dateToKey(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export function addDays(key: string, n: number): string {
  const d = keyToDate(key)
  d.setUTCDate(d.getUTCDate() + n)
  return dateToKey(d)
}

/** Monday of the week containing the given day key. */
export function weekKey(key: string): string {
  const d = keyToDate(key)
  const dow = (d.getUTCDay() + 6) % 7 // 0 = Monday
  return addDays(key, -dow)
}

export function localTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

export function computeStreaks(days: Set<string>, tz: string) {
  const today = dayKey(new Date(), tz)

  let daily = 0
  let cursor = days.has(today) ? today : addDays(today, -1)
  while (days.has(cursor)) {
    daily++
    cursor = addDays(cursor, -1)
  }

  const weeks = new Set([...days].map(weekKey))
  const thisWeek = weekKey(today)
  let weekly = 0
  let wc = weeks.has(thisWeek) ? thisWeek : addDays(thisWeek, -7)
  while (weeks.has(wc)) {
    weekly++
    wc = addDays(wc, -7)
  }

  return { daily, weekly, activeToday: days.has(today), activeThisWeek: weeks.has(thisWeek) }
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (h && m) return `${h}h ${m}m`
  if (h) return `${h}h`
  if (m) return `${m}m`
  return `${seconds}s`
}

export function formatClock(ms: number): string {
  const total = Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => n.toString().padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

export function timeAgo(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d ago`
  const d = new Date(iso)
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  })
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

/** "Morning Music" style default title. */
export function defaultTitle(startedAt: Date, typeName: string): string {
  const h = startedAt.getHours()
  const part = h < 5 ? 'Late night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : h < 21 ? 'Evening' : 'Night'
  return `${part} ${typeName.toLowerCase()} session`
}

/** Value for <input type="datetime-local"> in the browser's local time. */
export function toLocalInput(d: Date): string {
  const off = d.getTimezoneOffset() * 60000
  return new Date(d.getTime() - off).toISOString().slice(0, 16)
}
