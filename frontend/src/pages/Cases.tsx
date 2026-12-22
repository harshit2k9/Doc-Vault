import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { FileText, FolderOpen, Plus, Search } from 'lucide-react'
import {
  CaseStatusBadge,
  ClassificationBadge,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Spinner,
  useToast,
} from '../components/ui'
import { createCase, fetchCases, fetchDepartments, fetchStaffProfiles } from '../lib/api'
import { useAuth } from '../lib/auth'
import { CASE_CREATE_ROLES, CASE_STATUS_LABEL, CLASSIFICATIONS } from '../lib/constants'
import type { CaseRow, CaseStatus, Department, StaffProfile } from '../lib/types'
import { errorMessage, formatDate, roleLabel } from '../lib/utils'

const CASE_TYPES = ['Criminal', 'Civil', 'Cyber Crime', 'Economic Offence', 'Narcotics', 'Other']

export default function Cases() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()
  const role = profile?.role ?? 'public'
  const canCreate = CASE_CREATE_ROLES.includes(role)

  const [cases, setCases] = useState<CaseRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')

  const [showCreate, setShowCreate] = useState(false)
  const [departments, setDepartments] = useState<Department[]>([])
  const [staff, setStaff] = useState<StaffProfile[]>([])
  const [form, setForm] = useState({
    title: '',
    case_type: 'Criminal',
    fir_number: '',
    police_station: '',
    court_name: '',
    description: '',
    classification_level: 2,
    status: 'open' as CaseStatus,
    department_id: '',
    lead_investigator_id: '',
  })
  const [creating, setCreating] = useState(false)
  const [formError, setFormError] = useState('')

  const load = async () => {
    setError('')
    try {
      setCases(await fetchCases())
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (role === 'public') return
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role])

  const openCreate = async () => {
    setFormError('')
    setForm({
      title: '',
      case_type: 'Criminal',
      fir_number: '',
      police_station: '',
      court_name: '',
      description: '',
      classification_level: 2,
      status: 'open',
      department_id: profile?.department_id ?? '',
      lead_investigator_id: profile?.id ?? '',
    })
    setShowCreate(true)
    try {
      const [deps, people] = await Promise.all([
        departments.length ? Promise.resolve(departments) : fetchDepartments(),
        fetchStaffProfiles(),
      ])
      setDepartments(deps)
      setStaff(people)
    } catch {
      /* selects stay usable with current data */
    }
  }

  const submitCreate = async () => {
    setFormError('')
    if (form.title.trim().length < 3) {
      setFormError('Enter a case title (at least 3 characters).')
      return
    }
    setCreating(true)
    try {
      const id = await createCase({
        title: form.title,
        case_type: form.case_type,
        fir_number: form.fir_number || null,
        police_station: form.police_station || null,
        court_name: form.court_name || null,
        description: form.description || null,
        classification_level: form.classification_level,
        status: form.status,
        department_id: form.department_id || null,
        lead_investigator_id: form.lead_investigator_id || null,
      })
      toast('Case created and added to the audit trail.', 'success')
      setShowCreate(false)
      navigate(`/app/cases/${id}`)
    } catch (err) {
      setFormError(errorMessage(err))
    } finally {
      setCreating(false)
    }
  }

  if (role === 'public') return <Navigate to="/app" replace />

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return cases.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false
      if (!q) return true
      return `${c.case_number} ${c.title} ${c.fir_number ?? ''} ${c.court_name ?? ''} ${c.police_station ?? ''} ${c.lead_investigator_name ?? ''}`
        .toLowerCase()
        .includes(q)
    })
  }, [cases, search, statusFilter])

  const maxClass = role === 'admin' ? 5 : Math.min(5, profile?.clearance_level ?? 2)

  return (
    <>
      <PageHeader
        title="Case Files"
        subtitle="Investigation and court cases your role and unit can access. Open a case to see its documents, evidence custody and team."
        actions={
          canCreate ? (
            <button type="button" className="btn btn-primary" onClick={() => void openCreate()}>
              <Plus size={16} /> New case
            </button>
          ) : undefined
        }
      />

      {error && <div className="alert alert-error mb-2">{error}</div>}

      <div className="card mb-2">
        <div className="filter-row">
          <label className="field grow">
            <span className="field-label">Search cases</span>
            <div className="input-icon-wrap">
              <Search size={15} />
              <input
                className="input"
                placeholder="Case number, title, FIR number, court or lead investigator..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </label>
          <label className="field">
            <span className="field-label">Status</span>
            <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="All">All statuses</option>
              {Object.entries(CASE_STATUS_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="card flush">
        {loading ? (
          <Spinner label="Loading case files..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<FolderOpen size={22} />}
            title={cases.length === 0 ? 'No case files available' : 'No cases match this filter'}
            text={
              cases.length === 0
                ? 'Create a new case to start filing documents and evidence, or ask a station head to add you to a case team.'
                : 'Try a different search term or status.'
            }
            action={
              canCreate && cases.length === 0 ? (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => void openCreate()}>
                  <Plus size={15} /> New case
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Case</th>
                  <th>Unit</th>
                  <th>Status</th>
                  <th>Class</th>
                  <th>Documents</th>
                  <th>Evidence</th>
                  <th>Lead investigator</th>
                  <th>Updated</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr
                    key={c.id}
                    className="click"
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest('a,button')) return
                      navigate(`/app/cases/${c.id}`)
                    }}
                  >
                    <td>
                      <Link to={`/app/cases/${c.id}`} className="doc-title-cell" style={{ color: 'inherit', textDecoration: 'none' }}>
                        <span className="dt-icon">
                          <FolderOpen size={16} />
                        </span>
                        <span style={{ minWidth: 0 }}>
                          <span className="cell-main">{c.title}</span>
                          <span className="cell-sub" style={{ display: 'block' }}>
                            {c.case_number}
                            {c.fir_number ? ` · FIR ${c.fir_number}` : ''}
                            {c.is_my_case ? ' · Your case' : ''}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td>
                      {c.department_code ? (
                        <span className="badge badge-blue" title={c.department_name ?? ''}>
                          {c.department_code}
                        </span>
                      ) : (
                        <span className="text-muted">-</span>
                      )}
                    </td>
                    <td>
                      <CaseStatusBadge status={c.status} />
                    </td>
                    <td>
                      <ClassificationBadge level={c.classification_level} />
                    </td>
                    <td>
                      <span className="share-target">
                        <FileText size={14} /> {c.document_count}
                      </span>
                    </td>
                    <td>{c.evidence_count}</td>
                    <td className="text-muted">{c.lead_investigator_name ?? '-'}</td>
                    <td className="text-muted">{formatDate(c.updated_at)}</td>
                    <td className="right">
                      <Link to={`/app/cases/${c.id}`} className="btn btn-soft btn-sm">
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Create a new case"
        subtitle="The case number is generated automatically. You are added as lead investigator and case member."
        wide
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)} disabled={creating}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void submitCreate()} disabled={creating}>
              {creating ? (
                <>
                  <span className="spinner" /> Creating...
                </>
              ) : (
                'Create case'
              )}
            </button>
          </>
        }
      >
        {formError && <div className="alert alert-error">{formError}</div>}
        <div className="form-grid">
          <Field label="Case title" required className="span-2">
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Online Job Fraud Ring - North Zone"
              maxLength={200}
            />
          </Field>
          <Field label="Case type">
            <select value={form.case_type} onChange={(e) => setForm({ ...form, case_type: e.target.value })}>
              {CASE_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field label="Initial status">
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as CaseStatus })}>
              {Object.entries(CASE_STATUS_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="FIR number">
            <input
              type="text"
              value={form.fir_number}
              onChange={(e) => setForm({ ...form, fir_number: e.target.value })}
              placeholder="e.g. FIR-2026-0188"
            />
          </Field>
          <Field label="Police station">
            <input
              type="text"
              value={form.police_station}
              onChange={(e) => setForm({ ...form, police_station: e.target.value })}
              placeholder="e.g. Central Police Station"
            />
          </Field>
          <Field label="Court (if filed)">
            <input
              type="text"
              value={form.court_name}
              onChange={(e) => setForm({ ...form, court_name: e.target.value })}
              placeholder="e.g. District & Sessions Court"
            />
          </Field>
          <Field label="Confidentiality level" hint={`Your clearance allows up to L${maxClass}`}>
            <select
              value={form.classification_level}
              onChange={(e) => setForm({ ...form, classification_level: Number(e.target.value) })}
            >
              {CLASSIFICATIONS.filter((c) => c.level <= maxClass).map((c) => (
                <option key={c.level} value={c.level}>
                  L{c.level} - {c.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Owning unit / department">
            <select value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })}>
              <option value="">Use my department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Lead investigator">
            <select
              value={form.lead_investigator_id}
              onChange={(e) => setForm({ ...form, lead_investigator_id: e.target.value })}
            >
              <option value="">Me ({profile?.full_name})</option>
              {staff
                .filter((s) => s.id !== profile?.id)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} - {roleLabel(s.role)}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Description" className="span-2">
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Brief facts of the case..."
            />
          </Field>
        </div>
      </Modal>
    </>
  )
}
