import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { getSupabase } from './supabase';
import { safeFileName } from './utils';
import type {
  AuditRow,
  CaseRow,
  Department,
  DocumentRow,
  DocumentVersion,
  EvidenceRow,
  IntegrityResult,
  Profile,
  SignatureRow,
} from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
function check<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw res.error;
  return res.data;
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const sb = getSupabase();
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, error } = await sb.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (data) return data as Profile;
    if (error && attempt === 3) throw error;
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  return null;
}

export async function fetchDepartments(): Promise<Department[]> {
  return check(await getSupabase().from('departments').select('id, name, code').order('name')) as Department[];
}

export async function fetchCases(): Promise<CaseRow[]> {
  return check(
    await getSupabase().from('v_cases').select('*').order('updated_at', { ascending: false }),
  ) as CaseRow[];
}

export async function fetchCase(id: string): Promise<CaseRow | null> {
  return check(await getSupabase().from('v_cases').select('*').eq('id', id).maybeSingle()) as CaseRow | null;
}

export async function fetchDocuments(): Promise<DocumentRow[]> {
  return check(
    await getSupabase().from('v_documents').select('*').order('updated_at', { ascending: false }).limit(100),
  ) as DocumentRow[];
}

export async function fetchCaseDocuments(caseId: string): Promise<DocumentRow[]> {
  return check(
    await getSupabase()
      .from('v_documents')
      .select('*')
      .eq('case_id', caseId)
      .order('updated_at', { ascending: false }),
  ) as DocumentRow[];
}

export async function fetchDocument(id: string): Promise<DocumentRow | null> {
  return check(await getSupabase().from('v_documents').select('*').eq('id', id).maybeSingle()) as DocumentRow | null;
}

export async function fetchEvidence(caseId: string): Promise<EvidenceRow[]> {
  const rows = check(
    await getSupabase()
      .from('evidence_items')
      .select('id, evidence_number, title, evidence_type, storage_location, current_status, custodian:profiles!evidence_items_current_custodian_id_fkey(full_name)')
      .eq('case_id', caseId)
      .order('created_at', { ascending: false }),
  ) as any[];
  return rows.map((r) => ({
    id: r.id as string,
    evidence_number: r.evidence_number as string,
    title: r.title as string,
    evidence_type: r.evidence_type as string,
    storage_location: (r.storage_location as string | null) ?? null,
    current_status: r.current_status as string,
    current_custodian_name: (r.custodian?.full_name as string | undefined) ?? null,
  }));
}

export async function fetchVersions(docId: string): Promise<DocumentVersion[]> {
  const rows = check(
    await getSupabase()
      .from('document_versions')
      .select('id, document_id, version_number, storage_path, file_name, file_size_bytes, file_mime_type, sha256_checksum, notes, uploaded_at, uploader:profiles!document_versions_uploaded_by_fkey(full_name)')
      .eq('document_id', docId)
      .order('version_number', { ascending: false }),
  ) as any[];
  return rows.map((r) => ({
    id: r.id,
    document_id: r.document_id,
    version_number: r.version_number,
    storage_path: r.storage_path,
    file_name: r.file_name,
    file_size_bytes: r.file_size_bytes ?? 0,
    file_mime_type: r.file_mime_type,
    sha256_checksum: r.sha256_checksum,
    notes: r.notes,
    uploaded_at: r.uploaded_at,
    uploaded_by_name: r.uploader?.full_name ?? null,
  }));
}

export async function fetchSignatures(docId: string): Promise<SignatureRow[]> {
  return check(
    await getSupabase()
      .from('digital_signatures')
      .select('*')
      .eq('document_id', docId)
      .order('signed_at', { ascending: false }),
  ) as SignatureRow[];
}

export async function fetchRecentAudit(limit = 8): Promise<AuditRow[]> {
  return check(
    await getSupabase()
      .from('audit_logs')
      .select('id, created_at, actor_name, actor_role, action, details')
      .order('created_at', { ascending: false })
      .limit(limit),
  ) as AuditRow[];
}

