import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type DimensionValue } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Button, ErrorBanner, Field, Loader, Screen, SectionTitle, TopBar } from '../components';
import { fetchCases, uploadNewDocument, type PickedFile, type UploadStage } from '../api';
import { CLASSIFICATIONS, DOCUMENT_TYPES } from '../constants';
import { colors } from '../theme';
import type { CaseRow, Profile } from '../types';
import { classLabel, errorMessage, formatBytes } from '../utils';

const STAGE_TEXT: Record<UploadStage['stage'], string> = {
  reading: 'Reading file from device...',
  hashing: 'Computing SHA-256 checksum...',
  uploading: 'Uploading file to secure storage...',
  finalizing: 'Registering document record and audit entry...',
  done: 'Done',
};

function Chip({
  label,
  active,
  disabled,
  onPress,
}: {
  label: string;
  active: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.chip, active && styles.chipActive, disabled && { opacity: 0.32 }]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export default function UploadScreen({
  profile,
  initialCaseId,
  onBack,
  onDone,
}: {
  profile: Profile;
  initialCaseId?: string;
  onBack?: () => void;
  onDone: (documentId: string) => void;
}) {
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [caseId, setCaseId] = useState(initialCaseId ?? '');
  const [title, setTitle] = useState('');
  const [documentType, setDocumentType] = useState(DOCUMENT_TYPES[0]);
  const [confidentiality, setConfidentiality] = useState(Math.min(2, profile.clearance_level));
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [file, setFile] = useState<PickedFile | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<UploadStage | null>(null);

  const canPublish = ['admin', 'io', 'judicial'].includes(profile.role);

  useEffect(() => {
    let active = true;
    fetchCases()
      .then((rows) => {
        if (!active) return;
        setCases(rows.filter((c) => c.status !== 'closed'));
      })
      .catch((err) => {
        if (active) setLoadError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedCase = useMemo(() => cases.find((c) => c.id === caseId) ?? null, [cases, caseId]);
  const lockedCase = Boolean(initialCaseId);

  const pickFile = useCallback(async () => {
    setError('');
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled || !res.assets || res.assets.length === 0) return;
      const asset = res.assets[0];
      setFile({
        uri: asset.uri,
        name: asset.name ?? 'document.bin',
        mimeType: asset.mimeType ?? null,
        size: asset.size ?? null,
      });
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  const submit = async () => {
    setError('');
    if (busy) return;
    if (!caseId) {
      setError('Select the case this document belongs to.');
      return;
    }
    if (title.trim().length < 3) {
      setError('Enter a descriptive document title (at least 3 characters).');
      return;
    }
    if (!file) {
      setError('Choose the file to upload from your device.');
      return;
    }
    setBusy(true);
    setStage({ stage: 'reading', percent: 8 });
    try {
      const result = await uploadNewDocument(
        {
          caseId,
          title: title.trim(),
          documentType,
          confidentiality: isPublic ? 1 : confidentiality,
          description: description.trim(),
          notes: notes.trim(),
          isPublic,
          file,
        },
        setStage,
      );
      setBusy(false);
      setStage(null);
      setTitle('');
      setDescription('');
      setNotes('');
      setFile(null);
      setIsPublic(false);
      onDone(result.documentId);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
      setStage(null);
    }
  };

  if (loading) {
    return (
      <Screen scroll={false}>
        <Loader label="Preparing upload form..." />
      </Screen>
    );
  }

  const allowedLevels = CLASSIFICATIONS.filter((c) => c.level <= profile.clearance_level);

  return (
    <Screen>
      {onBack ? (
        <TopBar title="Upload document" subtitle="SHA-256 sealed on upload" onBack={onBack} />
      ) : (
        <TopBar title="Upload" subtitle="File a new document into a case" />
      )}
      <ErrorBanner message={loadError} />

      <SectionTitle>Case</SectionTitle>
      {cases.length === 0 ? (
        <Text style={styles.muted}>No open case is available for upload with your role.</Text>
      ) : lockedCase && selectedCase ? (
        <View style={styles.selectedCase}>
          <Text style={styles.caseTitle}>{selectedCase.title}</Text>
          <Text style={styles.caseSub}>
            {selectedCase.case_number} · {selectedCase.case_type}
          </Text>
        </View>
      ) : (
        <View style={styles.chips}>
          {cases.map((c) => (
            <Chip
              key={c.id}
              label={c.case_number}
              active={caseId === c.id}
              disabled={busy}
              onPress={() => setCaseId(c.id)}
            />
          ))}
        </View>
      )}

      <Field
        label="Document title"
        placeholder="e.g. Charge sheet - State vs. R. Kumar"
        value={title}
        onChangeText={setTitle}
        autoCapitalize="sentences"
      />

      <SectionTitle>Document type</SectionTitle>
      <View style={styles.chips}>
        {DOCUMENT_TYPES.map((t) => (
          <Chip key={t} label={t} active={documentType === t} disabled={busy} onPress={() => setDocumentType(t)} />
        ))}
      </View>

      <SectionTitle>Classification</SectionTitle>
      <View style={styles.chips}>
        {allowedLevels.map((c) => (
          <Chip
            key={c.level}
            label={classLabel(c.level)}
            active={(isPublic ? 1 : confidentiality) === c.level}
            disabled={busy || isPublic}
            onPress={() => setConfidentiality(c.level)}
          />
        ))}
      </View>
      {canPublish ? (
        <Pressable
          style={styles.publicRow}
          onPress={() => {
            if (busy) return;
            setIsPublic((v) => {
              const next = !v;
              if (next) setConfidentiality(1);
              return next;
            });
          }}
        >
          <View style={[styles.checkbox, isPublic && styles.checkboxOn]}>{isPublic ? <Text style={styles.check}>✓</Text> : null}</View>
          <View style={{ flex: 1 }}>
            <Text style={styles.publicTitle}>Publish for public users</Text>
            <Text style={styles.publicSub}>
              Only publish records that are meant for the public (for example judgments and legal notices). They become
              visible under L1 Public.
            </Text>
          </View>
        </Pressable>
      ) : null}

      <Field
        label="Description (optional)"
        placeholder="Short summary of what this document contains"
        value={description}
        onChangeText={setDescription}
        multiline
        autoCapitalize="sentences"
        inputStyle={{ minHeight: 76, textAlignVertical: 'top' }}
      />
      <Field
        label="Version notes (optional)"
        placeholder="e.g. Original charge sheet filed by IO"
        value={notes}
        onChangeText={setNotes}
        autoCapitalize="sentences"
      />

      <SectionTitle>File</SectionTitle>
      {file ? (
        <View style={styles.fileBox}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.fileName} numberOfLines={2}>
              {file.name}
            </Text>
            <Text style={styles.fileMeta}>
              {file.mimeType ?? 'application/octet-stream'} · {file.size ? formatBytes(file.size) : 'size checked on upload'}
            </Text>
          </View>
          <Pressable onPress={() => setFile(null)} disabled={busy} hitSlop={8}>
            <Text style={styles.remove}>Remove</Text>
          </Pressable>
        </View>
      ) : (
        <Button label="Choose file from device" onPress={() => void pickFile()} variant="secondary" disabled={busy} />
      )}
      {file ? (
        <Button
          label="Choose a different file"
          onPress={() => void pickFile()}
          variant="ghost"
          small
          disabled={busy}
          style={{ marginTop: 6 }}
        />
      ) : null}
      <Text style={styles.hint}>
        Maximum file size 50 MB. The app computes the SHA-256 checksum on your device before the file is uploaded, so the
        registered hash matches the bytes you sent.
      </Text>

      <ErrorBanner message={error} />

      {busy && stage ? (
        <View style={styles.progressBox}>
          <Text style={styles.progressText}>{STAGE_TEXT[stage.stage]}</Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${stage.percent}%` as DimensionValue }]} />
          </View>
        </View>
      ) : null}

      <Button
        label={busy ? 'Uploading...' : 'Upload and register document'}
        onPress={() => void submit()}
        loading={busy}
        disabled={busy || cases.length === 0}
        style={{ marginTop: 8 }}
      />
      <View style={styles.legendRow}>
        <Text style={styles.legend}>L4 and L5 records are restricted to senior cleared roles.</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: 'rgba(79,140,255,0.16)', borderColor: 'rgba(79,140,255,0.55)' },
  chipText: { color: colors.text2, fontSize: 12.5, fontWeight: '600' },
  chipTextActive: { color: '#cfe0ff' },
  selectedCase: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 13,
    padding: 12,
    marginBottom: 14,
  },
  caseTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  caseSub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  publicRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 13,
    padding: 12,
    marginBottom: 14,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  check: { color: '#fff', fontSize: 12, fontWeight: '800', lineHeight: 14 },
  publicTitle: { color: colors.text, fontSize: 13.5, fontWeight: '700' },
  publicSub: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 2 },
  fileBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: 13,
    padding: 12,
  },
  fileName: { color: colors.text, fontSize: 13.5, fontWeight: '700' },
  fileMeta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  remove: { color: '#fda4af', fontSize: 12.5, fontWeight: '700' },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 8, marginBottom: 12 },
  progressBox: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 13,
    padding: 12,
    marginBottom: 12,
  },
  progressText: { color: colors.text2, fontSize: 12.5, fontWeight: '600', marginBottom: 8 },
  progressTrack: { height: 6, borderRadius: 99, backgroundColor: colors.surface2, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 99, backgroundColor: colors.brand },
  legendRow: { marginTop: 14, alignItems: 'center' },
  legend: { fontSize: 11.5, color: colors.muted },
});
