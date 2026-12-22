import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { Factor } from '@supabase/supabase-js'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Field,
  Modal,
  PageHeader,
  RoleBadge,
  Spinner,
  useToast,
} from '../components/ui'
import { logActivity, verifyAuditChain } from '../lib/api'
import { useAuth } from '../lib/auth'
import { DEFAULT_TIMEOUT_MINUTES, SESSION_TIMEOUT_KEY } from '../lib/constants'
import { supabase } from '../lib/supabase'
import type { ChainVerification } from '../lib/types'
import { errorMessage, formatDate, roleLabel } from '../lib/utils'

interface Enrollment {
  factorId: string
  qr: string
  secret: string
}

export default function Security() {
  const { profile, session, refresh } = useAuth()
  const { toast } = useToast()

  const [loading, setLoading] = useState(true)
  const [factors, setFactors] = useState<Factor[]>([])
  const [aal, setAal] = useState<{ currentLevel: string | null; nextLevel: string | null } | null>(null)

  const [enrollment, setEnrollment] = useState<Enrollment | null>(null)
  const [enrollCode, setEnrollCode] = useState('')
  const [enrollBusy, setEnrollBusy] = useState(false)
  const [enrollError, setEnrollError] = useState('')

  const [unenrollTarget, setUnenrollTarget] = useState<Factor | null>(null)
  const [unenrollBusy, setUnenrollBusy] = useState(false)

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwBusy, setPwBusy] = useState(false)
  const [pwError, setPwError] = useState('')
  const [pwSuccess, setPwSuccess] = useState('')

  const [timeoutMinutes, setTimeoutMinutes] = useState(() => {
    const raw = Number(localStorage.getItem(SESSION_TIMEOUT_KEY) ?? DEFAULT_TIMEOUT_MINUTES)
    return Number.isFinite(raw) && raw >= 1 && raw <= 240 ? raw : DEFAULT_TIMEOUT_MINUTES
  })

  const [chain, setChain] = useState<ChainVerification | null>(null)
  const [verifying, setVerifying] = useState(false)

  const verifiedFactors = factors.filter((f) => f.status === 'verified')

  const loadSecurity = useCallback(async () => {
    try {
      const { data } = await supabase.auth.mfa.listFactors()
      setFactors(data?.totp ?? [])
      const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (aalData) setAal({ currentLevel: aalData.currentLevel, nextLevel: aalData.nextLevel })
    } catch {
      /* ignore */
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSecurity()
  }, [loadSecurity])

  const startEnroll = async () => {
    setEnrollError('')
    setEnrollBusy(true)
    try {
      const { data: listed } = await supabase.auth.mfa.listFactors()
      for (const f of listed?.all ?? []) {
        if (f.factor_type === 'totp' && f.status === 'unverified') {
          try {
            await supabase.auth.mfa.unenroll({ factorId: f.id })
          } catch {
            /* ignore stale factor cleanup */
          }
        }
      }
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: `DocVault Authenticator ${Date.now()}`,
      })
      if (error) throw error
      setEnrollment({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
      setEnrollCode('')
    } catch (err) {
      setEnrollError(errorMessage(err))
    } finally {
      setEnrollBusy(false)
    }
  }

  const verifyEnroll = async (e: FormEvent) => {
    e.preventDefault()
    if (!enrollment) return
    setEnrollError('')
    if (!/^\d{6}$/.test(enrollCode)) {
      setEnrollError('Enter the 6-digit code shown in your authenticator app.')
      return
    }
    setEnrollBusy(true)
    try {
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
        factorId: enrollment.factorId,
      })
      if (challengeError) throw challengeError
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: enrollment.factorId,
        challengeId: challenge.id,
        code: enrollCode,
      })
      if (verifyError) throw verifyError
      await logActivity('MFA_ENROLLED', {
        entityType: 'profile',
        entityId: profile?.id,
        details: { factor: 'totp' },
      })
      setEnrollment(null)
      setEnrollCode('')
      toast('Two-factor authentication is now active for your account.', 'success')
      await refresh()
      await loadSecurity()
    } catch (err) {
      const raw = errorMessage(err)
      setEnrollError(/invalid|code|expired/i.test(raw) ? 'Invalid code. Check the time on your device and try again.' : raw)
    } finally {
      setEnrollBusy(false)
    }
  }

  const confirmUnenroll = async () => {
    if (!unenrollTarget) return
    setUnenrollBusy(true)
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: unenrollTarget.id })
      if (error) throw error
      await logActivity('MFA_UNENROLLED', {
        entityType: 'profile',
        entityId: profile?.id,
        details: { factor: 'totp' },
      })
      toast('Two-factor authentication was removed from your account.', 'success')
      setUnenrollTarget(null)
      await refresh()
      await loadSecurity()
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setUnenrollBusy(false)
    }
  }

  const changePassword = async (e: FormEvent) => {
    e.preventDefault()
    setPwError('')
    setPwSuccess('')
    if (newPassword.length < 8) {
      setPwError('Password must be at least 8 characters long.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPwError('Passwords do not match.')
      return
    }
    setPwBusy(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) throw error
      await logActivity('PASSWORD_CHANGED')
      setNewPassword('')
      setConfirmPassword('')
      setPwSuccess('Password updated. Use the new password at your next sign in.')
      toast('Password changed.', 'success')
    } catch (err) {
      setPwError(errorMessage(err))
    } finally {
      setPwBusy(false)
    }
  }

  const saveTimeout = (minutes: number) => {
    setTimeoutMinutes(minutes)
    localStorage.setItem(SESSION_TIMEOUT_KEY, String(minutes))
    window.dispatchEvent(new CustomEvent('docvault:settings'))
    toast(`Automatic sign out set to ${minutes} minutes of inactivity.`, 'success')
  }

  const runChainCheck = async () => {
    setVerifying(true)
    try {
      const result = await verifyAuditChain()
      setChain(result)
      toast(result.is_valid ? `Audit chain valid (${result.total_entries} entries).` : `Chain break at #${result.broken_at}!`, result.is_valid ? 'success' : 'error')
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setVerifying(false)
    }
  }

  if (loading) return <Spinner label="Loading security settings..." />

  const mfaActive = verifiedFactors.length > 0
  const sessionExpiry = session?.expires_at ? new Date(session.expires_at * 1000).toISOString() : null

  return (
    <>
      <PageHeader
        title="Security Center"
        subtitle="Protect your account with two-factor authentication, a strong password and an automatic session timeout."
        actions={
          <Link to="/app/profile" className="btn btn-secondary">
            View profile
          </Link>
        }
      />

      <div className="grid-2-1">
        <div className="stack">
          <div className="card">
            <div className="card-head">
              <div>
                <div className="card-title">Two-factor authentication (TOTP)</div>
                <div className="card-sub">Use Google Authenticator, Aegis, Microsoft Authenticator or any TOTP app.</div>
              </div>
              {mfaActive ? <Badge tone="green">Active</Badge> : <Badge tone="amber">Not enabled</Badge>}
            </div>

            {verifiedFactors.length > 0 && (
              <>
                {verifiedFactors.map((f) => (
                  <div className="member-row" key={f.id}>
                    <span className="avatar" style={{ background: 'rgba(52,211,153,0.15)', color: 'var(--green)' }}>
                      <Smartphone size={17} />
                    </span>
                    <div className="member-main">
                      <strong>{f.friendly_name || 'Authenticator app'}</strong>
                      <span>
                        TOTP · added {formatDate(f.created_at, true)}
                      </span>
                    </div>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => setUnenrollTarget(f)}>
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                ))}
                <p className="text-sm text-muted mt-2">
                  Two-factor verification is required each time you sign in. Removing it lowers your account protection.
                </p>
              </>
            )}

            {!mfaActive && !enrollment && (
              <>
                <p className="text-sm text-muted mb-2">
                  Add a second step to your sign in. After your password you will enter a 6-digit code from your
                  authenticator app. This protects case records even if your password leaks.
                </p>
                {enrollError && <Alert tone="error">{enrollError}</Alert>}
                <button type="button" className="btn btn-primary" onClick={() => void startEnroll()} disabled={enrollBusy}>
                  <ShieldCheck size={16} /> {enrollBusy ? 'Preparing...' : 'Enable two-factor authentication'}
                </button>
              </>
            )}

            {enrollment && (
              <form onSubmit={verifyEnroll}>
                {enrollError && <Alert tone="error">{enrollError}</Alert>}
                <div className="grid-2">
                  <div>
                    <p className="text-sm text-muted mb-1">
                      1. Scan this QR code with your authenticator app.
                    </p>
                    <div className="qr-box">
                      <img src={enrollment.qr} alt="Two-factor authentication QR code" />
                    </div>
                    <p className="text-sm text-muted mb-1">Or enter this setup key manually:</p>
                    <div className="secret-key">{enrollment.secret}</div>
                  </div>
                  <div>
                    <p className="text-sm text-muted mb-1">
                      2. Enter the 6-digit code the app generates to confirm setup.
                    </p>
                    <label className="field">
                      <span className="field-label">
                        Authentication code <em>*</em>
                      </span>
                      <input
                        className="input code-input"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="000000"
                        value={enrollCode}
                        onChange={(e) => setEnrollCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      />
                    </label>
                    <div className="flex gap-1 wrap">
                      <button type="submit" className="btn btn-primary" disabled={enrollBusy}>
                        {enrollBusy ? 'Verifying...' : 'Verify & activate'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => {
                          setEnrollment(null)
                          setEnrollError('')
                          void loadSecurity()
                        }}
                        disabled={enrollBusy}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            )}
          </div>

          <div className="card">
            <div className="card-title mb-1">Change password</div>
            <div className="card-sub mb-2">Use at least 8 characters. A long passphrase with numbers and symbols is best.</div>
            {pwError && <Alert tone="error">{pwError}</Alert>}
            {pwSuccess && <Alert tone="success">{pwSuccess}</Alert>}
            <form onSubmit={changePassword} noValidate>
              <div className="form-grid">
                <Field label="New password" required>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                  />
                </Field>
                <Field label="Confirm new password" required>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                  />
                </Field>
              </div>
              <button type="submit" className="btn btn-primary" disabled={pwBusy}>
                <KeyRound size={15} /> {pwBusy ? 'Updating...' : 'Update password'}
              </button>
            </form>
          </div>

          <div className="card">
            <div className="card-title mb-1">Audit chain verification</div>
            <div className="card-sub mb-2">
              Recompute the hash chain of the entire audit log to detect deletion, insertion or edits.
            </div>
            {chain && (
              <div className={`alert ${chain.is_valid ? 'alert-success' : 'alert-error'}`}>
                {chain.is_valid ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                <div>
                  {chain.is_valid ? (
                    <>
                      <strong>Chain intact.</strong> {chain.total_entries} entries verified at{' '}
                      {formatDate(chain.checked_at, true)}.
                    </>
                  ) : (
                    <>
                      <strong>Chain broken at entry #{chain.broken_at}.</strong> Escalate to the administrator
                      immediately.
                    </>
                  )}
                </div>
              </div>
            )}
            <div className="flex gap-1 wrap">
              <button type="button" className="btn btn-secondary" onClick={() => void runChainCheck()} disabled={verifying}>
                <RefreshCw size={15} /> {verifying ? 'Verifying...' : 'Verify audit chain'}
              </button>
              <Link to="/app/audit" className="btn btn-ghost">
                Open audit trail
              </Link>
            </div>
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <div className="card-title mb-1">Security posture</div>
            <div className="check-list">
              <div className={`check-item ${mfaActive ? 'ok' : 'warn'}`}>
                {mfaActive ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                <div>
                  <strong>Two-factor authentication</strong>
                  <span>{mfaActive ? 'Active with authenticator app' : 'Not enabled. Enable it to protect your sign in.'}</span>
                </div>
              </div>
              <div className="check-item ok">
                <CheckCircle2 size={16} />
                <div>
                  <strong>Role & clearance</strong>
                  <span>
                    {roleLabel(profile?.role)} · clearance L{profile?.clearance_level}
                  </span>
                </div>
              </div>
              <div className="check-item ok">
                <CheckCircle2 size={16} />
                <div>
                  <strong>Automatic sign out</strong>
                  <span>After {timeoutMinutes} minutes without activity</span>
                </div>
              </div>
              <div className={`check-item ${chain ? (chain.is_valid ? 'ok' : 'bad') : 'ok'}`}>
                {chain && !chain.is_valid ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
                <div>
                  <strong>Audit trail</strong>
                  <span>
                    {chain
                      ? chain.is_valid
                        ? `Chain verified (${chain.total_entries} entries)`
                        : `Chain break at entry #${chain.broken_at}`
                      : 'Hash-chained and append-only. Run verification to confirm.'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-title mb-1">Session</div>
            <div className="kv-row">
              <span>Signed in as</span>
              <strong>{profile?.email}</strong>
            </div>
            <div className="kv-row">
              <span>Role</span>
              <strong>
                <RoleBadge role={profile?.role ?? 'public'} />
              </strong>
            </div>
            <div className="kv-row">
              <span>Assurance level</span>
              <strong>{aal ? (aal.currentLevel === 'aal2' ? 'AAL2 (password + authenticator)' : 'AAL1 (password only)') : '-'}</strong>
            </div>
            <div className="kv-row">
              <span>Last sign in</span>
              <strong>{profile?.last_login_at ? formatDate(profile.last_login_at, true) : '-'}</strong>
            </div>
            <div className="kv-row">
              <span>Session token expires</span>
              <strong>{sessionExpiry ? formatDate(sessionExpiry, true) : '-'}</strong>
            </div>
          </div>

          <div className="card">
            <div className="card-title mb-1">
              <Clock size={15} style={{ display: 'inline', verticalAlign: '-2px' }} /> Automatic sign out
            </div>
            <div className="card-sub mb-2">
              Sign out automatically when this device is left idle. A warning appears 60 seconds before.
            </div>
            <Field label="Inactivity timeout">
              <select value={timeoutMinutes} onChange={(e) => saveTimeout(Number(e.target.value))}>
                {[5, 10, 15, 30, 60].map((m) => (
                  <option key={m} value={m}>
                    {m} minutes
                  </option>
                ))}
                {![5, 10, 15, 30, 60].includes(timeoutMinutes) && <option value={timeoutMinutes}>{timeoutMinutes} minutes</option>}
              </select>
            </Field>
            <div className="flex items-start gap-1 text-sm text-muted">
              <Lock size={14} style={{ marginTop: 3, flexShrink: 0 }} />
              Applies to this browser. The Android app uses its own secure session store.
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={Boolean(unenrollTarget)}
        onClose={() => setUnenrollTarget(null)}
        title="Remove two-factor authentication?"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setUnenrollTarget(null)} disabled={unenrollBusy}>
              Keep it
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void confirmUnenroll()} disabled={unenrollBusy}>
              {unenrollBusy ? 'Removing...' : 'Remove 2FA'}
            </button>
          </>
        }
      >
        <Alert tone="warn">
          Your account will be protected by password only. Sign in will not ask for an authenticator code.
        </Alert>
        <p className="text-sm text-muted">The change is recorded in the audit trail.</p>
      </Modal>
    </>
  )
}
