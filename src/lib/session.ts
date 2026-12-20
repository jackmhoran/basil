import { disablePushForSignOut } from './push'
import { supabase } from './supabase'

/** Signs out, first making sure this phone stops getting the account's notifications. */
export async function signOut() {
  await disablePushForSignOut()
  await supabase.auth.signOut()
}
