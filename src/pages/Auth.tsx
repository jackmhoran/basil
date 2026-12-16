import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Logo } from '../components/Layout'
import { ErrorNote, Spinner } from '../components/ui'
import { usernameAvailable } from '../lib/api'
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
    else nav('/')
  }

  return (
    <Shell title="Log in">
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
      if (data.session) nav('/')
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
