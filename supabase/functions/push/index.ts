// Sends one notification to the recipient's iPhones. Called by the notifications_push database trigger.
// Deploy with verify_jwt = false: callers prove themselves with the x-push-secret header instead.
// Never log tokens, secrets, names or message text here.

import { buildPayload, collapseId, getProviderJwt, sendApns, shouldDeleteToken } from './apns.ts'
import type { ApnsConfig, PushEnvironment, PushNotification } from './apns.ts'

const json = (body: unknown, status = 200) => Response.json(body, { status })

function apnsConfig(): ApnsConfig | null {
  const keyP8 = Deno.env.get('APNS_KEY_P8')?.trim()
  const keyId = Deno.env.get('APNS_KEY_ID')?.trim()
  const teamId = Deno.env.get('APNS_TEAM_ID')?.trim()
  const bundleId = Deno.env.get('APNS_BUNDLE_ID')?.trim()
  return keyP8 && keyId && teamId && bundleId ? { keyP8, keyId, teamId, bundleId } : null
}

/** New-style secret keys come as a JSON dictionary; older projects only have the service role key. */
function serviceKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>
    const key = keys.default ?? Object.values(keys)[0]
    if (key) return key
  } catch {
    // Fall through to the legacy key.
  }
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!legacy) throw new Error('no service key')
  return legacy
}

async function db(path: string, init: { method?: string; body?: unknown; prefer?: string } = {}): Promise<Response> {
  const key = serviceKey()
  const headers: Record<string, string> = { apikey: key, 'content-type': 'application/json' }
  // Only the legacy key is a JWT; new secret keys go in apikey alone.
  if (key.startsWith('eyJ')) headers.authorization = `Bearer ${key}`
  if (init.prefer) headers.prefer = init.prefer
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(5000),
  })
  if (!res.ok) throw new Error(`database ${init.method ?? 'GET'} ${path.split('?')[0]} returned ${res.status}`)
  return res
}

async function handle(req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)

  const secret = req.headers.get('x-push-secret') ?? ''
  if (!/^[0-9a-f]{64}$/.test(secret)) return json({ error: 'unauthorized' }, 401)
  const allowed = await (await db('rpc/check_push_secret', { method: 'POST', body: { p_secret: secret } })).json()
  if (allowed !== true) return json({ error: 'unauthorized' }, 401)

  const id = ((await req.json().catch(() => null)) as { notification_id?: unknown } | null)?.notification_id
  if (typeof id !== 'number' || !Number.isSafeInteger(id)) return json({ error: 'bad request' }, 400)

  const config = apnsConfig()
  if (!config) return json({ skipped: 'not configured' })
  // Sign before claiming, so a bad key doesn't use up the notification.
  try {
    await getProviderJwt(config)
  } catch {
    console.error('push: APNS_KEY_P8 is not a usable key')
    return json({ error: 'bad APNs key' }, 500)
  }

  // Only one caller can turn pushed_at from null into a time.
  const claimed = (await (
    await db(`notifications?id=eq.${id}&pushed_at=is.null&select=user_id,read_at`, {
      method: 'PATCH',
      body: { pushed_at: new Date().toISOString() },
      prefer: 'return=representation',
    })
  ).json()) as { user_id: string; read_at: string | null }[]
  if (!claimed.length) return json({ skipped: 'already pushed or deleted' })
  const { user_id: userId, read_at: readAt } = claimed[0]
  if (readAt) return json({ skipped: 'already read' })

  const [rows, tokens, unread] = await Promise.all([
    db(
      `notifications?id=eq.${id}&select=id,kind,actor:profiles!notifications_actor_id_fkey(id,username,display_name),activity:activities(id,title),comment:comments(body)`,
    ).then((r) => r.json() as Promise<PushNotification[]>),
    db(`push_tokens?user_id=eq.${userId}&select=token,environment`).then((r) => r.json() as Promise<{ token: string; environment: PushEnvironment }[]>),
    db(`notifications?user_id=eq.${userId}&read_at=is.null&select=id`, { method: 'HEAD', prefer: 'count=exact' }).then(
      (r) => Number(r.headers.get('content-range')?.split('/')[1]) || 1,
    ),
  ])
  const notification = rows[0]
  if (!notification) return json({ skipped: 'deleted' })

  const payload = buildPayload(notification, unread)
  const results = await Promise.all(
    tokens.map(async ({ token, environment }) => {
      const result = await sendApns({ config, token, environment, payload, collapseId: collapseId(notification) })
      if (result.ok) return 'sent'
      console.warn(`push: APNs ${environment} ${result.status} ${result.reason ?? ''}`)
      if (!shouldDeleteToken(result.status, result.reason)) return 'failed'
      try {
        await db(`push_tokens?token=eq.${token}&user_id=eq.${userId}`, { method: 'DELETE' })
        return 'removed'
      } catch {
        console.warn('push: could not remove a dead token')
        return 'failed'
      }
    }),
  )
  const count = (outcome: string) => results.filter((r) => r === outcome).length
  return json({ sent: count('sent'), failed: count('failed'), removed: count('removed') })
}

Deno.serve(async (req: Request) => {
  try {
    return await handle(req)
  } catch (e) {
    // Messages thrown above carry only a table name and status code.
    console.error('push:', e instanceof Error ? e.message : 'failed')
    return json({ error: 'internal error' }, 500)
  }
})
