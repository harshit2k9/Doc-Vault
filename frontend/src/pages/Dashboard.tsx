import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Clock,
  FileCheck2,
  FileText,
  FolderOpen,
  Gavel,
  History,
  PenLine,
  ScrollText,
  Search,
  Share2,
  ShieldCheck,
  Upload,
  Users,
} from 'lucide-react'
import { PageHeader, Spinner, StatCard, CaseStatusBadge, ClassificationBadge } from '../components/ui'
import { fetchAuditLogs, fetchCases, fetchDocuments } from '../lib/api'
import { useAuth } from '../lib/auth'
import { ACTIONS, CASE_STATUS_LABEL, UPLOAD_ROLES, classificationLabel } from '../lib/constants'
import { supabase } from '../lib/supabase'
import type { AuditRow, CaseRow, DocumentRow } from '../lib/types'
import { actionLabel, errorMessage, formatBytes, roleLabel, timeAgo } from '../lib/utils'

function actionIcon(action: string) {
  if (action.startsWith('CASE')) return FolderOpen
  if (action.startsWith('USER')) return Users
  if (action === 'CUSTODY_TRANSFERRED' || action.startsWith('EVIDENCE')) return BadgeCheck
  if (action === 'DOCUMENT_SIGNED') return PenLine
  if (action.includes('SHARE')) return Share2
  if (action === 'LOGIN' || action === 'LOGOUT') return ShieldCheck
  if (action.includes('VIEW') || action.includes('DOWNLOAD')) return FileCheck2
  if (action.includes('UPLOAD') || action.includes('VERSION')) return Upload
  return History
}

