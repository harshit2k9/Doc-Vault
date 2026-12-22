import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AppConfig } from './config';

let client: SupabaseClient | null = null;

export function initSupabase(config: AppConfig): SupabaseClient {
  client = createClient(config.url, config.anonKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  return client;
}

export function getSupabase(): SupabaseClient {
  if (!client) {
    throw new Error('Supabase is not configured yet.');
  }
  return client;
}

export function resetSupabase(): void {
  client = null;
}
