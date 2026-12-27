import { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, ErrorBanner, Field, Screen } from '../components';
import { getSupabase } from '../supabase';
import { colors } from '../theme';
import { friendlyAuthError } from '../utils';

const DEMO_PASSWORD = 'DocVault@2026';
const DEMO_ACCOUNTS = [
  { label: 'Administrator', email: 'admin@docvault.gov.in' },
  { label: 'Investigating Officer', email: 'io@docvault.gov.in' },
  { label: 'Inspector', email: 'inspector@docvault.gov.in' },
  { label: 'Forensic Specialist', email: 'forensic@docvault.gov.in' },
  { label: 'Legal Officer', email: 'legal@docvault.gov.in' },
  { label: 'Judicial Officer', email: 'judicial@docvault.gov.in' },
  { label: 'Auditor', email: 'auditor@docvault.gov.in' },
  { label: 'Public User', email: 'public@docvault.gov.in' },
  { label: 'Pending Approval', email: 'pending@docvault.gov.in' },
];

const WEB_URL = 'https://doc-vault-3et311.freebuff.site';

export default function LoginScreen({ onSignIn }: { onSignIn: (email: string, password: string) => Promise<void> }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const submit = async () => {
    setError('');
    setInfo('');
    if (!email.trim() || !password) {
      setError('Enter your email address and password.');
      return;
    }
    setBusy(true);
    try {
      await onSignIn(email.trim(), password);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const forgotPassword = async () => {
    setError('');
    setInfo('');
    if (!email.trim()) {
      setError('Type your email above first, then tap Forgot password.');
      return;
    }
    try {
      const { error: resetError } = await getSupabase().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${WEB_URL}/reset-password`,
      });
      if (resetError) throw resetError;
      Alert.alert(
        'Reset link sent',
        `If an account exists for ${email.trim()}, a reset link is on its way. Open the link in a browser to set a new password.`,
      );
    } catch (err) {
      setError(friendlyAuthError(err));
    }
  };

  const useDemoAccount = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    setError('');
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
        <Text style={styles.lead}>Every case document. Verified. Protected. Traceable.</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Sign in</Text>
        <Text style={styles.sub}>Use your Doc-Vault account approved by the administrator.</Text>
        <ErrorBanner message={error} />
        {info ? <Text style={styles.info}>{info}</Text> : null}
        <Field
          label="Email address"
          placeholder="name@docvault.gov.in"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
        />
        <Field
          label="Password"
          placeholder="Enter your password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="password"
          textContentType="password"
          onSubmitEditing={submit}
        />
        <Button label={busy ? 'Signing in...' : 'Sign in securely'} onPress={submit} loading={busy} />
        <Pressable onPress={forgotPassword} style={styles.linkRow} hitSlop={8}>
          <Text style={styles.link}>Forgot password?</Text>
        </Pressable>
      </View>

      <View style={styles.demoCard}>
        <Text style={styles.demoTitle}>Prototype demo accounts</Text>
        <Text style={styles.demoPassword}>Shared demo password: {DEMO_PASSWORD}</Text>
        {DEMO_ACCOUNTS.map((account) => (
          <Pressable key={account.email} onPress={() => useDemoAccount(account.email)} style={styles.demoAccount}>
            <Text style={styles.demoAccountLabel}>{account.label}</Text>
            <Text style={styles.demoEmail}>{account.email}</Text>
          </Pressable>
        ))}
        <Text style={styles.demoNote}>Demo only. Use synthetic data; do not upload real or sensitive documents.</Text>
      </View>

      <Pressable onPress={() => void Linking.openURL(`${WEB_URL}/register`)} style={styles.footRow}>
        <Text style={styles.footText}>
          New officer? <Text style={styles.link}>Create an account on the website</Text>
        </Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', marginTop: 28, marginBottom: 20 },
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
  lead: { color: colors.text2, fontSize: 13.5, textAlign: 'center', marginTop: 12, paddingHorizontal: 12 },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
  },
  title: { color: colors.text, fontSize: 20, fontWeight: '800' },
  sub: { color: colors.muted, fontSize: 13, marginTop: 4, marginBottom: 16 },
  info: { color: '#a7f3d0', fontSize: 13, marginBottom: 10 },
  demoCard: { marginTop: 16, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  demoTitle: { color: colors.text, fontSize: 15, fontWeight: '800', marginBottom: 6 },
  demoPassword: { color: colors.text2, fontSize: 12, marginBottom: 8 },
  demoAccount: { paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  demoAccountLabel: { color: colors.text, fontSize: 13, fontWeight: '700' },
  demoEmail: { color: colors.brand, fontSize: 12, marginTop: 2 },
  demoNote: { color: colors.muted, fontSize: 11, marginTop: 8 },
  linkRow: { marginTop: 14, alignItems: 'center' },
  link: { color: colors.brand, fontWeight: '700', fontSize: 13.5 },
  footRow: { marginTop: 16, alignItems: 'center' },
  footText: { color: colors.muted, fontSize: 13, textAlign: 'center' },
});
