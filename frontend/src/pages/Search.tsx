import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { FileText, Search as SearchIcon, SlidersHorizontal } from 'lucide-react'
import { ClassificationBadge, EmptyState, PageHeader, Spinner } from '../components/ui'
import { searchDocuments } from '../lib/api'
import { useAuth } from '../lib/auth'
import { CASE_STATUS_LABEL, CLASSIFICATIONS, DOCUMENT_TYPES } from '../lib/constants'
import type { DocumentRow } from '../lib/types'
import { errorMessage, formatDate, formatBytes, timeAgo } from '../lib/utils'

export default function SearchPage() {
  const { profile } = useAuth()
  const isPublic = profile?.role === 'public'

  const [text, setText] = useState('')
  const [type, setType] = useState('')
  const [classification, setClassification] = useState('')
  const [caseStatus, setCaseStatus] = useState('')
  const [results, setResults] = useState<DocumentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastQuery, setLastQuery] = useState('')

  const runSearch = async (params?: { text?: string; type?: string; classification?: string; caseStatus?: string }) => {
    setLoading(true)
    setError('')
    try {
      const rows = await searchDocuments({
        text: params?.text ?? text,
        documentType: params?.type ?? type,
        classification: Number(params?.classification ?? classification) || undefined,
        caseStatus: params?.caseStatus ?? caseStatus,
        limit: 100,
      })
      setResults(rows)
      setLastQuery((params?.text ?? text).trim())
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void runSearch({ text: '', type: '', classification: '', caseStatus: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void runSearch()
  }

  const clearAll = () => {
    setText('')
    setType('')
    setClassification('')
    setCaseStatus('')
    void runSearch({ text: '', type: '', classification: '', caseStatus: '' })
  }

  return (
    <>
      <PageHeader
        title="Search the vault"
        subtitle={
          isPublic
            ? 'Search published judgments and legal notices by title, type, case or keyword.'
            : 'Search across titles, descriptions, document numbers, case numbers, file names and SHA-256 hashes. Results never include records outside your access.'
        }
      />

      <div className="card mb-2">
        <form onSubmit={onSubmit}>
          <div className="search-hero">
            <div className="input-icon-wrap">
              <SearchIcon size={17} />
              <input
                className="input"
                style={{ padding: '13px 14px 13px 40px', fontSize: 15 }}
                placeholder="Search by title, document number, case number, keyword or hash..."
                value={text}
                onChange={(e) => setText(e.target.value)}
                autoFocus
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              <SearchIcon size={16} /> Search
            </button>
          </div>
          <div className="filter-row mt-2">
            <label className="field">
              <span className="field-label">Document type</span>
              <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">All types</option>
                {DOCUMENT_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Classification</span>
              <select className="input" value={classification} onChange={(e) => setClassification(e.target.value)}>
                <option value="">All levels</option>
                {CLASSIFICATIONS.map((c) => (
                  <option key={c.level} value={c.level}>
                    L{c.level} {c.label}
                  </option>
                ))}
              </select>
            </label>
            {!isPublic && (
              <label className="field">
                <span className="field-label">Case status</span>
                <select className="input" value={caseStatus} onChange={(e) => setCaseStatus(e.target.value)}>
                  <option value="">Any status</option>
                  {Object.entries(CASE_STATUS_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button type="button" className="btn btn-ghost" onClick={clearAll}>
              <SlidersHorizontal size={15} /> Reset
            </button>
          </div>
        </form>
      </div>

      {error && <div className="alert alert-error mb-2">{error}</div>}

      <div className="flex items-center justify-between wrap gap-1 mb-1">
        <span className="text-sm text-muted">
          {loading ? (
            'Searching...'
          ) : (
            <>
              <strong style={{ color: 'var(--text)' }}>{results.length}</strong> result
              {results.length === 1 ? '' : 's'}
              {lastQuery ? ` for “${lastQuery}”` : ' in your accessible records'}
            </>
          )}
        </span>
      </div>

      <div className="card flush">
        {loading ? (
          <Spinner label="Searching the vault..." />
        ) : results.length === 0 ? (
          <EmptyState
            icon={<FileText size={22} />}
            title="No documents found"
            text="Try fewer words, a different spelling, or reset the filters. Only records inside your access scope are searched."
            action={
              <button type="button" className="btn btn-secondary btn-sm" onClick={clearAll}>
                Reset search
              </button>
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
                  <th>Class</th>
                  <th>File</th>
                  <th>Updated</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {results.map((d) => (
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
                            {d.document_number} · v{d.current_version}
                          </span>
                        </span>
                      </Link>
                    </td>
                    {!isPublic && (
                      <td>
                        <span className="cell-mono">{d.case_number}</span>
                        <div className="cell-sub">{d.case_title}</div>
                      </td>
                    )}
                    <td>{d.document_type}</td>
                    <td>
                      <ClassificationBadge level={d.confidentiality_level} />
                    </td>
                    <td>
                      <div className="cell-main" style={{ fontWeight: 500 }}>
                        {d.file_name ?? '-'}
                      </div>
                      <div className="cell-sub">
                        {formatBytes(d.file_size_bytes)} · {formatDate(d.version_uploaded_at)}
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
