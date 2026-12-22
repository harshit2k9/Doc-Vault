import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { CASE_STATUS_LABEL, ROLE_LABEL, classificationLabel } from '../lib/constants'
import type { CaseStatus, ProfileStatus, Role } from '../lib/types'
import { cx, formatDate } from '../lib/utils'

export type Tone = 'green' | 'amber' | 'red' | 'blue' | 'violet' | 'cyan' | 'gold' | 'slate'

export function Badge({ children, tone = 'slate', title }: { children: ReactNode; tone?: Tone; title?: string }) {
  return (
    <span className={`badge badge-${tone}`} title={title}>
      {children}
    </span>
  )
}

const CLASS_TONE: Record<number, Tone> = { 1: 'green', 2: 'blue', 3: 'amber', 4: 'red', 5: 'violet' }

export function ClassificationBadge({ level }: { level: number }) {
  return (
    <Badge tone={CLASS_TONE[level] ?? 'slate'} title={`Confidentiality level ${level}`}>
      L{level} {classificationLabel(level)}
    </Badge>
  )
}

const CASE_TONE: Record<CaseStatus, Tone> = {
  open: 'blue',
  investigating: 'amber',
  chargesheet_filed: 'violet',
  in_court: 'cyan',
  closed: 'slate',
}

export function CaseStatusBadge({ status }: { status: CaseStatus }) {
  return <Badge tone={CASE_TONE[status] ?? 'slate'}>{CASE_STATUS_LABEL[status] ?? status}</Badge>
}

const ROLE_TONE: Record<Role, Tone> = {
  admin: 'gold',
  io: 'blue',
  inspector: 'cyan',
  forensic: 'violet',
  chief: 'gold',
  legal: 'green',
  judicial: 'cyan',
  auditor: 'amber',
  public: 'slate',
}

export function RoleBadge({ role }: { role: Role | string }) {
  const r = role as Role
  return <Badge tone={ROLE_TONE[r] ?? 'slate'}>{ROLE_LABEL[r] ?? role}</Badge>
}

const PROFILE_TONE: Record<ProfileStatus, Tone> = {
  active: 'green',
  pending: 'amber',
  rejected: 'red',
  suspended: 'red',
}

export function ProfileStatusBadge({ status }: { status: ProfileStatus }) {
  return <Badge tone={PROFILE_TONE[status] ?? 'slate'}>{status.toUpperCase()}</Badge>
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="spinner-wrap">
      <div className="spinner" />
      {label && <span>{label}</span>}
    </div>
  )
}

export function Alert({
  tone = 'info',
  children,
}: {
  tone?: 'error' | 'success' | 'info' | 'warn'
  children: ReactNode
}) {
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'error' || tone === 'warn' ? AlertTriangle : Info
  return (
    <div className={`alert alert-${tone}`} role={tone === 'error' ? 'alert' : undefined}>
      <Icon size={16} />
      <div>{children}</div>
    </div>
  )
}

export function Field({
  label,
  required,
  hint,
  children,
  className,
}: {
  label: string
  required?: boolean
  hint?: string
  children: ReactNode
  className?: string
}) {
  return (
    <label className={cx('field', className)}>
      <span className="field-label">
        {label}
        {required && <em>*</em>}
      </span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
}) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon?: ReactNode
  title: string
  text?: string
  action?: ReactNode
}) {
  return (
    <div className="empty">
      {icon && <div className="empty-icon">{icon}</div>}
      <h4>{title}</h4>
      {text && <p>{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone,
}: {
  label: string
  value: ReactNode
  hint?: string
  icon?: ReactNode
  tone?: 'green' | 'amber' | 'violet' | 'red'
}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        {icon && <span className={cx('stat-icon', tone)}>{icon}</span>}
      </div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  )
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  wide,
}: {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div
      className="modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className={cx('modal', wide && 'modal-wide')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

export interface TabItem {
  id: string
  label: string
  count?: number
}

export function Tabs({ tabs, active, onChange }: { tabs: TabItem[]; active: string; onChange: (id: string) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={active === t.id}
          className={cx('tab', active === t.id && 'active')}
          onClick={() => onChange(t.id)}
        >
          {t.label}
          {t.count !== undefined && <span className="tab-count">{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function AuditTime({ iso }: { iso: string }) {
  return <span title={new Date(iso).toLocaleString()}>{formatDate(iso, true)}</span>
}

/* ---------- Toasts ---------- */
type ToastTone = 'success' | 'error' | 'info'
interface ToastItem {
  id: number
  message: string
  tone: ToastTone
}
interface ToastContextValue {
  toast: (message: string, tone?: ToastTone) => void
}
const ToastContext = createContext<ToastContextValue | null>(null)
let toastSeq = 0

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const toast = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = ++toastSeq
    setItems((prev) => [...prev.slice(-3), { id, message, tone }])
    window.setTimeout(() => {
      setItems((prev) => prev.filter((t) => t.id !== id))
    }, 4200)
  }, [])

  const value = useMemo(() => ({ toast }), [toast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div className="toast-stack" aria-live="polite">
          {items.map((t) => (
            <div key={t.id} className={`toast ${t.tone}`}>
              {t.tone === 'success' ? (
                <CheckCircle2 size={16} />
              ) : t.tone === 'error' ? (
                <AlertTriangle size={16} />
              ) : (
                <Info size={16} />
              )}
              <span>{t.message}</span>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}
