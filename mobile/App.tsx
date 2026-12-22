import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';
import { clearConfig, loadConfig, saveConfig, type AppConfig } from './src/config';
import { getSupabase, initSupabase, resetSupabase } from './src/supabase';
import { fetchProfile, logActivity } from './src/api';
import { colors } from './src/theme';
import { STAFF_ROLES, UPLOAD_ROLES, errorMessage } from './src/utils';
import type { Profile } from './src/types';
import { Badge, Button, ErrorBanner, Screen, TopBar } from './src/components';
import SetupScreen from './src/screens/SetupScreen';
import LoginScreen from './src/screens/LoginScreen';
import MfaScreen from './src/screens/MfaScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import CasesScreen from './src/screens/CasesScreen';
import CaseScreen from './src/screens/CaseScreen';
import DocumentsScreen from './src/screens/DocumentsScreen';
import DocumentScreen from './src/screens/DocumentScreen';
import UploadScreen from './src/screens/UploadScreen';
import MoreScreen from './src/screens/MoreScreen';

type TabKey = 'dashboard' | 'cases' | 'documents' | 'upload' | 'more';
type StackScreen = { name: 'case'; id: string } | { name: 'document'; id: string } | { name: 'upload'; caseId?: string };

export default function App() {
  const [config, setConfig] = useState<AppConfig | null | undefined>(undefined);

  useEffect(() => {
    loadConfig()
      .then((c) => setConfig(c))
      .catch(() => setConfig(null));
  }, []);

  if (config === undefined) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      {config === null ? (
        <SetupScreen
          onSave={async (next) => {
            await saveConfig(next);
            setConfig(next);
          }}
        />
      ) : (
        <VaultApp
          key={`${config.url}|${config.anonKey.slice(-10)}`}
          config={config}
          onReconfigure={async () => {
            await clearConfig();
            resetSupabase();
            setConfig(null);
          }}
        />
      )}
    </SafeAreaProvider>
  );
}

