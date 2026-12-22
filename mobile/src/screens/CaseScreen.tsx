import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Badge, Button, Card, Empty, ErrorBanner, KV, Loader, Screen, SectionTitle, TopBar } from '../components';
import DocItem from '../DocItem';
import { fetchCase, fetchCaseDocuments, fetchEvidence } from '../api';
import { colors } from '../theme';
import type { CaseRow, DocumentRow, EvidenceRow, Profile } from '../types';
import {
  UPLOAD_ROLES,
  caseStatusLabel,
  caseStatusTone,
  classLabel,
  classTone,
  errorMessage,
  evidenceStatusLabel,
  formatDate,
} from '../utils';

export default function CaseScreen({
  caseId,
  profile,
  onBack,
  onOpenDocument,
  onUpload,
}: {
  caseId: string;
  profile: Profile;
  onBack: () => void;
  onOpenDocument: (id: string) => void;
  onUpload: (caseId: string) => void;
}) {
  const [caseRow, setCaseRow] = useState<CaseRow | null>(null);
  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [evidence, setEvidence] = useState<EvidenceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [c, d, e] = await Promise.all([
        fetchCase(caseId),
        fetchCaseDocuments(caseId),
        fetchEvidence(caseId).catch(() => [] as EvidenceRow[]),
      ]);
      setCaseRow(c);
      setDocs(d);
      setEvidence(e);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [caseId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <Screen scroll={false}>
        <Loader label="Loading case file..." />
      </Screen>
    );
  }

  const canUpload = UPLOAD_ROLES.includes(profile.role) && caseRow?.status !== 'closed';

  return (
    <Screen refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }}>
      <TopBar title={caseRow?.case_number ?? 'Case'} subtitle={caseRow?.title ?? ''} onBack={onBack} />
      <ErrorBanner message={error} />

      {!caseRow ? (
        <Card>
          <Empty title="Case not available" text="This case does not exist or your role is not allowed to view it." />
        </Card>
      ) : (
        <>
          <Card>
            <Text style={styles.title}>{caseRow.title}</Text>
            <View style={styles.badges}>
              <Badge label={caseStatusLabel(caseRow.status)} tone={caseStatusTone(caseRow.status)} />
              <Badge label={classLabel(caseRow.classification_level)} tone={classTone(caseRow.classification_level)} />
              <Badge label={caseRow.case_type} tone="blue" />
            </View>
            {caseRow.description ? <Text style={styles.desc}>{caseRow.description}</Text> : null}
            <View style={{ marginTop: 8 }}>
              <KV label="Case number" value={caseRow.case_number} />
              <KV label="FIR number" value={caseRow.fir_number ?? '-'} />
              <KV label="Lead investigator" value={caseRow.lead_investigator_name ?? 'Unassigned'} />
              <KV
                label="Department"
                value={caseRow.department_name ? `${caseRow.department_name} (${caseRow.department_code ?? '-'})` : '-'}
              />
              <KV label="Last updated" value={formatDate(caseRow.updated_at, true)} />
            </View>
            {canUpload ? (
              <Button
                label="Upload document to this case"
                onPress={() => onUpload(caseRow.id)}
                variant="soft"
                style={{ marginTop: 14 }}
              />
            ) : null}
          </Card>

          <SectionTitle>{`Documents (${docs.length})`}</SectionTitle>
          {docs.length === 0 ? (
            <Card>
              <Empty title="No documents filed" text="Documents added to this case will appear here." />
            </Card>
          ) : (
            docs.map((doc) => <DocItem key={doc.id} doc={doc} onPress={() => onOpenDocument(doc.id)} />)
          )}

          <SectionTitle>{`Evidence (${evidence.length})`}</SectionTitle>
          {evidence.length === 0 ? (
            <Card>
              <Empty title="No evidence items" text="Physical and digital evidence linked to this case appears here." />
            </Card>
          ) : (
            <Card>
              {evidence.map((ev, index) => (
                <View key={ev.id} style={[styles.evRow, index === evidence.length - 1 && { borderBottomWidth: 0 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.evTitle}>{ev.title}</Text>
                    <Text style={styles.evSub}>
                      {ev.evidence_number} · {ev.evidence_type}
                    </Text>
                    <Text style={styles.evSub}>
                      Custodian: {ev.current_custodian_name ?? '-'}
                      {ev.storage_location ? ` · ${ev.storage_location}` : ''}
                    </Text>
                  </View>
                  <Badge label={evidenceStatusLabel(ev.current_status)} tone="slate" />
                </View>
              ))}
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontSize: 17, fontWeight: '800', lineHeight: 22 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  desc: { color: colors.text2, fontSize: 13.5, lineHeight: 20, marginTop: 12 },
  evRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  evTitle: { color: colors.text, fontSize: 13.5, fontWeight: '700' },
  evSub: { color: colors.muted, fontSize: 12, marginTop: 2 },
});
