import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge, Card, Empty, ErrorBanner, Loader, Screen, SectionTitle, TopBar } from '../components';
import { fetchCases, fetchDocuments, fetchRecentAudit } from '../api';
import { colors } from '../theme';
import type { AuditRow, CaseRow, DocumentRow, Profile } from '../types';
import { actionLabel, errorMessage, initials, roleLabel, roleBadgeTone, timeAgo } from '../utils';

export default function DashboardScreen({
  profile,
  onOpenDocument,
}: {
  profile: Profile;
  onOpenDocument: (id: string) => void;
}) {
  const isPublic = profile.role === 'public';
  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [docRows, caseRows, auditRows] = await Promise.all([
        fetchDocuments(),
        isPublic ? Promise.resolve([] as CaseRow[]) : fetchCases(),
        fetchRecentAudit(6),
      ]);
      setDocs(docRows);
      setCases(caseRows);
      setAudit(auditRows);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isPublic]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <Screen scroll={false}>
        <Loader label="Loading your secure workspace..." />
      </Screen>
    );
  }

  const signed = docs.filter((d) => d.current_version_signature_count > 0).length;
  const openCases = cases.filter((c) => c.status !== 'closed').length;

  return (
    <Screen refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }}>
      <TopBar title="Doc-Vault" subtitle="Secure legal document workspace" />

      <Card>
        <View style={styles.heroRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(profile.full_name)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.hello}>Welcome, {profile.full_name.split(' ')[0]}</Text>
            <Text style={styles.helloSub}>
              {roleLabel(profile.role)} · Clearance L{profile.clearance_level}
            </Text>
          </View>
        </View>
        <View style={styles.heroBadges}>
          <Badge label={roleLabel(profile.role)} tone={roleBadgeTone(profile.role)} />
          {profile.badge_number ? <Badge label={profile.badge_number} tone="slate" /> : null}
        </View>
        <Text style={styles.heroNote}>
          {isPublic
            ? 'You are signed in as a public user. Only published judgments and legal notices are visible to you.'
            : 'Your view is filtered by role, security clearance and case membership on every request.'}
        </Text>
      </Card>

      <ErrorBanner message={error} />

      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>{isPublic ? 'PUBLIC DOCS' : 'DOCUMENTS'}</Text>
          <Text style={styles.statValue}>{docs.length}</Text>
        </View>
        {!isPublic && (
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>CASES</Text>
            <Text style={styles.statValue}>{cases.length}</Text>
            <Text style={styles.statHint}>{openCases} active</Text>
          </View>
        )}
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>SIGNED</Text>
          <Text style={styles.statValue}>{signed}</Text>
        </View>
      </View>

      <SectionTitle>Recent documents</SectionTitle>
      {docs.length === 0 ? (
        <Card>
          <Empty
            title="No documents yet"
            text={
              isPublic
                ? 'No public records have been published yet. Check back later.'
                : 'Use the Upload tab to file the first document, or wait for a case team to share records with you.'
            }
          />
        </Card>
      ) : (
        docs.slice(0, 5).map((doc) => (
          <Pressable
            key={doc.id}
            style={({ pressed }) => [styles.docRow, pressed && { opacity: 0.85 }]}
            onPress={() => onOpenDocument(doc.id)}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.docTitle} numberOfLines={1}>
                {doc.title}
              </Text>
              <Text style={styles.docSub} numberOfLines={1}>
                {doc.document_number} · {doc.document_type} · v{doc.current_version}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              {doc.current_version_signature_count > 0 ? <Badge label="Signed" tone="green" /> : <Badge label="Unsigned" tone="slate" />}
              <Text style={styles.docTime}>{timeAgo(doc.updated_at)}</Text>
            </View>
          </Pressable>
        ))
      )}

      {audit.length > 0 && (
        <>
          <SectionTitle>Recent activity</SectionTitle>
          <Card>
            {audit.map((a, index) => (
              <View key={a.id} style={[styles.auditRow, index === audit.length - 1 && { borderBottomWidth: 0 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.auditAction}>{actionLabel(a.action)}</Text>
                  <Text style={styles.auditActor} numberOfLines={1}>
                    {a.actor_name}
                    {a.actor_role ? ` · ${roleLabel(a.actor_role)}` : ''}
                  </Text>
                </View>
                <Text style={styles.auditTime}>{timeAgo(a.created_at)}</Text>
              </View>
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  hello: { color: colors.text, fontSize: 18, fontWeight: '800' },
  helloSub: { color: colors.muted, fontSize: 12.5, marginTop: 2 },
  heroBadges: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 12 },
  heroNote: { color: colors.text2, fontSize: 12.5, lineHeight: 18, marginTop: 10 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 6 },
  statBox: {
    flex: 1,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 13,
  },
  statLabel: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  statValue: { color: colors.text, fontSize: 24, fontWeight: '800', marginTop: 4 },
  statHint: { color: colors.muted, fontSize: 11, marginTop: 1 },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 13,
    padding: 12,
    marginBottom: 8,
  },
  docTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  docSub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  docTime: { color: colors.muted, fontSize: 11 },
  auditRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  auditAction: { color: colors.text, fontSize: 13.5, fontWeight: '600' },
  auditActor: { color: colors.muted, fontSize: 12, marginTop: 1 },
  auditTime: { color: colors.muted, fontSize: 11.5 },
});