export default function Dashboard() {
  const { profile } = useAuth()
  const role = profile?.role ?? 'public'
  const isPublic = role === 'public'

  const [docs, setDocs] = useState<DocumentRow[]>([])
  const [cases, setCases] = useState<CaseRow[]>([])
  const [audit, setAudit] = useState<AuditRow[]>([])
  const [pending, setPending] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const [docsRes, casesRes, auditRes] = await Promise.all([
          fetchDocuments(),
          isPublic ? Promise.resolve([] as CaseRow[]) : fetchCases(),
          fetchAuditLogs({ limit: 8 }),
        ])
        let pendingCount = 0
        if (role === 'admin') {
          const { count } = await supabase
            .from('profiles')
            .select('id', { count: 'exact', head: true })
            .eq('status', 'pending')
          pendingCount = count ?? 0
        }
        if (!active) return
        setDocs(docsRes)
        setCases(casesRes)
        setAudit(auditRes)
        setPending(pendingCount)
      } catch (err) {
        if (active) setError(errorMessage(err))
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [isPublic, role])

  const stats = useMemo(() => {
    const signed = docs.filter((d) => d.current_version_signature_count > 0).length
    const shared = docs.filter((d) => d.shared_with_me).length
    const publicDocs = docs.filter((d) => d.is_public).length
    const openCases = cases.filter((c) => c.status !== 'closed').length
    return { signed, shared, publicDocs, openCases }
  }, [docs, cases])

  const byType = useMemo(() => {
    const map = new Map<string, number>()
    docs.forEach((d) => map.set(d.document_type, (map.get(d.document_type) ?? 0) + 1))
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
  }, [docs])

  const byClassification = useMemo(() => {
    const map = new Map<number, number>()
    docs.forEach((d) => map.set(d.confidentiality_level, (map.get(d.confidentiality_level) ?? 0) + 1))
    return [1, 2, 3, 4, 5].map((level) => ({ level, count: map.get(level) ?? 0 }))
  }, [docs])

  const maxType = Math.max(1, ...byType.map(([, c]) => c))
  const maxClass = Math.max(1, ...byClassification.map((c) => c.count))
  const recentDocs = docs.slice(0, 5)
  const totalBytes = docs.reduce((sum, d) => sum + (d.file_size_bytes ?? 0), 0)
  const canUpload = UPLOAD_ROLES.includes(role)

  if (loading) return <Spinner label="Loading your secure workspace..." />

  const greeting = (() => {
    const h = new Date().getHours()
    if (h < 12) return 'Good morning'
    if (h < 17) return 'Good afternoon'
    return 'Good evening'
  })()

  return (
    <>
      <PageHeader
        title={`${greeting}, ${profile?.full_name?.split(' ')[0] ?? 'Officer'}`}
        subtitle={
          isPublic
            ? 'You are signed in as a public user. Only published judgments and public notices are visible to you.'
            : `Signed in as ${roleLabel(role)}${profile?.badge_number ? ` (${profile.badge_number})` : ''}. Your view is filtered by role, clearance level and case membership.`
        }
        actions={
          canUpload ? (
            <Link to="/app/upload" className="btn btn-primary">
              <Upload size={16} /> Upload document
            </Link>
          ) : (
            <Link to="/app/search" className="btn btn-primary">
              <Search size={16} /> Search records
            </Link>
          )
        }
      />

      {error && (
        <div className="alert alert-error" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      {profile?.role === 'admin' && pending > 0 && (
        <Link to="/app/admin" className="notice-strip" style={{ textDecoration: 'none' }}>
          <Clock size={15} /> {pending} registration{pending === 1 ? '' : 's'} waiting for your approval. Open User
          Approvals <ArrowRight size={14} />
        </Link>
      )}

      {isPublic ? (
        <div className="stat-grid">
          <StatCard label="Public documents" value={docs.length} hint="Published judgments & notices" icon={<FileText size={16} />} />
          <StatCard label="Judgments" value={docs.filter((d) => d.document_type === 'Judgment').length} hint="Final court orders" icon={<Gavel size={16} />} tone="violet" />
          <StatCard label="Legal notices" value={docs.filter((d) => d.document_type === 'Legal Notice').length} hint="Public notices" icon={<ScrollText size={16} />} tone="amber" />
          <StatCard label="Signed records" value={stats.signed} hint="Digitally signed by an officer" icon={<BadgeCheck size={16} />} tone="green" />
        </div>
      ) : (
        <div className="stat-grid">
          <StatCard label="Accessible cases" value={cases.length} hint={`${stats.openCases} still active`} icon={<FolderOpen size={16} />} />
          <StatCard label="Documents in vault" value={docs.length} hint={`${formatBytes(totalBytes)} of protected files`} icon={<FileText size={16} />} tone="violet" />
          <StatCard label="Signed documents" value={stats.signed} hint="Current version carries a signature" icon={<PenLine size={16} />} tone="green" />
          {role === 'admin' ? (
            <StatCard label="Pending approvals" value={pending} hint="Registrations waiting for review" icon={<Users size={16} />} tone="amber" />
          ) : (
            <StatCard label="Shared with me" value={stats.shared} hint="Cross-department shares active" icon={<Share2 size={16} />} tone="amber" />
          )}
        </div>
      )}

      <div className="grid-2-1">
        <div className="stack">
          <div className="card flush">
            <div className="card-head" style={{ padding: '16px 18px 0', marginBottom: 10 }}>
              <div>
                <div className="card-title">Recent documents</div>
                <div className="card-sub">Latest records you are authorised to open</div>
              </div>
              <Link to="/app/documents" className="btn btn-ghost btn-sm">
                View all <ArrowRight size={14} />
              </Link>
            </div>
            {recentDocs.length === 0 ? (
              <div className="empty">
                <div className="empty-icon">
                  <FileText size={22} />
                </div>
                <h4>No documents yet</h4>
                <p>{canUpload ? 'Upload the first document to start building the case vault.' : 'Documents shared with you or published for the public will appear here.'}</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Document</th>
                      <th>Case</th>
                      <th>Type</th>
                      <th>Class</th>
                      <th>Updated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentDocs.map((d) => (
                      <tr key={d.id}>
                        <td>
                          <Link to={`/app/documents/${d.id}`} className="doc-title-cell" style={{ color: 'inherit', textDecoration: 'none' }}>
                            <span className="dt-icon">
                              <FileText size={16} />
                            </span>
                            <span>
                              <span className="cell-main">{d.title}</span>
                              <span className="cell-sub" style={{ display: 'block' }}>
                                {d.document_number} · v{d.current_version}
                              </span>
                            </span>
                          </Link>
                        </td>
                        <td>
                          <Link to={`/app/cases/${d.case_id}`} className="cell-mono">
                            {d.case_number}
                          </Link>
                        </td>
                        <td>{d.document_type}</td>
                        <td>
                          <ClassificationBadge level={d.confidentiality_level} />
                        </td>
                        <td className="text-muted">{timeAgo(d.updated_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {!isPublic && (
            <div className="card flush">
              <div className="card-head" style={{ padding: '16px 18px 0', marginBottom: 10 }}>
                <div>
                  <div className="card-title">Your case files</div>
                  <div className="card-sub">Cases visible to your role and unit</div>
                </div>
                <Link to="/app/cases" className="btn btn-ghost btn-sm">
                  All cases <ArrowRight size={14} />
                </Link>
              </div>
              {cases.length === 0 ? (
                <div className="empty">
                  <div className="empty-icon">
                    <FolderOpen size={22} />
                  </div>
                  <h4>No cases visible</h4>
                  <p>Ask your station head to add you to a case team, or create a new case.</p>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Case</th>
                        <th>Status</th>
                        <th>Class</th>
                        <th>Docs</th>
                        <th>Lead</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cases.slice(0, 5).map((c) => (
                        <tr key={c.id}>
                          <td>
                            <Link to={`/app/cases/${c.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                              <span className="cell-main">{c.title}</span>
                              <span className="cell-sub" style={{ display: 'block' }}>
                                {c.case_number} · {c.department_code ?? 'No unit'}
                              </span>
                            </Link>
                          </td>
                          <td>
                            <CaseStatusBadge status={c.status} />
                          </td>
                          <td>
                            <ClassificationBadge level={c.classification_level} />
                          </td>
                          <td>{c.document_count}</td>
                          <td className="text-muted">{c.lead_investigator_name ?? '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="stack">
          <div className="card">
            <div className="card-head">
              <div>
                <div className="card-title">Documents by type</div>
                <div className="card-sub">Across records you can access</div>
              </div>
              <Building2 size={17} style={{ color: 'var(--muted)' }} />
            </div>
            {byType.length === 0 ? (
              <p className="text-sm text-muted">No data yet.</p>
            ) : (
              <div className="bar-list">
                {byType.map(([type, count]) => (
                  <div className="bar-item" key={type}>
                    <div className="bar-top">
                      <span>{type}</span>
                      <strong>{count}</strong>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${Math.max(6, (count / maxType) * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-head">
              <div>
                <div className="card-title">Classification spread</div>
                <div className="card-sub">Sensitivity of accessible records</div>
              </div>
              <ShieldCheck size={17} style={{ color: 'var(--muted)' }} />
            </div>
            <div className="bar-list">
              {byClassification.map(({ level, count }) => (
                <div className="bar-item" key={level}>
                  <div className="bar-top">
                    <span>
                      L{level} · {classificationLabel(level)}
                    </span>
                    <strong>{count}</strong>
                  </div>
                  <div className="bar-track">
                    <div
                      className={`bar-fill ${level >= 4 ? 'gold' : level === 3 ? '' : 'green'}`}
                      style={{ width: `${Math.max(count === 0 ? 0 : 6, (count / maxClass) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <div>
                <div className="card-title">Recent activity</div>
                <div className="card-sub">From the tamper-evident audit trail</div>
              </div>
              {!isPublic && (
                <Link to="/app/audit" className="btn btn-ghost btn-sm">
                  Audit trail <ArrowRight size={14} />
                </Link>
              )}
            </div>
            {audit.length === 0 ? (
              <p className="text-sm text-muted">No activity recorded yet.</p>
            ) : (
              audit.slice(0, 6).map((a) => {
                const Icon = actionIcon(a.action)
                return (
                  <div className="activity-row" key={a.id}>
                    <span className="activity-icon">
                      <Icon size={15} />
                    </span>
                    <div className="activity-main">
                      <strong>{actionLabel(a.action)}</strong>
                      <span>
                        {a.actor_name}
                        {a.actor_role ? ` · ${roleLabel(a.actor_role)}` : ''}
                      </span>
                    </div>
                    <span className="activity-time">{timeAgo(a.created_at)}</span>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {!isPublic && (
        <>
          <div className="section-title">Quick actions</div>
          <div className="grid-3">
            <Link to="/app/search" className="lp-feature" style={{ color: 'inherit', textDecoration: 'none' }}>
              <span className="lf-icon">
                <Search size={20} />
              </span>
              <h3>Search the vault</h3>
              <p>Find a document by title, number, case, type, hash or keyword.</p>
            </Link>
            <Link to="/app/shared" className="lp-feature" style={{ color: 'inherit', textDecoration: 'none' }}>
              <span className="lf-icon">
                <Share2 size={20} />
              </span>
              <h3>Shared with me</h3>
              <p>Review cross-department shares and the ones you created.</p>
            </Link>
            <Link to="/app/security" className="lp-feature" style={{ color: 'inherit', textDecoration: 'none' }}>
              <span className="lf-icon">
                <ShieldCheck size={20} />
              </span>
              <h3>Security center</h3>
              <p>Set up two-factor authentication, change password and session timeout.</p>
            </Link>
          </div>
        </>
      )}
    </>
  )
}
