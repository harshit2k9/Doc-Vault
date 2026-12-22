import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogOut, ShieldCheck } from 'lucide-react'
import { Alert, Spinner } from '../components/ui'
import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import { errorMessage } from '../lib/utils'

export default function Mfa() {
  const { session, profile, loading, mfaRequired, refresh, signOut } = useAuth()
  const navigate = useNavigate()
  const [factorId, setFactorId] = useState('')
  const [loadingFactors, setLoadingFactors] = useState(true)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (loading) return
    if (!session) {
      navigate('/login', { replace: true })
      return
    }
    if (!mfaRequired) {
      navigate('/app', { replace: true })
      return
    }
    let active = true
    supabase.auth.mfa
      .listFactors()
      .then(({ data }) => {
        if (!active) return
        const totp = (data?.totp ?? []).find((f) => f.status === 'verified') ?? data?.totp?.[0]
        if (totp) setFactorId(totp.id)
        setLoadingFactors(false)
      })
      .catch(() => {
        if (active) setLoadingFactors(false)
      })
    return () => {
      active = false
    }
  }, [loading, session, mfaRequired, navigate])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!factorId) {
      setError('No authenticator factor is enrolled for this account.')
      return
    }
    if (!/^\d{6}$/.test(code)) {
      setError('Enter the 6-digit code from your authenticator app.')
      return
    }
    setBusy(true)
    try {
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId })
      if (challengeError) throw challengeError
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.id,
        code,
      })
      if (verifyError) throw verifyError
      await refresh()
      navigate('/app', { replace: true })
    } catch (err) {
      const raw = errorMessage(err)
      setError(/invalid|expired|code/i.test(raw) ? 'Invalid or expired code. Check your authenticator and try again.' : raw)
      setCode('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="status-screen">
      <div className="card status-card" style={{ width: '100%', maxWidth: 430 }}>
        <div className="status-icon" style={{ margin: '0 auto 18px' }}>
          <ShieldCheck size={32} />
        </div>
        <span className="eyebrow">Two-factor authentication</span>
        <h2 style={{ marginTop: 8 }}>Verify it is you</h2>
        <p>
          Open your authenticator app and enter the current 6-digit code
          {profile?.email ? (
            <>
              {' '}
              for <strong style={{ color: 'var(--text)' }}>{profile.email}</strong>.
            </>
          ) : (
            '.'
          )}
        </p>

        {loadingFactors ? (
          <Spinner label="Loading your security factors..." />
        ) : !factorId ? (
          <Alert tone="error">
            No verified authenticator factor was found for this account. Sign out and contact an administrator.
          </Alert>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            {error && <Alert tone="error">{error}</Alert>}
            <label className="field">
              <span className="field-label">
                6-digit code <em>*</em>
              </span>
              <input
                className="input code-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                autoFocus
              />
            </label>
            <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
              {busy ? (
                <>
                  <span className="spinner" /> Verifying...
                </>
              ) : (
                'Verify and continue'
              )}
            </button>
          </form>
        )}

        <button
          type="button"
          className="btn btn-ghost mt-2"
          onClick={() => void signOut().then(() => navigate('/login', { replace: true }))}
        >
          <LogOut size={15} /> Sign out
        </button>
      </div>
    </div>
  )
}
