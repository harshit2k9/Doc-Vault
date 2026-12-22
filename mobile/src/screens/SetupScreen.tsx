import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, ErrorBanner, Field, Screen } from '../components';
import { colors } from '../theme';
import type { AppConfig } from '../config';

export default function SetupScreen({ onSave }: { onSave: (config: AppConfig) => Promise<void> }) {
  const [url, setUrl] = useState('');
  const [anonKey, setAnonKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setError('');
    const cleanUrl = url.trim().replace(/\/+$/, '');
    const cleanKey = anonKey.trim();
    if (!/^https?:\/\/.+/i.test(cleanUrl)) {
      setError('Enter the full Supabase project URL, for example https://your-project-ref.supabase.co');
      return;
    }
    if (cleanKey.length < 30) {
      setError('The anon (publishable) key looks too short. Copy the complete key from Supabase Project Settings -> API Keys.');
      return;
    }
    setBusy(true);
    try {
      await onSave({ url: cleanUrl, anonKey: cleanKey });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the configuration.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={styles.hero}>
        <View style={styles.mark}>
          <Text style={styles.markText}>DV</Text>
        </View>
        <Text style={styles.brand}>
          Doc-<Text style={{ color: colors.gold }}>Vault</Text>
        </Text>
        <Text style={styles.tag}>SECURE LEGAL DMS · ANDROID</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Connect your Supabase project</Text>
        <Text style={styles.text}>
          This build has no Supabase keys baked in. Paste the project URL and the public anon key once. The values are
          stored only on this device. To build an APK with keys included, set EXPO_PUBLIC_SUPABASE_URL and
          EXPO_PUBLIC_SUPABASE_ANON_KEY before building.
        </Text>
        <ErrorBanner message={error} />
        <Field
          label="Supabase project URL"
          placeholder="https://abcdefghijklm.supabase.co"
          value={url}
          onChangeText={setUrl}
          autoCapitalize="none"
          keyboardType="url"
        />
        <Field
          label="Anon / publishable key"
          placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
          value={anonKey}
          onChangeText={setAnonKey}
          autoCapitalize="none"
          multiline
          inputStyle={{ minHeight: 90, textAlignVertical: 'top' }}
        />
        <Button label={busy ? 'Connecting...' : 'Connect and open Doc-Vault'} onPress={save} loading={busy} />
      </View>

      <Text style={styles.foot}>
        The database schema, security rules and storage bucket are in the supabase/migrations folder of the project.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', marginTop: 34, marginBottom: 22 },
  mark: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  markText: { color: '#fff', fontWeight: '800', fontSize: 20 },
  brand: { color: colors.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  tag: { color: colors.muted, fontSize: 10.5, letterSpacing: 2, fontWeight: '700', marginTop: 4 },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
  },
  title: { color: colors.text, fontSize: 19, fontWeight: '800', marginBottom: 8 },
  text: { color: colors.text2, fontSize: 13.5, lineHeight: 20, marginBottom: 16 },
  foot: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 18, lineHeight: 18 },
});
