// node --test supabase/functions/push/apns.test.ts
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { IncomingHttpHeaders } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, beforeEach, test } from 'node:test'
import { buildPayload, collapseId, createProviderJwt, getProviderJwt, parseP8, sendApns, shouldDeleteToken, truncate } from './apns.ts'
import type { ApnsConfig, PushKind, PushNotification } from './apns.ts'

const ACTOR = '11111111-2222-4333-8444-555555555555'
const ACTIVITY = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const USER = '99999999-2222-4333-8444-555555555555'
const SECRET = 'ab'.repeat(32)

const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const pem = `-----BEGIN PRIVATE KEY-----\n${Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey))
  .toString('base64')
  .replace(/(.{64})/g, '$1\n')}\n-----END PRIVATE KEY-----\n`
const config: ApnsConfig = { keyP8: pem, keyId: 'KEY1234567', teamId: 'TEAM123456', bundleId: 'com.example.app' }

function make(kind: PushKind, over: Partial<PushNotification> = {}): PushNotification {
  const onActivity = kind === 'snap' || kind === 'comment'
  return {
    id: 42,
    kind,
    actor: { id: ACTOR, username: 'ada', display_name: 'Ada' },
    activity: onActivity ? { id: ACTIVITY, title: 'Morning pages' } : null,
    comment: kind === 'comment' ? { body: 'Love this' } : null,
    ...over,
  }
}

async function checkJwt(jwt: string) {
  const [h, p, s] = jwt.split('.')
  const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString())
  const valid = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    pair.publicKey,
    Buffer.from(s, 'base64url'),
    new TextEncoder().encode(`${h}.${p}`),
  )
  return { header: decode(h), claims: decode(p), valid, signatureBytes: Buffer.from(s, 'base64url').length }
}

const size = (value: unknown) => Buffer.byteLength(JSON.stringify(value))

// --- Mock of both APNs and the Supabase REST API -------------------------------------------

interface Seen { method: string; url: URL; headers: IncomingHttpHeaders; body: string }
let seen: Seen[] = []
let row: { pushed: boolean; read_at: string | null; data: PushNotification }
let devices: { token: string; environment: string }[] = []
let apnsReply: (token: string) => { status: number; reason?: string }

const server = createServer(async (req, res) => {
  let body = ''
  for await (const chunk of req) body += chunk
  const url = new URL(req.url!, 'http://mock')
  seen.push({ method: req.method!, url, headers: req.headers, body })
  const reply = (status: number, value?: unknown, headers = {}) => {
    res.writeHead(status, { 'content-type': 'application/json', ...headers })
    res.end(value === undefined ? undefined : JSON.stringify(value))
  }
  if (url.pathname.startsWith('/3/device/')) {
    const { status, reason } = apnsReply(url.pathname.split('/')[3])
    return reply(status, reason ? { reason } : undefined)
  }
  if (url.pathname === '/rest/v1/rpc/check_push_secret') return reply(200, JSON.parse(body).p_secret === SECRET)
  if (url.pathname === '/rest/v1/push_tokens') return reply(200, req.method === 'GET' ? devices : [])
  if (url.pathname === '/rest/v1/notifications') {
    if (req.method === 'HEAD') return reply(200, undefined, { 'content-range': '0-2/3' })
    if (req.method === 'GET') return reply(200, [row.data])
    const free = !row.pushed
    row.pushed = true
    return reply(200, free ? [{ user_id: USER, read_at: row.read_at }] : [])
  }
  reply(404, {})
})

let base = ''
let handler: (req: Request) => Promise<Response>
const env: Record<string, string | undefined> = {}
const realFetch = globalThis.fetch

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  // The edge function runs unmodified, with Deno's globals stubbed and Apple's hosts sent to the mock.
  globalThis.fetch = (input, init) => {
    const url = String(input)
    const apple = /^https:\/\/(api(?:\.sandbox)?\.push\.apple\.com)(\/.*)$/.exec(url)
    return apple ? realFetch(`${base}${apple[2]}?host=${apple[1]}`, init) : realFetch(url, init)
  }
  Object.assign(globalThis, {
    Deno: { env: { get: (name: string) => env[name] }, serve: (h: typeof handler) => void (handler = h) },
  })
  await import(new URL('./index.ts', import.meta.url).href)
})

