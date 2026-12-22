import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  History,
  Link2,
  ScrollText,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { Badge, EmptyState, Field, PageHeader, Spinner, useToast } from '../components/ui'
import { fetchAuditLogs, verifyAuditChain } from '../lib/api'
import { useAuth } from '../lib/auth'
import { ACTIONS } from '../lib/constants'
import type { AuditRow, ChainVerification } from '../lib/types'
import { actionLabel, detailPairs, errorMessage, formatDate, roleLabel, shortHash } from '../lib/utils'

const PAGE_SIZE = 50

function actionTone(action: string): 'green' | 'amber' | 'red' | 'blue' | 'violet' | 'slate' | 'cyan' | 'gold' {
  if (action.includes('DELETED') || action.includes('REVOKED') || action.includes('REJECTED') || action.includes('SUSPENDED')) return 'red'
  if (action.includes('SIGNED') || action.includes('APPROVED') || action.includes('UPLOADED') || action.includes('TRANSFERRED')) return 'green'
  if (action.includes('SHARED')) return 'cyan'
  if (action.startsWith('USER') || action.includes('MEMBER')) return 'violet'
  if (action.startsWith('CASE')) return 'blue'
  return 'slate'
}

export default function Audit() {
  const { profile } = useAuth()
  const { toast } = useToast()
  const [logs, setLogs] = useState<AuditRow[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [actionFilter, setActionFilter] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [verification, setVerification] = useState<ChainVerification | null>(null)
  const [verifying, setVerifying] = useState(false)

  const load = useCallback(
    async (offset: number, action: string, searchText: string) => {
      return fetchAuditLogs({
        limit: PAGE_SIZE,
        offset,
        action: action || undefined,
        search: searchText || undefined,
      })
    },
    [],
  )

  useEffect(() => {
    if (profile?.role === 'public') return
    let active = true
    setLoading(true)
    setError('')
    load(0, actionFilter, search)
      .then((rows) => {
        if (!active) return
        setLogs(rows)
        setHasMore(rows.length === PAGE_SIZE)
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
  }, [actionFilter, search, load, profile?.role])

  if (profile?.role === 'public') return <Navigate to="/app" replace />

  const loadMore = async () => {
    setLoadingMore(true)
    try {
      const rows = await load(logs.length, actionFilter, search)
      setLogs((prev) => [...prev, ...rows])
      setHasMore(rows.length === PAGE_SIZE)
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setLoadingMore(false)
    }
  }

  const runVerification = async () => {
    setVerifying(true)
    try {
      const result = await verifyAuditChain()
      setVerification(result)
      if (result.is_valid) {
        toast(`Audit chain valid. ${result.total_entries} entries verified.`, 'success')
      } else {
        toast(`Audit chain break detected at entry #${result.broken_at}.`, 'error')
      }
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setVerifying(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Audit Trail"
        subtitle="Every document, case, evidence and account action is appended to a hash-chained log. Each entry stores the hash of the previous entry, so changing history breaks the chain."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => void runVerification()} disabled={verifying}>
            <ShieldCheck size={16} /> {verifying ? 'Verifying chain...' : 'Verify audit chain'}
          </button>
        }
      />

      {verification && (
        <div className={`alert ${verification.is_valid ? 'alert-success' : 'alert-error'} mb-2`}>
          {verification.is_valid ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          <div>
            {verification.is_valid ? (
              <>
                <strong>Chain intact.</strong> {verification.verified_entries} of {verification.total_entries} entries
                verified. No gaps or altered entries were found.
              </>
            ) : (
              <>
                <strong>Chain broken at entry #{verification.broken_at}.</strong> The entry hash does not match its
                content and previous hash. Investigate immediately.
              </>
            )}
            <div className="text-sm" style={{ opacity: 0.85 }}>
              Checked {formatDate(verification.checked_at, true)}
            </div>
          </div>
        </div>
      )}

      {error && <div className="alert alert-error mb-2">{error}</div>}

      <div className="card mb-2">
        <div className="filter-row">
          <label className="field grow">
            <span className="field-label">Search</span>
            <div className="input-icon-wrap">
              <Search size={15} />
              <input
                className="input"
                placeholder="Actor name, action or details..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setSearch(searchInput.trim())
                }}
              />
            </div>
          </label>
          <label className="field" style={{ flex: '0 1 230px' }}>
            <span className="field-label">Action</span>
            <select className="input" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}>
              <option value="">All actions</option>
              {ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {actionLabel(a)}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn btn-secondary" onClick={() => setSearch(searchInput.trim())}>
            Apply
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setSearchInput('')
              setSearch('')
              setActionFilter('')
            }}
          >
            Reset
          </button>
        </div>
      </div>

      <div className="card flush">
        {loading ? (
          <Spinner label="Loading the audit trail..." />
        ) : logs.length === 0 ? (
          <EmptyState
            icon={<ScrollText size={22} />}
            title="No audit entries"
            text="No actions match these filters. Entries appear here as soon as documents, cases or accounts change."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Actor</th>
                    <th>Action</th>
                    <th>Details</th>
                    <th>Entry hash</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((a) => {
                    const pairs = detailPairs(a.details)
                    const isOpen = expanded === a.id
                    return (
                      <>
                        <tr key={a.id}>
                          <td className="text-muted" style={{ whiteSpace: 'nowrap' }}>
                            {formatDate(a.created_at, true)}
                            <div className="cell-sub">#{a.id}</div>
                          </td>
                          <td>
                            <div className="cell-main">{a.actor_name}</div>
                            <div className="cell-sub">{a.actor_role ? roleLabel(a.actor_role) : 'System'}</div>
                          </td>
                          <td>
                            <Badge tone={actionTone(a.action)}>{actionLabel(a.action)}</Badge>
                            {a.entity_type && <div className="cell-sub">{a.entity_type}</div>}
                          </td>
                          <td style={{ maxWidth: 360 }}>
                            {pairs.length === 0 ? (
                              <span className="text-muted">-</span>
                            ) : (
                              <div className="chips">
                                {pairs.slice(0, 3).map((p) => (
                                  <span className="chip" key={p.label}>
                                    {p.label}: {p.value}
                                  </span>
                                ))}
                                {pairs.length > 3 && <span className="chip">+{pairs.length - 3} more</span>}
                              </div>
                            )}
                          </td>
                          <td>
                            <span className="chip" title={a.entry_hash}>
                              {shortHash(a.entry_hash, 14)}
                            </span>
                          </td>
                          <td className="right">
                            <button
                              type="button"
                              className="btn-icon"
                              onClick={() => setExpanded(isOpen ? null : a.id)}
                              aria-label="Show entry details"
                            >
                              <ChevronDown size={16} style={{ transform: isOpen ? 'rotate(180deg)' : 'none' }} />
                            </button>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr key={`${a.id}-details`}>
                            <td colSpan={6} style={{ background: 'rgba(8,14,28,0.55)' }}>
                              <div className="meta-grid">
                                <div className="meta-item">
                                  <div className="meta-label">Previous hash</div>
                                  <div className="hash-box">{a.prev_hash ?? 'GENESIS'}</div>
                                </div>
                                <div className="meta-item">
                                  <div className="meta-label">Entry hash</div>
                                  <div className="hash-box">{a.entry_hash}</div>
                                </div>
                                <div className="meta-item" style={{ gridColumn: '1 / -1' }}>
                                  <div className="meta-label">Details</div>
                                  <pre className="code-block">{JSON.stringify(a.details, null, 2)}</pre>
                                </div>
                                <div className="meta-item">
                                  <div className="meta-label">Entity</div>
                                  <div className="meta-value mono">
                                    {a.entity_type ?? '-'} {a.entity_id ? `· ${a.entity_id}` : ''}
                                  </div>
                                </div>
                                <div className="meta-item">
                                  <div className="meta-label">Linked records</div>
                                  <div className="meta-value mono">
                                    {a.case_id ? `case ${a.case_id}` : 'no case'}
                                    {a.document_id ? ` · document ${a.document_id}` : ''}
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {hasMore && (
              <div style={{ textAlign: 'center', padding: 16 }}>
                <button type="button" className="btn btn-secondary" onClick={() => void loadMore()} disabled={loadingMore}>
                  {loadingMore ? 'Loading...' : 'Load more entries'}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <div className="card mt-2">
        <div className="flex items-start gap-1">
          <Link2 size={17} style={{ color: 'var(--muted)', marginTop: 3 }} />
          <div className="text-sm text-muted">
            <strong style={{ color: 'var(--text)' }}>How the chain works: </strong>
            entry_hash = SHA-256(previous_hash | action | actor | entity | details | timestamp). New entries take a
            transaction-level lock, so two writes can never fork the chain. Append-only rules block update and delete
            for every application user.
          </div>
        </div>
        <div className="flex items-center gap-1 mt-2 text-sm text-muted">
          <History size={14} /> Showing {logs.length} entries, newest first.
        </div>
      </div>
    </>
  )
}
