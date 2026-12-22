import { supabase } from './supabase'
import { safeFileName, sha256Hex } from './utils'
import type {
  AuditRow,
  CaseMemberRow,
  CaseRow,
  ChainVerification,
  CustodyRow,
  Department,
  DocumentRow,
  DocumentVersion,
  EvidenceRow,
  EvidenceStatus,
  IntegrityResult,
  Profile,
  ProfileStatus,
  Role,
  ShareRow,
  SignatureRow,
  StaffProfile,
} from './types'

function check<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw res.error
  return res.data
}

function sanitizeSearch(text: string): string {
  return text.replace(/[,()%*\\:"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
}

// ---------------------------------------------------------------------------
// Departments / cases
// ---------------------------------------------------------------------------
export async function fetchDepartments(): Promise<Department[]> {
  return check(await supabase.from('departments').select('*').order('name')) as Department[]
}

export async function fetchCases(): Promise<CaseRow[]> {
  return check(
    await supabase.from('v_cases').select('*').order('updated_at', { ascending: false }),
  ) as CaseRow[]
}

export async function fetchCase(id: string): Promise<CaseRow | null> {
  return check(await supabase.from('v_cases').select('*').eq('id', id).maybeSingle()) as CaseRow | null
}

export interface CaseInput {
  title: string
  description?: string | null
  case_type?: string
  fir_number?: string | null
  police_station?: string | null
  court_name?: string | null
  status?: CaseRow['status']
  classification_level: number
  department_id?: string | null
  lead_investigator_id?: string | null
}

export async function createCase(input: CaseInput): Promise<string> {
  const data = check(
    await supabase
      .from('cases')
      .insert({
        title: input.title.trim(),
        description: input.description || null,
        case_type: input.case_type || 'Criminal',
        fir_number: input.fir_number || null,
        police_station: input.police_station || null,
        court_name: input.court_name || null,
        status: input.status || 'open',
        classification_level: input.classification_level,
        department_id: input.department_id || null,
        lead_investigator_id: input.lead_investigator_id || null,
      })
      .select('id')
      .single(),
  ) as { id: string }
  return data.id
}

export async function updateCase(id: string, patch: Partial<CaseInput>): Promise<void> {
  const clean: Record<string, unknown> = {}
  Object.entries(patch).forEach(([k, v]) => {
    if (v !== undefined) clean[k] = v === '' ? null : v
  })
  const { error } = await supabase.from('cases').update(clean).eq('id', id)
  if (error) throw error
}

export async function fetchCaseMembers(caseId: string): Promise<CaseMemberRow[]> {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const rows = check(
    await supabase
      .from('case_members')
      .select(
        'case_id, user_id, role_on_case, added_at, profile:profiles!case_members_user_id_fkey(full_name, email, role, badge_number)',
      )
      .eq('case_id', caseId),
  ) as any[]
  return rows
    .map((r) => ({
      case_id: r.case_id as string,
      user_id: r.user_id as string,
      role_on_case: r.role_on_case as CaseMemberRow['role_on_case'],
      added_at: r.added_at as string,
      full_name: (r.profile?.full_name as string) ?? 'Unknown user',
      email: (r.profile?.email as string) ?? '',
      role: (r.profile?.role as Role) ?? 'io',
      badge_number: (r.profile?.badge_number as string | null) ?? null,
    }))
    .sort((a, b) => {
      const rank = { lead: 0, member: 1, observer: 2 }
      return rank[a.role_on_case] - rank[b.role_on_case] || a.full_name.localeCompare(b.full_name)
    })
}

export async function addCaseMember(
  caseId: string,
  userId: string,
  roleOnCase: 'lead' | 'member' | 'observer' = 'member',
): Promise<void> {
  const { error } = await supabase
    .from('case_members')
    .insert({ case_id: caseId, user_id: userId, role_on_case: roleOnCase })
  if (error) throw error
}

export async function removeCaseMember(caseId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('case_members')
    .delete()
    .eq('case_id', caseId)
    .eq('user_id', userId)
  if (error) throw error
}

export async function fetchStaffProfiles(): Promise<StaffProfile[]> {
  return check(
    await supabase
      .from('profiles')
      .select('id, full_name, email, role, department_id, clearance_level, status, badge_number')
      .eq('status', 'active')
      .neq('role', 'public')
      .order('full_name'),
  ) as StaffProfile[]
}

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------
export async function fetchDocuments(): Promise<DocumentRow[]> {
  return check(
    await supabase.from('v_documents').select('*').order('updated_at', { ascending: false }),
  ) as DocumentRow[]
}

export async function fetchDocument(id: string): Promise<DocumentRow | null> {
  return check(
    await supabase.from('v_documents').select('*').eq('id', id).maybeSingle(),
  ) as DocumentRow | null
}

export async function fetchVersions(docId: string): Promise<DocumentVersion[]> {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const rows = check(
    await supabase
      .from('document_versions')
      .select('*, uploader:profiles!document_versions_uploaded_by_fkey(full_name)')
      .eq('document_id', docId)
      .order('version_number', { ascending: false }),
  ) as any[]
  return rows.map((r) => {
    const { uploader, ...rest } = r
    return { ...(rest as Omit<DocumentVersion, 'uploaded_by_name'>), uploaded_by_name: uploader?.full_name ?? null }
  })
}

export async function fetchSignatures(docId: string): Promise<SignatureRow[]> {
  return check(
    await supabase
      .from('digital_signatures')
      .select('*')
      .eq('document_id', docId)
      .order('signed_at', { ascending: false }),
  ) as SignatureRow[]
}

export async function fetchShares(docId: string): Promise<ShareRow[]> {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const rows = check(
    await supabase
      .from('document_shares')
      .select(
        '*, target_department:departments!document_shares_target_department_id_fkey(name, code), target_user:profiles!document_shares_target_user_id_fkey(full_name, email), sharer:profiles!document_shares_shared_by_fkey(full_name)',
      )
      .eq('document_id', docId)
      .order('created_at', { ascending: false }),
  ) as any[]
  return rows.map((r) => ({
    id: r.id,
    document_id: r.document_id,
    shared_by: r.shared_by,
    target_department_id: r.target_department_id,
    target_user_id: r.target_user_id,
    access_level: r.access_level,
    reason: r.reason,
    expires_at: r.expires_at,
    revoked_at: r.revoked_at,
    created_at: r.created_at,
    target_department_name: r.target_department?.name ?? null,
    target_department_code: r.target_department?.code ?? null,
    target_user_name: r.target_user?.full_name ?? null,
    target_user_email: r.target_user?.email ?? null,
    sharer_name: r.sharer?.full_name ?? null,
  }))
}

export async function fetchMyShares(userId: string): Promise<ShareRow[]> {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const rows = check(
    await supabase
      .from('document_shares')
      .select(
        '*, document:documents!document_shares_document_id_fkey(id, title, document_number, case_id), target_department:departments!document_shares_target_department_id_fkey(name, code), target_user:profiles!document_shares_target_user_id_fkey(full_name, email)',
      )
      .eq('shared_by', userId)
      .order('created_at', { ascending: false }),
  ) as any[]
  return rows.map((r) => ({
    id: r.id,
    document_id: r.document_id,
    shared_by: r.shared_by,
    target_department_id: r.target_department_id,
    target_user_id: r.target_user_id,
    access_level: r.access_level,
    reason: r.reason,
    expires_at: r.expires_at,
    revoked_at: r.revoked_at,
    created_at: r.created_at,
    target_department_name: r.target_department?.name ?? null,
    target_department_code: r.target_department?.code ?? null,
    target_user_name: r.target_user?.full_name ?? null,
    target_user_email: r.target_user?.email ?? null,
    sharer_name: null,
    document_title: r.document?.title ?? null,
    document_number: r.document?.document_number ?? null,
  }))
}

export interface UploadStage {
  stage: 'hashing' | 'uploading' | 'finalizing' | 'done'
  percent: number
}

export interface NewDocumentInput {
  caseId: string
  title: string
  documentType: string
  confidentiality: number
  description?: string
  evidenceItemId?: string | null
  isPublic: boolean
  notes?: string
  file: File
}

export async function uploadNewDocument(
  input: NewDocumentInput,
  onStage?: (s: UploadStage) => void,
): Promise<{ documentId: string; sha256: string }> {
  onStage?.({ stage: 'hashing', percent: 10 })
  const sha256 = await sha256Hex(input.file)
  const docId = crypto.randomUUID()
  const path = `cases/${input.caseId}/${docId}/v1/${safeFileName(input.file.name)}`

  onStage?.({ stage: 'uploading', percent: 35 })
  const { error: uploadError } = await supabase.storage.from('documents').upload(path, input.file, {
    contentType: input.file.type || 'application/octet-stream',
    upsert: false,
    cacheControl: '3600',
  })
  if (uploadError) throw new Error(`File upload failed: ${uploadError.message}`)

  onStage?.({ stage: 'finalizing', percent: 80 })
  const { error } = await supabase.rpc('create_document', {
    p_id: docId,
    p_case_id: input.caseId,
    p_title: input.title.trim(),
    p_document_type: input.documentType,
    p_confidentiality: input.confidentiality,
    p_storage_path: path,
    p_file_name: input.file.name,
    p_file_size: input.file.size,
    p_mime: input.file.type || 'application/octet-stream',
    p_sha256: sha256,
    p_description: input.description || null,
    p_evidence_item_id: input.evidenceItemId || null,
    p_is_public: input.isPublic,
    p_notes: input.notes || null,
  })
  if (error) {
    try {
      await supabase.storage.from('documents').remove([path])
    } catch {
      /* orphan cleanup is best effort */
    }
    throw new Error(error.message)
  }
  onStage?.({ stage: 'done', percent: 100 })
  return { documentId: docId, sha256 }
}

export interface NewVersionInput {
  documentId: string
  caseId: string
  currentVersion: number
  notes?: string
  file: File
}

export async function uploadNewVersion(
  input: NewVersionInput,
  onStage?: (s: UploadStage) => void,
): Promise<DocumentVersion> {
  onStage?.({ stage: 'hashing', percent: 10 })
  const sha256 = await sha256Hex(input.file)
  const next = input.currentVersion + 1
  const path = `cases/${input.caseId}/${input.documentId}/v${next}/${safeFileName(input.file.name)}`

  onStage?.({ stage: 'uploading', percent: 35 })
  const { error: uploadError } = await supabase.storage.from('documents').upload(path, input.file, {
    contentType: input.file.type || 'application/octet-stream',
    upsert: false,
    cacheControl: '3600',
  })
  if (uploadError) throw new Error(`File upload failed: ${uploadError.message}`)

  onStage?.({ stage: 'finalizing', percent: 80 })
  const { data, error } = await supabase.rpc('add_document_version', {
    p_document_id: input.documentId,
    p_storage_path: path,
    p_file_name: input.file.name,
    p_file_size: input.file.size,
    p_mime: input.file.type || 'application/octet-stream',
    p_sha256: sha256,
    p_notes: input.notes || null,
  })
  if (error) {
    try {
      await supabase.storage.from('documents').remove([path])
    } catch {
      /* ignore */
    }
    throw new Error(error.message)
  }
  onStage?.({ stage: 'done', percent: 100 })
  return data as DocumentVersion
}

export async function signVersion(versionId: string): Promise<SignatureRow> {
  return check(
    await supabase.rpc('sign_document_version', { p_version_id: versionId }),
  ) as SignatureRow
}

export async function verifyIntegrity(docId: string): Promise<IntegrityResult> {
  return check(
    await supabase.rpc('verify_document_integrity', { p_document_id: docId }),
  ) as IntegrityResult
}

export async function updateDocument(
  id: string,
  patch: {
    title?: string
    description?: string | null
    document_type?: string
    confidentiality_level?: number
    is_public?: boolean
    is_locked?: boolean
  },
): Promise<void> {
  const { error } = await supabase.from('documents').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteDocument(doc: { id: string; case_id: string }, storagePaths: string[]): Promise<void> {
  if (storagePaths.length > 0) {
    try {
      await supabase.storage.from('documents').remove(storagePaths)
    } catch {
      /* best effort */
    }
  }
  const { error } = await supabase.from('documents').delete().eq('id', doc.id)
  if (error) throw error
}

export async function getSignedUrl(path: string, downloadName?: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from('documents')
    .createSignedUrl(path, 300, downloadName ? { download: downloadName } : undefined)
  if (error) throw error
  return data.signedUrl
}

export async function downloadFileHash(signedUrl: string): Promise<string> {
  const res = await fetch(signedUrl)
  if (!res.ok) throw new Error(`Could not download the file (${res.status}).`)
  const blob = await res.blob()
  return sha256Hex(blob)
}

// ---------------------------------------------------------------------------
// Evidence & custody
// ---------------------------------------------------------------------------
export async function fetchEvidence(caseId: string): Promise<EvidenceRow[]> {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const rows = check(
    await supabase
      .from('evidence_items')
      .select('*, custodian:profiles!evidence_items_current_custodian_id_fkey(full_name)')
      .eq('case_id', caseId)
      .order('created_at', { ascending: false }),
  ) as any[]
  return rows.map((r) => {
    const { custodian, ...rest } = r
    return { ...rest, current_custodian_name: custodian?.full_name ?? null } as EvidenceRow
  })
}

export interface EvidenceInput {
  case_id: string
  title: string
  evidence_type: string
  description?: string
  storage_location?: string
  seized_at?: string | null
  seized_by_name?: string
  current_status?: EvidenceStatus
  current_custodian_id?: string | null
}

export async function createEvidence(input: EvidenceInput): Promise<string> {
  const data = check(
    await supabase
      .from('evidence_items')
      .insert({
        case_id: input.case_id,
        title: input.title.trim(),
        evidence_type: input.evidence_type,
        description: input.description || null,
        storage_location: input.storage_location || null,
        seized_at: input.seized_at || null,
        seized_by_name: input.seized_by_name || null,
        current_status: input.current_status || 'in_custody',
        current_custodian_id: input.current_custodian_id || null,
      })
      .select('id')
      .single(),
  ) as { id: string }
  return data.id
}

export async function updateEvidence(
  id: string,
  patch: { title?: string; description?: string | null; storage_location?: string | null; current_status?: EvidenceStatus },
): Promise<void> {
  const { error } = await supabase.from('evidence_items').update(patch).eq('id', id)
  if (error) throw error
}

export async function fetchCustody(evidenceIds: string[]): Promise<CustodyRow[]> {
  if (evidenceIds.length === 0) return []
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const rows = check(
    await supabase
      .from('custody_transfers')
      .select(
        '*, from_profile:profiles!custody_transfers_from_custodian_id_fkey(full_name), to_profile:profiles!custody_transfers_to_custodian_id_fkey(full_name), by_profile:profiles!custody_transfers_transferred_by_fkey(full_name)',
      )
      .in('evidence_id', evidenceIds)
      .order('created_at', { ascending: false }),
  ) as any[]
  return rows.map((r) => {
    const { from_profile, to_profile, by_profile, ...rest } = r
    return {
      ...rest,
      from_name: from_profile?.full_name ?? null,
      to_name: to_profile?.full_name ?? null,
      by_name: by_profile?.full_name ?? null,
    } as CustodyRow
  })
}

export async function transferCustody(
  evidenceId: string,
  toUserId: string,
  purpose: string,
  condition: string,
): Promise<void> {
  const { error } = await supabase.rpc('transfer_evidence_custody', {
    p_evidence_id: evidenceId,
    p_to_user_id: toUserId,
    p_purpose: purpose.trim(),
    p_condition: condition || null,
  })
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Shares
// ---------------------------------------------------------------------------
export interface ShareInput {
  document_id: string
  target_department_id?: string | null
  target_user_id?: string | null
  access_level: 'view' | 'download'
  reason?: string
  expires_at?: string | null
}

export async function createShare(input: ShareInput): Promise<void> {
  const { error } = await supabase.from('document_shares').insert({
    document_id: input.document_id,
    target_department_id: input.target_department_id || null,
    target_user_id: input.target_user_id || null,
    access_level: input.access_level,
    reason: input.reason || null,
    expires_at: input.expires_at || null,
  })
  if (error) throw error
}

export async function revokeShare(id: string): Promise<void> {
  const { error } = await supabase
    .from('document_shares')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Audit
// ---------------------------------------------------------------------------
export interface AuditQuery {
  limit?: number
  offset?: number
  action?: string
  search?: string
  caseId?: string
  documentId?: string
}

export async function fetchAuditLogs(q: AuditQuery = {}): Promise<AuditRow[]> {
  const limit = q.limit ?? 50
  let query = supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).order('id', { ascending: false })
  if (q.offset !== undefined) {
    query = query.range(q.offset, q.offset + limit - 1)
  } else {
    query = query.limit(limit)
  }
  if (q.action) query = query.eq('action', q.action)
  if (q.caseId) query = query.eq('case_id', q.caseId)
  if (q.documentId) query = query.eq('document_id', q.documentId)
  if (q.search && q.search.trim()) {
    const s = sanitizeSearch(q.search)
    if (s) {
      query = query.or(`action.ilike.%${s}%,actor_name.ilike.%${s}%,entity_type.ilike.%${s}%,details.ilike.%${s}%`)
    }
  }
  return check(await query) as AuditRow[]
}

export async function verifyAuditChain(): Promise<ChainVerification> {
  return check(await supabase.rpc('verify_audit_chain')) as ChainVerification
}

export async function logActivity(
  action: string,
  opts: { entityType?: string; entityId?: string; caseId?: string | null; documentId?: string | null; details?: Record<string, unknown> } = {},
): Promise<void> {
  try {
    await supabase.rpc('log_activity', {
      p_action: action,
      p_entity_type: opts.entityType ?? null,
      p_entity_id: opts.entityId ?? null,
      p_case_id: opts.caseId ?? null,
      p_document_id: opts.documentId ?? null,
      p_details: opts.details ?? {},
    })
  } catch {
    /* activity logging must never break a user action */
  }
}

// ---------------------------------------------------------------------------
// Profiles / admin
// ---------------------------------------------------------------------------
export async function updateOwnProfile(
  id: string,
  patch: { full_name?: string; phone?: string | null; badge_number?: string | null },
): Promise<void> {
  const { error } = await supabase.from('profiles').update(patch).eq('id', id)
  if (error) throw error
}

export async function fetchProfiles(): Promise<Profile[]> {
  return check(await supabase.from('profiles').select('*').order('created_at', { ascending: false })) as Profile[]
}

export interface AdminUserUpdate {
  userId: string
  status?: ProfileStatus
  role?: Role
  clearance?: number
  departmentId?: string | null
  reason?: string | null
}

export async function adminUpdateUser(u: AdminUserUpdate): Promise<void> {
  const { error } = await supabase.rpc('admin_update_user', {
    p_user_id: u.userId,
    p_status: u.status ?? null,
    p_role: u.role ?? null,
    p_clearance: u.clearance ?? null,
    p_department_id: u.departmentId ?? null,
    p_reason: u.reason ?? null,
  })
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------
export interface DocumentSearch {
  text?: string
  caseId?: string
  documentType?: string
  classification?: number
  caseStatus?: string
  limit?: number
}

export async function searchDocuments(q: DocumentSearch): Promise<DocumentRow[]> {
  let query = supabase.from('v_documents').select('*').order('updated_at', { ascending: false }).limit(q.limit ?? 100)
  if (q.text && q.text.trim()) {
    const s = sanitizeSearch(q.text)
    if (s) {
      query = query.or(
        `title.ilike.%${s}%,description.ilike.%${s}%,document_number.ilike.%${s}%,case_number.ilike.%${s}%,case_title.ilike.%${s}%,file_name.ilike.%${s}%,sha256_checksum.ilike.%${s}%`,
      )
    }
  }
  if (q.caseId) query = query.eq('case_id', q.caseId)
  if (q.documentType) query = query.eq('document_type', q.documentType)
  if (q.classification) query = query.eq('confidentiality_level', q.classification)
  if (q.caseStatus) query = query.eq('case_status', q.caseStatus)
  return check(await query) as DocumentRow[]
}
