import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Logo } from '../components/Layout'
import { ErrorNote, Spinner } from '../components/ui'
import { usernameAvailable } from '../lib/api'
import { peekNext } from '../lib/auth'
import { supabase } from '../lib/supabase'
import { localTimezone } from '../lib/time'

function Shell({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-10">
      <Logo large className="mb-6" />
      <p className="display mb-10 text-[34px] leading-[1.05] text-ink">
        Make something
        <br />
        <span className="text-basil-600">every day.</span>
      </p>
      <h1 className="mb-5 text-[28px] leading-tight font-semibold">{title}</h1>
      {children}
    </div>
  )
}

/** Is Google sign-in switched on in Supabase? (Public auth settings endpoint.) */
function useGoogleEnabled() {
  return useQuery({
    queryKey: ['authSettings'],
    queryFn: async () => {
      const url = import.meta.env.VITE_SUPABASE_URL as string
      const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string
      const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
      if (!res.ok) return false
      const json = (await res.json()) as { external?: { google?: boolean } }
      return !!json.external?.google
    },
    staleTime: Infinity,
  }).data
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
    </svg>
  )
}

function GoogleButton() {
  const enabled = useGoogleEnabled()
  const [error, setError] = useState<unknown>(null)
  if (!enabled) return null
  async function go() {
    setError(null)
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/login` } })
    if (error) setError(error)
  }
  return (
    <div className="mb-5">
      <button type="button" onClick={go} className="btn-secondary w-full">
        <GoogleIcon /> Continue with Google
      </button>
      <ErrorNote error={error} />
      <div className="mt-5 flex items-center gap-3 font-mono text-[10px] tracking-[0.06em] text-stone-400 uppercase">
        <span className="h-px flex-1 bg-stone-200" /> or <span className="h-px flex-1 bg-stone-200" />
      </div>
    </div>
  )
}

export function Login() {
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) setError(error)
    else nav(peekNext(), { replace: true })
  }

  return (
    <Shell title="Log in">
      <GoogleButton />
      <form onSubmit={submit} className="space-y-3">
        <input className="input" type="email" placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input
          className="input"
          type="password"
          placeholder="Password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <ErrorNote error={error} />
        <button className="btn-primary w-full" disabled={busy}>
          {busy && <Spinner className="h-4 w-4 text-white" />} Log in
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-stone-600">
        New here?{' '}
        <Link to="/signup" className="font-semibold text-ink underline decoration-basil-400 decoration-2 underline-offset-4">
          Create an account
        </Link>
      </p>
    </Shell>
  )
}

export function Signup() {
  const nav = useNavigate()
  const [form, setForm] = useState({ email: '', password: '', username: '', display_name: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [checkEmail, setCheckEmail] = useState(false)
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const username = form.username.trim().toLowerCase()
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return setError('Username must be 3–20 characters: letters, numbers or _')
    setBusy(true)
    try {
      if (!(await usernameAvailable(username))) throw new Error('That username is taken')
      const { data, error } = await supabase.auth.signUp({
        email: form.email,
        password: form.password,
        options: { data: { username, display_name: form.display_name.trim(), timezone: localTimezone() } },
      })
      if (error) throw error
      if (data.session) nav(peekNext(), { replace: true })
      else setCheckEmail(true)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  if (checkEmail)
    return (
      <Shell title="Check your email">
        <p className="text-stone-600">We sent a confirmation link to {form.email}. Open it on this device, then log in.</p>
        <Link to="/login" className="btn-primary mt-6 w-full">
          Go to log in
        </Link>
      </Shell>
    )

  return (
    <Shell title="Create your account">
      <GoogleButton />
      <form onSubmit={submit} className="space-y-3">
        <input className="input" placeholder="Name" value={form.display_name} onChange={set('display_name')} maxLength={50} required />
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-400">@</span>
          <input
            className="input pl-7"
            placeholder="username"
            autoCapitalize="none"
            autoCorrect="off"
            value={form.username}
            onChange={set('username')}
            maxLength={20}
            required
          />
        </div>
        <input className="input" type="email" placeholder="Email" autoComplete="email" value={form.email} onChange={set('email')} required />
        <input
          className="input"
          type="password"
          placeholder="Password (8+ characters)"
          autoComplete="new-password"
          minLength={8}
          value={form.password}
          onChange={set('password')}
          required
        />
        <ErrorNote error={error} />
        <button className="btn-primary w-full" disabled={busy}>
          {busy && <Spinner className="h-4 w-4 text-white" />} Sign up
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-stone-600">
        Have an account?{' '}
        <Link to="/login" className="font-semibold text-ink underline decoration-basil-400 decoration-2 underline-offset-4">
          Log in
        </Link>
      </p>
    </Shell>
  )
}