export async function signVersion(versionId: string): Promise<SignatureRow> {
  return check(
    await getSupabase().rpc('sign_document_version', { p_version_id: versionId }),
  ) as SignatureRow;
}

export async function verifyIntegrity(docId: string): Promise<IntegrityResult> {
  return check(
    await getSupabase().rpc('verify_document_integrity', { p_document_id: docId }),
  ) as IntegrityResult;
}

export async function getSignedUrl(storagePath: string): Promise<string> {
  const { data, error } = await getSupabase().storage.from('documents').createSignedUrl(storagePath, 300);
  if (error) throw error;
  return data.signedUrl;
}

export async function logActivity(
  action: string,
  opts: { entityType?: string; entityId?: string; caseId?: string | null; documentId?: string | null; details?: Record<string, unknown> } = {},
): Promise<void> {
  try {
    await getSupabase().rpc('log_activity', {
      p_action: action,
      p_entity_type: opts.entityType ?? null,
      p_entity_id: opts.entityId ?? null,
      p_case_id: opts.caseId ?? null,
      p_document_id: opts.documentId ?? null,
      p_details: opts.details ?? {},
    });
  } catch {
    // activity logging is best effort
  }
}

export interface PickedFile {
  uri: string;
  name: string;
  mimeType?: string | null;
  size?: number | null;
}

export interface UploadStage {
  stage: 'reading' | 'hashing' | 'uploading' | 'finalizing' | 'done';
  percent: number;
}

export interface MobileUploadInput {
  caseId: string;
  title: string;
  documentType: string;
  confidentiality: number;
  description?: string;
  notes?: string;
  isPublic: boolean;
  file: PickedFile;
}

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export async function uploadNewDocument(
  input: MobileUploadInput,
  onStage?: (stage: UploadStage) => void,
): Promise<{ documentId: string; sha256: string }> {
  const sb = getSupabase();

  onStage?.({ stage: 'reading', percent: 10 });
  const base64 = await FileSystem.readAsStringAsync(input.file.uri, { encoding: 'base64' });
  const buffer = decode(base64);
  const size = input.file.size ?? buffer.byteLength;
  if (size <= 0) throw new Error('The selected file is empty.');
  if (size > MAX_UPLOAD_BYTES) throw new Error('The file is larger than the 50 MB limit.');

  onStage?.({ stage: 'hashing', percent: 25 });
  const digest = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, buffer);
  const sha256 = toHex(digest);

  const docId = Crypto.randomUUID();
  const fileName = input.file.name || 'document.bin';
  const mime = input.file.mimeType || 'application/octet-stream';
  const path = `cases/${input.caseId}/${docId}/v1/${safeFileName(fileName)}`;

  onStage?.({ stage: 'uploading', percent: 45 });
  const { error: uploadError } = await sb.storage.from('documents').upload(path, buffer, {
    contentType: mime,
    upsert: false,
    cacheControl: '3600',
  });
  if (uploadError) throw new Error(`File upload failed: ${uploadError.message}`);

  onStage?.({ stage: 'finalizing', percent: 85 });
  const { error } = await sb.rpc('create_document', {
    p_id: docId,
    p_case_id: input.caseId,
    p_title: input.title.trim(),
    p_document_type: input.documentType,
    p_confidentiality: input.confidentiality,
    p_storage_path: path,
    p_file_name: fileName,
    p_file_size: size,
    p_mime: mime,
    p_sha256: sha256,
    p_description: input.description || null,
    p_evidence_item_id: null,
    p_is_public: input.isPublic,
    p_notes: input.notes || null,
  });
  if (error) {
    try {
      await sb.storage.from('documents').remove([path]);
    } catch {
      // best effort cleanup
    }
    throw new Error(error.message);
  }

  onStage?.({ stage: 'done', percent: 100 });
  return { documentId: docId, sha256 };
}
