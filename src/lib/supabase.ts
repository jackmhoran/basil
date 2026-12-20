import { Capacitor } from '@capacitor/core'
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isConfigured = Boolean(url && key)

const apiUrl = url ?? 'http://localhost:54321'
const apiKey = key ?? 'missing-key'
const native = Capacitor.isNativePlatform()

export const supabase = createClient(apiUrl, apiKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    // In the app, sign in comes back through a basil:// link. PKCE means that link is useless to anyone else.
    flowType: native ? 'pkce' : 'implicit',
    detectSessionInUrl: !native,
  },
})

/**
 * Emails a password reset link that works on any device. It has its own client because a PKCE link
 * only works where it was requested, and the email may open in Safari instead of the app.
 */
export async function sendPasswordReset(email: string, redirectTo: string) {
  const oneOff = createClient(apiUrl, apiKey, { auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'basil.reset' } })
  const { error } = await oneOff.auth.resetPasswordForEmail(email, { redirectTo })
  if (error) throw error
}
