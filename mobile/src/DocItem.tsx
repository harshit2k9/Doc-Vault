import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from './components';
import { colors } from './theme';
import type { DocumentRow } from './types';
import { classLabel, classTone, formatBytes, timeAgo } from './utils';

export default function DocItem({ doc, onPress }: { doc: DocumentRow; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && { borderColor: colors.borderStrong, opacity: 0.92 }]}
    >
      <View style={styles.top}>
        <View style={styles.icon}>
          <Text style={styles.iconText}>DOC</Text>
        </View>
        <View style={styles.main}>
          <Text style={styles.title} numberOfLines={2}>
            {doc.title}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {doc.document_number} · {doc.document_type} · v{doc.current_version}
          </Text>
        </View>
      </View>
      <View style={styles.metaRow}>
        <Badge label={classLabel(doc.confidentiality_level)} tone={classTone(doc.confidentiality_level)} />
        {doc.current_version_signature_count > 0 ? <Badge label="Signed" tone="green" /> : <Badge label="Unsigned" tone="slate" />}
        {doc.is_locked ? <Badge label="Locked" tone="amber" /> : null}
        {doc.shared_with_me ? <Badge label="Shared" tone="cyan" /> : null}
        <Text style={styles.time}>
          {formatBytes(doc.file_size_bytes)} · {timeAgo(doc.updated_at)}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 15,
    padding: 13,
    marginBottom: 10,
  },
  top: { flexDirection: 'row', gap: 11, alignItems: 'flex-start' },
  icon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(79,140,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(79,140,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: { color: '#9dc2ff', fontSize: 9.5, fontWeight: '800', letterSpacing: 0.5 },
  main: { flex: 1, minWidth: 0 },
  title: { color: colors.text, fontSize: 14.5, fontWeight: '700', lineHeight: 19 },
  sub: { color: colors.muted, fontSize: 12, marginTop: 3 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 10 },
  time: { color: colors.muted, fontSize: 11.5, marginLeft: 'auto' },
});
