import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Clock,
  FileText,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  Search,
  Share2,
  Shield,
  ShieldCheck,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../lib/auth'
import {
  DEFAULT_TIMEOUT_MINUTES,
  SESSION_TIMEOUT_KEY,
  STAFF_ROLES,
  UPLOAD_ROLES,
} from '../lib/constants'
import { supabase } from '../lib/supabase'
import type { Role } from '../lib/types'
import { cx, initials, roleLabel } from '../lib/utils'
import { Modal } from './ui'

interface NavEntry {
  to: string
  label: string
  icon: typeof LayoutDashboard
  roles: Role[]
  end?: boolean
}

const ALL_ROLES: Role[] = ['admin', 'io', 'inspector', 'forensic', 'chief', 'legal', 'judicial', 'auditor', 'public']

const PRIMARY_NAV: NavEntry[] = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard, roles: ALL_ROLES, end: true },
  { to: '/app/cases', label: 'Cases', icon: FolderOpen, roles: STAFF_ROLES },
  { to: '/app/documents', label: 'Documents', icon: FileText, roles: ALL_ROLES },
  { to: '/app/upload', label: 'Upload', icon: Upload, roles: UPLOAD_ROLES },
  { to: '/app/search', label: 'Search', icon: Search, roles: ALL_ROLES },
  { to: '/app/shared', label: 'Shared', icon: Share2, roles: STAFF_ROLES },
]

const OVERSIGHT_NAV: NavEntry[] = [
  { to: '/app/audit', label: 'Audit Trail', icon: ScrollText, roles: STAFF_ROLES },
  { to: '/app/admin', label: 'User Approvals', icon: Users, roles: ['admin'] },
  { to: '/app/security', label: 'Security Center', icon: Shield, roles: ALL_ROLES },
]

function titleFor(pathname: string): { title: string; sub: string } {
  if (pathname === '/app') return { title: 'Dashboard', sub: 'Secure workspace overview' }
  if (pathname.startsWith('/app/cases/')) return { title: 'Case File', sub: 'Cases / Case details' }
  if (pathname.startsWith('/app/cases')) return { title: 'Cases', sub: 'Investigation and court case files' }
  if (pathname.startsWith('/app/documents/')) return { title: 'Document Vault', sub: 'Documents / Secure viewer' }
  if (pathname.startsWith('/app/documents')) return { title: 'Documents', sub: 'Authorized document repository' }
  if (pathname.startsWith('/app/upload')) return { title: 'Upload Document', sub: 'Add a document with integrity hash' }
  if (pathname.startsWith('/app/search')) return { title: 'Search', sub: 'Find documents across cases' }
  if (pathname.startsWith('/app/shared')) return { title: 'Shared', sub: 'Inter-departmental collaboration' }
  if (pathname.startsWith('/app/audit')) return { title: 'Audit Trail', sub: 'Tamper-evident activity log' }
  if (pathname.startsWith('/app/admin')) return { title: 'User Approvals', sub: 'Identity and access review' }
  if (pathname.startsWith('/app/security')) return { title: 'Security Center', sub: 'Account protection and sessions' }
  if (pathname.startsWith('/app/profile')) return { title: 'My Profile', sub: 'Personal details' }
  return { title: 'Doc-Vault', sub: '' }
}

function readTimeoutMinutes(): number {
  const raw = Number(localStorage.getItem(SESSION_TIMEOUT_KEY) ?? DEFAULT_TIMEOUT_MINUTES)
  return Number.isFinite(raw) && raw >= 1 && raw <= 240 ? raw : DEFAULT_TIMEOUT_MINUTES
}

