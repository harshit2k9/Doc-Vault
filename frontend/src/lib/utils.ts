import { ACTION_LABEL, ROLE_LABEL } from './constants'
import type { Role } from './types'

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

export function formatBytes(bytes?: number | null): string {
  if (bytes === null || bytes === undefined) return '-'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export function formatDate(iso?: string | null, withTime = false): string {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '-'
  const date = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  if (!withTime) return date
  const time = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
  return `${date}, ${time}`
}

export function timeAgo(iso?: string | null): string {
  if (!iso) return '-'
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return '-'
  const diff = Math.max(0, Date.now() - t)
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`
  return formatDate(iso)
}

export function initials(name?: string | null): string {
  if (!name) return 'U'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'U'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function safeFileName(name: string): string {
  const cleaned = name
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+/, '')
    .slice(-120)
  return cleaned || 'document.bin'
}

export async function sha256Hex(data: Blob): Promise<string> {
  const buffer = await data.arrayBuffer()
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export function shortHash(hash?: string | null, n = 12): string {
  if (!hash) return '-'
  return hash.length > n ? `${hash.slice(0, n)}...` : hash
}

export function roleLabel(role?: Role | string | null): string {
  if (!role) return 'Unknown'
  return ROLE_LABEL[role as Role] ?? role
}

export function actionLabel(action: string): string {
  return ACTION_LABEL[action] ?? action.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())
}

const DETAIL_LABELS: Record<string, string> = {
  title: 'Title',
  document_number: 'Document No.',
  case_number: 'Case No.',
  file_name: 'File',
  sha256: 'SHA-256',
  version: 'Version',
  status: 'Status',
  reason: 'Reason',
  changed: 'Changed',
  email: 'Email',
  role: 'Role',
  signer_name: 'Signer',
  evidence_number: 'Evidence No.',
  access_level: 'Access',
  purpose: 'Purpose',
  size_bytes: 'Size',
  previous_status: 'Previous status',
  to_custodian_id: 'To custodian',
  from_custodian_id: 'From custodian',
  target_department_id: 'Target department',
  target_user_id: 'Target user',
  confidentiality_level: 'Classification',
  document_type: 'Type',
  signature_hash: 'Signature hash',
  algorithm: 'Algorithm',
  is_public: 'Public',
}

function prettyValue(key: string, value: unknown): string {
  if (value === null || value === undefined) return '-'
  if (Array.isArray(value)) return value.join(', ')
  if (typeof value === 'object') return JSON.stringify(value)
  const str = String(value)
  if (key === 'sha256' || key === 'signature_hash') return shortHash(str, 16)
  if (key === 'size_bytes') return formatBytes(Number(value))
  if (key.endsWith('_id') && str.length > 12) return `#${str.slice(0, 8)}`
  if (str === 'true') return 'Yes'
  if (str === 'false') return 'No'
  return str.length > 80 ? `${str.slice(0, 77)}...` : str
}

export function detailPairs(details: Record<string, unknown> | null | undefined): { label: string; value: string }[] {
  if (!details) return []
  return Object.entries(details)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => ({ label: DETAIL_LABELS[k] ?? k.replace(/_/g, ' '), value: prettyValue(k, v) }))
}

export function summarizeDetails(details: Record<string, unknown> | null | undefined): string {
  const pairs = detailPairs(details)
  if (pairs.length === 0) return ''
  return pairs
    .slice(0, 3)
    .map((p) => `${p.label}: ${p.value}`)
    .join(' | ')
}

export function errorMessage(err: unknown): string {
  if (!err) return 'Something went wrong. Please try again.'
  if (typeof err === 'string') return err
  if (err instanceof Error) return err.message
  const maybe = err as { message?: string; error_description?: string; details?: string }
  return maybe.message || maybe.error_description || maybe.details || 'Something went wrong. Please try again.'
}

export function friendlyDbError(err: unknown): string {
  const raw = errorMessage(err)
  if (/Invalid login credentials/i.test(raw)) return 'Invalid email or password.'
  if (/Email not confirmed/i.test(raw)) return 'Your email address is not confirmed yet. Check your inbox for the confirmation link.'
  if (/User already registered|already been registered/i.test(raw)) return 'An account with this email already exists. Try signing in instead.'
  if (/over_email_send_rate_limit|rate limit/i.test(raw)) return 'Too many requests. Wait a minute and try again.'
  if (/Failed to fetch|NetworkError|fetch failed/i.test(raw)) return 'Cannot reach the server. Check your internet connection and Supabase settings.'
  return raw
}
