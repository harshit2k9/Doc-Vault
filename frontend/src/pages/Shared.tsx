import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Clock, FileText, Share2, ShieldOff, Trash2 } from 'lucide-react'
import { ClassificationBadge, EmptyState, Modal, PageHeader, Spinner, Tabs, useToast } from '../components/ui'
import { fetchDocuments, fetchMyShares, revokeShare } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { DocumentRow, ShareRow } from '../lib/types'
import { errorMessage, formatDate, timeAgo } from '../lib/utils'

export default function Shared() {
  const { profile } = useAuth()
  const { toast } = useToast()
  const [tab, setTab] = useState('incoming')
  const [incoming, setIncoming] = useState<DocumentRow[]>([])
  const [outgoing, setOutgoing] = useState<ShareRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toRevoke, setToRevoke] = useState<ShareRow | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!profile) return
    setError('')
    try {
      const [docs, shares] = await Promise.all([fetchDocuments(), fetchMyShares(profile.id)])
      setIncoming(docs.filter((d) => d.shared_with_me))
      setOutgoing(shares)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [profile])

  useEffect(() => {
    void load()
  }, [load])

  if (profile?.role === 'public') return <Navigate to="/app" replace />

  const confirmRevoke = async () => {
    if (!toRevoke) return
    setBusy(true)
    try {
      await revokeShare(toRevoke.id)
      toast('Share revoked. The recipient can no longer open the document.', 'success')
      setToRevoke(null)
      await load()
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  const shareStatus = (s: ShareRow) => {
    if (s.revoked_at) return { label: 'Revoked', cls: 'badge-slate' }
    if (s.expires_at && new Date(s.expires_at).getTime() < Date.now()) return { label: 'Expired', cls: 'badge-slate' }
    return { label: 'Active', cls: 'badge-green' }
  }

  return (
    <>
      <PageHeader
        title="Shared documents"
        subtitle="Documents shared across departments or with specific officers, plus every share you created."
      />

      {error && <div className="alert alert-error mb-2">{error}</div>}

      <Tabs
        tabs={[
          { id: 'incoming', label: 'Shared with me', count: incoming.length },
          { id: 'outgoing', label: 'Shares I created', count: outgoing.length },
        ]}
        active={tab}
        onChange={setTab}
      />

      {loading ? (
        <Spinner label="Loading shares..." />
      ) : tab === 'incoming' ? (
        <div className="card flush">
          {incoming.length === 0 ? (
            <EmptyState
              icon={<Share2 size={22} />}
              title="Nothing shared with you yet"
              text="When another department or officer shares a document with your unit or your account, it appears here."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Document</th>
                    <th>Case</th>
                    <th>Type</th>
                    <th>Class</th>
                    <th>Access</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {incoming.map((d) => (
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
                          <span>
                            <span className="cell-main">{d.title}</span>
                            <span className="cell-sub" style={{ display: 'block' }}>
                              {d.document_number} · v{d.current_version}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td>
                        <span className="cell-mono">{d.case_number}</span>
                        <div className="cell-sub">{d.case_title}</div>
                      </td>
                      <td>{d.document_type}</td>
                      <td>
                        <ClassificationBadge level={d.confidentiality_level} />
                      </td>
                      <td>
                        <span className={`badge ${d.shared_with_me_download ? 'badge-green' : 'badge-blue'}`}>
                          {d.shared_with_me_download ? 'View & download' : 'View only'}
                        </span>
                        <div className="cell-sub">
                          {d.active_share_count} active share{d.active_share_count === 1 ? '' : 's'}
                        </div>
                      </td>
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
      ) : (
        <div className="card flush">
          {outgoing.length === 0 ? (
            <EmptyState
              icon={<Share2 size={22} />}
              title="You have not shared any document yet"
              text="Open a document you can access and use the Share action to give a department or an officer access."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Document</th>
                    <th>Shared with</th>
                    <th>Access</th>
                    <th>Status</th>
                    <th>Expires</th>
                    <th>Created</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {outgoing.map((s) => {
                    const st = shareStatus(s)
                    const active = st.label === 'Active'
                    return (
                      <tr key={s.id}>
                        <td>
                          <Link to={`/app/documents/${s.document_id}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                            <span className="cell-main">{s.document_title ?? 'Document'}</span>
                            <span className="cell-sub" style={{ display: 'block' }}>
                              {s.document_number ?? s.document_id.slice(0, 8)}
                            </span>
                          </Link>
                        </td>
                        <td>
                          <span className="share-target">
                            {s.target_department_name ? (
                              <>
                                <span className="badge badge-blue">Dept</span> {s.target_department_name}
                                {s.target_department_code ? ` (${s.target_department_code})` : ''}
                              </>
                            ) : (
                              <>
                                <span className="badge badge-violet">Officer</span> {s.target_user_name ?? 'User'}
                              </>
                            )}
                          </span>
                          {s.reason && <div className="cell-sub">{s.reason}</div>}
                        </td>
                        <td>
                          <span className={`badge ${s.access_level === 'download' ? 'badge-green' : 'badge-blue'}`}>
                            {s.access_level === 'download' ? 'View & download' : 'View only'}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${st.cls}`}>{st.label}</span>
                        </td>
                        <td className="text-muted">
                          {s.expires_at ? (
                            <span className="share-target">
                              <Clock size={13} /> {formatDate(s.expires_at, true)}
                            </span>
                          ) : (
                            'Never'
                          )}
                        </td>
                        <td className="text-muted">{timeAgo(s.created_at)}</td>
                        <td className="right">
                          {active ? (
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => setToRevoke(s)}>
                              <ShieldOff size={14} /> Revoke
                            </button>
                          ) : (
                            <span className="text-muted text-sm">-</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal
        open={Boolean(toRevoke)}
        onClose={() => setToRevoke(null)}
        title="Revoke this share?"
        subtitle={toRevoke?.document_title ?? undefined}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setToRevoke(null)} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void confirmRevoke()} disabled={busy}>
              {busy ? 'Revoking...' : 'Revoke access'}
            </button>
          </>
        }
      >
        <p className="text-sm text-muted">
          {toRevoke?.target_department_name
            ? `All officers in ${toRevoke.target_department_name} will lose access granted by this share.`
            : `${toRevoke?.target_user_name ?? 'The recipient'} will lose access granted by this share.`}{' '}
          The revocation is written to the audit trail. Existing downloaded copies cannot be recalled.
        </p>
        <div className="flex items-center gap-1 mt-2 text-sm text-muted">
          <Trash2 size={14} /> Access is removed immediately for new requests.
        </div>
      </Modal>
    </>
  )
}
