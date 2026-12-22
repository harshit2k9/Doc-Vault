import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BadgeCheck,
  FileText,
  FolderOpen,
  History,
  Plus,
  Save,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react'
import {
  Badge,
  CaseStatusBadge,
  ClassificationBadge,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  RoleBadge,
  Spinner,
  Tabs,
  useToast,
  type Tone,
} from '../components/ui'
import {
  addCaseMember,
  createEvidence,
  fetchAuditLogs,
  fetchCase,
  fetchCaseMembers,
  fetchCustody,
  fetchDocuments,
  fetchEvidence,
  fetchStaffProfiles,
  removeCaseMember,
  transferCustody,
  updateCase,
} from '../lib/api'
import { useAuth } from '../lib/auth'
import {
  CASE_STATUS_LABEL,
  CLASSIFICATIONS,
  EVIDENCE_STATUS_LABEL,
  UPLOAD_ROLES,
} from '../lib/constants'
import type {
  AuditRow,
  CaseMemberRow,
  CaseRow,
  CaseStatus,
  CustodyRow,
  DocumentRow,
  EvidenceRow,
  EvidenceStatus,
  StaffProfile,
} from '../lib/types'
import {
  actionLabel,
  detailPairs,
  errorMessage,
  formatDate,
  formatBytes,
  initials,
  roleLabel,
  timeAgo,
} from '../lib/utils'

const EVIDENCE_TONE: Record<EvidenceStatus, Tone> = {
  in_custody: 'blue',
  with_forensic: 'amber',
  in_court: 'violet',
  returned: 'green',
  disposed: 'slate',
}

const EVIDENCE_TYPES = ['Physical', 'Digital Device', 'Document', 'Biological', 'Financial Record', 'Other']

