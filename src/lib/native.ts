// What the iPhone app can do that a browser can't. Everything here is safe to call on the web.
import { App as CapApp } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { Keyboard } from '@capacitor/keyboard'
import { Share } from '@capacitor/share'
import { SplashScreen } from '@capacitor/splash-screen'
import { deepLinkPath, isAuthCallback } from './deepLink'
import { initPushListeners, setPushEnvironment, syncPush } from './push'
import { URL_SCHEME } from './site'
import { supabase } from './supabase'

export const isNative = Capacitor.isNativePlatform()

/** Where Google sends people back to inside the app. Must be in Supabase's redirect allow list. */
export const NATIVE_AUTH_REDIRECT = `${URL_SCHEME}://auth/callback`

interface BasilNativePlugin {
  pushEnvironment(): Promise<{ environment: 'sandbox' | 'production' }>
  signInWithApple(options: { hashedNonce: string }): Promise<{ identityToken: string; name: string }>
}
const BasilNative = registerPlugin<BasilNativePlugin>('BasilNative')

let started = false

/** Call once at launch with the router's navigate. */
export function initNative(navigate: (path: string) => void) {
  if (!isNative || started) return
  started = true
  document.documentElement.classList.add('native')

  const open = async (url: string) => {
    if (isAuthCallback(url)) {
      void Browser.close().catch(() => {})
      const params = new URL(url).searchParams
      const code = params.get('code')
      const { error } = code ? await supabase.auth.exchangeCodeForSession(code) : { error: null }
      if (error || !code) navigate('/login?error=' + encodeURIComponent(error?.message ?? params.get('error_description') ?? 'Sign in was cancelled'))
      return
    }
    const path = deepLinkPath(url)
    if (path) navigate(path)
  }
  // The launch URL is also delivered as an event once a listener exists.
  void CapApp.addListener('appUrlOpen', ({ url }) => void open(url))

  // The dock would float above the keyboard, so hide it while typing.
  void Keyboard.addListener('keyboardWillShow', () => document.documentElement.classList.add('keyboard-open'))
  void Keyboard.addListener('keyboardWillHide', () => document.documentElement.classList.remove('keyboard-open'))

  initPushListeners(navigate)
  void startPush()
}

async function startPush() {
  try {
    setPushEnvironment((await BasilNative.pushEnvironment()).environment)
  } catch {
    // Keep the production default.
  }
  supabase.auth.onAuthStateChange((event, session) => {
    // Calling Supabase inside this callback can deadlock, so step out of it first.
    if (session && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN')) setTimeout(() => void syncPush(), 0)
  })
}

export function hideSplash() {
  if (isNative) void SplashScreen.hide().catch(() => {})
}

/** A light tap you can feel, e.g. when snapping. */
export function tapHaptic() {
  if (isNative) void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
}

/** Opens the iOS share sheet. False when there isn't one to open (on the web, or it failed). */
export async function nativeShare(data: { title: string; text?: string; url: string }): Promise<boolean> {
  if (!isNative) return false
  try {
    await Share.share(data)
    return true
  } catch (e) {
    return e instanceof Error && /cancel/i.test(e.message)
  }
}

/** Google refuses to run inside an app's own web view, so sign in happens in the system browser sheet. */
export async function openAuthPage(url: string) {
  await Browser.open({ url })
}

const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')

/** Returns false if the person closed Apple's sheet. */
export async function signInWithApple(): Promise<boolean> {
  const nonce = hex(crypto.getRandomValues(new Uint8Array(32)).buffer)
  const hashedNonce = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce)))
  let result: { identityToken: string; name: string }
  try {
    result = await BasilNative.signInWithApple({ hashedNonce })
  } catch (e) {
    if ((e as { code?: string }).code === 'CANCELLED') return false
    throw e
  }
  const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: result.identityToken, nonce })
  if (error) throw error
  // Apple sends the name once, and not inside the token, so the new profile starts without it.
  if (result.name) await supabase.from('profiles').update({ display_name: result.name.slice(0, 50) }).eq('id', data.user.id).eq('display_name', '')
  return true
}
