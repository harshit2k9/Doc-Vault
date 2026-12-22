import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge, Card, Empty, ErrorBanner, Field, Loader, Screen, TopBar } from '../components';
import { fetchCases } from '../api';
import { colors } from '../theme';
import type { CaseRow } from '../types';
import { caseStatusLabel, caseStatusTone, classLabel, classTone, errorMessage, formatDate } from '../utils';

export default function CasesScreen({ onOpenCase }: { onOpenCase: (id: string) => void }) {
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setCases(await fetchCases());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return cases;
    return cases.filter((c) =>
      `${c.case_number} ${c.title} ${c.fir_number ?? ''} ${c.lead_investigator_name ?? ''}`.toLowerCase().includes(q),
    );
  }, [cases, search]);

  if (loading) {
    return (
      <Screen scroll={false}>
        <Loader label="Loading case files..." />
      </Screen>
    );
  }

  return (
    <Screen refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }}>
      <TopBar title="Cases" subtitle={`${cases.length} case files your role can access`} />
      <ErrorBanner message={error} />
      <Field label="Search cases" placeholder="Case number, title, FIR or lead investigator" value={search} onChangeText={setSearch} />

      {filtered.length === 0 ? (
        <Card>
          <Empty
            title={cases.length === 0 ? 'No case files available' : 'No cases match your search'}
            text={
              cases.length === 0
                ? 'Cases you lead, cases you are a member of and cases owned by your department appear here.'
                : 'Try a different case number, title or officer name.'
            }
          />
        </Card>
      ) : (
        filtered.map((c) => (
          <Pressable
            key={c.id}
            onPress={() => onOpenCase(c.id)}
            style={({ pressed }) => [styles.card, pressed && { borderColor: colors.borderStrong, opacity: 0.92 }]}
          >
            <Text style={styles.title}>{c.title}</Text>
            <Text style={styles.sub}>
              {c.case_number} · {c.case_type}
              {c.fir_number ? ` · FIR ${c.fir_number}` : ''}
            </Text>
            <View style={styles.badges}>
              <Badge label={caseStatusLabel(c.status)} tone={caseStatusTone(c.status)} />
              <Badge label={classLabel(c.classification_level)} tone={classTone(c.classification_level)} />
              {c.department_code ? <Badge label={c.department_code} tone="blue" /> : null}
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.meta}>
                {c.document_count} docs · {c.evidence_count} evidence
              </Text>
              <Text style={styles.meta}>{formatDate(c.updated_at)}</Text>
            </View>
            <Text style={styles.lead}>Lead: {c.lead_investigator_name ?? 'Unassigned'}</Text>
          </Pressable>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 15,
    padding: 14,
    marginBottom: 10,
  },
  title: { color: colors.text, fontSize: 15.5, fontWeight: '800' },
  sub: { color: colors.muted, fontSize: 12.5, marginTop: 3 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  meta: { color: colors.text2, fontSize: 12 },
  lead: { color: colors.muted, fontSize: 12, marginTop: 5 },
});
