import { useQueryClient } from '@tanstack/react-query'
import { Camera, LogOut } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Avatar, ErrorNote, Spinner } from '../components/ui'
import { deleteAccount, updateProfile } from '../lib/api'
import { useAuth, useMe } from '../lib/auth'
import { uploadAvatar } from '../lib/media'
import { supabase } from '../lib/supabase'
import { localTimezone } from '../lib/time'

export function Settings() {
  const me = useMe()
  const { refreshProfile, session } = useAuth()
  const qc = useQueryClient()
  const nav = useNavigate()
  const [name, setName] = useState(me.display_name)
  const [bio, setBio] = useState(me.bio)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [pw, setPw] = useState('')
  const [pwMsg, setPwMsg] = useState<string | null>(null)

  const refresh = async () => {
    refreshProfile()
    await qc.invalidateQueries({ queryKey: ['profile'] })
    void qc.invalidateQueries({ queryKey: ['activities'] })
  }

  async function onAvatar(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const old = me.avatar_path
      const path = await uploadAvatar(me.id, file)
      await updateProfile(me.id, { avatar_path: path })
      if (old) await supabase.storage.from('avatars').remove([old])
      await refresh()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await updateProfile(me.id, { display_name: name.trim(), bio: bio.trim(), timezone: localTimezone() })
      await refresh()
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault()
    const { error } = await supabase.auth.updateUser({ password: pw })
    setPwMsg(error ? error.message : 'Password updated')
    if (!error) setPw('')
  }

  async function destroy() {
    const typed = prompt(`This permanently deletes your account, activities and media. Type your username (${me.username}) to confirm.`)
    if (typed?.trim().toLowerCase() !== me.username) return
    setBusy(true)
    try {
      await deleteAccount(me.id)
      qc.clear()
      nav('/login', { replace: true })
    } catch (e) {
      setError(e)
      setBusy(false)
    }
  }

  return (
    <div className="space-y-8 p-4">
      <form onSubmit={save} className="space-y-4">
        <h1 className="text-[28px] leading-tight font-semibold">Edit profile</h1>
        <label className="relative mx-auto block w-fit cursor-pointer">
          <Avatar profile={me} size={96} />
          <span className="absolute right-0 bottom-0 rounded-full bg-ink p-2 text-paper ring-4 ring-paper">
            {busy ? <Spinner className="h-4 w-4 text-white" /> : <Camera className="h-4 w-4" />}
          </span>
          <input type="file" accept="image/*" className="hidden" onChange={(e) => onAvatar(e.target.files?.[0])} />
        </label>
        <div>
          <label className="label" htmlFor="name">Name</label>
          <input id="name" className="input" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="label">Username</label>
          <input className="input bg-stone-100 text-stone-500 shadow-none" value={`@${me.username}`} disabled />
        </div>
        <div>
          <label className="label" htmlFor="bio">Bio</label>
          <textarea id="bio" className="input min-h-24" value={bio} maxLength={300} onChange={(e) => setBio(e.target.value)} placeholder="Guitarist, bedroom producer, sketchbook-a-day…" />
          <p className="mt-1 text-right text-xs text-stone-400">{bio.length}/300</p>
        </div>
        <ErrorNote error={error} />
        <button className="btn-primary w-full" disabled={busy}>
          {saved ? 'Saved ✓' : 'Save'}
        </button>
      </form>

      <form onSubmit={changePassword} className="space-y-3">
        <h2 className="text-xl font-semibold">Account</h2>
        <p className="text-sm text-stone-500">Signed in as {session?.user.email}</p>
        <div className="flex gap-2">
          <input className="input" type="password" placeholder="New password" minLength={8} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          <button className="btn-secondary shrink-0" disabled={pw.length < 8}>
            Update
          </button>
        </div>
        {pwMsg && <p className="text-sm text-stone-600">{pwMsg}</p>}
      </form>

      <div className="space-y-3">
        <button
          className="btn-secondary w-full"
          onClick={async () => {
            await supabase.auth.signOut()
            qc.clear()
            nav('/login')
          }}
        >
          <LogOut className="h-4 w-4" /> Log out
        </button>
        <button className="btn w-full text-red-600 hover:bg-red-50" onClick={destroy} disabled={busy}>
          Delete account
        </button>
      </div>
    </div>
  )
}