function clock(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function Layout() {
  const { profile, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [pendingCount, setPendingCount] = useState(0)
  const [timeoutMinutes, setTimeoutMinutes] = useState(readTimeoutMinutes)
  const [remaining, setRemaining] = useState(timeoutMinutes * 60)
  const [warning, setWarning] = useState(false)
  const lastActivity = useRef(Date.now())
  const expiring = useRef(false)

  const role = profile?.role ?? 'public'
  const timeoutSeconds = timeoutMinutes * 60
  const { title, sub } = titleFor(location.pathname)

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const onChange = () => setTimeoutMinutes(readTimeoutMinutes())
    window.addEventListener('docvault:settings', onChange)
    return () => window.removeEventListener('docvault:settings', onChange)
  }, [])

  useEffect(() => {
    if (role !== 'admin') return
    let active = true
    supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pending')
      .then(({ count }) => {
        if (active) setPendingCount(count ?? 0)
      })
    return () => {
      active = false
    }
  }, [role, location.pathname])

  const staySignedIn = useCallback(() => {
    lastActivity.current = Date.now()
    setWarning(false)
    setRemaining(timeoutSeconds)
  }, [timeoutSeconds])

  useEffect(() => {
    lastActivity.current = Date.now()
    expiring.current = false
    setWarning(false)
    setRemaining(timeoutSeconds)

    const interval = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - lastActivity.current) / 1000)
      const left = Math.max(0, timeoutSeconds - elapsed)
      setRemaining(left)
      if (left <= 60 && left > 0) setWarning(true)
      if (left <= 0 && !expiring.current) {
        expiring.current = true
        void signOut().then(() => navigate('/login?expired=1', { replace: true }))
      }
    }, 1000)
    return () => window.clearInterval(interval)
  }, [timeoutSeconds, signOut, navigate])

  useEffect(() => {
    const onActivity = () => {
      if (!warning) lastActivity.current = Date.now()
    }
    const events = ['mousedown', 'mousemove', 'keydown', 'touchstart', 'scroll'] as const
    events.forEach((e) => window.addEventListener(e, onActivity, { passive: true }))
    return () => events.forEach((e) => window.removeEventListener(e, onActivity))
  }, [warning])

  const renderNav = (items: NavEntry[]) =>
    items
      .filter((item) => item.roles.includes(role))
      .map((item) => {
        const Icon = item.icon
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => cx('nav-item', isActive && 'active')}
          >
            <Icon size={17} />
            <span>{item.label}</span>
            {item.to === '/app/admin' && pendingCount > 0 && <span className="nav-count">{pendingCount}</span>}
          </NavLink>
        )
      })

  return (
    <div className="app-shell">
      {menuOpen && <div className="sidebar-backdrop" onClick={() => setMenuOpen(false)} />}
      <aside className={cx('sidebar', menuOpen && 'open')}>
        <div className="sidebar-head">
          <Link to="/app" className="brand-lockup">
            <span className="brand-mark small">
              <ShieldCheck size={19} />
            </span>
            <span>
              <span className="brand-name">
                Doc-<span>Vault</span>
              </span>
              <span className="brand-tag">SECURE LEGAL DMS</span>
            </span>
          </Link>
          <button type="button" className="btn-icon sidebar-close" onClick={() => setMenuOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <Link to="/app/profile" className="sidebar-user">
          <span className="avatar">{initials(profile?.full_name)}</span>
          <span className="su-main">
            <strong>{profile?.full_name || 'User'}</strong>
            <span>{roleLabel(profile?.role)}</span>
          </span>
        </Link>

        <nav className="sidebar-nav">
          <div className="nav-group-title">Workspace</div>
          {renderNav(PRIMARY_NAV)}
          <div className="nav-group-title">Governance</div>
          {renderNav(OVERSIGHT_NAV)}
        </nav>

        <div className="sidebar-foot">
          <button type="button" className="btn btn-ghost" onClick={() => void signOut()}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button type="button" className="btn-icon menu-btn" onClick={() => setMenuOpen(true)} aria-label="Open menu">
              <Menu size={20} />
            </button>
            <div className="topbar-title">
              {title}
              {sub && <small>Doc-Vault / {sub}</small>}
            </div>
          </div>
          <div className="topbar-right">
            <span className={cx('session-chip', warning && 'warn')} title="Time left before automatic sign out">
              <Clock size={13} />
              <span className="session-label">Session</span> {clock(remaining)}
            </span>
          </div>
        </header>

        <div className="content">
          <Outlet />
        </div>
      </div>

      <Modal
        open={warning}
        onClose={staySignedIn}
        title="Session about to expire"
        subtitle="You will be signed out automatically because there was no activity."
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => void signOut()}>
              Sign out now
            </button>
            <button type="button" className="btn btn-primary" onClick={staySignedIn}>
              Stay signed in
            </button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Your session ends in <strong style={{ color: 'var(--amber)' }}>{clock(remaining)}</strong> to protect
          sensitive legal records on this device.
        </p>
      </Modal>
    </div>
  )
}
