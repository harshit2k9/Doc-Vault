export function formatBytes(bytes?: number | null): string {
  if (bytes === null || bytes === undefined) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDate(iso?: string | null, withTime = false): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const date = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  if (!withTime) return date;
  const time = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  return `${date}, ${time}`;
}

export function timeAgo(iso?: string | null): string {
  if (!iso) return '-';
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  return formatDate(iso);
}

export function initials(name?: string | null): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function safeFileName(name: string): string {
  const cleaned = name
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+/, '')
    .slice(-120);
  return cleaned || 'document.bin';
}

export function shortHash(hash?: string | null, n = 12): string {
  if (!hash) return '-';
  return hash.length > n ? `${hash.slice(0, n)}...` : hash;
}

const ROLE_LABEL: Record<string, string> = {
  admin: 'Administrator',
  io: 'Investigating Officer',
  inspector: 'Station Head / Inspector',
  forensic: 'Forensic Specialist',
  chief: 'Chief / Supervisor',
  legal: 'Legal / Prosecutor',
  judicial: 'Judicial Officer',
  auditor: 'Audit & Compliance Officer',
  public: 'Public User',
};

export function roleLabel(role?: string | null): string {
  if (!role) return 'Unknown';
  return ROLE_LABEL[role] ?? role;
}

export function roleBadgeTone(role?: string | null): 'gold' | 'blue' | 'cyan' | 'violet' | 'green' | 'amber' | 'slate' {
  switch (role) {
    case 'admin':
    case 'chief':
      return 'gold';
    case 'io':
      return 'blue';
    case 'inspector':
    case 'judicial':
      return 'cyan';
    case 'forensic':
      return 'violet';
    case 'legal':
      return 'green';
    case 'auditor':
      return 'amber';
    default:
      return 'slate';
  }
}

const CASE_STATUS: Record<string, string> = {
  open: 'Open',
  investigating: 'Investigating',
  chargesheet_filed: 'Charge Sheet Filed',
  in_court: 'In Court',
  closed: 'Closed',
};

export function caseStatusLabel(status: string): string {
  return CASE_STATUS[status] ?? status;
}

export function caseStatusTone(status: string): 'blue' | 'amber' | 'violet' | 'cyan' | 'slate' {
  switch (status) {
    case 'open':
      return 'blue';
    case 'investigating':
      return 'amber';
    case 'chargesheet_filed':
      return 'violet';
    case 'in_court':
      return 'cyan';
    default:
      return 'slate';
  }
}

const CLASS_LABEL: Record<number, string> = {
  1: 'Public',
  2: 'Internal',
  3: 'Confidential',
  4: 'Highly Confidential',
  5: 'Top Secret',
};

export function classLabel(level: number): string {
  return `L${level} ${CLASS_LABEL[level] ?? 'Restricted'}`;
}

export function classTone(level: number): 'green' | 'blue' | 'amber' | 'red' | 'violet' {
  switch (level) {
    case 1:
      return 'green';
    case 2:
      return 'blue';
    case 3:
      return 'amber';
    case 4:
      return 'red';
    default:
      return 'violet';
  }
}

const EVIDENCE_STATUS: Record<string, string> = {
  in_custody: 'In Custody',
  with_forensic: 'With Forensic Lab',
  in_court: 'In Court',
  returned: 'Returned',
  disposed: 'Disposed',
};

export function evidenceStatusLabel(status: string): string {
  return EVIDENCE_STATUS[status] ?? status;
}

const ACTION_LABEL: Record<string, string> = {
  DOCUMENT_UPLOADED: 'Document uploaded',
  DOCUMENT_CREATED: 'Document record created',
  DOCUMENT_UPDATED: 'Document updated',
  DOCUMENT_VERSION_ADDED: 'New version uploaded',
  DOCUMENT_SIGNED: 'Document signed',
  DOCUMENT_SHARED: 'Document shared',
  DOCUMENT_VIEWED: 'Document viewed',
  DOCUMENT_DOWNLOADED: 'Document downloaded',
  CASE_CREATED: 'Case created',
  CASE_UPDATED: 'Case updated',
  EVIDENCE_ADDED: 'Evidence added',
  CUSTODY_TRANSFERRED: 'Custody transferred',
  USER_APPROVED: 'User approved',
  LOGIN: 'Signed in',
};

export function actionLabel(action: string): string {
  return ACTION_LABEL[action] ?? action.replace(/_/g, ' ').toLowerCase();
}

export function errorMessage(err: unknown): string {
  if (!err) return 'Something went wrong. Please try again.';
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message;
  const maybe = err as { message?: string; error_description?: string };
  return maybe.message || maybe.error_description || 'Something went wrong. Please try again.';
}

export function friendlyAuthError(err: unknown): string {
  const raw = errorMessage(err);
  if (/Invalid login credentials/i.test(raw)) return 'Invalid email or password.';
  if (/Email not confirmed/i.test(raw)) return 'Email is not confirmed yet. Open the confirmation link in your inbox first.';
  if (/Failed to fetch|NetworkError|fetch failed|Network request failed/i.test(raw)) {
    return 'Cannot reach the server. Check your internet connection and Supabase settings.';
  }
  if (/rate limit/i.test(raw)) return 'Too many attempts. Wait a minute and try again.';
  return raw;
}

export const STAFF_ROLES = ['admin', 'io', 'inspector', 'forensic', 'chief', 'legal', 'judicial', 'auditor'];
export const UPLOAD_ROLES = ['admin', 'io', 'inspector', 'forensic', 'legal', 'judicial'];
