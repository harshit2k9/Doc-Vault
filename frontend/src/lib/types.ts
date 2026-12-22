export type Role =
  | 'admin'
  | 'io'
  | 'inspector'
  | 'forensic'
  | 'chief'
  | 'legal'
  | 'judicial'
  | 'auditor'
  | 'public'

export type ProfileStatus = 'pending' | 'active' | 'rejected' | 'suspended'

export type CaseStatus = 'open' | 'investigating' | 'chargesheet_filed' | 'in_court' | 'closed'

export type EvidenceStatus = 'in_custody' | 'with_forensic' | 'in_court' | 'returned' | 'disposed'

export interface Profile {
  id: string
  email: string
  full_name: string
  phone: string | null
  badge_number: string | null
  role: Role
  department_id: string | null
  clearance_level: number
  status: ProfileStatus
  status_reason: string | null
  last_login_at: string | null
  created_at: string
  updated_at: string
}

export interface StaffProfile {
  id: string
  full_name: string
  email: string
  role: Role
  department_id: string | null
  clearance_level: number
  status: ProfileStatus
  badge_number?: string | null
}

export interface Department {
  id: string
  name: string
  code: string
  kind: string
}

export interface CaseRow {
  id: string
  case_number: string
  title: string
  description: string | null
  case_type: string
  fir_number: string | null
  police_station: string | null
  court_name: string | null
  status: CaseStatus
  classification_level: number
  lead_investigator_id: string | null
  department_id: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  department_name: string | null
  department_code: string | null
  lead_investigator_name: string | null
  created_by_name: string | null
  document_count: number
  evidence_count: number
  member_count: number
  is_my_case: boolean
}

export interface DocumentRow {
  id: string
  case_id: string
  case_number: string
  case_title: string
  case_status: CaseStatus
  court_name: string | null
  police_station: string | null
  document_number: string
  title: string
  description: string | null
  document_type: string
  confidentiality_level: number
  current_version: number
  is_public: boolean
  is_locked: boolean
  evidence_item_id: string | null
  evidence_number: string | null
  created_by: string | null
  created_by_name: string | null
  created_at: string
  updated_at: string
  version_id: string | null
  version_number: number | null
  storage_path: string | null
  file_name: string | null
  file_size_bytes: number | null
  file_mime_type: string | null
  sha256_checksum: string | null
  version_notes: string | null
  version_uploaded_at: string | null
  uploaded_by_name: string | null
  version_count: number
  signature_count: number
  current_version_signature_count: number
  active_share_count: number
  shared_with_me: boolean
  shared_with_me_download: boolean
}

export interface DocumentVersion {
  id: string
  document_id: string
  version_number: number
  storage_path: string
  file_name: string
  file_size_bytes: number
  file_mime_type: string
  sha256_checksum: string
  notes: string | null
  uploaded_by: string | null
  uploaded_at: string
  uploaded_by_name: string | null
}

export interface SignatureRow {
  id: string
  version_id: string
  document_id: string
  signer_id: string
  signer_name: string
  signature_hash: string
  algorithm: string
  signed_at: string
}

export interface ShareRow {
  id: string
  document_id: string
  shared_by: string
  target_department_id: string | null
  target_user_id: string | null
  access_level: 'view' | 'download'
  reason: string | null
  expires_at: string | null
  revoked_at: string | null
  created_at: string
  target_department_name: string | null
  target_department_code: string | null
  target_user_name: string | null
  target_user_email: string | null
  sharer_name: string | null
  document_title?: string | null
  document_number?: string | null
}

export interface EvidenceRow {
  id: string
  case_id: string
  evidence_number: string
  title: string
  evidence_type: string
  description: string | null
  storage_location: string | null
  current_status: EvidenceStatus
  seized_at: string | null
  seized_by_name: string | null
  current_custodian_id: string | null
  current_custodian_name: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface CustodyRow {
  id: string
  evidence_id: string
  from_custodian_id: string | null
  to_custodian_id: string | null
  purpose: string
  condition_notes: string | null
  transferred_by: string | null
  created_at: string
  from_name: string | null
  to_name: string | null
  by_name: string | null
}

export interface CaseMemberRow {
  case_id: string
  user_id: string
  role_on_case: 'lead' | 'member' | 'observer'
  added_at: string
  full_name: string
  email: string
  role: Role
  badge_number: string | null
}

export interface AuditRow {
  id: number
  created_at: string
  actor_id: string | null
  actor_name: string
  actor_role: string | null
  action: string
  entity_type: string | null
  entity_id: string | null
  case_id: string | null
  document_id: string | null
  details: Record<string, unknown>
  prev_hash: string | null
  entry_hash: string
}

export interface IntegritySignature {
  signature_id: string
  signer_id: string
  signer_name: string
  signed_at: string
  stored_hash: string
  expected_hash: string
  valid: boolean
}

export interface IntegrityResult {
  document_id: string
  version_number: number
  sha256_checksum: string
  file_name: string
  uploaded_at: string
  signatures: IntegritySignature[]
  signature_count: number
}

export interface ChainVerification {
  is_valid: boolean
  total_entries: number
  verified_entries: number
  broken_at: number | null
  checked_at: string
}

export interface SignedUrlResult {
  signedUrl: string
  expiresIn: number
}
