import AsyncStorage from '@react-native-async-storage/async-storage';

export interface AppConfig {
  url: string;
  anonKey: string;
}

const CONFIG_KEY = 'docvault.mobile.config';

function cleanUrl(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

/**
 * Config resolution order:
 * 1. EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY (baked at build time)
 * 2. Values saved in the device setup screen (AsyncStorage)
 */
export async function loadConfig(): Promise<AppConfig | null> {
  const envUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim();
  const envKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  if (envUrl && envKey) {
    return { url: cleanUrl(envUrl), anonKey: envKey };
  }
  try {
    const raw = await AsyncStorage.getItem(CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppConfig>;
      if (parsed.url && parsed.anonKey) {
        return { url: cleanUrl(parsed.url), anonKey: parsed.anonKey };
      }
    }
  } catch {
    // corrupted config is ignored
  }
  return null;
}

export async function saveConfig(config: AppConfig): Promise<void> {
  await AsyncStorage.setItem(
    CONFIG_KEY,
    JSON.stringify({ url: cleanUrl(config.url), anonKey: config.anonKey.trim() }),
  );
}

export async function clearConfig(): Promise<void> {
  await AsyncStorage.removeItem(CONFIG_KEY);
}
