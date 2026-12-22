import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Card, Empty, ErrorBanner, Field, Loader, Screen, TopBar } from '../components';
import DocItem from '../DocItem';
import { fetchDocuments } from '../api';
import { colors } from '../theme';
import type { DocumentRow, Profile } from '../types';
import { errorMessage } from '../utils';

export default function DocumentsScreen({
  profile,
  onOpenDocument,
}: {
  profile: Profile;
  onOpenDocument: (id: string) => void;
}) {
  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setDocs(await fetchDocuments());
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
    if (!q) return docs;
    return docs.filter((d) =>
      `${d.title} ${d.document_number} ${d.document_type} ${d.case_number} ${d.case_title} ${d.file_name ?? ''}`
        .toLowerCase()
        .includes(q),
    );
  }, [docs, search]);

  if (loading) {
    return (
      <Screen scroll={false}>
        <Loader label="Loading documents..." />
      </Screen>
    );
  }

  return (
    <Screen refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }}>
      <TopBar title="Documents" subtitle={`${docs.length} records visible to your role`} />
      <ErrorBanner message={error} />
      <Field
        label="Search documents"
        placeholder="Title, document number, case or file name"
        value={search}
        onChangeText={setSearch}
      />
      <Text style={styles.hint}>
        {profile.role === 'public'
          ? 'Showing public records published by the department.'
          : 'Access is enforced per document by role, clearance, case membership and sharing.'}
      </Text>

      {filtered.length === 0 ? (
        <Card>
          <Empty
            title={docs.length === 0 ? 'No documents available' : 'No documents match your search'}
            text={
              docs.length === 0
                ? 'Documents appear here when you are a member of a case, or when a colleague shares a file with you.'
                : 'Try a shorter keyword or a document number.'
            }
          />
        </Card>
      ) : (
        filtered.map((doc) => <DocItem key={doc.id} doc={doc} onPress={() => onOpenDocument(doc.id)} />)
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: -4, marginBottom: 12 },
});
