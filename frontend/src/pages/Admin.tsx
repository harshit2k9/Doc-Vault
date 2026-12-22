import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { BadgeCheck, Clock, ShieldCheck, UserCheck, UserX, Users } from 'lucide-react'
import {
  Badge,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  ProfileStatusBadge,
  RoleBadge,
  Spinner,
  StatCard,
  Tabs,
  useToast,
} from '../components/ui'
import { adminUpdateUser, fetchDepartments, fetchProfiles } from '../lib/api'
import { useAuth } from '../lib/auth'
import { CLASSIFICATIONS, ROLE_OPTIONS } from '../lib/constants'
import type { Department, Profile, ProfileStatus, Role } from '../lib/types'
import { errorMessage, formatDate, initials, roleLabel } from '../lib/utils'

interface ReviewState {
  profile: Profile
  mode: 'review' | 'edit'
}

export default function Admin() {
  const { profile: me, reloadProfile } = useAuth()
  const { toast } = useToast()
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('pending')

  const [review, setReview] = useState<ReviewState | null>(null)
  const [form, setForm] = useState({
    role: 'io' as Role,
    clearance: 2,
    departmentId: '',
    status: 'active' as ProfileStatus,
    reason: '',
  })
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const [people, deps] = await Promise.all([fetchProfiles(), fetchDepartments()])
      setProfiles(people)
      setDepartments(deps)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (me?.role === 'admin') void load()
  }, [load, me?.role])

  const pending = useMemo(() => profiles.filter((p) => p.status === 'pending'), [profiles])
  const active = useMemo(() => profiles.filter((p) => p.status === 'active'), [profiles])
  const others = useMemo(() => profiles.filter((p) => p.status === 'rejected' || p.status === 'suspended'), [profiles])

  if (me?.role !== 'admin') return <Navigate to="/app" replace />

  const openReview = (p: Profile, mode: 'review' | 'edit') => {
    setFormError('')
    setReview({ profile: p, mode })
    setForm({
      role: p.role,
      clearance: Math.max(p.clearance_level, mode === 'review' ? 2 : p.clearance_level),
      departmentId: p.department_id ?? '',
      status: mode === 'review' ? 'active' : p.status === 'active' ? 'active' : p.status,
      reason: '',
    })
  }

  const save = async () => {
    if (!review) return
    setFormError('')
    if (form.status === 'rejected' && form.reason.trim().length < 3) {
      setFormError('Enter a short reason so the applicant knows why the request was rejected.')
      return
    }
    setBusy(true)
    try {
      await adminUpdateUser({
        userId: review.profile.id,
        status: form.status,
        role: form.role,
        clearance: form.clearance,
        departmentId: form.departmentId || null,
        reason: form.reason.trim() || null,
      })
      toast(
        review.mode === 'review'
          ? form.status === 'active'
            ? `${review.profile.full_name} approved as ${roleLabel(form.role)} with clearance L${form.clearance}.`
            : `${review.profile.full_name} was rejected.`
          : `Access updated for ${review.profile.full_name}.`,
        'success',
      )
      setReview(null)
      await load()
      if (review.profile.id === me?.id) await reloadProfile()
    } catch (err) {
      setFormError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const deptName = (id: string | null) => departments.find((d) => d.id === id)?.name ?? '-'

  return (
    <>
      <PageHeader
        title="User Approvals & Access"
        subtitle="Verify new registrations, assign roles, security clearance and departments, and suspend or restore access."
      />

      {error && <div className="alert alert-error mb-2">{error}</div>}

      <div className="stat-grid">
        <StatCard label="Pending review" value={pending.length} hint="Waiting for a decision" icon={<Clock size={16} />} tone="amber" />
        <StatCard label="Active users" value={active.length} hint="Can sign in to the vault" icon={<BadgeCheck size={16} />} tone="green" />
        <StatCard label="Rejected / suspended" value={others.length} hint="No workspace access" icon={<UserX size={16} />} tone="red" />
        <StatCard label="Departments" value={departments.length} hint="Units in the organisation" icon={<Users size={16} />} tone="violet" />
      </div>

      <Tabs
        tabs={[
          { id: 'pending', label: 'Pending approval', count: pending.length },
          { id: 'all', label: 'All users', count: profiles.length },
        ]}
        active={tab}
        onChange={setTab}
      />

      {loading ? (
        <Spinner label="Loading users..." />
      ) : tab === 'pending' ? (
        <div className="card flush">
          {pending.length === 0 ? (
            <EmptyState
              icon={<UserCheck size={22} />}
              title="No pending registrations"
              text="New sign-up requests will appear here for identity verification before access is granted."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Applicant</th>
                    <th>Requested role</th>
                    <th>Department</th>
                    <th>Badge no.</th>
                    <th>Registered</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {pending.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div className="doc-title-cell">
                          <span className="avatar">{initials(p.full_name)}</span>
                          <span>
                            <span className="cell-main">{p.full_name}</span>
                            <span className="cell-sub" style={{ display: 'block' }}>
                              {p.email}
                              {p.phone ? ` · ${p.phone}` : ''}
                            </span>
                          </span>
                        </div>
                      </td>
                      <td>
                        <RoleBadge role={p.role} />
                      </td>
                      <td className="text-muted">{deptName(p.department_id)}</td>
                      <td className="text-muted">{p.badge_number ?? '-'}</td>
                      <td className="text-muted">{formatDate(p.created_at, true)}</td>
                      <td className="right">
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => openReview(p, 'review')}>
                          Review <UserCheck size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="card flush">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Department</th>
                  <th>Clearance</th>
                  <th>Status</th>
                  <th>Last sign in</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="doc-title-cell">
                        <span className="avatar">{initials(p.full_name)}</span>
                        <span>
                          <span className="cell-main">
                            {p.full_name} {p.id === me?.id ? '(you)' : ''}
                          </span>
                          <span className="cell-sub" style={{ display: 'block' }}>
                            {p.email}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td>
                      <RoleBadge role={p.role} />
                    </td>
                    <td className="text-muted">{deptName(p.department_id)}</td>
                    <td>
                      <Badge tone={p.clearance_level >= 4 ? 'red' : p.clearance_level === 3 ? 'amber' : 'blue'}>
                        L{p.clearance_level}
                      </Badge>
                    </td>
                    <td>
                      <ProfileStatusBadge status={p.status} />
                    </td>
                    <td className="text-muted">{p.last_login_at ? formatDate(p.last_login_at, true) : 'Never'}</td>
                    <td className="right">
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => openReview(p, 'edit')}>
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(review)}
        onClose={() => setReview(null)}
        title={review?.mode === 'review' ? `Review registration` : `Manage access`}
        subtitle={review ? `${review.profile.full_name} · ${review.profile.email}` : undefined}
        wide
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setReview(null)} disabled={busy}>
              Cancel
            </button>
            <button
              type="button"
              className={`btn ${form.status === 'rejected' || form.status === 'suspended' ? 'btn-danger' : 'btn-primary'}`}
              onClick={() => void save()}
              disabled={busy}
            >
              {busy ? (
                <>
                  <span className="spinner" /> Saving...
                </>
              ) : form.status === 'active' ? (
                review?.mode === 'review' ? (
                  'Approve & grant access'
                ) : (
                  'Save changes'
                )
              ) : form.status === 'rejected' ? (
                'Reject registration'
              ) : (
                'Suspend access'
              )}
            </button>
          </>
        }
      >
        {formError && <div className="alert alert-error">{formError}</div>}
        {review && (
          <>
            <div className="meta-grid mb-2">
              <div className="meta-item">
                <div className="meta-label">Phone</div>
                <div className="meta-value">{review.profile.phone ?? '-'}</div>
              </div>
              <div className="meta-item">
                <div className="meta-label">Badge number</div>
                <div className="meta-value">{review.profile.badge_number ?? '-'}</div>
              </div>
              <div className="meta-item">
                <div className="meta-label">Requested role</div>
                <div className="meta-value">{roleLabel(review.profile.role)}</div>
              </div>
              <div className="meta-item">
                <div className="meta-label">Registered</div>
                <div className="meta-value">{formatDate(review.profile.created_at, true)}</div>
              </div>
            </div>

            <div className="form-grid">
              <Field label="Role" required hint={ROLE_OPTIONS.find((r) => r.value === form.role)?.description}>
                <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Security clearance" required hint="Documents above this level stay hidden.">
                <select value={form.clearance} onChange={(e) => setForm({ ...form, clearance: Number(e.target.value) })}>
                  {CLASSIFICATIONS.map((c) => (
                    <option key={c.level} value={c.level}>
                      L{c.level} - {c.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Department / unit" className="span-2">
                <select
                  value={form.departmentId}
                  onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                >
                  <option value="">No department (e.g. public user)</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </Field>
              {review.mode === 'edit' || review.profile.status !== 'pending' ? (
                <Field label="Account status" className="span-2">
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as ProfileStatus })}
                    disabled={review.profile.id === me?.id}
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended (block sign in)</option>
                    {review.mode === 'review' && <option value="rejected">Rejected</option>}
                  </select>
                  {review.profile.id === me?.id && (
                    <small>You cannot suspend or reject your own account.</small>
                  )}
                </Field>
              ) : (
                <Field label="Decision" className="span-2">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className={`btn btn-sm ${form.status === 'active' ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setForm({ ...form, status: 'active' })}
                    >
                      <ShieldCheck size={14} /> Approve
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${form.status === 'rejected' ? 'btn-danger' : 'btn-secondary'}`}
                      onClick={() => setForm({ ...form, status: 'rejected' })}
                    >
                      <UserX size={14} /> Reject
                    </button>
                  </div>
                </Field>
              )}
            </div>

            {(form.status === 'rejected' || form.status === 'suspended' || form.reason) && (
              <Field
                label={form.status === 'rejected' ? 'Reason for rejection' : 'Reason (shown to the user if suspended)'}
                required={form.status === 'rejected'}
              >
                <textarea
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  placeholder="e.g. Badge number could not be verified with the unit"
                />
              </Field>
            )}

            <p className="text-sm text-muted">
              Every approval, rejection and access change is written to the audit trail. New users start with clearance
              L2; raise it only when the role requires it.
            </p>
          </>
        )}
      </Modal>
    </>
  )
}
