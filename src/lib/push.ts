// Push notifications in the iPhone app. Everything here does nothing on the web.
import { Capacitor } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { supabase } from './supabase'

export type PushStatus = 'unsupported' | 'prompt' | 'granted' | 'denied'
export type PushEnvironment = 'sandbox' | 'production'

const TOKEN_KEY = 'basil.pushToken'

let environment: PushEnvironment = 'production'
let token: string | null = null
/** False from sign-out until the next enablePush/syncPush, so a late token isn't saved again. */
let wanted = false
let saving: Promise<void> = Promise.resolve()
let badgePending = false
let navigateTo: ((path: string) => void) | null = null
let tokenListener: Promise<unknown> | null = null
let tapListener: Promise<unknown> | null = null

// APNs only: an Android build would hand us Firebase tokens.
const supported = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios'

/** Builds run from Xcode get sandbox tokens; TestFlight and the App Store get production ones. Call before syncPush. */
export function setPushEnvironment(env: PushEnvironment) {
  environment = env
}

function rememberToken(value: string | null) {
  token = value
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Storage unavailable: memory is enough for this launch.
  }
}

function knownToken(): string | null {
  if (token) return token
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

async function saveToken(value: string) {
  try {
    const { data } = await supabase.auth.getSession()
    if (!data.session || !wanted) return
    const { error } = await supabase.rpc('register_push_token', { p_token: value, p_environment: environment })
    if (error) console.warn('Could not register for push:', error.message)
  } catch {
    // Offline: syncPush tries again at the next launch.
  }
}

/** Listens for the device token. Safe to call repeatedly. */
async function listenForToken() {
  tokenListener ??= PushNotifications.addListener('registration', ({ value }) => {
    if (badgePending) void clearBadge()
    if (!wanted) return
    rememberToken(value)
    saving = saveToken(value)
  })
  try {
    await tokenListener
  } catch (e) {
    tokenListener = null
    throw e
  }
}

async function register() {
  wanted = true
  await listenForToken()
  await PushNotifications.register()
}

export async function pushStatus(): Promise<PushStatus> {
  if (!supported()) return 'unsupported'
  try {
    const { receive } = await PushNotifications.checkPermissions()
    return receive === 'granted' || receive === 'denied' ? receive : 'prompt'
  } catch {
    return 'unsupported'
  }
}

/** Asks for permission if needed, then registers this device. */
export async function enablePush(): Promise<PushStatus> {
  if (!supported()) return 'unsupported'
  try {
    const { receive } = await PushNotifications.requestPermissions()
    if (receive === 'granted') await register()
  } catch {
    // The status below says where things ended up.
  }
  return pushStatus()
}

/** At launch and after signing in: registers again if permission was already given. Never prompts. */
export async function syncPush(): Promise<void> {
  if ((await pushStatus()) !== 'granted') return
  try {
    await register()
  } catch {
    // Try again next launch.
  }
}

/** Call before supabase.auth.signOut(), while the session can still remove the token. Never throws; takes 3 seconds at most. */
export async function disablePushForSignOut(): Promise<void> {
  if (!supported()) return
  wanted = false
  const removeFromServer = async () => {
    await saving
    const value = knownToken()
    if (!value) return
    const { error } = await supabase.rpc('unregister_push_token', { p_token: value })
    if (!error) rememberToken(null)
  }
  const work = Promise.allSettled([
    removeFromServer(),
    // Works offline too: iOS stops showing pushes for this app until we register again.
    PushNotifications.unregister(),
    clearBadge(),
  ])
  await Promise.race([work, new Promise((resolve) => setTimeout(resolve, 3000))])
}

/** Opens the right page when a push is tapped. Call again to replace navigate. */
export function initPushListeners(navigate: (path: string) => void): void {
  if (!supported()) return
  navigateTo = navigate
  listenForToken().catch(() => {})
  // iOS holds on to the tap that launched the app until this listener exists.
  tapListener ??= PushNotifications.addListener('pushNotificationActionPerformed', ({ actionId, notification }) => {
    if (actionId === 'dismiss') return
    const path: unknown = notification.data?.path
    if (typeof path === 'string' && /^\/(?![/\\])/.test(path)) navigateTo?.(path)
  }).catch(() => {
    tapListener = null
  })
}

/**
 * Clears the app icon badge. The plugin can only do this together with removing Basil's pushes from
 * Notification Center, and refuses until iOS has answered register(), so an early call waits for that.
 */
export async function clearBadge(): Promise<void> {
  if (!supported()) return
  try {
    await PushNotifications.removeAllDeliveredNotifications()
    badgePending = false
  } catch {
    badgePending = true
  }
}
