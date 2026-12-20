import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Logo } from '../components/Layout'
import { ErrorNote, PageSpinner, Spinner } from '../components/ui'
import { usernameAvailable } from '../lib/api'
import { peekNext, useAuth } from '../lib/auth'
import { isNative, NATIVE_AUTH_REDIRECT, openAuthPage, signInWithApple } from '../lib/native'
import { SITE_URL } from '../lib/site'
import { sendPasswordReset, supabase } from '../lib/supabase'
import { localTimezone } from '../lib/time'

function Shell({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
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

/** Which sign-in providers are switched on in Supabase. (Public auth settings endpoint.) */
function useProviders() {
  const q = useQuery({
    queryKey: ['authSettings'],
    queryFn: async () => {
      const url = import.meta.env.VITE_SUPABASE_URL as string
      const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string
      const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
      const json = res.ok ? ((await res.json()) as { external?: { google?: boolean; apple?: boolean } }) : {}
      return { google: !!json.external?.google, apple: !!json.external?.apple }
    },
    staleTime: Infinity,
  }).data
  const apple = isNative && !!q?.apple
  // Apple requires its own button wherever an iPhone app offers Google, so in the app Google waits for it.
  return { apple, google: !!q?.google && (!isNative || apple) }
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

function AppleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
      <path d="M16.4 12.7c0-2.5 2-3.7 2.1-3.8-1.2-1.7-3-1.9-3.6-2-1.5-.2-3 .9-3.8.9s-2-.9-3.2-.8c-1.7 0-3.2 1-4.1 2.4-1.7 3-.4 7.5 1.3 9.9.8 1.2 1.8 2.5 3.1 2.5 1.3-.1 1.7-.8 3.2-.8s1.9.8 3.2.8 2.2-1.2 3-2.4c.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.5-1-2.5-3.9zM14 5.4c.7-.8 1.1-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4z" />
    </svg>
  )
}

function ProviderButtons() {
  const { google, apple } = useProviders()
  const nav = useNavigate()
  const [error, setError] = useState<unknown>(null)
  if (!google && !apple) return null
  async function withGoogle() {
    setError(null)
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: isNative ? NATIVE_AUTH_REDIRECT : `${window.location.origin}/login`, skipBrowserRedirect: isNative },
    })
    if (error) setError(error)
    else if (isNative && data.url) await openAuthPage(data.url)
  }
  async function withApple() {
    setError(null)
    try {
      if (await signInWithApple()) nav(peekNext(), { replace: true })
    } catch (e) {
      setError(e)
    }
  }
  return (
    <div className="mb-5">
      <div className="space-y-2.5">
        {apple && (
          <button type="button" onClick={withApple} className="btn-primary w-full">
            <AppleIcon /> Continue with Apple
          </button>
        )}
        {google && (
          <button type="button" onClick={withGoogle} className="btn-secondary w-full">
            <GoogleIcon /> Continue with Google
          </button>
        )}
      </div>
      <ErrorNote error={error} />
      <div className="mt-5 flex items-center gap-3 font-mono text-[10px] tracking-[0.06em] text-stone-400 uppercase">
        <span className="h-px flex-1 bg-stone-200" /> or <span className="h-px flex-1 bg-stone-200" />
      </div>
    </div>
  )
}

const textLink = 'font-semibold text-ink underline decoration-basil-400 decoration-2 underline-offset-4'

export function Login() {
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [params] = useSearchParams()
  const [error, setError] = useState<unknown>(params.get('error'))
  const [sentTo, setSentTo] = useState<string | null>(null)

  async function forgot() {
    if (!/^\S+@\S+$/.test(email)) return setError('Type your email above first, then tap “Forgot password?” again.')
    setBusy(true)
    setError(null)
    try {
      await sendPasswordReset(email, `${isNative ? SITE_URL : window.location.origin}/reset`)
      setSentTo(email)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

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
      <ProviderButtons />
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
        {sentTo ? (
          <p className="rounded-2xl bg-basil-50 px-4 py-3 text-sm text-basil-800">If {sentTo} has an account, a link to choose a new password is on its way.</p>
        ) : (
          <button type="button" onClick={forgot} disabled={busy} className="btn-ghost w-full text-sm">
            Forgot password?
          </button>
        )}
      </form>
      <p className="mt-6 text-center text-sm text-stone-600">
        New here?{' '}
        <Link to="/signup" className={textLink}>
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
      <ProviderButtons />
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
      <p className="mt-4 text-center text-xs text-stone-500">
        By creating an account you agree to the{' '}
        <Link to="/terms" className="underline underline-offset-2">
          Terms
        </Link>{' '}
        and{' '}
        <Link to="/privacy" className="underline underline-offset-2">
          Privacy Policy
        </Link>
        .
      </p>
      <p className="mt-6 text-center text-sm text-stone-600">
        Have an account?{' '}
        <Link to="/login" className={textLink}>
          Log in
        </Link>
      </p>
    </Shell>
  )
}

/** Where the emailed reset link lands. The link itself signs the person in, which is what lets them set a new password. */
export function ResetPassword() {
  const { session, loading } = useAuth()
  const nav = useNavigate()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setError(error)
    else nav('/', { replace: true })
  }

  if (loading) return <PageSpinner />
  if (!session)
    return (
      <Shell title="That link has expired">
        <p className="text-stone-600">Reset links work once and only for a short time. Ask for a new one from the log in page.</p>
        <Link to="/login" className="btn-primary mt-6 w-full">
          Go to log in
        </Link>
      </Shell>
    )
  return (
    <Shell title="Choose a new password">
      <form onSubmit={submit} className="space-y-3">
        <input
          className="input"
          type="password"
          placeholder="New password (8+ characters)"
          aria-label="New password"
          autoComplete="new-password"
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <ErrorNote error={error} />
        <button className="btn-primary w-full" disabled={busy}>
          {busy && <Spinner className="h-4 w-4 text-white" />} Save password
        </button>
      </form>
    </Shell>
  )
}
