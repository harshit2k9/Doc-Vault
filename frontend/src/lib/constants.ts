import type { CaseStatus, EvidenceStatus, Role } from './types'

export interface RoleOption {
  value: Role
  label: string
  description: string
}

export const ROLE_OPTIONS: RoleOption[] = [
  { value: 'admin', label: 'System Administrator', description: 'Full control: user approvals, access policy and security settings' },
  { value: 'io', label: 'Investigating Officer', description: 'Own and work on case files, upload documents and evidence' },
  { value: 'inspector', label: 'Police Inspector / Station Head', description: 'Supervise station cases, teams and evidence custody' },
  { value: 'forensic', label: 'Forensic Specialist', description: 'Examine evidence and upload forensic reports' },
  { value: 'chief', label: 'Chief / Supervisor', description: 'Organization wide oversight with read-only document access' },
  { value: 'legal', label: 'Legal / Prosecutor', description: 'Prosecution filings, legal notices and court collaboration' },
  { value: 'judicial', label: 'Judicial Officer', description: 'Court records, orders and judgments' },
  { value: 'auditor', label: 'Audit & Compliance Officer', description: 'Read-only oversight and audit trail verification' },
  { value: 'public', label: 'Public / External User', description: 'Published judgments and public notices only' },
]

export const ROLE_LABEL = ROLE_OPTIONS.reduce((acc, r) => {
  acc[r.value] = r.label
  return acc
}, {} as Record<Role, string>)

export const STAFF_ROLES: Role[] = ['admin', 'io', 'inspector', 'forensic', 'chief', 'legal', 'judicial', 'auditor']
export const UPLOAD_ROLES: Role[] = ['admin', 'io', 'inspector', 'forensic', 'legal', 'judicial']
export const CASE_CREATE_ROLES: Role[] = ['admin', 'io', 'inspector', 'legal', 'judicial', 'chief']

export const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  open: 'Open',
  investigating: 'Under Investigation',
  chargesheet_filed: 'Charge Sheet Filed',
  in_court: 'In Court',
  closed: 'Closed',
}

export const EVIDENCE_STATUS_LABEL: Record<EvidenceStatus, string> = {
  in_custody: 'In Custody',
  with_forensic: 'With Forensic Lab',
  in_court: 'In Court',
  returned: 'Returned',
  disposed: 'Disposed',
}

export interface ClassificationOption {
  level: number
  label: string
  short: string
  description: string
}

export const CLASSIFICATIONS: ClassificationOption[] = [
  { level: 1, label: 'Public', short: 'L1 Public', description: 'Releasable to the public when marked as public' },
  { level: 2, label: 'Internal', short: 'L2 Internal', description: 'Internal departmental use' },
  { level: 3, label: 'Confidential', short: 'L3 Confidential', description: 'Restricted to the case team' },
  { level: 4, label: 'Highly Confidential', short: 'L4 Highly Confidential', description: 'Restricted to senior officers' },
  { level: 5, label: 'Top Secret', short: 'L5 Top Secret', description: 'Highest protection, clearance level 5 only' },
]

export function classificationLabel(level: number): string {
  return CLASSIFICATIONS.find((c) => c.level === level)?.label ?? `Level ${level}`
}

export const DOCUMENT_TYPES = [
  'FIR',
  'Case Report',
  'Evidence',
  'Forensic Report',
  'Witness Statement',
  'Charge Sheet',
  'Court Filing',
  'Legal Notice',
  'Judgment',
  'Other',
] as const

export const ACTIONS = [
  'DOCUMENT_UPLOADED',
  'DOCUMENT_CREATED',
  'DOCUMENT_UPDATED',
  'DOCUMENT_DELETED',
  'DOCUMENT_VERSION_ADDED',
  'DOCUMENT_SIGNED',
  'DOCUMENT_SHARED',
  'SHARE_REVOKED',
  'DOCUMENT_VIEWED',
  'DOCUMENT_DOWNLOADED',
  'CASE_CREATED',
  'CASE_UPDATED',
  'CASE_MEMBER_ADDED',
  'CASE_MEMBER_REMOVED',
  'EVIDENCE_ADDED',
  'EVIDENCE_UPDATED',
  'CUSTODY_TRANSFERRED',
  'USER_REGISTERED',
  'USER_APPROVED',
  'USER_REJECTED',
  'USER_SUSPENDED',
  'USER_ACCESS_UPDATED',
  'USER_PROFILE_UPDATED',
  'LOGIN',
  'LOGOUT',
  'PASSWORD_CHANGED',
  'MFA_ENROLLED',
  'MFA_UNENROLLED',
]

export const ACTION_LABEL: Record<string, string> = {
  DOCUMENT_UPLOADED: 'Document uploaded',
  DOCUMENT_CREATED: 'Document record created',
  DOCUMENT_UPDATED: 'Document metadata updated',
  DOCUMENT_DELETED: 'Document deleted',
  DOCUMENT_VERSION_ADDED: 'New version uploaded',
  DOCUMENT_SIGNED: 'Document signed',
  DOCUMENT_SHARED: 'Document shared',
  SHARE_REVOKED: 'Share revoked',
  SHARE_UPDATED: 'Share updated',
  DOCUMENT_VIEWED: 'Document viewed',
  DOCUMENT_DOWNLOADED: 'Document downloaded',
  CASE_CREATED: 'Case created',
  CASE_UPDATED: 'Case updated',
  CASE_DELETED: 'Case deleted',
  CASE_MEMBER_ADDED: 'Case member added',
  CASE_MEMBER_REMOVED: 'Case member removed',
  EVIDENCE_ADDED: 'Evidence added',
  EVIDENCE_UPDATED: 'Evidence updated',
  EVIDENCE_REMOVED: 'Evidence removed',
  CUSTODY_TRANSFERRED: 'Evidence custody transferred',
  USER_REGISTERED: 'User registered',
  USER_APPROVED: 'User approved',
  USER_REJECTED: 'User rejected',
  USER_SUSPENDED: 'User suspended',
  USER_PENDING: 'User set to pending',
  USER_ACCESS_UPDATED: 'User access updated',
  USER_PROFILE_UPDATED: 'Profile updated',
  USER_DELETED: 'User deleted',
  LOGIN: 'Signed in',
  LOGOUT: 'Signed out',
  PASSWORD_CHANGED: 'Password changed',
  MFA_ENROLLED: 'Two-factor authentication enabled',
  MFA_UNENROLLED: 'Two-factor authentication disabled',
  REPORT_VIEWED: 'Report viewed',
}

export const DEMO_ACCOUNTS: { label: string; email: string; note: string }[] = [
  { label: 'Administrator', email: 'admin@docvault.gov.in', note: 'Approvals, full access' },
  { label: 'Investigating Officer', email: 'io@docvault.gov.in', note: 'CIU case files' },
  { label: 'Forensic Specialist', email: 'forensic@docvault.gov.in', note: 'Forensic reports' },
  { label: 'Judicial Officer', email: 'judicial@docvault.gov.in', note: 'Court records' },
  { label: 'Auditor', email: 'auditor@docvault.gov.in', note: 'Read-only oversight' },
  { label: 'Public User', email: 'public@docvault.gov.in', note: 'Public judgments only' },
]

export const DEMO_PASSWORD = 'DocVault@2026'

export const SESSION_TIMEOUT_KEY = 'docvault.sessionTimeMinutes'
export const DEFAULT_TIMEOUT_MINUTES = 15
