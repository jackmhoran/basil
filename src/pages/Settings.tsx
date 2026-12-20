import { useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { Camera, Lock, LogOut } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AvatarCropper } from '../components/AvatarCropper'
import { BackButton } from '../components/BackButton'
import { PushOptIn } from '../components/PushOptIn'
import { Avatar, displayName, ErrorNote, Spinner } from '../components/ui'
import { deleteAccount, updateProfile, usernameAvailable } from '../lib/api'
import { useAuth, useMe } from '../lib/auth'
import { uploadAvatar } from '../lib/media'
import { useBlocks, useUnblock } from '../lib/safety'
import { signOut } from '../lib/session'
import { supabase } from '../lib/supabase'
import { localTimezone } from '../lib/time'

export function Settings() {
  const me = useMe()
  const { refreshProfile, session } = useAuth()
  const qc = useQueryClient()
  const nav = useNavigate()
  const [name, setName] = useState(me.display_name)
  const [bio, setBio] = useState(me.bio)
  const [username, setUsername] = useState(me.username)
  const [privBusy, setPrivBusy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const [cropFile, setCropFile] = useState<File | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [pw, setPw] = useState('')
  const [pwMsg, setPwMsg] = useState<string | null>(null)

  const refresh = async () => {
    refreshProfile()
    await qc.invalidateQueries({ queryKey: ['profile'] })
    void qc.invalidateQueries({ queryKey: ['activities'] })
  }

  async function onAvatar(blob: Blob) {
    setCropFile(null)
    setAvatarBusy(true)
    setError(null)
    try {
      const old = me.avatar_path
      const path = await uploadAvatar(me.id, blob)
      await updateProfile(me.id, { avatar_path: path })
      if (old) await supabase.storage.from('avatars').remove([old])
      await refresh()
    } catch (e) {
      setError(e)
    } finally {
      setAvatarBusy(false)
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const u = username.trim().toLowerCase()
      if (u !== me.username) {
        if (!/^[a-z0-9_]{3,20}$/.test(u)) throw new Error('Username must be 3–20 characters: letters, numbers or _')
        if (!(await usernameAvailable(u))) throw new Error('That username is taken')
      }
      await updateProfile(me.id, { display_name: name.trim(), bio: bio.trim(), timezone: localTimezone(), username: u })
      await refresh()
      nav(`/u/${u}`)
    } catch (e) {
      setError(e)
      setBusy(false)
    }
  }

  async function setPrivate(on: boolean) {
    if (!on && !confirm('Make your account public? Anyone on Basil can see your sessions, and pending follow requests are accepted.')) return
    setPrivBusy(true)
    setError(null)
    try {
      await updateProfile(me.id, { is_private: on })
      await refresh()
      void qc.invalidateQueries({ queryKey: ['notifications'] })
    } catch (e) {
      setError(e)
    } finally {
      setPrivBusy(false)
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
        <BackButton fallback={`/u/${me.username}`} />
        <h1 className="text-[28px] leading-tight font-semibold">Edit profile</h1>
        <label className="relative mx-auto block w-fit cursor-pointer">
          <Avatar profile={me} size={96} />
          <span className="absolute right-0 bottom-0 rounded-full bg-ink p-2 text-paper ring-4 ring-paper">
            {avatarBusy ? <Spinner className="h-4 w-4 text-white" /> : <Camera className="h-4 w-4" />}
          </span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={avatarBusy}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = '' // so picking the same file again still fires onChange
              if (file) setCropFile(file)
            }}
          />
        </label>
        {cropFile && <AvatarCropper file={cropFile} onCancel={() => setCropFile(null)} onDone={onAvatar} />}
        <div>
          <label className="label" htmlFor="name">Name</label>
          <input id="name" className="input" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="username">Username</label>
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-400">@</span>
            <input
              id="username"
              className="input pl-7"
              value={username}
              maxLength={20}
              autoCapitalize="none"
              autoCorrect="off"
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="bio">Bio</label>
          <textarea id="bio" className="input min-h-24" value={bio} maxLength={300} onChange={(e) => setBio(e.target.value)} placeholder="Guitarist, bedroom producer, sketchbook-a-day…" />
          <p className="mt-1 text-right text-xs text-stone-400">{bio.length}/300</p>
        </div>
        <ErrorNote error={error} />
        <button className="btn-primary w-full" disabled={busy || avatarBusy}>
          {busy ? <Spinner className="h-4 w-4 text-white" /> : 'Save'}
        </button>
      </form>

      <div className="space-y-3">
        <h2 className="text-xl font-semibold">Privacy</h2>
        <button
          type="button"
          role="switch"
          aria-checked={me.is_private}
          disabled={privBusy}
          onClick={() => setPrivate(!me.is_private)}
          className="card flex w-full items-center gap-3 p-4 text-left"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-paper text-stone-600">
            <Lock className="h-[18px] w-[18px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Private account</span>
            <span className="block text-sm text-stone-500">
              {me.is_private ? 'Only people you accept can see your sessions.' : 'Anyone on Basil can see your sessions.'}
            </span>
          </span>
          <span className={clsx('relative h-7 w-12 shrink-0 rounded-full transition-colors', me.is_private ? 'bg-basil-600' : 'bg-stone-300')}>
            <span className={clsx('absolute top-1 h-5 w-5 rounded-full bg-white shadow-card transition-all', me.is_private ? 'left-6' : 'left-1')} />
          </span>
        </button>
      </div>

      <PushOptIn always />

      <BlockedAccounts />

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
            await signOut()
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

      <nav aria-label="About Basil" className="flex justify-center gap-6 text-sm font-medium text-stone-500">
        <Link to="/terms" className="py-2 hover:text-ink">
          Terms
        </Link>
        <Link to="/privacy" className="py-2 hover:text-ink">
          Privacy
        </Link>
        <Link to="/support" className="py-2 hover:text-ink">
          Support
        </Link>
      </nav>
    </div>
  )
}

/** Only there if you've blocked someone. */
function BlockedAccounts() {
  const blocks = useBlocks()
  const { unblock, busyId, error } = useUnblock()
  if (!blocks.error && !blocks.data?.length) return null
  return (
    <div className="space-y-3">
      <h2 className="text-xl font-semibold">Blocked accounts</h2>
      {!!blocks.data?.length && (
        <ul className="card divide-y divide-stone-200/70 overflow-hidden">
          {blocks.data.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar profile={p} size={40} />
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate font-semibold">{displayName(p)}</p>
                <p className="truncate font-mono text-[11px] text-stone-500">@{p.username}</p>
              </div>
              <button type="button" className="btn-secondary btn-sm shrink-0" disabled={busyId !== null} onClick={() => void unblock(p)}>
                Unblock
              </button>
            </li>
          ))}
        </ul>
      )}
      <ErrorNote error={error ?? blocks.error} />
    </div>
  )
}
