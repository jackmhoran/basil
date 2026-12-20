// APNs: provider token, payloads and sending. Only WebCrypto and fetch, so it runs in Deno and Node alike.

export type PushEnvironment = 'sandbox' | 'production'
export type PushKind = 'snap' | 'comment' | 'follow' | 'follow_request' | 'follow_accept'

export interface ApnsConfig {
  /** Contents of the .p8 file. Newlines may be real or pasted as a literal \n. */
  keyP8: string
  keyId: string
  teamId: string
  bundleId: string
}

export interface PushNotification {
  id: number
  kind: PushKind
  actor: { id: string; username: string; display_name: string | null } | null
  activity: { id: string; title: string | null } | null
  comment: { body: string } | null
}

export interface ApnsPayload {
  aps: { alert: { title: string; body: string }; sound: 'default'; badge: number; 'thread-id': string }
  path: string
}

export interface ApnsResult {
  ok: boolean
  /** 0 when APNs could not be reached. */
  status: number
  reason: string | null
}

const encoder = new TextEncoder()
const byteLength = (s: string) => encoder.encode(s).length

// --- Provider token ---------------------------------------------------------------------

function base64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function parseP8(pem: string): Uint8Array<ArrayBuffer> {
  const b64 = pem
    .replace(/\\r|\\n/g, '\n')
    .replace(/-----[^-]+-----/g, '')
    .replace(/[\s"']/g, '')
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

export async function createProviderJwt(config: ApnsConfig, nowMs = Date.now()): Promise<string> {
  const key = await crypto.subtle.importKey('pkcs8', parseP8(config.keyP8), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const part = (value: object) => base64url(encoder.encode(JSON.stringify(value)))
  const input = `${part({ alg: 'ES256', kid: config.keyId })}.${part({ iss: config.teamId, iat: Math.floor(nowMs / 1000) })}`
  // WebCrypto already returns the raw r||s form that JWTs use.
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(input))
  return `${input}.${base64url(new Uint8Array(signature))}`
}

// Apple rejects tokens older than an hour, and refreshing more often than every 20 minutes.
const JWT_TTL_MS = 40 * 60 * 1000
let cached: { config: string; jwt: string; at: number } | null = null

export async function getProviderJwt(config: ApnsConfig, nowMs = Date.now()): Promise<string> {
  const id = JSON.stringify([config.keyId, config.teamId, config.keyP8])
  if (cached && cached.config === id && nowMs - cached.at < JWT_TTL_MS) return cached.jwt
  const jwt = await createProviderJwt(config, nowMs)
  cached = { config: id, jwt, at: nowMs }
  return jwt
}

// --- Payload ----------------------------------------------------------------------------

/** One line, at most maxChars visible characters and maxBytes bytes, never cutting an emoji in half. */
export function truncate(text: string, maxChars: number, maxBytes: number): string {
  const clean = text.replace(/[\s\p{Cc}]+/gu, ' ').trim()
  const chars = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(clean), (s) => s.segment)
  if (chars.length <= maxChars && byteLength(clean) <= maxBytes) return clean
  let out = ''
  let bytes = byteLength('…')
  for (const c of chars.slice(0, maxChars - 1)) {
    bytes += byteLength(c)
    if (bytes > maxBytes) break
    out += c
  }
  return `${out.trimEnd()}…`
}

/** Where tapping the push goes in the app. */
export function pushPath(n: PushNotification): string {
  if (n.activity && n.kind === 'comment') return `/a/${n.activity.id}#comments`
  if (n.activity && n.kind === 'snap') return `/a/${n.activity.id}`
  if (n.actor && (n.kind === 'follow' || n.kind === 'follow_accept')) return `/u/${encodeURIComponent(n.actor.username)}`
  return '/notifications'
}

function alertText(n: PushNotification): { title: string; body: string } {
  // Byte caps keep the payload far below APNs' 4096 even if every character needs escaping.
  const who = truncate(n.actor?.display_name || n.actor?.username || 'Someone', 50, 250)
  const session = truncate(n.activity?.title || 'Untitled session', 80, 350)
  switch (n.kind) {
    case 'snap':
      return { title: who, body: `snapped ${session}` }
    case 'comment':
      return { title: `${who} commented on ${session}`, body: truncate(n.comment?.body ?? '', 120, 700) }
    case 'follow':
      return { title: who, body: 'started following you' }
    case 'follow_request':
      return { title: who, body: 'wants to follow you' }
    case 'follow_accept':
      return { title: who, body: 'accepted your follow request' }
  }
}

export function buildPayload(n: PushNotification, unread: number): ApnsPayload {
  return {
    aps: {
      alert: alertText(n),
      sound: 'default',
      badge: unread,
      'thread-id': n.activity ? `activity-${n.activity.id}` : 'follows',
    },
    path: pushPath(n),
  }
}

/** Repeats of the same event (snap, unsnap, snap) replace each other on the lock screen. At most 64 bytes. */
export function collapseId(n: PushNotification): string {
  const actor = n.actor?.id ?? ''
  if (n.kind === 'snap' && n.activity) return `${n.activity.id}${actor}`.replaceAll('-', '')
  if (n.kind === 'follow' || n.kind === 'follow_request') return `follow:${actor}`
  if (n.kind === 'follow_accept') return `accept:${actor}`
  return `notification:${n.id}`
}

// --- Sending ----------------------------------------------------------------------------

const HOSTS: Record<PushEnvironment, string> = {
  production: 'https://api.push.apple.com',
  sandbox: 'https://api.sandbox.push.apple.com',
}

const EXPIRES_SECONDS = 3 * 24 * 60 * 60

/** Never throws: a device that can't be reached comes back as a failed result. */
export async function sendApns(options: {
  config: ApnsConfig
  token: string
  environment: PushEnvironment
  payload: ApnsPayload
  collapseId?: string
  /** Replaces Apple's host, for tests. */
  host?: string
}): Promise<ApnsResult> {
  const { config, token, environment, payload } = options
  try {
    const headers: Record<string, string> = {
      authorization: `bearer ${await getProviderJwt(config)}`,
      'content-type': 'application/json',
      'apns-topic': config.bundleId,
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'apns-expiration': String(Math.floor(Date.now() / 1000) + EXPIRES_SECONDS),
    }
    if (options.collapseId) headers['apns-collapse-id'] = options.collapseId
    const res = await fetch(`${options.host ?? HOSTS[environment]}/3/device/${token}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    })
    const text = await res.text()
    if (res.ok) return { ok: true, status: res.status, reason: null }
    let reason: string | null = null
    try {
      reason = (JSON.parse(text) as { reason?: string }).reason ?? null
    } catch {
      // No JSON body: the status is all there is.
    }
    if (reason === 'ExpiredProviderToken') cached = null
    return { ok: false, status: res.status, reason }
  } catch {
    return { ok: false, status: 0, reason: null }
  }
}

/** True when APNs says this token will never work again. */
export function shouldDeleteToken(status: number, reason: string | null): boolean {
  if (status === 410) return true
  return status === 400 && (reason === 'BadDeviceToken' || reason === 'Unregistered' || reason === 'DeviceTokenNotForTopic')
}