export default function CaseDetail() {
  const { caseId = '' } = useParams()
  const { profile } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const role = profile?.role ?? 'public'

  const [row, setRow] = useState<CaseRow | null>(null)
  const [members, setMembers] = useState<CaseMemberRow[]>([])
  const [docs, setDocs] = useState<DocumentRow[]>([])
  const [evidence, setEvidence] = useState<EvidenceRow[]>([])
  const [custody, setCustody] = useState<CustodyRow[]>([])
  const [staff, setStaff] = useState<StaffProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('documents')

  // edit case form
  const [edit, setEdit] = useState({
    title: '',
    status: 'open' as CaseStatus,
    classification_level: 2,
    fir_number: '',
    police_station: '',
    court_name: '',
    description: '',
    lead_investigator_id: '',
  })
  const [saving, setSaving] = useState(false)

  // team
  const [newMemberId, setNewMemberId] = useState('')
  const [newMemberRole, setNewMemberRole] = useState<'member' | 'observer' | 'lead'>('member')
  const [memberToRemove, setMemberToRemove] = useState<CaseMemberRow | null>(null)

  // evidence
  const [showAddEvidence, setShowAddEvidence] = useState(false)
  const [evForm, setEvForm] = useState({
    title: '',
    evidence_type: 'Physical',
    description: '',
    storage_location: '',
    seized_at: '',
    seized_by_name: '',
    current_status: 'in_custody' as EvidenceStatus,
    current_custodian_id: '',
  })
  const [evBusy, setEvBusy] = useState(false)
  const [evError, setEvError] = useState('')
  const [transferFor, setTransferFor] = useState<EvidenceRow | null>(null)
  const [trForm, setTrForm] = useState({ to: '', purpose: '', condition: '' })
  const [trBusy, setTrBusy] = useState(false)
  const [trError, setTrError] = useState('')

  // activity
  const [audit, setAudit] = useState<AuditRow[]>([])
  const [auditLoading, setAuditLoading] = useState(false)

  const load = useCallback(async () => {
    if (!caseId) return
    setError('')
    try {
      const caseRow = await fetchCase(caseId)
      setRow(caseRow)
      if (!caseRow) {
        setLoading(false)
        return
      }
      const [memberRows, docRows, evRows, staffRows] = await Promise.all([
        fetchCaseMembers(caseId),
        fetchDocuments(),
        fetchEvidence(caseId),
        fetchStaffProfiles().catch(() => [] as StaffProfile[]),
      ])
      const custodyRows = await fetchCustody(evRows.map((e) => e.id)).catch(() => [] as CustodyRow[])
      setMembers(memberRows)
      setDocs(docRows.filter((d) => d.case_id === caseId))
      setEvidence(evRows)
      setCustody(custodyRows)
      setStaff(staffRows)
      setEdit({
        title: caseRow.title,
        status: caseRow.status,
        classification_level: caseRow.classification_level,
        fir_number: caseRow.fir_number ?? '',
        police_station: caseRow.police_station ?? '',
        court_name: caseRow.court_name ?? '',
        description: caseRow.description ?? '',
        lead_investigator_id: caseRow.lead_investigator_id ?? '',
      })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [caseId])

  useEffect(() => {
    setLoading(true)
    void load()
  }, [load])

  useEffect(() => {
    if (tab !== 'activity' || !caseId) return
    let active = true
    setAuditLoading(true)
    fetchAuditLogs({ caseId, limit: 100 })
      .then((rows) => {
        if (active) setAudit(rows)
      })
      .catch(() => {
        if (active) setAudit([])
      })
      .finally(() => {
        if (active) setAuditLoading(false)
      })
    return () => {
      active = false
    }
  }, [tab, caseId])

  const canManage = useMemo(() => {
    if (!row || !profile) return false
    return (
      role === 'admin' ||
      row.lead_investigator_id === profile.id ||
      (role === 'inspector' && row.department_id !== null && row.department_id === profile.department_id)
    )
  }, [row, profile, role])

  const canUpload = useMemo(() => {
    if (!row || !profile) return false
    if (!UPLOAD_ROLES.includes(role) || row.status === 'closed') return false
    return (
      role === 'admin' ||
      row.lead_investigator_id === profile.id ||
      row.is_my_case ||
      ((role === 'io' || role === 'inspector') && row.department_id === profile.department_id)
    )
  }, [row, profile, role])

  const availableStaff = useMemo(
    () => staff.filter((s) => !members.some((m) => m.user_id === s.id)),
    [staff, members],
  )

  const maxClass = role === 'admin' ? 5 : Math.min(5, profile?.clearance_level ?? 2)

  const saveCase = async () => {
    if (!row) return
    setSaving(true)
    try {
      await updateCase(row.id, {
        title: edit.title,
        status: edit.status,
        classification_level: edit.classification_level,
        fir_number: edit.fir_number || null,
        police_station: edit.police_station || null,
        court_name: edit.court_name || null,
        description: edit.description || null,
        lead_investigator_id: edit.lead_investigator_id || null,
      })
      toast('Case details updated. The change is in the audit trail.', 'success')
      await load()
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  const addMember = async () => {
    if (!row) return
    if (!newMemberId) {
      toast('Select a staff member to add.', 'error')
      return
    }
    try {
      await addCaseMember(row.id, newMemberId, newMemberRole)
      toast('Member added to the case team.', 'success')
      setNewMemberId('')
      setNewMemberRole('member')
      await load()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }

  const confirmRemoveMember = async () => {
    if (!row || !memberToRemove) return
    try {
      await removeCaseMember(row.id, memberToRemove.user_id)
      toast('Member removed from the case team.', 'success')
      setMemberToRemove(null)
      await load()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }

  const submitEvidence = async () => {
    if (!row) return
    setEvError('')
    if (evForm.title.trim().length < 2) {
      setEvError('Enter an evidence title.')
      return
    }
    setEvBusy(true)
    try {
      await createEvidence({
        case_id: row.id,
        title: evForm.title,
        evidence_type: evForm.evidence_type,
        description: evForm.description || undefined,
        storage_location: evForm.storage_location || undefined,
        seized_at: evForm.seized_at ? new Date(`${evForm.seized_at}T09:00:00`).toISOString() : null,
        seized_by_name: evForm.seized_by_name || undefined,
        current_status: evForm.current_status,
        current_custodian_id: evForm.current_custodian_id || profile?.id || null,
      })
      toast('Evidence item recorded with custody details.', 'success')
      setShowAddEvidence(false)
      await load()
    } catch (err) {
      setEvError(errorMessage(err))
    } finally {
      setEvBusy(false)
    }
  }

  const submitTransfer = async () => {
    if (!transferFor) return
    setTrError('')
    if (!trForm.to) {
      setTrError('Select the receiving custodian.')
      return
    }
    if (trForm.purpose.trim().length < 3) {
      setTrError('Enter the purpose of the transfer.')
      return
    }
    setTrBusy(true)
    try {
      await transferCustody(transferFor.id, trForm.to, trForm.purpose, trForm.condition)
      toast('Custody transferred and logged in the chain of custody.', 'success')
      setTransferFor(null)
      await load()
    } catch (err) {
      setTrError(errorMessage(err))
    } finally {
      setTrBusy(false)
    }
  }

  if (loading) return <Spinner label="Opening the case file..." />

  if (!row) {
    return (
      <>
        {error && <div className="alert alert-error mb-2">{error}</div>}
        <div className="card">
          <EmptyState
            icon={<FolderOpen size={22} />}
            title="Case not available"
            text="This case does not exist, or your role, clearance level and case membership do not allow you to view it."
            action={
              <Link to="/app/cases" className="btn btn-primary btn-sm">
                <ArrowLeft size={15} /> Back to cases
              </Link>
            }
          />
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={row.title}
        subtitle={`${row.case_number} · ${row.case_type}${row.fir_number ? ` · FIR ${row.fir_number}` : ''}${row.department_name ? ` · ${row.department_name}` : ''}`}
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => navigate('/app/cases')}>
              <ArrowLeft size={15} /> All cases
            </button>
            {canUpload && (
              <Link to={`/app/upload?case=${row.id}`} className="btn btn-primary">
                <Upload size={16} /> Upload document
              </Link>
            )}
          </>
        }
      />

      {error && <div className="alert alert-error mb-2">{error}</div>}

      <div className="card mb-2">
        <div className="flex items-center gap-1 wrap mb-2">
          <CaseStatusBadge status={row.status} />
          <ClassificationBadge level={row.classification_level} />
          {row.is_my_case && <Badge tone="gold">Your case</Badge>}
          <span className="text-sm text-muted" style={{ marginLeft: 'auto' }}>
            Updated {timeAgo(row.updated_at)}
          </span>
        </div>
        <div className="meta-grid">
          <div className="meta-item">
            <div className="meta-label">Lead investigator</div>
            <div className="meta-value">{row.lead_investigator_name ?? '-'}</div>
          </div>
          <div className="meta-item">
            <div className="meta-label">Owning unit</div>
            <div className="meta-value">{row.department_name ?? '-'}</div>
          </div>
          <div className="meta-item">
            <div className="meta-label">Police station</div>
            <div className="meta-value">{row.police_station ?? '-'}</div>
          </div>
          <div className="meta-item">
            <div className="meta-label">Court</div>
            <div className="meta-value">{row.court_name ?? '-'}</div>
          </div>
          <div className="meta-item">
            <div className="meta-label">Opened</div>
            <div className="meta-value">
              {formatDate(row.created_at, true)} · {row.created_by_name ?? 'System'}
            </div>
          </div>
          <div className="meta-item">
            <div className="meta-label">Visible records</div>
            <div className="meta-value">
              {row.document_count} documents · {row.evidence_count} evidence items
            </div>
          </div>
        </div>
      </div>

      <Tabs
        tabs={[
          { id: 'documents', label: 'Documents', count: docs.length },
          { id: 'evidence', label: 'Evidence & Custody', count: evidence.length },
          { id: 'team', label: 'Case Team', count: members.length },
          { id: 'details', label: 'Case Details' },
          { id: 'activity', label: 'Case Activity' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'documents' && (
        <div className="card flush">
          {docs.length === 0 ? (
            <EmptyState
              icon={<FileText size={22} />}
              title="No documents filed in this case yet"
              text={
                canUpload
                  ? 'Upload the first FIR, statement, forensic report or court filing for this case.'
                  : 'Documents filed by the case team will appear here.'
              }
              action={
                canUpload ? (
                  <Link to={`/app/upload?case=${row.id}`} className="btn btn-primary btn-sm">
                    <Upload size={15} /> Upload document
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Document</th>
                    <th>Type</th>
                    <th>Classification</th>
                    <th>Version</th>
                    <th>Integrity</th>
                    <th>Updated</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {docs.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <Link to={`/app/documents/${d.id}`} className="doc-title-cell" style={{ color: 'inherit', textDecoration: 'none' }}>
                          <span className="dt-icon">
                            <FileText size={16} />
                          </span>
                          <span>
                            <span className="cell-main">{d.title}</span>
                            <span className="cell-sub" style={{ display: 'block' }}>
                              {d.document_number} · {formatBytes(d.file_size_bytes)}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td>{d.document_type}</td>
                      <td>
                        <ClassificationBadge level={d.confidentiality_level} />
                      </td>
                      <td>v{d.current_version}</td>
                      <td>
                        {d.current_version_signature_count > 0 ? (
                          <span className="badge badge-green">Signed</span>
                        ) : (
                          <span className="badge badge-slate">Unsigned</span>
                        )}
                      </td>
                      <td className="text-muted">{timeAgo(d.updated_at)}</td>
                      <td className="right">
                        <Link to={`/app/documents/${d.id}`} className="btn btn-soft btn-sm">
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
      )}

      {tab === 'evidence' && (
        <div className="stack">
          <div className="flex items-center justify-between wrap gap-1">
            <span className="text-sm text-muted">
              Track seized items and every handover. Transfers are written to the hash-chained audit log.
            </span>
            {canUpload && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setEvError('')
                  setEvForm({
                    title: '',
                    evidence_type: 'Physical',
                    description: '',
                    storage_location: '',
                    seized_at: '',
                    seized_by_name: profile?.full_name ?? '',
                    current_status: 'in_custody',
                    current_custodian_id: profile?.id ?? '',
                  })
                  setShowAddEvidence(true)
                }}
              >
                <Plus size={15} /> Add evidence
              </button>
            )}
          </div>

          {evidence.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={<BadgeCheck size={22} />}
                title="No evidence items recorded"
                text="Add seized items, documents or digital devices with their storage location and custodian."
              />
            </div>
          ) : (
            evidence.map((ev) => {
              const history = custody.filter((c) => c.evidence_id === ev.id)
              return (
                <div className="card" key={ev.id}>
                  <div className="flex items-start justify-between wrap gap-1">
                    <div>
                      <div className="flex items-center gap-1 wrap">
                        <strong style={{ fontSize: 15 }}>{ev.title}</strong>
                        <span className="chip">{ev.evidence_number}</span>
                        <Badge tone={EVIDENCE_TONE[ev.current_status]}>{EVIDENCE_STATUS_LABEL[ev.current_status]}</Badge>
                      </div>
                      <div className="text-sm text-muted mt-1">
                        {ev.evidence_type}
                        {ev.storage_location ? ` · Stored at ${ev.storage_location}` : ''}
                      </div>
                    </div>
                    {canUpload && row.status !== 'closed' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setTrError('')
                          setTrForm({ to: '', purpose: '', condition: '' })
                          setTransferFor(ev)
                        }}
                      >
                        Transfer custody
                      </button>
                    )}
                  </div>
                  {ev.description && <p className="text-sm text-muted mt-1">{ev.description}</p>}
                  <div className="divider" />
                  <div className="meta-grid">
                    <div className="meta-item">
                      <div className="meta-label">Current custodian</div>
                      <div className="meta-value">{ev.current_custodian_name ?? 'Not assigned'}</div>
                    </div>
                    <div className="meta-item">
                      <div className="meta-label">Seized</div>
                      <div className="meta-value">
                        {ev.seized_at ? formatDate(ev.seized_at) : '-'}
                        {ev.seized_by_name ? ` · ${ev.seized_by_name}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="section-title" style={{ marginTop: 16 }}>
                    Custody history ({history.length})
                  </div>
                  {history.length === 0 ? (
                    <p className="text-sm text-muted">
                      No transfers yet. Current custodian: {ev.current_custodian_name ?? 'not assigned'}.
                    </p>
                  ) : (
                    history.map((t) => (
                      <div className="activity-row" key={t.id}>
                        <span className="activity-icon">
                          <BadgeCheck size={15} />
                        </span>
                        <div className="activity-main">
                          <strong>
                            {t.from_name ?? 'Unassigned'} → {t.to_name ?? 'Unknown'}
                          </strong>
                          <span>
                            {t.purpose}
                            {t.condition_notes ? ` · Condition: ${t.condition_notes}` : ''}
                            {t.by_name ? ` · Logged by ${t.by_name}` : ''}
                          </span>
                        </div>
                        <span className="activity-time">{formatDate(t.created_at, true)}</span>
                      </div>
                    ))
                  )}
                </div>
              )
            })
          )}
        </div>
      )}

      {tab === 'team' && (
        <div className="grid-2-1">
          <div className="card">
            <div className="card-title mb-1">Members with access to this case</div>
            {members.length === 0 && <p className="text-sm text-muted">No members recorded.</p>}
            {members.map((m) => (
              <div className="member-row" key={m.user_id}>
                <span className="avatar">{initials(m.full_name)}</span>
                <div className="member-main">
                  <strong>
                    {m.full_name} {m.user_id === profile?.id ? '(you)' : ''}
                  </strong>
                  <span>
                    {roleLabel(m.role)}
                    {m.badge_number ? ` · ${m.badge_number}` : ''} · {m.email}
                  </span>
                </div>
                <Badge tone={m.role_on_case === 'lead' ? 'gold' : m.role_on_case === 'observer' ? 'slate' : 'blue'}>
                  {m.role_on_case}
                </Badge>
                {canManage && m.role_on_case !== 'lead' && row.status !== 'closed' && (
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => setMemberToRemove(m)}
                    aria-label={`Remove ${m.full_name}`}
                    title="Remove from case team"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="card">
            <div className="card-title mb-1">Access model</div>
            <div className="check-list">
              <div className="check-item ok">
                <BadgeCheck size={16} />
                <div>
                  <strong>Case team</strong>
                  <span>Members can view every document in the case up to their own clearance level.</span>
                </div>
              </div>
              <div className="check-item ok">
                <BadgeCheck size={16} />
                <div>
                  <strong>Unit access</strong>
                  <span>Investigating officers and inspectors see cases owned by their department.</span>
                </div>
              </div>
              <div className="check-item ok">
                <BadgeCheck size={16} />
                <div>
                  <strong>Oversight roles</strong>
                  <span>Administrators, supervisors and auditors see all cases within their clearance.</span>
                </div>
              </div>
            </div>
            {canManage && row.status !== 'closed' && (
              <>
                <div className="divider" />
                <div className="card-title mb-1">Add a team member</div>
                <Field label="Staff member">
                  <select value={newMemberId} onChange={(e) => setNewMemberId(e.target.value)}>
                    <option value="">Select staff member</option>
                    {availableStaff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} - {roleLabel(s.role)} (L{s.clearance_level})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Role on case">
                  <select value={newMemberRole} onChange={(e) => setNewMemberRole(e.target.value as typeof newMemberRole)}>
                    <option value="member">Member</option>
                    <option value="observer">Observer</option>
                    <option value="lead">Co-lead</option>
                  </select>
                </Field>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => void addMember()}>
                  <UserPlus size={15} /> Add to case team
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {tab === 'details' && (
        <div className="grid-2-1">
          <div className="card">
            <div className="card-title mb-1">Case summary</div>
            <p className="text-sm" style={{ color: 'var(--text-2)', whiteSpace: 'pre-wrap' }}>
              {row.description || 'No description recorded for this case.'}
            </p>
            <div className="divider" />
            <div className="meta-grid">
              <div className="meta-item">
                <div className="meta-label">FIR number</div>
                <div className="meta-value">{row.fir_number ?? '-'}</div>
              </div>
              <div className="meta-item">
                <div className="meta-label">Case type</div>
                <div className="meta-value">{row.case_type}</div>
              </div>
              <div className="meta-item">
                <div className="meta-label">Police station</div>
                <div className="meta-value">{row.police_station ?? '-'}</div>
              </div>
              <div className="meta-item">
                <div className="meta-label">Court</div>
                <div className="meta-value">{row.court_name ?? '-'}</div>
              </div>
              <div className="meta-item">
                <div className="meta-label">Created</div>
                <div className="meta-value">{formatDate(row.created_at, true)}</div>
              </div>
              <div className="meta-item">
                <div className="meta-label">Last updated</div>
                <div className="meta-value">{formatDate(row.updated_at, true)}</div>
              </div>
            </div>
          </div>

          {canManage ? (
            <div className="card">
              <div className="card-title mb-1">Update case</div>
              <Field label="Title">
                <input type="text" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
              </Field>
              <div className="form-grid">
                <Field label="Status">
                  <select value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value as CaseStatus })}>
                    {Object.entries(CASE_STATUS_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Classification">
                  <select
                    value={edit.classification_level}
                    onChange={(e) => setEdit({ ...edit, classification_level: Number(e.target.value) })}
                  >
                    {CLASSIFICATIONS.filter((c) => c.level <= maxClass).map((c) => (
                      <option key={c.level} value={c.level}>
                        L{c.level} - {c.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="FIR number">
                  <input type="text" value={edit.fir_number} onChange={(e) => setEdit({ ...edit, fir_number: e.target.value })} />
                </Field>
                <Field label="Police station">
                  <input
                    type="text"
                    value={edit.police_station}
                    onChange={(e) => setEdit({ ...edit, police_station: e.target.value })}
                  />
                </Field>
                <Field label="Court" className="span-2">
                  <input type="text" value={edit.court_name} onChange={(e) => setEdit({ ...edit, court_name: e.target.value })} />
                </Field>
                <Field label="Lead investigator" className="span-2">
                  <select
                    value={edit.lead_investigator_id}
                    onChange={(e) => setEdit({ ...edit, lead_investigator_id: e.target.value })}
                  >
                    <option value="">Unassigned</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} - {roleLabel(s.role)}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="Description">
                <textarea value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
              </Field>
              <button type="button" className="btn btn-primary" onClick={() => void saveCase()} disabled={saving}>
                {saving ? (
                  <>
                    <span className="spinner" /> Saving...
                  </>
                ) : (
                  <>
                    <Save size={15} /> Save changes
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="card">
              <div className="card-title mb-1">Need a change?</div>
              <p className="text-sm text-muted">
                Only the lead investigator, the station head of the owning unit or an administrator can edit case
                details, change the team or transfer evidence custody.
              </p>
            </div>
          )}
        </div>
      )}

      {tab === 'activity' && (
        <div className="card">
          <div className="card-title mb-1">Case audit trail</div>
          {auditLoading ? (
            <Spinner label="Loading case activity..." />
          ) : audit.length === 0 ? (
            <EmptyState icon={<History size={22} />} title="No activity visible" text="Actions on this case will appear here as they happen." />
          ) : (
            audit.map((a) => (
              <div className="activity-row" key={a.id}>
                <span className="activity-icon">
                  <History size={15} />
                </span>
                <div className="activity-main">
                  <strong>{actionLabel(a.action)}</strong>
                  <span>
                    {a.actor_name}
                    {a.actor_role ? ` · ${roleLabel(a.actor_role)}` : ''}
                    {detailPairs(a.details).length > 0
                      ? ` · ${detailPairs(a.details)
                          .slice(0, 3)
                          .map((p) => `${p.label}: ${p.value}`)
                          .join(' | ')}`
                      : ''}
                  </span>
                </div>
                <span className="activity-time">{formatDate(a.created_at, true)}</span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Remove member confirm */}
      <Modal
        open={Boolean(memberToRemove)}
        onClose={() => setMemberToRemove(null)}
        title="Remove team member?"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setMemberToRemove(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void confirmRemoveMember()}>
              Remove member
            </button>
          </>
        }
      >
        <p className="text-sm text-muted">
          {memberToRemove?.full_name} will lose access to this case unless they can still see it through their unit or
          role. The removal is written to the audit trail.
        </p>
      </Modal>

      {/* Add evidence */}
      <Modal
        open={showAddEvidence}
        onClose={() => setShowAddEvidence(false)}
        title="Add evidence item"
        subtitle={`${row.case_number} · ${row.title}`}
        wide
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setShowAddEvidence(false)} disabled={evBusy}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void submitEvidence()} disabled={evBusy}>
              {evBusy ? 'Saving...' : 'Add evidence'}
            </button>
          </>
        }
      >
        {evError && <div className="alert alert-error">{evError}</div>}
        <div className="form-grid">
          <Field label="Evidence title" required className="span-2">
            <input
              type="text"
              value={evForm.title}
              onChange={(e) => setEvForm({ ...evForm, title: e.target.value })}
              placeholder="e.g. Seized Laptop - Accused 2"
            />
          </Field>
          <Field label="Evidence type">
            <select value={evForm.evidence_type} onChange={(e) => setEvForm({ ...evForm, evidence_type: e.target.value })}>
              {EVIDENCE_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field label="Status">
            <select
              value={evForm.current_status}
              onChange={(e) => setEvForm({ ...evForm, current_status: e.target.value as EvidenceStatus })}
            >
              {Object.entries(EVIDENCE_STATUS_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Storage location">
            <input
              type="text"
              value={evForm.storage_location}
              onChange={(e) => setEvForm({ ...evForm, storage_location: e.target.value })}
              placeholder="e.g. Malkhana Shelf B-04"
            />
          </Field>
          <Field label="Seized on">
            <input type="date" value={evForm.seized_at} onChange={(e) => setEvForm({ ...evForm, seized_at: e.target.value })} />
          </Field>
          <Field label="Seized by">
            <input
              type="text"
              value={evForm.seized_by_name}
              onChange={(e) => setEvForm({ ...evForm, seized_by_name: e.target.value })}
              placeholder="Officer name and rank"
            />
          </Field>
          <Field label="Current custodian">
            <select
              value={evForm.current_custodian_id}
              onChange={(e) => setEvForm({ ...evForm, current_custodian_id: e.target.value })}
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
          <Field label="Description / condition" className="span-2">
            <textarea
              value={evForm.description}
              onChange={(e) => setEvForm({ ...evForm, description: e.target.value })}
              placeholder="Seal number, condition, identifying marks..."
            />
          </Field>
        </div>
      </Modal>

      {/* Transfer custody */}
      <Modal
        open={Boolean(transferFor)}
        onClose={() => setTransferFor(null)}
        title="Transfer evidence custody"
        subtitle={transferFor ? `${transferFor.evidence_number} · ${transferFor.title}` : undefined}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setTransferFor(null)} disabled={trBusy}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void submitTransfer()} disabled={trBusy}>
              {trBusy ? 'Transferring...' : 'Confirm transfer'}
            </button>
          </>
        }
      >
        {trError && <div className="alert alert-error">{trError}</div>}
        <div className="notice-strip">
          Current custodian: <strong>{transferFor?.current_custodian_name ?? 'Not assigned'}</strong>
        </div>
        <Field label="Receiving custodian" required>
          <select value={trForm.to} onChange={(e) => setTrForm({ ...trForm, to: e.target.value })}>
            <option value="">Select officer</option>
            {staff
              .filter((s) => s.id !== transferFor?.current_custodian_id)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} - {roleLabel(s.role)}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Purpose of transfer" required>
          <input
            type="text"
            value={trForm.purpose}
            onChange={(e) => setTrForm({ ...trForm, purpose: e.target.value })}
            placeholder="e.g. Digital forensic examination"
          />
        </Field>
        <Field label="Condition notes">
          <textarea
            value={trForm.condition}
            onChange={(e) => setTrForm({ ...trForm, condition: e.target.value })}
            placeholder="e.g. Seal intact, packed in tamper-evident bag"
          />
        </Field>
      </Modal>
    </>
  )
}
