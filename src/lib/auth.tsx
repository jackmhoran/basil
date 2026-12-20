import type { Session } from '@supabase/supabase-js'
import { useQuery } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { fetchProfileById } from './api'
import { hideSplash } from './native'
import { supabase } from './supabase'
import type { Profile } from './types'

interface AuthCtx {
  session: Session | null
  loading: boolean
  profile: Profile | null
  refreshProfile: () => void
}

const Ctx = createContext<AuthCtx>({ session: null, loading: true, profile: null, refreshProfile: () => {} })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  const profileQ = useQuery({
    queryKey: ['profile', 'id', userId],
    queryFn: () => fetchProfileById(userId!),
    enabled: !!userId,
  })

  const busy = loading || (!!userId && profileQ.isPending)
  useEffect(() => {
    if (!busy) hideSplash()
  }, [busy])

  return (
    <Ctx.Provider
      value={{
        session,
        loading: busy,
        profile: profileQ.data ?? null,
        refreshProfile: () => void profileQ.refetch(),
      }}
    >
      {children}
    </Ctx.Provider>
  )
}

export const useAuth = () => useContext(Ctx)

/** The signed-in user's profile. Only use inside authenticated routes. */
export function useMe(): Profile {
  const { profile } = useContext(Ctx)
  if (!profile) throw new Error('useMe used outside an authenticated route')
  return profile
}

const NEXT_KEY = 'basil:next'

/** Remember where a signed-out visitor was going (e.g. a shared link), across the login or Google round trip. */
export function rememberNext(path: string) {
  if (path !== '/' && !path.startsWith('/login') && !path.startsWith('/signup')) sessionStorage.setItem(NEXT_KEY, path)
}
export function peekNext(): string {
  return sessionStorage.getItem(NEXT_KEY) || '/'
}
export function clearNext() {
  sessionStorage.removeItem(NEXT_KEY)
}
