import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, BadgeCheck, Building2, Clock, Eye, EyeOff, Lock, Mail, Phone, UserPlus } from 'lucide-react'
import AuthShell from '../components/AuthShell'
import { Alert } from '../components/ui'
import { fetchDepartments } from '../lib/api'
import { useAuth } from '../lib/auth'
import { ROLE_OPTIONS } from '../lib/constants'
import { supabase } from '../lib/supabase'
import type { Department, Role } from '../lib/types'
import { friendlyDbError } from '../lib/utils'

const REQUESTABLE_ROLES = ROLE_OPTIONS.filter((r) => r.value !== 'admin')

export default function Register() {
  const { signOut } = useAuth()
  const navigate = useNavigate()

  const [departments, setDepartments] = useState<Department[]>([])
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [badge, setBadge] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [role, setRole] = useState<Role>('io')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<'pending' | 'confirm-email' | null>(null)

  useEffect(() => {
    fetchDepartments()
      .then((rows) => setDepartments(rows))
      .catch(() => setDepartments([]))
  }, [])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (fullName.trim().length < 3) {
      setError('Enter your full name as it appears in official records.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            phone: phone.trim() || null,
            badge_number: badge.trim() || null,
            role,
            department_id: departmentId || null,
          },
        },
      })
      if (signUpError) throw signUpError
      if (!data.session) {
        setDone('confirm-email')
      } else {
        setDone('pending')
      }
    } catch (err) {
      setError(friendlyDbError(err))
    } finally {
      setBusy(false)
    }
  }

  if (done === 'confirm-email') {
    return (
      <AuthShell title="Confirm your email" subtitle="One more step before administrator review." wide>
        <div className="card" style={{ textAlign: 'center' }}>
          <div className="status-icon" style={{ margin: '0 auto 16px' }}>
            <Mail size={30} />
          </div>
          <h3 style={{ fontSize: 19, marginBottom: 8 }}>Check your inbox</h3>
          <p className="text-sm text-muted" style={{ marginBottom: 18 }}>
            We sent a confirmation link to <strong style={{ color: 'var(--text)' }}>{email}</strong>. Open the link in
            this browser, then sign in. Your account stays in <strong>pending</strong> state until an administrator
            approves it.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/login')}>
            Go to sign in
          </button>
        </div>
      </AuthShell>
    )
  }

  if (done === 'pending') {
    return (
      <AuthShell title="Account created" subtitle="Your request has been sent to the administrator." wide>
        <div className="card" style={{ textAlign: 'center' }}>
          <div className="status-icon warn" style={{ margin: '0 auto 16px' }}>
            <Clock size={30} />
          </div>
          <h3 style={{ fontSize: 19, marginBottom: 8 }}>Approval pending</h3>
          <p className="text-sm text-muted" style={{ marginBottom: 18 }}>
            Thank you, <strong style={{ color: 'var(--text)' }}>{fullName}</strong>. An administrator must verify
            your details and assign your role and security clearance. Open your workspace to see the live status.
          </p>
          <div className="flex gap-1 wrap" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn btn-primary" onClick={() => navigate('/app')}>
              View approval status
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Create your account" subtitle="Register with your unit details. An administrator will approve access." wide>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="card">
        <form onSubmit={handleSubmit} noValidate>
          <div className="form-grid">
            <label className="field span-2">
              <span className="field-label">
                Full name <em>*</em>
              </span>
              <div className="input-icon-wrap">
                <BadgeCheck size={16} />
                <input
                  className="input"
                  type="text"
                  placeholder="e.g. Priya Nair"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
            </label>

            <label className="field">
              <span className="field-label">
                Official email <em>*</em>
              </span>
              <div className="input-icon-wrap">
                <Mail size={16} />
                <input
                  className="input"
                  type="email"
                  autoComplete="email"
                  placeholder="name@docvault.gov.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </label>

            <label className="field">
              <span className="field-label">Phone number</span>
              <div className="input-icon-wrap">
                <Phone size={16} />
                <input
                  className="input"
                  type="tel"
                  placeholder="+91 98100 10002"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </label>

            <label className="field">
              <span className="field-label">Badge / employee number</span>
              <input
                className="input"
                type="text"
                placeholder="e.g. IO-101"
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
              />
            </label>

            <label className="field">
              <span className="field-label">Department / unit</span>
              <div className="input-icon-wrap">
                <Building2 size={16} />
                <select className="input" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                  <option value="">Select your unit</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </div>
            </label>

            <label className="field span-2">
              <span className="field-label">
                Requested role <em>*</em>
              </span>
              <select className="input" value={role} onChange={(e) => setRole(e.target.value as Role)}>
                {REQUESTABLE_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
              <small>{REQUESTABLE_ROLES.find((r) => r.value === role)?.description}. The administrator may change this on approval.</small>
            </label>

            <label className="field">
              <span className="field-label">
                Password <em>*</em>
              </span>
              <div className="input-icon-wrap">
                <Lock size={16} />
                <input
                  className="input"
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="pw-toggle input-suffix"
                  onClick={() => setShowPw((s) => !s)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            <label className="field">
              <span className="field-label">
                Confirm password <em>*</em>
              </span>
              <div className="input-icon-wrap">
                <Lock size={16} />
                <input
                  className="input"
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Repeat your password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                />
              </div>
            </label>
          </div>

          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
            {busy ? (
              <>
                <span className="spinner" /> Creating account...
              </>
            ) : (
              <>
                <UserPlus size={16} /> Create account
              </>
            )}
          </button>
        </form>
      </div>

      <div className="auth-foot">
        Already registered? <Link to="/login">Sign in</Link> · <Link to="/">Back to home</Link>
      </div>
      <div className="auth-foot" style={{ marginTop: 8 }}>
        <Link to="/login">
          <ArrowLeft size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> Back to sign in
        </Link>
      </div>
    </AuthShell>
  )
}
