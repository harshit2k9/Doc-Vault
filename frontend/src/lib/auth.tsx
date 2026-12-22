import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from './supabase'
import type { Profile } from './types'

interface AuthContextValue {
  session: Session | null
  profile: Profile | null
  loading: boolean
  mfaRequired: boolean
  signIn: (email: string, password: string) => Promise<{ mfaRequired: boolean; profile: Profile | null }>
  signOut: () => Promise<void>
  refresh: () => Promise<void>
  reloadProfile: () => Promise<Profile | null>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const LOGIN_MARK_KEY = 'docvault.login-marks'

function loginAlreadyLogged(session: Session): boolean {
  try {
    const marks: string[] = JSON.parse(sessionStorage.getItem(LOGIN_MARK_KEY) ?? '[]')
    return marks.includes(session.access_token.slice(-20))
  } catch {
    return false
  }
}

function markLoginLogged(session: Session): void {
  try {
    const marks: string[] = JSON.parse(sessionStorage.getItem(LOGIN_MARK_KEY) ?? '[]')
    marks.push(session.access_token.slice(-20))
    sessionStorage.setItem(LOGIN_MARK_KEY, JSON.stringify(marks.slice(-10)))
  } catch {
    /* ignore */
  }
}

async function fetchProfile(userId: string): Promise<Profile | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    if (data) return data as Profile
    await new Promise((resolve) => setTimeout(resolve, 350))
  }
  return null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [mfaRequired, setMfaRequired] = useState(false)

  const loadState = useCallback(async (nextSession: Session | null) => {
    setSession(nextSession)
    if (!nextSession) {
      setProfile(null)
      setMfaRequired(false)
      setLoading(false)
      return { profile: null as Profile | null, mfaRequired: false }
    }

    const prof = await fetchProfile(nextSession.user.id)

    let needsMfa = false
    try {
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      needsMfa = Boolean(aal && aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2')
    } catch {
      needsMfa = false
    }

    setProfile(prof)
    setMfaRequired(needsMfa)
    setLoading(false)

    if (prof?.status === 'active' && !needsMfa && !loginAlreadyLogged(nextSession)) {
      markLoginLogged(nextSession)
      await supabase.rpc('log_activity', { p_action: 'LOGIN' }).then(
        () => undefined,
        () => undefined,
      )
      // last_login_at is refreshed by the RPC; reload once so UI shows it
      const { data: fresh } = await supabase.from('profiles').select('*').eq('id', nextSession.user.id).maybeSingle()
      if (fresh) setProfile(fresh as Profile)
    }

    return { profile: prof, mfaRequired: needsMfa }
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }
    let cancelled = false

    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) void loadState(data.session ?? null)
    })

    const { data: subscription } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') return
      // Defer Supabase calls out of the callback to avoid auth lock contention.
      setTimeout(() => {
        if (!cancelled) void loadState(newSession ?? null)
      }, 0)
    })

    return () => {
      cancelled = true
      subscription.subscription.unsubscribe()
    }
  }, [loadState])

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) throw error
      const { data } = await supabase.auth.getSession()
      return loadState(data.session ?? null)
    },
    [loadState],
  )

  const signOut = useCallback(async () => {
    try {
      await supabase.rpc('log_activity', { p_action: 'LOGOUT' })
    } catch {
      /* ignore */
    }
    await supabase.auth.signOut()
    await loadState(null)
  }, [loadState])

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    await loadState(data.session ?? null)
  }, [loadState])

  const reloadProfile = useCallback(async () => {
    const { data: sessionData } = await supabase.auth.getSession()
    if (!sessionData.session) return null
    const prof = await fetchProfile(sessionData.session.user.id)
    setProfile(prof)
    return prof
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ session, profile, loading, mfaRequired, signIn, signOut, refresh, reloadProfile }),
    [session, profile, loading, mfaRequired, signIn, signOut, refresh, reloadProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
