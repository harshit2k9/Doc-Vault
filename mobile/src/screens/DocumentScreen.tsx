import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { Badge, Button, Card, Empty, ErrorBanner, KV, Loader, Screen, SectionTitle, TopBar } from '../components';
import { fetchDocument, fetchSignatures, fetchVersions, getSignedUrl, logActivity, signVersion, verifyIntegrity } from '../api';
import { colors } from '../theme';
import type { DocumentRow, DocumentVersion, IntegrityResult, Profile, SignatureRow } from '../types';
import {
  STAFF_ROLES,
  classLabel,
  classTone,
  errorMessage,
  formatBytes,
  formatDate,
  shortHash,
} from '../utils';

type Busy = null | 'open' | 'verify' | `sign:${string}` | `open:${string}`;

export default function DocumentScreen({
  docId,
  profile,
  onBack,
}: {
  docId: string;
  profile: Profile;
  onBack: () => void;
}) {
  const [doc, setDoc] = useState<DocumentRow | null>(null);
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [signatures, setSignatures] = useState<SignatureRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [integrity, setIntegrity] = useState<IntegrityResult | null>(null);
  const [busy, setBusy] = useState<Busy>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const [d, v, s] = await Promise.all([fetchDocument(docId), fetchVersions(docId), fetchSignatures(docId)]);
      setDoc(d);
      setVersions(v);
      setSignatures(s);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [docId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (doc) {
      void logActivity('DOCUMENT_VIEWED', {
        entityType: 'document',
        entityId: doc.id,
        caseId: doc.case_id,
        documentId: doc.id,
        details: { source: 'android_app', version: doc.current_version },
      });
    }
  }, [doc?.id]);

  const openFile = async (path: string | null, versionNumber: number, key: string) => {
    if (!path || !doc) return;
    setActionError('');
    setBusy(key as Busy);
    try {
      const url = await getSignedUrl(path);
      await logActivity('DOCUMENT_DOWNLOADED', {
        entityType: 'document',
        entityId: doc.id,
        caseId: doc.case_id,
        documentId: doc.id,
        details: { source: 'android_app', version: versionNumber },
      });
      await Linking.openURL(url);
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const doSign = async (versionId: string) => {
    setActionError('');
    setBusy(`sign:${versionId}`);
    try {
      await signVersion(versionId);
      await load();
      Alert.alert('Document signed', 'Your digital signature is now bound to this version and its SHA-256 checksum.');
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const confirmSign = (version: DocumentVersion) => {
    Alert.alert(
      `Sign version ${version.version_number}?`,
      'A digital signature record is created for the current file checksum. The signature proves who approved this exact version and when.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign', onPress: () => void doSign(version.id) },
      ],
    );
  };

  const verify = async () => {
    setActionError('');
    setIntegrity(null);
    setBusy('verify');
    try {
      setIntegrity(await verifyIntegrity(docId));
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <Screen scroll={false}>
        <Loader label="Loading document..." />
      </Screen>
    );
  }

  if (!doc) {
    return (
      <Screen>
        <TopBar title="Document" onBack={onBack} />
        <ErrorBanner message={error} />
        <Card>
          <Empty title="Document not available" text="This document does not exist or your role is not allowed to view it." />
        </Card>
      </Screen>
    );
  }

  const isStaff = STAFF_ROLES.includes(profile.role);
  const currentSigned = signatures.some((s) => s.version_id === doc.version_id);
  const mySignedCurrent = signatures.some((s) => s.version_id === doc.version_id && s.signer_id === profile.id);
  const currentSha = versions.find((v) => v.id === doc.version_id)?.sha256_checksum ?? doc.sha256_checksum;

  return (
    <Screen refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }}>
      <TopBar title={doc.title} subtitle={`${doc.document_number} · ${doc.case_number}`} onBack={onBack} />
      <ErrorBanner message={error} />

      <Card>
        <View style={styles.badges}>
          <Badge label={classLabel(doc.confidentiality_level)} tone={classTone(doc.confidentiality_level)} />
          <Badge label={`Version ${doc.current_version}`} tone="blue" />
          {currentSigned ? <Badge label="Signed" tone="green" /> : <Badge label="Unsigned" tone="slate" />}
          {doc.is_locked ? <Badge label="Locked" tone="amber" /> : null}
          {doc.is_public ? <Badge label="Public" tone="cyan" /> : null}
        </View>
        {doc.description ? <Text style={styles.desc}>{doc.description}</Text> : null}
        <View style={{ marginTop: 10 }}>
          <KV label="Case" value={`${doc.case_number} · ${doc.case_title}`} />
          <KV label="Type" value={doc.document_type} />
          <KV label="File" value={`${doc.file_name ?? '-'} (${formatBytes(doc.file_size_bytes)})`} />
          <KV label="Uploaded" value={`${formatDate(doc.version_uploaded_at ?? doc.updated_at, true)}${doc.uploaded_by_name ? ` by ${doc.uploaded_by_name}` : ''}`} />
          <KV label="Created by" value={doc.created_by_name ?? '-'} />
          {doc.evidence_number ? <KV label="Evidence" value={doc.evidence_number} /> : null}
          <KV label="Shared with me" value={doc.shared_with_me ? (doc.shared_with_me_download ? 'Yes · download allowed' : 'Yes · view only') : 'No'} />
        </View>
      </Card>

      <Card>
        <Text style={styles.hashLabel}>SHA-256 CHECKSUM OF CURRENT VERSION</Text>
        <Text style={styles.hash} selectable>
          {currentSha ?? '-'}
        </Text>
        <View style={styles.hashMetaRow}>
          <Text style={styles.hashMeta}>
            {doc.current_version_signature_count} signature{doc.current_version_signature_count === 1 ? '' : 's'} on this version
          </Text>
        </View>
      </Card>

      <ErrorBanner message={actionError} />

      <View style={styles.actions}>
        <Button
          label={busy === 'open' ? 'Preparing secure link...' : 'Open file securely'}
          onPress={() => void openFile(doc.storage_path, doc.current_version, 'open')}
          loading={busy === 'open'}
          disabled={!doc.storage_path || busy !== null}
        />
        {isStaff && doc.version_id && !mySignedCurrent ? (
          <Button
            label={busy === `sign:${doc.version_id}` ? 'Signing...' : 'Sign current version'}
            onPress={() => {
              const version = versions.find((v) => v.id === doc.version_id);
              if (version) confirmSign(version);
            }}
            loading={busy === `sign:${doc.version_id}`}
            disabled={busy !== null}
            variant="soft"
          />
        ) : null}
        <Button
          label={busy === 'verify' ? 'Verifying...' : 'Verify integrity'}
          onPress={() => void verify()}
          loading={busy === 'verify'}
          disabled={busy !== null}
          variant="secondary"
        />
      </View>
      <Text style={styles.note}>
        Files open through short-lived signed links that expire after 5 minutes. Download the file to your device from
        the opened page if you need an offline copy.
      </Text>

      {integrity ? (
        <Card style={{ marginTop: 12 }}>
          <Text style={styles.sectionHeading}>Integrity verification</Text>
          <KV label="Registered file" value={integrity.file_name} />
          <KV label="Version" value={`v${integrity.version_number}`} />
          <KV label="Checksum matched" value={integrity.sha256_checksum === currentSha ? 'Yes' : 'No'} />
          <KV label="Uploaded" value={formatDate(integrity.uploaded_at, true)} />
          <View style={{ marginTop: 10 }}>
            <Text style={styles.hashLabel}>DIGITAL SIGNATURES</Text>
            {integrity.signatures.length === 0 ? (
              <Text style={styles.integrityWarn}>
                No signature records exist for this version yet. The checksum still proves the file has not changed since
                upload.
              </Text>
            ) : (
              integrity.signatures.map((sig) => (
                <View key={sig.signature_id} style={styles.sigRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sigName}>{sig.signer_name}</Text>
                    <Text style={styles.sigMeta}>
                      {formatDate(sig.signed_at, true)} · {shortHash(sig.stored_hash, 20)}
                    </Text>
                  </View>
                  <Badge label={sig.valid ? 'Valid' : 'Invalid'} tone={sig.valid ? 'green' : 'red'} />
                </View>
              ))
            )}
          </View>
        </Card>
      ) : null}

      <SectionTitle>{`Versions (${versions.length})`}</SectionTitle>
      {versions.map((v) => {
        const versionSigned = signatures.some((s) => s.version_id === v.id);
        const iSigned = signatures.some((s) => s.version_id === v.id && s.signer_id === profile.id);
        const isCurrent = v.id === doc.version_id;
        return (
          <Card key={v.id}>
            <View style={styles.versionHead}>
              <Text style={styles.versionTitle}>Version {v.version_number}</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {isCurrent ? <Badge label="Current" tone="blue" /> : null}
                {versionSigned ? <Badge label="Signed" tone="green" /> : <Badge label="Unsigned" tone="slate" />}
              </View>
            </View>
            <Text style={styles.versionFile}>
              {v.file_name} · {formatBytes(v.file_size_bytes)}
            </Text>
            <Text style={styles.versionMeta}>
              {formatDate(v.uploaded_at, true)}
              {v.uploaded_by_name ? ` · ${v.uploaded_by_name}` : ''}
            </Text>
            {v.notes ? <Text style={styles.versionNotes}>{v.notes}</Text> : null}
            <View style={styles.versionActions}>
              <Button
                label={busy === `open:${v.id}` ? 'Opening...' : 'Open'}
                onPress={() => void openFile(v.storage_path, v.version_number, `open:${v.id}`)}
                loading={busy === `open:${v.id}`}
                disabled={busy !== null}
                variant="secondary"
                small
                style={{ flex: 1 }}
              />
              {isStaff && !iSigned ? (
                <Button
                  label={busy === `sign:${v.id}` ? 'Signing...' : 'Sign'}
                  onPress={() => confirmSign(v)}
                  loading={busy === `sign:${v.id}`}
                  disabled={busy !== null}
                  variant="soft"
                  small
                  style={{ flex: 1 }}
                />
              ) : null}
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  desc: { color: colors.text2, fontSize: 13.5, lineHeight: 20, marginTop: 12 },
  hashLabel: { color: colors.muted, fontSize: 10.5, fontWeight: '800', letterSpacing: 1 },
  hash: { color: colors.text, fontSize: 12, fontFamily: 'monospace', lineHeight: 18, marginTop: 6 },
  hashMetaRow: { marginTop: 8 },
  hashMeta: { color: colors.text2, fontSize: 12.5 },
  actions: { gap: 10 },
  note: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 10 },
  sectionHeading: { color: colors.text, fontSize: 15, fontWeight: '800', marginBottom: 6 },
  integrityWarn: { color: '#fde68a', fontSize: 12.5, lineHeight: 18, marginTop: 6 },
  sigRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  sigName: { color: colors.text, fontSize: 13.5, fontWeight: '600' },
  sigMeta: { color: colors.muted, fontSize: 11.5, marginTop: 2 },
  versionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  versionTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
  versionFile: { color: colors.text2, fontSize: 13, marginTop: 8 },
  versionMeta: { color: colors.muted, fontSize: 12, marginTop: 3 },
  versionNotes: { color: colors.text2, fontSize: 12.5, marginTop: 6, lineHeight: 18 },
  versionActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
});
