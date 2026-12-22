import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, ErrorBanner, Field, Loader, Screen } from '../components';
import { getSupabase } from '../supabase';
import { colors } from '../theme';
import { errorMessage } from '../utils';

export default function MfaScreen({
  email,
  onVerified,
  onSignOut,
}: {
  email?: string;
  onVerified: () => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  const [factorId, setFactorId] = useState('');
  const [loadingFactors, setLoadingFactors] = useState(true);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getSupabase()
      .auth.mfa.listFactors()
      .then(({ data }) => {
        if (!active) return;
        const totp = (data?.totp ?? []).find((f) => f.status === 'verified') ?? data?.totp?.[0];
        if (totp) setFactorId(totp.id);
        setLoadingFactors(false);
      })
      .catch(() => {
        if (active) setLoadingFactors(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const verify = async () => {
    setError('');
    if (!factorId) {
      setError('No authenticator factor is enrolled for this account.');
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    setBusy(true);
    try {
      const sb = getSupabase();
      const { data: challenge, error: challengeError } = await sb.auth.mfa.challenge({ factorId });
      if (challengeError) throw challengeError;
      const { error: verifyError } = await sb.auth.mfa.verify({
        factorId,
        challengeId: challenge.id,
        code,
      });
      if (verifyError) throw verifyError;
      await onVerified();
    } catch (err) {
      const raw = errorMessage(err);
      setError(/invalid|expired|code/i.test(raw) ? 'Invalid or expired code. Check your authenticator and try again.' : raw);
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  if (loadingFactors) {
    return (
      <Screen scroll={false}>
        <Loader label="Loading your security factors..." />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.hero}>
        <View style={styles.mark}>
          <Text style={styles.markText}>2FA</Text>
        </View>
        <Text style={styles.title}>Two-factor authentication</Text>
        <Text style={styles.sub}>
          Enter the current 6-digit code from your authenticator app
          {email ? ` for ${email}` : ''}.
        </Text>
      </View>

      <View style={styles.card}>
        <ErrorBanner message={error} />
        {!factorId ? (
          <Text style={styles.warn}>
            No verified authenticator factor was found for this account. Sign out and contact an administrator.
          </Text>
        ) : (
          <>
            <Field
              label="6-digit code"
              placeholder="000000"
              value={code}
              onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              maxLength={6}
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              inputStyle={styles.codeInput}
            />
            <Button label={busy ? 'Verifying...' : 'Verify and continue'} onPress={verify} loading={busy} />
          </>
        )}
        <Button label="Sign out" onPress={() => void onSignOut()} variant="ghost" style={{ marginTop: 10 }} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', marginTop: 36, marginBottom: 22 },
  mark: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: 'rgba(79,140,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(79,140,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  markText: { color: '#9dc2ff', fontWeight: '800', fontSize: 16 },
  title: { color: colors.text, fontSize: 22, fontWeight: '800' },
  sub: { color: colors.text2, fontSize: 13.5, textAlign: 'center', marginTop: 8, lineHeight: 20, paddingHorizontal: 10 },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
  },
  codeInput: { textAlign: 'center', fontSize: 24, letterSpacing: 8, fontWeight: '700' },
  warn: { color: '#fde68a', fontSize: 13.5, lineHeight: 20, marginBottom: 8 },
});
