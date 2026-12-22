import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'

declare global {
  interface Window {
    __DOCVAULT_CONFIG__?: { supabaseUrl?: string; supabaseAnonKey?: string }
  }
}

const LS_URL = 'docvault.supabase.url'
const LS_KEY = 'docvault.supabase.anonKey'

function readLocal(key: string): string {
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

export interface SupabaseConfig {
  url: string
  anonKey: string
  source: 'build' | 'runtime' | 'local' | 'none'
}

export function resolveSupabaseConfig(): SupabaseConfig {
  const buildUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
  const buildKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim()
  if (buildUrl && buildKey) {
    return { url: buildUrl.replace(/\/$/, ''), anonKey: buildKey, source: 'build' }
  }
  const runtime = window.__DOCVAULT_CONFIG__
  if (runtime?.supabaseUrl && runtime?.supabaseAnonKey) {
    return { url: runtime.supabaseUrl.replace(/\/$/, ''), anonKey: runtime.supabaseAnonKey, source: 'runtime' }
  }
  const localUrl = readLocal(LS_URL).trim()
  const localKey = readLocal(LS_KEY).trim()
  if (localUrl && localKey) {
    return { url: localUrl.replace(/\/$/, ''), anonKey: localKey, source: 'local' }
  }
  return { url: '', anonKey: '', source: 'none' }
}

export const supabaseConfig = resolveSupabaseConfig()
export const isSupabaseConfigured = Boolean(supabaseConfig.url && supabaseConfig.anonKey)

export function saveRuntimeSupabaseConfig(url: string, anonKey: string): void {
  localStorage.setItem(LS_URL, url.trim().replace(/\/$/, ''))
  localStorage.setItem(LS_KEY, anonKey.trim())
}

export function clearRuntimeSupabaseConfig(): void {
  localStorage.removeItem(LS_URL)
  localStorage.removeItem(LS_KEY)
}

export const supabase: SupabaseClient = createClient(
  supabaseConfig.url || 'https://placeholder.supabase.co',
  supabaseConfig.anonKey || 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  },
)