after(() => {
  globalThis.fetch = realFetch
  server.close()
})

beforeEach(() => {
  seen = []
  row = { pushed: false, read_at: null, data: make('comment') }
  devices = [{ token: 'a'.repeat(64), environment: 'production' }]
  apnsReply = () => ({ status: 200 })
  for (const key of Object.keys(env)) delete env[key]
  Object.assign(env, {
    SUPABASE_URL: base,
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_test' }),
    APNS_KEY_P8: pem,
    APNS_KEY_ID: config.keyId,
    APNS_TEAM_ID: config.teamId,
    APNS_BUNDLE_ID: config.bundleId,
  })
})

const call = async (secret = SECRET, body: unknown = { notification_id: 42 }) => {
  const res = await handler(new Request('http://fn/push', { method: 'POST', headers: { 'x-push-secret': secret }, body: JSON.stringify(body) }))
  return { status: res.status, body: (await res.json()) as Record<string, unknown> }
}
const apnsCalls = () => seen.filter((s) => s.url.pathname.startsWith('/3/device/'))
const claims = () => seen.filter((s) => s.method === 'PATCH')

// --- Provider token ---------------------------------------------------------------------

test('JWT has the right claims and verifies with the public key', async () => {
  const now = 1_800_000_000_000
  const { header, claims: payload, valid, signatureBytes } = await checkJwt(await createProviderJwt(config, now))
  assert.deepEqual(header, { alg: 'ES256', kid: 'KEY1234567' })
  assert.deepEqual(payload, { iss: 'TEAM123456', iat: 1_800_000_000 })
  assert.equal(signatureBytes, 64)
  assert.ok(valid)
})

test('keys pasted with literal \\n, CRLF or quotes still parse', async () => {
  const expected = Buffer.from(parseP8(pem))
  for (const variant of [pem.replaceAll('\n', '\\n'), pem.replaceAll('\n', '\\r\\n'), pem.replaceAll('\n', '\r\n'), `"${pem.replaceAll('\n', '\\n')}"`]) {
    assert.deepEqual(Buffer.from(parseP8(variant)), expected)
    assert.ok((await checkJwt(await createProviderJwt({ ...config, keyP8: variant }))).valid)
  }
})

test('JWT is reused for 40 minutes, then replaced', async () => {
  const own = { ...config, keyId: 'CACHETEST1' }
  const first = await getProviderJwt(own, 0)
  assert.equal(await getProviderJwt(own, 39 * 60_000), first)
  assert.notEqual(await getProviderJwt(own, 41 * 60_000), first)
  assert.notEqual(await getProviderJwt({ ...own, teamId: 'OTHERTEAM1' }, 41 * 60_000), await getProviderJwt(own, 41 * 60_000))
})

// --- Payload ----------------------------------------------------------------------------

test('payloads and paths for all five kinds', () => {
  const expected: Record<PushKind, [string, string, string, string]> = {
    snap: ['Ada', 'snapped Morning pages', `/a/${ACTIVITY}`, `activity-${ACTIVITY}`],
    comment: ['Ada commented on Morning pages', 'Love this', `/a/${ACTIVITY}#comments`, `activity-${ACTIVITY}`],
    follow: ['Ada', 'started following you', '/u/ada', 'follows'],
    follow_request: ['Ada', 'wants to follow you', '/notifications', 'follows'],
    follow_accept: ['Ada', 'accepted your follow request', '/u/ada', 'follows'],
  }
  for (const [kind, [title, body, path, thread]] of Object.entries(expected)) {
    assert.deepEqual(buildPayload(make(kind as PushKind), 3), {
      aps: { alert: { title, body }, sound: 'default', badge: 3, 'thread-id': thread },
      path,
    })
  }
})

test('missing names and titles fall back like the app does', () => {
  const snap = make('snap', { actor: { id: ACTOR, username: 'ada', display_name: '' }, activity: { id: ACTIVITY, title: '' } })
  assert.deepEqual(buildPayload(snap, 1).aps.alert, { title: 'ada', body: 'snapped Untitled session' })
  assert.equal(buildPayload(make('follow', { actor: null }), 1).aps.alert.title, 'Someone')
  assert.equal(buildPayload(make('follow', { actor: null }), 1).path, '/notifications')
})