function VaultApp({ config, onReconfigure }: { config: AppConfig; onReconfigure: () => Promise<void> }) {
  useMemo(() => initSupabase(config), [config]);

  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [authError, setAuthError] = useState('');
  const lastLoginUser = useRef<string | null>(null);

  const loadState = useCallback(async (activeSession: Session | null) => {
    if (!activeSession) {
      lastLoginUser.current = null;
      setSession(null);
      setProfile(null);
      setMfaRequired(false);
      setAuthError('');
      setLoading(false);
      return;
    }
    setSession(activeSession);
    const sb = getSupabase();
    try {
      const [aalResult, profileRow] = await Promise.all([
        sb.auth.mfa.getAuthenticatorAssuranceLevel(),
        fetchProfile(activeSession.user.id),
      ]);
      const aal = aalResult.data;
      const needsMfa = Boolean(aal && aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2');
      if (needsMfa) {
        setMfaRequired(true);
        setProfile(null);
        setAuthError('');
        return;
      }
      setMfaRequired(false);
      setProfile(profileRow);
      setAuthError('');
      if (profileRow && profileRow.status === 'active' && lastLoginUser.current !== activeSession.user.id) {
        lastLoginUser.current = activeSession.user.id;
        void logActivity('LOGIN', {
          entityType: 'user',
          entityId: activeSession.user.id,
          details: { source: 'android_app' },
        });
      }
    } catch (err) {
      setProfile(null);
      setAuthError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const sb = getSupabase();
    void sb.auth.getSession().then(({ data }) => {
      if (mounted) void loadState(data.session ?? null);
    });
    const { data: sub } = sb.auth.onAuthStateChange((event, newSession) => {
      if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return;
      setTimeout(() => {
        if (mounted) void loadState(newSession ?? null);
      }, 0);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadState]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const sb = getSupabase();
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      lastLoginUser.current = null;
      await loadState(data.session);
    },
    [loadState],
  );

  const signOut = useCallback(async () => {
    try {
      await getSupabase().auth.signOut();
    } catch {
      // local session is cleared below even if the network call fails
    }
    await loadState(null);
  }, [loadState]);

  const refreshState = useCallback(async () => {
    const { data } = await getSupabase().auth.getSession();
    await loadState(data.session ?? null);
  }, [loadState]);

  const reconfigure = useCallback(async () => {
    try {
      await getSupabase().auth.signOut();
    } catch {
      // ignore
    }
    await onReconfigure();
  }, [onReconfigure]);

  if (loading) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator size="large" color={colors.brand} />
        <Text style={styles.bootText}>Checking your secure session...</Text>
      </View>
    );
  }

  if (!session) {
    return <LoginScreen onSignIn={signIn} />;
  }

  if (mfaRequired) {
    return (
      <MfaScreen
        email={profile?.email ?? session.user.email ?? undefined}
        onVerified={refreshState}
        onSignOut={signOut}
      />
    );
  }

  if (!profile) {
    return (
      <Screen>
        <TopBar title="Account unavailable" />
        <ErrorBanner
          message={
            authError ||
            'Your profile could not be loaded. It may not exist yet, or the network request failed.'
          }
        />
        <Button label="Try again" onPress={() => void refreshState()} />
        <Button label="Sign out" onPress={() => void signOut()} variant="ghost" style={{ marginTop: 8 }} />
      </Screen>
    );
  }

  if (profile.status !== 'active') {
    return <AccountStatusScreen profile={profile} onReload={() => void refreshState()} onSignOut={signOut} />;
  }

  return <MainTabs key={session.user.id} profile={profile} onSignOut={signOut} onReconfigure={reconfigure} />;
}

function AccountStatusScreen({
  profile,
  onReload,
  onSignOut,
}: {
  profile: Profile;
  onReload: () => void;
  onSignOut: () => Promise<void>;
}) {
  const rejected = profile.status === 'rejected';
  const suspended = profile.status === 'suspended';
  return (
    <Screen>
      <TopBar title="Account status" subtitle="Doc-Vault access control" />
      <View style={styles.statusCard}>
        <Badge label={profile.status.toUpperCase()} tone={rejected ? 'red' : suspended ? 'amber' : 'blue'} />
        <Text style={styles.statusTitle}>
          {profile.status === 'pending'
            ? 'Your account is waiting for approval'
            : rejected
              ? 'Your account request was declined'
              : 'Your account has been suspended'}
        </Text>
        <Text style={styles.statusText}>
          {profile.status === 'pending'
            ? 'An administrator must approve your account and assign your role, department and security clearance before you can open case documents. You can check again once you have been approved.'
            : rejected
              ? 'An administrator declined this account request. Contact your department administrator if you believe this is a mistake.'
              : 'Access to Doc-Vault has been temporarily suspended for this account. Contact your department administrator for details.'}
        </Text>
        {profile.status_reason ? <Text style={styles.statusReason}>Reason: {profile.status_reason}</Text> : null}
        <Text style={styles.statusWho}>
          {profile.full_name} · {profile.email}
        </Text>
        <Button label="Check status again" onPress={onReload} style={{ marginTop: 16 }} />
        <Button label="Sign out" onPress={() => void onSignOut()} variant="ghost" style={{ marginTop: 8 }} />
      </View>
    </Screen>
  );
}

function MainTabs({
  profile,
  onSignOut,
  onReconfigure,
}: {
  profile: Profile;
  onSignOut: () => Promise<void>;
  onReconfigure: () => Promise<void>;
}) {
  const canUpload = UPLOAD_ROLES.includes(profile.role);
  const isStaff = STAFF_ROLES.includes(profile.role);

  const tabs = useMemo(() => {
    const list: { key: TabKey; label: string }[] = [{ key: 'dashboard', label: 'Home' }];
    if (isStaff) list.push({ key: 'cases', label: 'Cases' });
    list.push({ key: 'documents', label: 'Documents' });
    if (canUpload) list.push({ key: 'upload', label: 'Upload' });
    list.push({ key: 'more', label: 'More' });
    return list;
  }, [canUpload, isStaff]);

  const [tab, setTab] = useState<TabKey>('dashboard');
  const [stack, setStack] = useState<StackScreen[]>([]);

  const push = useCallback((screen: StackScreen) => setStack((prev) => [...prev, screen]), []);
  const pop = useCallback(() => setStack((prev) => prev.slice(0, -1)), []);
  const goTab = useCallback((key: TabKey) => {
    setStack([]);
    setTab(key);
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length > 0) {
        setStack((prev) => prev.slice(0, -1));
        return true;
      }
      if (tab !== 'dashboard') {
        setTab('dashboard');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stack.length, tab]);

  const top = stack[stack.length - 1];
  let content: React.ReactNode;

  if (top?.name === 'case') {
    content = (
      <CaseScreen
        caseId={top.id}
        profile={profile}
        onBack={pop}
        onOpenDocument={(id) => push({ name: 'document', id })}
        onUpload={(caseId) => push({ name: 'upload', caseId })}
      />
    );
  } else if (top?.name === 'document') {
    content = <DocumentScreen docId={top.id} profile={profile} onBack={pop} />;
  } else if (top?.name === 'upload') {
    content = (
      <UploadScreen
        profile={profile}
        initialCaseId={top.caseId}
        onBack={pop}
        onDone={(id) => setStack([{ name: 'document', id }])}
      />
    );
  } else if (tab === 'dashboard') {
    content = <DashboardScreen profile={profile} onOpenDocument={(id) => push({ name: 'document', id })} />;
  } else if (tab === 'cases') {
    content = <CasesScreen onOpenCase={(id) => push({ name: 'case', id })} />;
  } else if (tab === 'documents') {
    content = <DocumentsScreen profile={profile} onOpenDocument={(id) => push({ name: 'document', id })} />;
  } else if (tab === 'upload') {
    content = <UploadScreen profile={profile} onDone={(id) => setStack([{ name: 'document', id }])} />;
  } else {
    content = <MoreScreen profile={profile} onSignOut={onSignOut} onReconfigure={onReconfigure} />;
  }

  return (
    <View style={styles.appRoot}>
      <View style={styles.flex}>{content}</View>
      {stack.length === 0 ? (
        <View style={styles.tabbar}>
          {tabs.map((t) => {
            const active = tab === t.key;
            return (
              <Pressable
                key={t.key}
                style={styles.tabItem}
                onPress={() => goTab(t.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <View style={[styles.tabDot, active && styles.tabDotActive]} />
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bootText: { color: colors.muted, fontSize: 13.5, marginTop: 12 },
  flex: { flex: 1 },
  appRoot: { flex: 1, backgroundColor: colors.bg },
  tabbar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 8,
    paddingBottom: 14,
    paddingHorizontal: 6,
  },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 4 },
  tabDot: { width: 18, height: 3, borderRadius: 99, backgroundColor: 'transparent' },
  tabDotActive: { backgroundColor: colors.brand },
  tabText: { color: colors.muted, fontSize: 11.5, fontWeight: '700' },
  tabTextActive: { color: colors.text },
  statusCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
    marginTop: 12,
  },
  statusTitle: { color: colors.text, fontSize: 19, fontWeight: '800', marginTop: 12, lineHeight: 25 },
  statusText: { color: colors.text2, fontSize: 13.5, lineHeight: 20, marginTop: 8 },
  statusReason: { color: '#fde68a', fontSize: 13, lineHeight: 19, marginTop: 10 },
  statusWho: { color: colors.muted, fontSize: 12.5, marginTop: 12 },
});
