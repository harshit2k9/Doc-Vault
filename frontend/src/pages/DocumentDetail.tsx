import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  History,
  Lock,
  PenLine,
  RefreshCw,
  Share2,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  XCircle,
} from 'lucide-react'
import {
  Alert,
  Badge,
  ClassificationBadge,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Spinner,
  Tabs,
  useToast,
} from '../components/ui'
import {
  createShare,
  deleteDocument,
  downloadFileHash,
  fetchAuditLogs,
  fetchCase,
  fetchDepartments,
  fetchDocument,
  fetchShares,
  fetchSignatures,
  fetchStaffProfiles,
  fetchVersions,
  getSignedUrl,
  logActivity,
  revokeShare,
  signVersion,
  updateDocument,
  uploadNewVersion,
  verifyIntegrity,
  type UploadStage,
} from '../lib/api'
import { useAuth } from '../lib/auth'
import { CLASSIFICATIONS, DOCUMENT_TYPES, UPLOAD_ROLES } from '../lib/constants'
import type {
  AuditRow,
  CaseRow,
  Department,
  DocumentRow,
  DocumentVersion,
  IntegrityResult,
  ShareRow,
  SignatureRow,
  StaffProfile,
} from '../lib/types'
import {
  actionLabel,
  detailPairs,
  errorMessage,
  formatBytes,
  formatDate,
  roleLabel,
  shortHash,
  timeAgo,
} from '../lib/utils'

interface FileCheck {
  status: 'match' | 'mismatch' | 'error'
  actual: string | null
}

