export type Role =
  | 'admin'
  | 'io'
  | 'inspector'
  | 'forensic'
  | 'chief'
  | 'legal'
  | 'judicial'
  | 'auditor'
  | 'public';

export type ProfileStatus = 'pending' | 'active' | 'rejected' | 'suspended';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  badge_number: string | null;
  role: Role;
  department_id: string | null;
  clearance_level: number;
  status: ProfileStatus;
  status_reason: string | null;
  last_login_at: string | null;
  created_at: string;
}

export interface Department {
  id: string;
  name: string;
  code: string;
}

export interface CaseRow {
  id: string;
  case_number: string;
  title: string;
  description: string | null;
  case_type: string;
  fir_number: string | null;
  status: string;
  classification_level: number;
  department_code: string | null;
  department_name: string | null;
  lead_investigator_name: string | null;
  document_count: number;
  evidence_count: number;
  updated_at: string;
}

export interface DocumentRow {
  id: string;
  case_id: string;
  case_number: string;
  case_title: string;
  document_number: string;
  title: string;
  description: string | null;
  document_type: string;
  confidentiality_level: number;
  current_version: number;
  is_public: boolean;
  is_locked: boolean;
  evidence_number: string | null;
  created_by_name: string | null;
  updated_at: string;
  version_id: string | null;
  storage_path: string | null;
  file_name: string | null;
  file_size_bytes: number | null;
  file_mime_type: string | null;
  sha256_checksum: string | null;
  version_uploaded_at: string | null;
  uploaded_by_name: string | null;
  signature_count: number;
  current_version_signature_count: number;
  shared_with_me: boolean;
  shared_with_me_download: boolean;
}

export interface DocumentVersion {
  id: string;
  document_id: string;
  version_number: number;
  storage_path: string;
  file_name: string;
  file_size_bytes: number;
  file_mime_type: string;
  sha256_checksum: string;
  notes: string | null;
  uploaded_at: string;
  uploaded_by_name?: string | null;
}

export interface SignatureRow {
  id: string;
  version_id: string;
  document_id: string;
  signer_id: string;
  signer_name: string;
  signature_hash: string;
  algorithm: string;
  signed_at: string;
}

export interface EvidenceRow {
  id: string;
  evidence_number: string;
  title: string;
  evidence_type: string;
  storage_location: string | null;
  current_status: string;
  current_custodian_name: string | null;
}

export interface AuditRow {
  id: number;
  created_at: string;
  actor_name: string;
  actor_role: string | null;
  action: string;
  details: Record<string, unknown>;
}

export interface IntegritySignature {
  signature_id: string;
  signer_name: string;
  signed_at: string;
  valid: boolean;
  stored_hash: string;
}

export interface IntegrityResult {
  document_id: string;
  version_number: number;
  sha256_checksum: string;
  file_name: string;
  uploaded_at: string;
  signatures: IntegritySignature[];
  signature_count: number;
}