test('truncation keeps emoji whole', () => {
  const family = '👩‍👩‍👧‍👦'
  assert.equal(truncate('short', 120, 700), 'short')
  assert.equal(truncate('x'.repeat(120), 120, 700), 'x'.repeat(120))
  assert.equal(truncate('x'.repeat(121), 120, 700), `${'x'.repeat(119)}…`)
  assert.equal(truncate(family.repeat(10), 4, 700), `${family.repeat(3)}…`)
  // 25 bytes each: three fit in 80 along with the ellipsis.
  assert.equal(truncate(family.repeat(10), 120, 80), `${family.repeat(3)}…`)
  assert.equal(truncate('two\n\nlines\u0007', 120, 700), 'two lines')
})

test('worst-case text stays under 4096 bytes', () => {
  for (const unit of ['👩‍👩‍👧‍👦', '漢', '"', '\\', '\u0001', '🇬🇧', 'e' + '\u0301'.repeat(900), '\u2028']) {
    const long = unit.repeat(1000)
    for (const kind of ['snap', 'comment', 'follow', 'follow_request', 'follow_accept'] as const) {
      const payload = buildPayload(
        make(kind, {
          actor: { id: ACTOR, username: 'a'.repeat(20), display_name: long },
          activity: { id: ACTIVITY, title: long },
          comment: { body: long },
        }),
        99_999,
      )
      assert.ok(size(payload) < 4096, `${kind} was ${size(payload)} bytes`)
      const text = JSON.stringify(payload)
      assert.deepEqual(JSON.parse(text), payload)
      assert.ok(payload.aps.alert.title.isWellFormed() && payload.aps.alert.body.isWellFormed())
    }
  }
})

test('collapse ids fit in 64 bytes and tell people apart', () => {
  for (const kind of ['snap', 'comment', 'follow', 'follow_request', 'follow_accept'] as const) {
    assert.ok(Buffer.byteLength(collapseId(make(kind))) <= 64)
  }
  assert.notEqual(collapseId(make('snap')), collapseId(make('snap', { actor: { id: USER, username: 'bo', display_name: 'Bo' } })))
  assert.notEqual(collapseId(make('comment')), collapseId(make('comment', { id: 43 })))
})

test('only permanently dead tokens are deleted', () => {
  const cases: [number, string | null, boolean][] = [
    [410, 'Unregistered', true],
    [410, 'ExpiredToken', true],
    [410, null, true],
    [400, 'BadDeviceToken', true],
    [400, 'Unregistered', true],
    [400, 'DeviceTokenNotForTopic', true],
    [400, 'BadTopic', false],
    [400, 'PayloadEmpty', false],
    [400, null, false],
    [403, 'InvalidProviderToken', false],
    [403, 'ExpiredProviderToken', false],
    [413, 'PayloadTooLarge', false],
    [429, 'TooManyRequests', false],
    [500, 'InternalServerError', false],
    [503, null, false],
    [0, null, false],
    [200, null, false],
  ]
  for (const [status, reason, expected] of cases) assert.equal(shouldDeleteToken(status, reason), expected, `${status} ${reason}`)
})

// --- Sending ----------------------------------------------------------------------------

test('sendApns posts the request APNs expects', async () => {
  const payload = buildPayload(make('comment', { comment: { body: 'Très bien 🎻' } }), 2)
  const result = await sendApns({ config, token: 'f'.repeat(64), environment: 'production', payload, collapseId: 'abc', host: base })
  assert.deepEqual(result, { ok: true, status: 200, reason: null })
  const [request] = apnsCalls()
  assert.equal(request.method, 'POST')
  assert.equal(request.url.pathname, `/3/device/${'f'.repeat(64)}`)
  assert.equal(request.headers['apns-topic'], 'com.example.app')
  assert.equal(request.headers['apns-push-type'], 'alert')
  assert.equal(request.headers['apns-priority'], '10')
  assert.equal(request.headers['apns-collapse-id'], 'abc')
  assert.ok(Number(request.headers['apns-expiration']) > Date.now() / 1000)
  assert.match(request.headers.authorization!, /^bearer /)
  assert.ok((await checkJwt(request.headers.authorization!.slice(7))).valid)
  assert.deepEqual(JSON.parse(request.body), payload)
})

