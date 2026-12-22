import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileText, Filter, Lock, PenLine, Search, Upload } from 'lucide-react'
import { ClassificationBadge, EmptyState, PageHeader, Spinner } from '../components/ui'
import { fetchDocuments } from '../lib/api'
import { useAuth } from '../lib/auth'
import { CASE_STATUS_LABEL, CLASSIFICATIONS, DOCUMENT_TYPES, UPLOAD_ROLES } from '../lib/constants'
import type { DocumentRow } from '../lib/types'
import { errorMessage, formatBytes, timeAgo } from '../lib/utils'

export default function Documents() {
  const { profile } = useAuth()
  const [docs, setDocs] = useState<DocumentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [classFilter, setClassFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [signedOnly, setSignedOnly] = useState(false)

  useEffect(() => {
    let active = true
    fetchDocuments()
      .then((rows) => {
        if (active) setDocs(rows)
      })
      .catch((err) => {
        if (active) setError(errorMessage(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return docs.filter((d) => {
      if (q) {
        const hay = `${d.title} ${d.document_number} ${d.case_number} ${d.case_title} ${d.file_name ?? ''} ${d.document_type}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      if (typeFilter !== 'All' && d.document_type !== typeFilter) return false
      if (classFilter !== 'All' && d.confidentiality_level !== Number(classFilter)) return false
      if (statusFilter !== 'All' && d.case_status !== statusFilter) return false
      if (signedOnly && d.current_version_signature_count === 0) return false
      return true
    })
  }, [docs, search, typeFilter, classFilter, statusFilter, signedOnly])

  const isPublic = profile?.role === 'public'
  const canUpload = UPLOAD_ROLES.includes(profile?.role ?? 'public')
  const totalBytes = filtered.reduce((sum, d) => sum + (d.file_size_bytes ?? 0), 0)

  const clearFilters = () => {
    setSearch('')
    setTypeFilter('All')
    setClassFilter('All')
    setStatusFilter('All')
    setSignedOnly(false)
  }

  return (
    <>
      <PageHeader
        title={isPublic ? 'Published records' : 'Document Vault'}
        subtitle={
          isPublic
            ? 'Judgments and legal notices published for public reference.'
            : 'All documents your role, clearance level and case memberships allow you to open.'
        }
        actions={
          canUpload ? (
            <Link to="/app/upload" className="btn btn-primary">
              <Upload size={16} /> Upload document
            </Link>
          ) : undefined
        }
      />

      {error && <div className="alert alert-error mb-2">{error}</div>}

      <div className="card mb-2">
        <div className="filter-row">
          <label className="field grow">
            <span className="field-label">Search</span>
            <div className="input-icon-wrap">
              <Search size={15} />
              <input
                className="input"
                placeholder="Title, document number, case number..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </label>
          <label className="field">
            <span className="field-label">Document type</span>
            <select className="input" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option>All</option>
              {DOCUMENT_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Classification</span>
            <select className="input" value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
              <option>All</option>
              {CLASSIFICATIONS.filter((c) => c.level <= (profile?.clearance_level ?? 1) || profile?.role === 'admin').map((c) => (
                <option key={c.level} value={c.level}>
                  L{c.level} {c.label}
                </option>
              ))}
            </select>
          </label>
          {!isPublic && (
            <label className="field">
              <span className="field-label">Case status</span>
              <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="All">All</option>
                {Object.entries(CASE_STATUS_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button type="button" className="btn btn-ghost" onClick={clearFilters} title="Clear filters">
            <Filter size={15} /> Clear
          </button>
        </div>
        {!isPublic && (
          <label className="checkbox-row" style={{ paddingBottom: 0 }}>
            <input type="checkbox" checked={signedOnly} onChange={(e) => setSignedOnly(e.target.checked)} />
            <span>Show only documents whose current version is digitally signed</span>
          </label>
        )}
      </div>

      <div className="flex items-center justify-between wrap gap-1 mb-1">
        <span className="text-sm text-muted">
          <strong style={{ color: 'var(--text)' }}>{filtered.length}</strong> of {docs.length} documents ·{' '}
          {formatBytes(totalBytes)}
        </span>
      </div>

      <div className="card flush">
        {loading ? (
          <Spinner label="Loading the vault..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<FileText size={22} />}
            title={docs.length === 0 ? 'No documents available' : 'No documents match these filters'}
            text={
              docs.length === 0
                ? isPublic
                  ? 'No public records have been published yet. Check back later.'
                  : 'Upload a document or wait for a case team to share records with you.'
                : 'Try a different search term or clear the filters.'
            }
            action={
              docs.length > 0 ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : canUpload ? (
                <Link to="/app/upload" className="btn btn-primary btn-sm">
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
                  {!isPublic && <th>Case</th>}
                  <th>Type</th>
                  <th>Classification</th>
                  <th>Version</th>
                  <th>Integrity</th>
                  <th>Updated</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <Link
                        to={`/app/documents/${d.id}`}
                        className="doc-title-cell"
                        style={{ color: 'inherit', textDecoration: 'none' }}
                      >
                        <span className="dt-icon">
                          <FileText size={16} />
                        </span>
                        <span style={{ minWidth: 0 }}>
                          <span className="cell-main">{d.title}</span>
                          <span className="cell-sub" style={{ display: 'block' }}>
                            {d.document_number} · {formatBytes(d.file_size_bytes)}
                            {d.is_public ? ' · Public' : ''}
                          </span>
                        </span>
                      </Link>
                    </td>
                    {!isPublic && (
                      <td>
                        <Link to={`/app/cases/${d.case_id}`} className="cell-mono">
                          {d.case_number}
                        </Link>
                        <div className="cell-sub">{d.case_title}</div>
                      </td>
                    )}
                    <td>{d.document_type}</td>
                    <td>
                      <ClassificationBadge level={d.confidentiality_level} />
                    </td>
                    <td>
                      v{d.current_version}
                      {d.version_count > 1 && <div className="cell-sub">{d.version_count} versions</div>}
                    </td>
                    <td>
                      <div className="chips">
                        {d.current_version_signature_count > 0 ? (
                          <span className="badge badge-green">
                            <PenLine size={11} /> Signed
                          </span>
                        ) : (
                          <span className="badge badge-slate">Unsigned</span>
                        )}
                        {d.is_locked && (
                          <span className="badge badge-amber">
                            <Lock size={11} /> Locked
                          </span>
                        )}
                      </div>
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
    </>
  )
}
