import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge, Button, Card, KV, Screen, SectionTitle, TopBar } from '../components';
import { fetchDepartments } from '../api';
import { getSupabase } from '../supabase';
import { WEB_URL } from '../constants';
import { colors } from '../theme';
import type { Department, Profile } from '../types';
import { formatDate, initials, roleBadgeTone, roleLabel } from '../utils';

export default function MoreScreen({
  profile,
  onSignOut,
  onReconfigure,
}: {
  profile: Profile;
  onSignOut: () => Promise<void>;
  onReconfigure: () => Promise<void>;
}) {
  const [department, setDepartment] = useState<Department | null>(null);
  const [mfaOn, setMfaOn] = useState<boolean | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    fetchDepartments()
      .then((list) => {
        if (active) setDepartment(list.find((d) => d.id === profile.department_id) ?? null);
      })
      .catch(() => {
        // department name is optional
      });
    getSupabase()
      .auth.mfa
      .listFactors()
      .then(({ data }) => {
        if (active) setMfaOn((data?.totp ?? []).some((f) => f.status === 'verified'));
      })
      .catch(() => {
        if (active) setMfaOn(false);
      });
    return () => {
      active = false;
    };
  }, [profile.department_id]);

  const confirmSignOut = () => {
    Alert.alert('Sign out?', 'You will need your email and password to sign in again on this device.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: () => {
          setSigningOut(true);
          void onSignOut().finally(() => setSigningOut(false));
        },
      },
    ]);
  };

  const confirmReconfigure = () => {
    Alert.alert(
      'Change Supabase server?',
      'This signs you out on this device and asks for the project URL and anon key again. Only do this if your administrator gave you a different project.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Change server', style: 'destructive', onPress: () => void onReconfigure() },
      ],
    );
  };

  return (
    <Screen>
      <TopBar title="More" subtitle="Profile, security and app settings" />

      <Card>
        <View style={styles.head}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(profile.full_name)}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.name}>{profile.full_name}</Text>
            <Text style={styles.email} numberOfLines={1}>
              {profile.email}
            </Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
              <Badge label={roleLabel(profile.role)} tone={roleBadgeTone(profile.role)} />
              <Badge label={`Clearance L${profile.clearance_level}`} tone="slate" />
            </View>
          </View>
        </View>
        <View style={{ marginTop: 12 }}>
          <KV label="Department" value={department ? `${department.name} (${department.code})` : '-'} />
          <KV label="Badge number" value={profile.badge_number ?? '-'} />
          <KV label="Phone" value={profile.phone ?? '-'} />
          <KV label="Status" value={profile.status === 'active' ? 'Active' : profile.status} />
          <KV label="Last sign-in" value={formatDate(profile.last_login_at, true)} />
          <KV label="Member since" value={formatDate(profile.created_at)} />
        </View>
      </Card>

      <SectionTitle>Security</SectionTitle>
      <Card>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.itemTitle}>Two-factor authentication</Text>
            <Text style={styles.itemSub}>
              {mfaOn === null
                ? 'Checking your factors...'
                : mfaOn
                  ? 'Active on this account. A 6-digit authenticator code is required at every sign-in.'
                  : 'Not enabled yet. Enrol an authenticator app from the website Security Center.'}
            </Text>
          </View>
          <Badge label={mfaOn ? 'On' : mfaOn === null ? '...' : 'Off'} tone={mfaOn ? 'green' : 'amber'} />
        </View>
        <View style={{ marginTop: 12 }}>
          <KV label="Session assurance" value={mfaOn ? 'Multi-factor' : 'Single factor'} />
          <KV label="App locks" value="Sessions are stored in encrypted device storage" />
        </View>
        <Button
          label="Open the website"
          onPress={() => void Linking.openURL(WEB_URL)}
          variant="secondary"
          small
          style={{ marginTop: 12 }}
        />
      </Card>

      <SectionTitle>Workspace</SectionTitle>
      <Card>
        <MenuRow
          title="Open Doc-Vault on the web"
          sub="Full search, sharing, audit logs, user approvals and security center"
          onPress={() => void Linking.openURL(WEB_URL)}
        />
        <MenuRow
          title="Change Supabase server"
          sub="Use a different project URL or anon key on this device"
          onPress={confirmReconfigure}
          last
        />
      </Card>

      <Button label={signingOut ? 'Signing out...' : 'Sign out'} onPress={confirmSignOut} loading={signingOut} variant="danger" />
      <Text style={styles.foot}>Doc-Vault Android · Secure Digital Document Management System</Text>
    </Screen>
  );
}

function MenuRow({ title, sub, onPress, last }: { title: string; sub: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.menuRow, !last && styles.menuBorder, pressed && { opacity: 0.75 }]}
    >
      <View style={{ flex: 1 }}>
        <Text style={styles.itemTitle}>{title}</Text>
        <Text style={styles.itemSub}>{sub}</Text>
      </View>
      <Text style={styles.arrow}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontWeight: '800', fontSize: 17 },
  name: { color: colors.text, fontSize: 17, fontWeight: '800' },
  email: { color: colors.muted, fontSize: 12.5, marginTop: 2 },
  rowBetween: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  itemTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  itemSub: { color: colors.muted, fontSize: 12.5, lineHeight: 18, marginTop: 3 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  menuBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  arrow: { color: colors.muted, fontSize: 22, lineHeight: 24 },
  foot: { color: colors.muted, fontSize: 11.5, textAlign: 'center', marginTop: 18 },
});