test('sendApns reports failures instead of throwing', async () => {
  const options = { config, token: 'f'.repeat(64), environment: 'sandbox', payload: buildPayload(make('snap'), 1) } as const
  apnsReply = () => ({ status: 400, reason: 'BadDeviceToken' })
  assert.deepEqual(await sendApns({ ...options, host: base }), { ok: false, status: 400, reason: 'BadDeviceToken' })
  apnsReply = () => ({ status: 503 })
  assert.deepEqual(await sendApns({ ...options, host: base }), { ok: false, status: 503, reason: null })
  assert.deepEqual(await sendApns({ ...options, host: 'http://127.0.0.1:1' }), { ok: false, status: 0, reason: null })
  assert.deepEqual(await sendApns({ ...options, config: { ...config, keyP8: 'nonsense' }, host: base }), { ok: false, status: 0, reason: null })
})

// --- The edge function, start to finish -----------------------------------------------------

test('function rejects callers without the secret', async () => {
  assert.equal((await handler(new Request('http://fn/push'))).status, 405)
  assert.equal((await call('')).status, 401)
  assert.equal(seen.length, 0)
  assert.equal((await call('cd'.repeat(32))).status, 401)
  assert.equal((await call(SECRET, { notification_id: '42 or 1=1' })).status, 400)
  assert.equal(claims().length, 0)
})

test('function leaves the notification unclaimed when APNs is not set up', async () => {
  env.APNS_KEY_ID = undefined
  assert.deepEqual(await call(), { status: 200, body: { skipped: 'not configured' } })
  env.APNS_KEY_ID = config.keyId
  env.APNS_KEY_P8 = 'nonsense'
  assert.equal((await call()).status, 500)
  assert.equal(claims().length, 0)
})

test('function sends once, with the unread count, to the right host', async () => {
  devices.push({ token: 'b'.repeat(64), environment: 'sandbox' })
  assert.deepEqual(await call(), { status: 200, body: { sent: 2, failed: 0, removed: 0 } })
  const hosts = Object.fromEntries(apnsCalls().map((c) => [c.url.pathname.slice(10, 11), c.url.searchParams.get('host')]))
  assert.deepEqual(hosts, { a: 'api.push.apple.com', b: 'api.sandbox.push.apple.com' })
  assert.equal(JSON.parse(apnsCalls()[0].body).aps.badge, 3)
  assert.deepEqual((await call()).body, { skipped: 'already pushed or deleted' })
  assert.equal(apnsCalls().length, 2)
})

test('function skips notifications already read', async () => {
  row.read_at = '2026-01-01T00:00:00Z'
  assert.deepEqual((await call()).body, { skipped: 'already read' })
  assert.equal(apnsCalls().length, 0)
})

test('a dead token is removed and does not stop the others', async () => {
  devices = ['a', 'b', 'c'].map((c) => ({ token: c.repeat(64), environment: 'production' }))
  apnsReply = (token) => (token[0] === 'a' ? { status: 410, reason: 'Unregistered' } : token[0] === 'b' ? { status: 500 } : { status: 200 })
  assert.deepEqual((await call()).body, { sent: 1, failed: 1, removed: 1 })
  const deletes = seen.filter((s) => s.method === 'DELETE')
  assert.equal(deletes.length, 1)
  assert.equal(deletes[0].url.searchParams.get('token'), `eq.${'a'.repeat(64)}`)
  assert.equal(deletes[0].url.searchParams.get('user_id'), `eq.${USER}`)
})

test('function works with new secret keys and the legacy service role key', async () => {
  await call()
  assert.equal(claims()[0].headers.apikey, 'sb_secret_test')
  assert.equal(claims()[0].headers.authorization, undefined)
  seen = []
  row.pushed = false
  env.SUPABASE_SECRET_KEYS = undefined
  env.SUPABASE_SERVICE_ROLE_KEY = 'eyJlegacy'
  await call()
  assert.equal(claims()[0].headers.apikey, 'eyJlegacy')
  assert.equal(claims()[0].headers.authorization, 'Bearer eyJlegacy')
})
