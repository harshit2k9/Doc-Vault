import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Building2, Mail, Save, ShieldCheck, UserRound } from 'lucide-react'
import { Badge, Field, PageHeader, ProfileStatusBadge, RoleBadge, useToast } from '../components/ui'
import { fetchDepartments, updateOwnProfile } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { Department } from '../lib/types'
import { errorMessage, formatDate, initials, roleLabel } from '../lib/utils'

export default function ProfilePage() {
  const { profile, reloadProfile } = useAuth()
  const { toast } = useToast()
  const [departments, setDepartments] = useState<Department[]>([])
  const [fullName, setFullName] = useState(profile?.full_name ?? '')
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [badge, setBadge] = useState(profile?.badge_number ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    fetchDepartments()
      .then(setDepartments)
      .catch(() => setDepartments([]))
  }, [])

  useEffect(() => {
    setFullName(profile?.full_name ?? '')
    setPhone(profile?.phone ?? '')
    setBadge(profile?.badge_number ?? '')
  }, [profile?.id, profile?.full_name, profile?.phone, profile?.badge_number])

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!profile) return
    if (fullName.trim().length < 3) {
      setError('Enter your full name.')
      return
    }
    setBusy(true)
    try {
      await updateOwnProfile(profile.id, {
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        badge_number: badge.trim() || null,
      })
      await reloadProfile()
      toast('Profile updated.', 'success')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (!profile) return null

  const dept = departments.find((d) => d.id === profile.department_id)

  return (
    <>
      <PageHeader
        title="My Profile"
        subtitle="Your identity details as recorded in Doc-Vault. Role, clearance and department are managed by an administrator."
        actions={
          <Link to="/app/security" className="btn btn-secondary">
            <ShieldCheck size={15} /> Security center
          </Link>
        }
      />

      <div className="grid-2-1">
        <div className="card">
          <div className="card-title mb-2">Edit contact details</div>
          {error && <div className="alert alert-error">{error}</div>}
          <form onSubmit={save} noValidate>
            <div className="form-grid">
              <Field label="Full name" required className="span-2">
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  maxLength={120}
                />
              </Field>
              <Field label="Phone number">
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98100 10002"
                />
              </Field>
              <Field label="Badge / employee number">
                <input
                  type="text"
                  value={badge}
                  onChange={(e) => setBadge(e.target.value)}
                  placeholder="e.g. IO-101"
                />
              </Field>
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? (
                <>
                  <span className="spinner" /> Saving...
                </>
              ) : (
                <>
                  <Save size={15} /> Save profile
                </>
              )}
            </button>
          </form>
          <p className="text-sm text-muted mt-2">
            Changes to your name, phone and badge number are recorded in the audit trail. Email, role, clearance and
            department can only be changed by an administrator.
          </p>
        </div>

        <div className="stack">
          <div className="card">
            <div className="flex items-center gap-2 mb-2">
              <span className="avatar lg">{initials(profile.full_name)}</span>
              <div>
                <div style={{ fontSize: 17, fontWeight: 700 }}>{profile.full_name}</div>
                <div className="text-sm text-muted">{profile.email}</div>
              </div>
            </div>
            <div className="kv-row">
              <span>
                <Mail size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> Email
              </span>
              <strong>{profile.email}</strong>
            </div>
            <div className="kv-row">
              <span>
                <UserRound size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> Role
              </span>
              <strong>
                <RoleBadge role={profile.role} />
              </strong>
            </div>
            <div className="kv-row">
              <span>
                <Building2 size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> Department
              </span>
              <strong>{dept ? `${dept.name} (${dept.code})` : 'Not assigned'}</strong>
            </div>
            <div className="kv-row">
              <span>Security clearance</span>
              <strong>
                <Badge tone={profile.clearance_level >= 4 ? 'red' : profile.clearance_level === 3 ? 'amber' : 'blue'}>
                  L{profile.clearance_level}
                </Badge>
              </strong>
            </div>
            <div className="kv-row">
              <span>Account status</span>
              <strong>
                <ProfileStatusBadge status={profile.status} />
              </strong>
            </div>
            <div className="kv-row">
              <span>Member since</span>
              <strong>{formatDate(profile.created_at, true)}</strong>
            </div>
            <div className="kv-row">
              <span>Last sign in</span>
              <strong>{profile.last_login_at ? formatDate(profile.last_login_at, true) : 'Not recorded'}</strong>
            </div>
          </div>

          <div className="card">
            <div className="card-title mb-1">What your role can do</div>
            <p className="text-sm text-muted">
              <strong style={{ color: 'var(--text)' }}>{roleLabel(profile.role)}:</strong> you can open documents inside
              your clearance level (up to L{profile.clearance_level}) that belong to cases you lead, cases you are a
              member of, cases owned by your department, or records shared with you or your department.
            </p>
            <div className="divider" />
            <p className="text-sm text-muted">
              Access is enforced by PostgreSQL row-level security on every request, so the same rules apply to the
              website and the Android app.
            </p>
          </div>
        </div>
      </div>
    </>
  )
}
