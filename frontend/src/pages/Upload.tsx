import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { FileUp, Fingerprint, FolderOpen, Info, ShieldCheck, Upload as UploadIcon, X } from 'lucide-react'
import { Alert, Field, PageHeader } from '../components/ui'
import { fetchCases, fetchEvidence, uploadNewDocument, type UploadStage } from '../lib/api'
import { useAuth } from '../lib/auth'
import { CLASSIFICATIONS, DOCUMENT_TYPES, UPLOAD_ROLES } from '../lib/constants'
import type { CaseRow, EvidenceRow } from '../lib/types'
import { errorMessage, formatBytes } from '../lib/utils'

const MAX_FILE_BYTES = 50 * 1024 * 1024

export default function Upload() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const role = profile?.role ?? 'public'
  const allowed = UPLOAD_ROLES.includes(role)

  const [cases, setCases] = useState<CaseRow[]>([])
  const [evidence, setEvidence] = useState<EvidenceRow[]>([])
  const [loadingCases, setLoadingCases] = useState(true)

  const [caseId, setCaseId] = useState(searchParams.get('case') ?? '')
  const [title, setTitle] = useState('')
  const [documentType, setDocumentType] = useState('Evidence')
  const [classification, setClassification] = useState(2)
  const [description, setDescription] = useState('')
  const [evidenceItemId, setEvidenceItemId] = useState('')
  const [isPublic, setIsPublic] = useState(false)
  const [notes, setNotes] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState<UploadStage | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!allowed) return
    fetchCases()
      .then((rows) => setCases(rows))
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoadingCases(false))
  }, [allowed])

  const uploadableCases = useMemo(() => {
    if (!profile) return []
    return cases.filter((c) => {
      if (c.status === 'closed') return false
      if (role === 'admin') return true
      if (c.lead_investigator_id === profile.id || c.is_my_case) return true
      if ((role === 'io' || role === 'inspector') && c.department_id === profile.department_id) return true
      return false
    })
  }, [cases, profile, role])

  useEffect(() => {
    if (!caseId) {
      setEvidence([])
      return
    }
    let active = true
    fetchEvidence(caseId)
      .then((rows) => {
        if (active) setEvidence(rows)
      })
      .catch(() => {
        if (active) setEvidence([])
      })
    return () => {
      active = false
    }
  }, [caseId])

  if (!allowed) return <Navigate to="/app" replace />

  const selectedCase = uploadableCases.find((c) => c.id === caseId)
  const canPublishPublic = profile?.role === 'admin' || profile?.role === 'io' || profile?.role === 'judicial'
  const maxClassification = profile?.role === 'admin' ? 5 : Math.min(5, profile?.clearance_level ?? 2)

  const onFile = (f: File | null) => {
    setError('')
    if (!f) {
      setFile(null)
      return
    }
    if (f.size === 0) {
      setError('The selected file is empty.')
      return
    }
    if (f.size > MAX_FILE_BYTES) {
      setError(`File is too large (${formatBytes(f.size)}). The maximum is 50 MB per version.`)
      return
    }
    setFile(f)
    if (!title) {
      setTitle(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 180))
    }
  }

  const submit = async () => {
    setError('')
    if (!caseId || !selectedCase) {
      setError('Select a case you are authorised to upload to.')
      return
    }
    if (title.trim().length < 2) {
      setError('Enter a document title.')
      return
    }
    if (!file) {
      setError('Choose a file to upload.')
      return
    }
    const finalClass = isPublic ? 1 : classification
    setBusy(true)
    setStage({ stage: 'hashing', percent: 5 })
    try {
      const res = await uploadNewDocument(
        {
          caseId,
          title,
          documentType,
          confidentiality: finalClass,
          description,
          evidenceItemId: evidenceItemId || null,
          isPublic: isPublic && canPublishPublic,
          notes,
          file,
        },
        setStage,
      )
      navigate(`/app/documents/${res.documentId}`, { replace: false })
    } catch (err) {
      setError(errorMessage(err))
      setStage(null)
    } finally {
      setBusy(false)
    }
  }

  const stageLabel =
    stage?.stage === 'hashing'
      ? 'Computing SHA-256 integrity hash...'
      : stage?.stage === 'uploading'
        ? 'Uploading encrypted file to private storage...'
        : stage?.stage === 'finalizing'
          ? 'Registering document and audit entry...'
          : ''

  return (
    <>
      <PageHeader
        title="Upload Document"
        subtitle="Files are hashed in your browser, stored in a private bucket and registered with an audit entry in one transaction."
        actions={
          <Link to="/app/documents" className="btn btn-ghost">
            Back to documents
          </Link>
        }
      />

      {error && <Alert tone="error">{error}</Alert>}

      {loadingCases ? (
        <div className="card">Loading your cases...</div>
      ) : uploadableCases.length === 0 ? (
        <div className="card">
          <div className="empty">
            <div className="empty-icon">
              <FolderOpen size={22} />
            </div>
            <h4>No open case available for upload</h4>
            <p>
              You can upload only to open cases where you are the lead, a case member, or a member of the case unit.
              Create a case or ask the lead investigator to add you to the team.
            </p>
            <Link to="/app/cases" className="btn btn-primary btn-sm mt-2">
              Go to cases
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid-2-1">
          <div className="card">
            <div className="form-grid">
              <Field label="Case" required className="span-2" hint={selectedCase ? `${selectedCase.case_number} · ${selectedCase.title}` : 'Only cases you can upload to are listed.'}>
                <select value={caseId} onChange={(e) => { setCaseId(e.target.value); setEvidenceItemId('') }} disabled={busy}>
                  <option value="">Select case</option>
                  {uploadableCases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.case_number} - {c.title}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Document title" required className="span-2">
                <input
                  type="text"
                  maxLength={200}
                  placeholder="e.g. Forensic Examination Report - Seized Mobile Phone"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={busy}
                />
              </Field>

              <Field label="Document type" required>
                <select value={documentType} onChange={(e) => setDocumentType(e.target.value)} disabled={busy}>
                  {DOCUMENT_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </Field>

              <Field label="Confidentiality level" required hint={isPublic ? 'Public documents are always level 1.' : `Highest level your clearance allows: L${maxClassification}`}>
                <select
                  value={isPublic ? 1 : classification}
                  onChange={(e) => setClassification(Number(e.target.value))}
                  disabled={busy || isPublic}
                >
                  {CLASSIFICATIONS.filter((c) => c.level <= maxClassification).map((c) => (
                    <option key={c.level} value={c.level}>
                      L{c.level} - {c.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Linked evidence item" className="span-2" hint={caseId ? 'Optional: link this document to an evidence item in the case.' : 'Select a case first.'}>
                <select
                  value={evidenceItemId}
                  onChange={(e) => setEvidenceItemId(e.target.value)}
                  disabled={busy || !caseId}
                >
                  <option value="">None</option>
                  {evidence.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.evidence_number} - {ev.title}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Description" className="span-2">
                <textarea
                  placeholder="Short description of the document contents..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  disabled={busy}
                />
              </Field>

              <Field label="Version notes" className="span-2">
                <input
                  type="text"
                  placeholder="e.g. Original scanned copy received from FSL"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={busy}
                />
              </Field>

              {canPublishPublic && (
                <div className="span-2">
                  <label className="checkbox-row" style={{ paddingTop: 0 }}>
                    <input
                      type="checkbox"
                      checked={isPublic}
                      onChange={(e) => {
                        setIsPublic(e.target.checked)
                        if (e.target.checked) setClassification(1)
                      }}
                      disabled={busy || maxClassification < 1}
                    />
                    <span>
                      <strong>Publish for public users.</strong> The document becomes visible to everyone with a
                      public account. It is forced to confidentiality level 1 and stored in the audit trail.
                    </span>
                  </label>
                </div>
              )}
            </div>

            <Field label="File" required hint="PDF, image, text or office document. Maximum 50 MB.">
              <label className="upload-drop">
                <input
                  type="file"
                  onChange={(e) => onFile(e.target.files?.[0] ?? null)}
                  disabled={busy}
                />
                <FileUp size={26} />
                <strong>{file ? 'Choose a different file' : 'Click to select a file'}</strong>
                <span>The file is uploaded directly to private storage. Links are short-lived and signed.</span>
              </label>
            </Field>

            {file && (
              <div className="file-chip">
                <FileUp size={17} />
                <span className="fc-main">
                  <strong>{file.name}</strong>
                  <small>
                    {formatBytes(file.size)} · {file.type || 'unknown type'}
                  </small>
                </span>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setFile(null)}
                  disabled={busy}
                  aria-label="Remove file"
                >
                  <X size={16} />
                </button>
              </div>
            )}

            {stage && busy && (
              <div className="mt-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted">{stageLabel}</span>
                  <strong>{stage.percent}%</strong>
                </div>
                <div className="progress">
                  <div className="progress-bar" style={{ width: `${stage.percent}%` }} />
                </div>
              </div>
            )}

            <div className="flex gap-1 wrap mt-3">
              <button type="button" className="btn btn-primary" onClick={() => void submit()} disabled={busy}>
                {busy ? (
                  <>
                    <span className="spinner" /> Processing...
                  </>
                ) : (
                  <>
                    <UploadIcon size={16} /> Upload & protect document
                  </>
                )}
              </button>
              <Link to="/app/documents" className="btn btn-ghost">
                Cancel
              </Link>
            </div>
          </div>

          <div className="stack">
            <div className="card">
              <div className="card-title mb-1">What happens on upload</div>
              <div className="check-list">
                <div className="check-item ok">
                  <Fingerprint size={16} />
                  <div>
                    <strong>SHA-256 checksum</strong>
                    <span>Computed in your browser from the exact file bytes and stored with the version.</span>
                  </div>
                </div>
                <div className="check-item ok">
                  <ShieldCheck size={16} />
                  <div>
                    <strong>Private storage</strong>
                    <span>Stored under cases/&lt;case&gt;/&lt;document&gt;/v1 with no public URL. Access uses 5-minute signed links.</span>
                  </div>
                </div>
                <div className="check-item ok">
                  <Info size={16} />
                  <div>
                    <strong>Single transaction</strong>
                    <span>Document row, version and audit entry are written together, so nothing exists without a trail.</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="card">
              <div className="card-title mb-1">Classification guide</div>
              {CLASSIFICATIONS.map((c) => (
                <div className="kv-row" key={c.level}>
                  <span>L{c.level} {c.label}</span>
                  <strong style={{ fontWeight: 500, color: 'var(--muted)', fontSize: 12.5 }}>{c.description}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