export default function DocumentDetail() {
  const { docId = '' } = useParams()
  const { profile } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const role = profile?.role ?? 'public'
  const isStaff = role !== 'public'

  const [doc, setDoc] = useState<DocumentRow | null>(null)
  const [caseRow, setCaseRow] = useState<CaseRow | null>(null)
  const [versions, setVersions] = useState<DocumentVersion[]>([])
  const [signatures, setSignatures] = useState<SignatureRow[]>([])
  const [shares, setShares] = useState<ShareRow[]>([])
  const [audit, setAudit] = useState<AuditRow[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [staff, setStaff] = useState<StaffProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('preview')

  const [signedUrl, setSignedUrl] = useState('')
  const [previewText, setPreviewText] = useState('')
  const [previewError, setPreviewError] = useState('')
  const [previewNonce, setPreviewNonce] = useState(0)

  const [verifying, setVerifying] = useState(false)
  const [integrity, setIntegrity] = useState<IntegrityResult | null>(null)
  const [fileCheck, setFileCheck] = useState<FileCheck | null>(null)

  const [signingId, setSigningId] = useState('')

  // modals
  const [showVersion, setShowVersion] = useState(false)
  const [versionFile, setVersionFile] = useState<File | null>(null)
  const [versionNotes, setVersionNotes] = useState('')
  const [versionBusy, setVersionBusy] = useState(false)
  const [versionStage, setVersionStage] = useState<UploadStage | null>(null)
  const [versionError, setVersionError] = useState('')

  const [showShare, setShowShare] = useState(false)
  const [shareTarget, setShareTarget] = useState<'department' | 'officer'>('department')
  const [shareDept, setShareDept] = useState('')
  const [shareUser, setShareUser] = useState('')
  const [shareAccess, setShareAccess] = useState<'view' | 'download'>('view')
  const [shareReason, setShareReason] = useState('')
  const [shareExpiry, setShareExpiry] = useState('')
  const [shareBusy, setShareBusy] = useState(false)
  const [shareError, setShareError] = useState('')
  const [shareToRevoke, setShareToRevoke] = useState<ShareRow | null>(null)

  const [showEdit, setShowEdit] = useState(false)
  const [editForm, setEditForm] = useState({
    title: '',
    description: '',
    document_type: 'Evidence',
    confidentiality_level: 2,
    is_public: false,
  })
  const [editBusy, setEditBusy] = useState(false)

  const [showDelete, setShowDelete] = useState(false)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const loggedView = useRef<string>('')

  const refresh = useCallback(async () => {
    const d = await fetchDocument(docId)
    setDoc(d)
    if (!d) return
    const [v, s, sh, a] = await Promise.all([
      fetchVersions(docId),
      fetchSignatures(docId),
      fetchShares(docId),
      fetchAuditLogs({ documentId: docId, limit: 100 }),
    ])
    setVersions(v)
    setSignatures(s)
    setShares(sh)
    setAudit(a)
  }, [docId])

  useEffect(() => {
    let active = true
    const load = async () => {
      setError('')
      try {
        const d = await fetchDocument(docId)
        if (!active) return
        if (!d) {
          setDoc(null)
          setLoading(false)
          return
        }
        setDoc(d)
        const [v, s, sh, a, c, deps, people] = await Promise.all([
          fetchVersions(docId),
          fetchSignatures(docId),
          fetchShares(docId),
          fetchAuditLogs({ documentId: docId, limit: 100 }),
          fetchCase(d.case_id).catch(() => null),
          fetchDepartments().catch(() => [] as Department[]),
          fetchStaffProfiles().catch(() => [] as StaffProfile[]),
        ])
        if (!active) return
        setVersions(v)
        setSignatures(s)
        setShares(sh)
        setAudit(a)
        setCaseRow(c)
        setDepartments(deps)
        setStaff(people)
        setEditForm({
          title: d.title,
          description: d.description ?? '',
          document_type: d.document_type,
          confidentiality_level: d.confidentiality_level,
          is_public: d.is_public,
        })
        if (loggedView.current !== d.id) {
          loggedView.current = d.id
          void logActivity('DOCUMENT_VIEWED', {
            entityType: 'document',
            entityId: d.id,
            caseId: d.case_id,
            documentId: d.id,
            details: { document_number: d.document_number, version: d.current_version },
          })
        }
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
  }, [docId])

  // signed preview URL
  useEffect(() => {
    let active = true
    setSignedUrl('')
    setPreviewError('')
    setPreviewText('')
    if (!doc?.storage_path) return
    const mime = (doc.file_mime_type ?? '').toLowerCase()
    getSignedUrl(doc.storage_path)
      .then(async (url) => {
        if (!active) return
        setSignedUrl(url)
        if (mime.startsWith('text/') || mime.includes('json') || mime.includes('xml') || mime.includes('csv')) {
          try {
            const res = await fetch(url)
            const text = await res.text()
            if (active) setPreviewText(text.slice(0, 200000))
          } catch {
            /* ignore text preview errors */
          }
        }
      })
      .catch((err) => {
        if (active) setPreviewError(errorMessage(err))
      })
    return () => {
      active = false
    }
  }, [doc?.id, doc?.storage_path, previewNonce])

  const canUploadVersion = useMemo(() => {
    if (!doc || !profile || !caseRow) return false
    if (!UPLOAD_ROLES.includes(role) || doc.is_locked || caseRow.status === 'closed') return false
    return (
      role === 'admin' ||
      caseRow.lead_investigator_id === profile.id ||
      caseRow.is_my_case ||
      ((role === 'io' || role === 'inspector') && caseRow.department_id === profile.department_id)
    )
  }, [doc, profile, caseRow, role])

  const canDownload = useMemo(() => {
    if (!doc) return false
    if (role === 'admin' || caseRow) return true
    if (role === 'public') return doc.is_public
    return Boolean(doc.shared_with_me && doc.shared_with_me_download)
  }, [doc, role, caseRow])

  const currentSignatures = useMemo(
    () => signatures.filter((s) => s.version_id === doc?.version_id),
    [signatures, doc?.version_id],
  )
  const mySignatureOnCurrent = currentSignatures.some((s) => s.signer_id === profile?.id)

  if (loading) return <Spinner label="Opening the secure viewer..." />

  if (!doc) {
    return (
      <div className="card">
        <EmptyState
          icon={<FileText size={22} />}
          title="Document not available"
          text="This document does not exist, or your role, clearance level and case access do not allow you to view it. If you believe this is a mistake, ask the case lead to share it with your unit."
          action={
            <Link to="/app/documents" className="btn btn-primary btn-sm">
              <ArrowLeft size={15} /> Back to documents
            </Link>
          }
        />
      </div>
    )
  }

  const mime = (doc.file_mime_type ?? '').toLowerCase()
  const isImage = mime.startsWith('image/')
  const isPdf = mime === 'application/pdf'
  const isText = mime.startsWith('text/') || mime.includes('json') || mime.includes('xml') || mime.includes('csv')
  const maxClass = role === 'admin' ? 5 : Math.min(5, profile?.clearance_level ?? doc.confidentiality_level)

  const downloadVersion = async (version: { storage_path: string; file_name: string; version_number?: number }) => {
    try {
      const url = await getSignedUrl(version.storage_path, version.file_name)
      const a = document.createElement('a')
      a.href = url
      a.download = version.file_name
      a.rel = 'noopener'
      document.body.appendChild(a)
      a.click()
      a.remove()
      void logActivity('DOCUMENT_DOWNLOADED', {
        entityType: 'document',
        entityId: doc.id,
        caseId: doc.case_id,
        documentId: doc.id,
        details: { document_number: doc.document_number, version: version.version_number ?? doc.current_version, file_name: version.file_name },
      })
      toast('Secure download started. The link expires in 5 minutes.', 'success')
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }

  const signVersionAction = async (versionId: string) => {
    setSigningId(versionId)
    try {
      await signVersion(versionId)
      toast('Document signed. The signature is bound to the file checksum, your identity and the signing time.', 'success')
      await refresh()
      if (integrity) {
        setIntegrity(null)
        setFileCheck(null)
      }
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setSigningId('')
    }
  }

  const runVerify = async () => {
    setVerifying(true)
    setIntegrity(null)
    setFileCheck(null)
    try {
      const result = await verifyIntegrity(docId)
      setIntegrity(result)
      if (doc.storage_path) {
        try {
          const freshUrl = await getSignedUrl(doc.storage_path)
          const actual = await downloadFileHash(freshUrl)
          setFileCheck({ status: actual === result.sha256_checksum ? 'match' : 'mismatch', actual })
        } catch {
          setFileCheck({ status: 'error', actual: null })
        }
      } else {
        setFileCheck({ status: 'error', actual: null })
      }
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setVerifying(false)
    }
  }

  const submitVersion = async () => {
    if (!versionFile) {
      setVersionError('Choose a file for the new version.')
      return
    }
    setVersionError('')
    setVersionBusy(true)
    setVersionStage({ stage: 'hashing', percent: 5 })
    try {
      await uploadNewVersion(
        {
          documentId: doc.id,
          caseId: doc.case_id,
          currentVersion: doc.current_version,
          notes: versionNotes,
          file: versionFile,
        },
        setVersionStage,
      )
      toast(`Version ${doc.current_version + 1} uploaded and recorded in the audit trail.`, 'success')
      setShowVersion(false)
      setVersionFile(null)
      setVersionNotes('')
      await refresh()
    } catch (err) {
      setVersionError(errorMessage(err))
      setVersionStage(null)
    } finally {
      setVersionBusy(false)
    }
  }

  const openShare = () => {
    setShareError('')
    setShareTarget('department')
    setShareDept('')
    setShareUser('')
    setShareAccess('view')
    setShareReason('')
    setShareExpiry('')
    setShowShare(true)
  }

  const submitShare = async () => {
    setShareError('')
    if (shareTarget === 'department' && !shareDept) {
      setShareError('Select the department to share with.')
      return
    }
    if (shareTarget === 'officer' && !shareUser) {
      setShareError('Select the officer to share with.')
      return
    }
    setShareBusy(true)
    try {
      await createShare({
        document_id: doc.id,
        target_department_id: shareTarget === 'department' ? shareDept : null,
        target_user_id: shareTarget === 'officer' ? shareUser : null,
        access_level: shareAccess,
        reason: shareReason,
        expires_at: shareExpiry ? new Date(shareExpiry).toISOString() : null,
      })
      toast('Document shared. The recipient department or officer can now open it.', 'success')
      setShowShare(false)
      await refresh()
    } catch (err) {
      setShareError(errorMessage(err))
    } finally {
      setShareBusy(false)
    }
  }

  const confirmRevoke = async () => {
    if (!shareToRevoke) return
    try {
      await revokeShare(shareToRevoke.id)
      toast('Share revoked.', 'success')
      setShareToRevoke(null)
      await refresh()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }

  const toggleLock = async () => {
    try {
      await updateDocument(doc.id, { is_locked: !doc.is_locked })
      toast(doc.is_locked ? 'Document unlocked.' : 'Document locked. New versions are blocked until an administrator unlocks it.', 'success')
      await refresh()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }

  const submitEdit = async () => {
    if (editForm.title.trim().length < 2) {
      toast('Title is required.', 'error')
      return
    }
    if (editForm.is_public && editForm.confidentiality_level !== 1) {
      toast('Public documents must have confidentiality level 1.', 'error')
      return
    }
    setEditBusy(true)
    try {
      await updateDocument(doc.id, {
        title: editForm.title.trim(),
        description: editForm.description || null,
        document_type: editForm.document_type,
        confidentiality_level: editForm.confidentiality_level,
        is_public: editForm.is_public,
      })
      toast('Document metadata updated.', 'success')
      setShowEdit(false)
      await refresh()
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setEditBusy(false)
    }
  }

  const confirmDelete = async () => {
    setDeleteBusy(true)
    try {
      await deleteDocument({ id: doc.id, case_id: doc.case_id }, versions.map((v) => v.storage_path))
      toast('Document deleted. Audit history is preserved.', 'success')
      navigate('/app/documents', { replace: true })
    } catch (err) {
      toast(errorMessage(err), 'error')
      setDeleteBusy(false)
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
        title={doc.title}
        subtitle={`${doc.document_number} · ${doc.document_type}${doc.case_number ? ` · ${doc.case_number}` : ''}`}
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)}>
              <ArrowLeft size={15} /> Back
            </button>
            {canDownload && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  void downloadVersion({
                    storage_path: doc.storage_path ?? '',
                    file_name: doc.file_name ?? 'document',
                    version_number: doc.current_version,
                  })
                }
                disabled={!doc.storage_path}
              >
                <Download size={15} /> Download
              </button>
            )}
            {isStaff && (
              <button type="button" className="btn btn-soft" onClick={runVerify} disabled={verifying}>
                <ShieldCheck size={15} /> {verifying ? 'Verifying...' : 'Verify integrity'}
              </button>
            )}
            {isStaff && !mySignatureOnCurrent && doc.version_id && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void signVersionAction(doc.version_id as string)}
                disabled={signingId === doc.version_id}
              >
                <PenLine size={15} /> {signingId === doc.version_id ? 'Signing...' : 'Sign current version'}
              </button>
            )}
          </>
        }
      />

      {error && <Alert tone="error">{error}</Alert>}
      {doc.is_locked && (
        <div className="notice-strip locked">
          <Lock size={15} /> This document is locked. New versions cannot be uploaded until an administrator unlocks it.
        </div>
      )}
      {doc.shared_with_me && !caseRow && (
        <div className="notice-strip">
          <Share2 size={15} /> Shared with you or your department
          {doc.shared_with_me_download ? ' with view and download rights.' : ' for view only.'}
        </div>
      )}

      <div className="card mb-2">
        <div className="flex items-center gap-1 wrap mb-2">
          <ClassificationBadge level={doc.confidentiality_level} />
          <Badge tone="blue">v{doc.current_version}</Badge>
          {doc.is_public && <Badge tone="green">Public</Badge>}
          {doc.is_locked && (
            <Badge tone="amber">
              <Lock size={11} /> Locked
            </Badge>
          )}
          {currentSignatures.length > 0 ? (
            <Badge tone="green">
              <PenLine size={11} /> Signed on current version
            </Badge>
          ) : (
            <Badge tone="slate">Unsigned current version</Badge>
          )}
          {doc.active_share_count > 0 && <Badge tone="cyan">{doc.active_share_count} active share(s)</Badge>}
          <span className="text-sm text-muted" style={{ marginLeft: 'auto' }}>
            Updated {timeAgo(doc.updated_at)}
          </span>
        </div>

        <div className="meta-grid">
          <div className="meta-item">
            <div className="meta-label">Case</div>
            <div className="meta-value">
              {caseRow ? (
                <Link to={`/app/cases/${doc.case_id}`}>
                  {doc.case_number} · {doc.case_title}
                </Link>
              ) : (
                `${doc.case_number} · ${doc.case_title}`
              )}
            </div>
          </div>
          <div className="meta-item">
            <div className="meta-label">Document type</div>
            <div className="meta-value">{doc.document_type}</div>
          </div>
          <div className="meta-item">
            <div className="meta-label">File</div>
            <div className="meta-value">
              {doc.file_name ?? '-'} · {formatBytes(doc.file_size_bytes)}
            </div>
          </div>
          <div className="meta-item">
            <div className="meta-label">Uploaded</div>
            <div className="meta-value">
              {formatDate(doc.version_uploaded_at, true)}
              {doc.uploaded_by_name ? ` · ${doc.uploaded_by_name}` : ''}
            </div>
          </div>
          <div className="meta-item">
            <div className="meta-label">Created by</div>
            <div className="meta-value">
              {doc.created_by_name ?? 'System'} · {formatDate(doc.created_at)}
            </div>
          </div>
          <div className="meta-item">
            <div className="meta-label">Linked evidence</div>
            <div className="meta-value">{doc.evidence_number ?? 'None'}</div>
          </div>
        </div>
        {doc.description && (
          <p className="text-sm text-muted mt-2" style={{ color: 'var(--text-2)' }}>
            {doc.description}
          </p>
        )}
        <div className="mt-2">
          <div className="meta-label">SHA-256 checksum of current version</div>
          <div className="hash-box">{doc.sha256_checksum ?? 'Not available'}</div>
        </div>

        {isStaff && (canUploadVersion || role === 'admin' || doc.is_locked) && (
          <div className="flex gap-1 wrap mt-2">
            {canUploadVersion && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setVersionError('')
                  setVersionFile(null)
                  setVersionNotes('')
                  setVersionStage(null)
                  setShowVersion(true)
                }}
              >
                <Upload size={14} /> Upload new version
              </button>
            )}
            {isStaff && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={openShare}>
                <Share2 size={14} /> Share
              </button>
            )}
            {(canUploadVersion || role === 'admin') && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowEdit(true)}>
                <PenLine size={14} /> Edit metadata
              </button>
            )}
            {(canUploadVersion || role === 'admin') && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void toggleLock()}>
                {doc.is_locked ? <Unlock size={14} /> : <Lock size={14} />} {doc.is_locked ? 'Unlock' : 'Lock'}
              </button>
            )}
            {role === 'admin' && (
              <button type="button" className="btn btn-danger btn-sm" onClick={() => setShowDelete(true)}>
                <Trash2 size={14} /> Delete
              </button>
            )}
          </div>
        )}
      </div>

      <Tabs
        tabs={[
          { id: 'preview', label: 'Preview & Integrity' },
          { id: 'versions', label: 'Versions', count: versions.length },
          { id: 'signatures', label: 'Signatures', count: signatures.length },
          { id: 'shares', label: 'Shares', count: shares.length },
          { id: 'audit', label: 'Audit', count: audit.length },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'preview' && (
        <div className="stack">
          <div className="preview-box">
            <div className="preview-bar">
              <span>
                <Eye size={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> Secure preview ·{' '}
                {doc.file_name ?? 'file'} · v{doc.current_version}
              </span>
              <div className="flex gap-1 items-center">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreviewNonce((n) => n + 1)}>
                  <RefreshCw size={13} /> Refresh link
                </button>
                {signedUrl && (
                  <a href={signedUrl} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
                    Open in new tab
                  </a>
                )}
              </div>
            </div>
            {previewError ? (
              <div className="preview-fallback">
                <AlertTriangle size={26} />
                <h4>Preview not available</h4>
                <p className="text-sm">{previewError}</p>
                {canDownload && doc.storage_path && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      void downloadVersion({
                        storage_path: doc.storage_path as string,
                        file_name: doc.file_name ?? 'document',
                        version_number: doc.current_version,
                      })
                    }
                  >
                    <Download size={14} /> Download file
                  </button>
                )}
              </div>
            ) : !signedUrl ? (
              <div className="preview-fallback">
                <span className="spinner" />
                <p className="text-sm">Creating a short-lived signed link...</p>
              </div>
            ) : isImage ? (
              <img className="preview-image" src={signedUrl} alt={doc.title} />
            ) : isPdf ? (
              <iframe className="preview-frame" src={signedUrl} title={doc.title} />
            ) : isText ? (
              <pre className="preview-text">{previewText || 'Loading text preview...'}</pre>
            ) : (
              <div className="preview-fallback">
                <FileText size={30} />
                <h4>Preview is not available for this file type</h4>
                <p className="text-sm">
                  {doc.file_name} ({doc.file_mime_type})
                </p>
                {canDownload && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      void downloadVersion({
                        storage_path: doc.storage_path as string,
                        file_name: doc.file_name ?? 'document',
                        version_number: doc.current_version,
                      })
                    }
                  >
                    <Download size={14} /> Download to inspect
                  </button>
                )}
              </div>
            )}
          </div>

          {isStaff && (
            <div className="card">
              <div className="card-head">
                <div>
                  <div className="card-title">Integrity & signature verification</div>
                  <div className="card-sub">
                    Checks the signature records and recomputes the SHA-256 hash of the stored file in your browser.
                  </div>
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={runVerify} disabled={verifying}>
                  <ShieldCheck size={15} /> {verifying ? 'Verifying...' : 'Run verification'}
                </button>
              </div>

              {!integrity && !verifying && (
                <p className="text-sm text-muted">
                  No verification run yet. Click <strong>Run verification</strong> to check the current version (v
                  {doc.current_version}).
                </p>
              )}

              {integrity && (
                <div className="verify-panel">
                  <div className="verify-line ok">
                    <BadgeCheck size={16} />
                    <div>
                      <strong>
                        Version v{integrity.version_number} · {integrity.file_name}
                      </strong>
                      <div className="text-sm text-muted">Registered checksum ({formatDate(integrity.uploaded_at, true)}):</div>
                      <div className="hash-box mt-1">{integrity.sha256_checksum}</div>
                    </div>
                  </div>

                  {fileCheck?.status === 'match' && (
                    <div className="verify-line ok">
                      <CheckCircle2 size={16} />
                      <div>
                        <strong>File integrity verified</strong>
                        <div className="text-sm text-muted">
                          The stored file hashes to the same SHA-256 value as the vault record. The file was not altered.
                        </div>
                      </div>
                    </div>
                  )}
                  {fileCheck?.status === 'mismatch' && (
                    <div className="verify-line bad">
                      <XCircle size={16} />
                      <div>
                        <strong>File integrity mismatch</strong>
                        <div className="text-sm text-muted">
                          The stored file does not match the registered checksum. Treat this record as tampered and
                          report it to the administrator.
                        </div>
                        <div className="hash-box mt-1">Actual: {fileCheck.actual}</div>
                      </div>
                    </div>
                  )}
                  {fileCheck?.status === 'error' && (
                    <div className="verify-line warn">
                      <AlertTriangle size={16} />
                      <div>
                        <strong>File bytes could not be hashed in the browser</strong>
                        <div className="text-sm text-muted">
                          The registry and signature checks below are still valid. Use Download and compute the hash
                          locally if needed.
                        </div>
                      </div>
                    </div>
                  )}

                  {integrity.signatures.length === 0 ? (
                    <div className="verify-line warn">
                      <AlertTriangle size={16} />
                      <div>
                        <strong>Not digitally signed</strong>
                        <div className="text-sm text-muted">
                          No officer has signed the current version yet. An authorised officer can sign it from this
                          page.
                        </div>
                      </div>
                    </div>
                  ) : (
                    integrity.signatures.map((s) => (
                      <div className={`verify-line ${s.valid ? 'ok' : 'bad'}`} key={s.signature_id}>
                        {s.valid ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                        <div>
                          <strong>
                            {s.valid ? 'Signature valid' : 'Signature invalid'} · {s.signer_name}
                          </strong>
                          <div className="text-sm text-muted">
                            Signed {formatDate(s.signed_at, true)} · {s.valid ? 'Hash matches checksum, signer and time' : 'Signature record does not match this version'}
                          </div>
                          <div className="hash-box mt-1">{s.stored_hash}</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'versions' && (
        <div className="card flush">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Version</th>
                  <th>File</th>
                  <th>SHA-256</th>
                  <th>Uploaded</th>
                  <th>Notes</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {versions.map((v) => {
                  const isCurrent = v.version_number === doc.current_version
                  const mySig = signatures.some((s) => s.version_id === v.id && s.signer_id === profile?.id)
                  return (
                    <tr key={v.id}>
                      <td>
                        <strong>v{v.version_number}</strong>{' '}
                        {isCurrent && <Badge tone="green">Current</Badge>}
                      </td>
                      <td>
                        <div className="cell-main" style={{ fontWeight: 500 }}>
                          {v.file_name}
                        </div>
                        <div className="cell-sub">{formatBytes(v.file_size_bytes)}</div>
                      </td>
                      <td>
                        <span className="chip" title={v.sha256_checksum}>
                          {shortHash(v.sha256_checksum, 14)}
                        </span>
                      </td>
                      <td>
                        <div>
                          {formatDate(v.uploaded_at, true)}
                          {v.uploaded_by_name ? ` · ${v.uploaded_by_name}` : ''}
                        </div>
                      </td>
                      <td className="text-muted">{v.notes ?? '-'}</td>
                      <td className="right">
                        <div className="row-actions">
                          {canDownload && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => void downloadVersion(v)}
                              title="Download this version"
                            >
                              <Download size={14} />
                            </button>
                          )}
                          {isStaff && !mySig && (
                            <button
                              type="button"
                              className="btn btn-soft btn-sm"
                              onClick={() => void signVersionAction(v.id)}
                              disabled={signingId === v.id}
                            >
                              <PenLine size={13} /> {signingId === v.id ? 'Signing...' : 'Sign'}
                            </button>
                          )}
                          {isStaff && mySig && <Badge tone="green">Signed by you</Badge>}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'signatures' && (
        <div className="card flush">
          {signatures.length === 0 ? (
            <EmptyState
              icon={<PenLine size={22} />}
              title="No signatures yet"
              text="An authorised officer can sign a version from the Preview tab or the Versions tab. A signature binds the file checksum, signer identity and signing time."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Signer</th>
                    <th>Version</th>
                    <th>Signed at</th>
                    <th>Algorithm</th>
                    <th>Signature hash</th>
                  </tr>
                </thead>
                <tbody>
                  {signatures.map((s) => {
                    const version = versions.find((v) => v.id === s.version_id)
                    return (
                      <tr key={s.id}>
                        <td>
                          <div className="cell-main">{s.signer_name}</div>
                          <div className="cell-sub">{s.signer_id === profile?.id ? 'You' : 'Officer'}</div>
                        </td>
                        <td>v{version?.version_number ?? '?'}</td>
                        <td>{formatDate(s.signed_at, true)}</td>
                        <td>
                          <Badge tone="blue">{s.algorithm}</Badge>
                        </td>
                        <td>
                          <span className="chip" title={s.signature_hash}>
                            {shortHash(s.signature_hash, 20)}
                          </span>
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

      {tab === 'shares' && (
        <div className="stack">
          {isStaff && (
            <div className="flex justify-between items-center wrap gap-1">
              <span className="text-sm text-muted">
                Shares give a department or an officer access across units. Each share is logged and can be revoked.
              </span>
              <button type="button" className="btn btn-primary btn-sm" onClick={openShare}>
                <Share2 size={14} /> New share
              </button>
            </div>
          )}
          <div className="card flush">
            {shares.length === 0 ? (
              <EmptyState
                icon={<Share2 size={22} />}
                title="This document is not shared"
                text="Only the case team, the owning unit and oversight roles can currently open it."
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Shared with</th>
                      <th>Access</th>
                      <th>Reason</th>
                      <th>Status</th>
                      <th>Expires</th>
                      <th>Created</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shares.map((s) => {
                      const st = shareStatus(s)
                      const canRevoke =
                        st.label === 'Active' && (s.shared_by === profile?.id || role === 'admin')
                      return (
                        <tr key={s.id}>
                          <td>
                            {s.target_department_name ? (
                              <div className="share-target">
                                <Badge tone="blue">Department</Badge> {s.target_department_name}
                                {s.target_department_code ? ` (${s.target_department_code})` : ''}
                              </div>
                            ) : (
                              <div className="share-target">
                                <Badge tone="violet">Officer</Badge> {s.target_user_name ?? s.target_user_id}
                              </div>
                            )}
                            {s.sharer_name && <div className="cell-sub">Shared by {s.sharer_name}</div>}
                          </td>
                          <td>
                            <Badge tone={s.access_level === 'download' ? 'green' : 'blue'}>
                              {s.access_level === 'download' ? 'View & download' : 'View only'}
                            </Badge>
                          </td>
                          <td className="text-muted">{s.reason ?? '-'}</td>
                          <td>
                            <Badge tone={st.cls === 'badge-green' ? 'green' : 'slate'}>{st.label}</Badge>
                          </td>
                          <td className="text-muted">{s.expires_at ? formatDate(s.expires_at, true) : 'Never'}</td>
                          <td className="text-muted">{timeAgo(s.created_at)}</td>
                          <td className="right">
                            {canRevoke && (
                              <button type="button" className="btn btn-danger btn-sm" onClick={() => setShareToRevoke(s)}>
                                Revoke
                              </button>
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
        </div>
      )}

      {tab === 'audit' && (
        <div className="card">
          <div className="card-title mb-1">Document audit trail</div>
          {audit.length === 0 ? (
            <EmptyState icon={<History size={22} />} title="No activity recorded" text="Actions on this document will appear here." />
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
                          .slice(0, 4)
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

      {/* Upload new version */}
      <Modal
        open={showVersion}
        onClose={() => setShowVersion(false)}
        title={`Upload new version (v${doc.current_version + 1})`}
        subtitle={`${doc.document_number} · ${doc.title}`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setShowVersion(false)} disabled={versionBusy}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void submitVersion()} disabled={versionBusy}>
              {versionBusy ? 'Uploading...' : 'Upload version'}
            </button>
          </>
        }
      >
        {versionError && <Alert tone="error">{versionError}</Alert>}
        <div className="notice-strip">
          <History size={15} /> The previous version stays in the vault. The new file is hashed and registered as v
          {doc.current_version + 1}.
        </div>
        <Field label="File" required hint="Maximum 50 MB.">
          <label className="upload-drop">
            <input
              type="file"
              onChange={(e) => setVersionFile(e.target.files?.[0] ?? null)}
              disabled={versionBusy}
            />
            <Upload size={24} />
            <strong>{versionFile ? versionFile.name : 'Click to select the new version file'}</strong>
            <span>{versionFile ? formatBytes(versionFile.size) : 'PDF, image, text or office document'}</span>
          </label>
        </Field>
        <Field label="Version notes">
          <textarea
            value={versionNotes}
            onChange={(e) => setVersionNotes(e.target.value)}
            placeholder="What changed in this version?"
            disabled={versionBusy}
          />
        </Field>
        {versionStage && versionBusy && (
          <div>
            <div className="flex items-center justify-between text-sm text-muted">
              <span>
                {versionStage.stage === 'hashing'
                  ? 'Computing SHA-256 hash...'
                  : versionStage.stage === 'uploading'
                    ? 'Uploading to private storage...'
                    : 'Registering version...'}
              </span>
              <strong>{versionStage.percent}%</strong>
            </div>
            <div className="progress">
              <div className="progress-bar" style={{ width: `${versionStage.percent}%` }} />
            </div>
          </div>
        )}
      </Modal>

      {/* Share document */}
      <Modal
        open={showShare}
        onClose={() => setShowShare(false)}
        title="Share document"
        subtitle={`${doc.document_number} · ${doc.title}`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setShowShare(false)} disabled={shareBusy}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void submitShare()} disabled={shareBusy}>
              {shareBusy ? 'Sharing...' : 'Create share'}
            </button>
          </>
        }
      >
        {shareError && <Alert tone="error">{shareError}</Alert>}
        <Field label="Share with">
          <div className="flex gap-1">
            <button
              type="button"
              className={`btn btn-sm ${shareTarget === 'department' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setShareTarget('department')}
            >
              A department
            </button>
            <button
              type="button"
              className={`btn btn-sm ${shareTarget === 'officer' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setShareTarget('officer')}
            >
              A specific officer
            </button>
          </div>
        </Field>
        {shareTarget === 'department' ? (
          <Field label="Department" required>
            <select value={shareDept} onChange={(e) => setShareDept(e.target.value)}>
              <option value="">Select department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <Field label="Officer" required>
            <select value={shareUser} onChange={(e) => setShareUser(e.target.value)}>
              <option value="">Select officer</option>
              {staff
                .filter((s) => s.id !== profile?.id)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} - {roleLabel(s.role)}
                  </option>
                ))}
            </select>
          </Field>
        )}
        <div className="form-grid">
          <Field label="Access level">
            <select value={shareAccess} onChange={(e) => setShareAccess(e.target.value as 'view' | 'download')}>
              <option value="view">View only</option>
              <option value="download">View and download</option>
            </select>
          </Field>
          <Field label="Expires (optional)" hint="Leave empty for no expiry.">
            <input type="datetime-local" value={shareExpiry} onChange={(e) => setShareExpiry(e.target.value)} />
          </Field>
        </div>
        <Field label="Reason / case reference">
          <textarea
            value={shareReason}
            onChange={(e) => setShareReason(e.target.value)}
            placeholder="e.g. Required for court production on 12 Jan"
          />
        </Field>
        <p className="text-sm text-muted">
          The recipient must still satisfy the classification clearance rule. Sharing a level 4 document with a
          level 2 officer does not override their clearance.
        </p>
      </Modal>

      {/* Revoke share */}
      <Modal
        open={Boolean(shareToRevoke)}
        onClose={() => setShareToRevoke(null)}
        title="Revoke this share?"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setShareToRevoke(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void confirmRevoke()}>
              Revoke access
            </button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Access granted by this share ends immediately and the revocation is written to the audit trail. Downloaded
          copies already in the recipient's possession cannot be recalled.
        </p>
      </Modal>

      {/* Edit metadata */}
      <Modal
        open={showEdit}
        onClose={() => setShowEdit(false)}
        title="Edit document metadata"
        subtitle={doc.document_number}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setShowEdit(false)} disabled={editBusy}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void submitEdit()} disabled={editBusy}>
              {editBusy ? 'Saving...' : 'Save changes'}
            </button>
          </>
        }
      >
        <Field label="Title" required>
          <input
            type="text"
            value={editForm.title}
            onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
            maxLength={200}
          />
        </Field>
        <div className="form-grid">
          <Field label="Document type">
            <select
              value={editForm.document_type}
              onChange={(e) => setEditForm({ ...editForm, document_type: e.target.value })}
            >
              {DOCUMENT_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field label="Confidentiality level" hint={`Your maximum: L${maxClass}`}>
            <select
              value={editForm.confidentiality_level}
              onChange={(e) => setEditForm({ ...editForm, confidentiality_level: Number(e.target.value) })}
            >
              {CLASSIFICATIONS.filter((c) => c.level <= maxClass).map((c) => (
                <option key={c.level} value={c.level}>
                  L{c.level} - {c.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Description">
          <textarea
            value={editForm.description}
            onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
          />
        </Field>
        {(role === 'admin' || role === 'io' || role === 'judicial') && (
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={editForm.is_public}
              onChange={(e) =>
                setEditForm({
                  ...editForm,
                  is_public: e.target.checked,
                  confidentiality_level: e.target.checked ? 1 : editForm.confidentiality_level,
                })
              }
            />
            <span>
              <strong>Public record.</strong> Visible to public users. Requires confidentiality level 1.
            </span>
          </label>
        )}
        <p className="text-sm text-muted">The file contents cannot be changed here. Upload a new version instead.</p>
      </Modal>

      {/* Delete document */}
      <Modal
        open={showDelete}
        onClose={() => setShowDelete(false)}
        title="Delete this document?"
        subtitle={`${doc.document_number} · ${doc.title}`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setShowDelete(false)} disabled={deleteBusy}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void confirmDelete()} disabled={deleteBusy}>
              {deleteBusy ? 'Deleting...' : 'Delete permanently'}
            </button>
          </>
        }
      >
        <Alert tone="warn">
          This removes the document, every version, signatures and shares. The audit trail is append-only and keeps the
          full history of this record.
        </Alert>
        <p className="text-sm text-muted">
          {versions.length} version file(s) will be removed from private storage. This action cannot be undone.
        </p>
      </Modal>
    </>
  )
}
