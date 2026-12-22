import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Eye, EyeOff, Lock, ShieldAlert } from 'lucide-react'
import AuthShell from '../components/AuthShell'
import { Alert, Spinner } from '../components/ui'
import { supabase } from '../lib/supabase'
import { friendlyDbError } from '../lib/utils'

export default function ResetPassword() {
  const [checking, setChecking] = useState(true)
  const [invalid, setInvalid] = useState(false)
  const [invalidReason, setInvalidReason] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [completed, setCompleted] = useState(false)

  useEffect(() => {
    let cancelled = false

    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const queryParams = new URLSearchParams(window.location.search)
    const linkError = hashParams.get('error_description') || queryParams.get('error_description')
    if (linkError) {
      setInvalidReason(linkError.replace(/\+/g, ' '))
      setInvalid(true)
      setChecking(false)
      return
    }

    let sawRecovery = false
    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) {
        sawRecovery = true
        if (!cancelled) {
          setInvalid(false)
          setChecking(false)
        }
      }
    })

    // supabase-js exchanges the recovery code (PKCE or hash token) and stores the session.
    const poll = async () => {
      for (let i = 0; i < 12 && !cancelled && !sawRecovery; i++) {
        const { data } = await supabase.auth.getSession()
        if (data.session) {
          setInvalid(false)
          setChecking(false)
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 400))
      }
      if (!cancelled && !sawRecovery) {
        setInvalidReason('This reset link is invalid or has expired. Request a new link to continue.')
        setInvalid(true)
        setChecking(false)
      }
    }
    void poll()

    return () => {
      cancelled = true
      subscription.subscription.unsubscribe()
    }
  }, [])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) throw updateError
      try {
        await supabase.rpc('log_activity', { p_action: 'PASSWORD_CHANGED' })
      } catch {
        /* activity logging is best effort */
      }
      await supabase.auth.signOut()
      setCompleted(true)
    } catch (err) {
      setError(friendlyDbError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title={completed ? 'Password updated' : 'Set a new password'}
      subtitle={
        completed
          ? 'You can now sign in with your new password.'
          : 'Choose a strong password that you have not used before.'
      }
      wide
    >
      <div className="card">
        {checking ? (
          <Spinner label="Validating your reset link..." />
        ) : completed ? (
          <div style={{ textAlign: 'center' }}>
            <div className="status-icon" style={{ margin: '0 auto 16px' }}>
              <CheckCircle2 size={30} />
            </div>
            <h3 style={{ fontSize: 19, marginBottom: 8 }}>Your password was changed</h3>
            <p className="text-sm text-muted" style={{ marginBottom: 18 }}>
              For your safety every active session was signed out. Sign in again with the new password.
            </p>
            <Link className="btn btn-primary" to="/login" state={{ reset: true }}>
              Sign in with new password
            </Link>
          </div>
        ) : invalid ? (
          <div style={{ textAlign: 'center' }}>
            <div className="status-icon bad" style={{ margin: '0 auto 16px' }}>
              <ShieldAlert size={30} />
            </div>
            <h3 style={{ fontSize: 19, marginBottom: 8 }}>Reset link not valid</h3>
            <p className="text-sm text-muted" style={{ marginBottom: 18 }}>
              {invalidReason}
            </p>
            <div className="flex gap-1 wrap" style={{ justifyContent: 'center' }}>
              <Link className="btn btn-primary" to="/forgot-password">
                Request a new link
              </Link>
              <Link className="btn btn-secondary" to="/login">
                Back to sign in
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            {error && <Alert tone="error">{error}</Alert>}
            <label className="field">
              <span className="field-label">
                New password <em>*</em>
              </span>
              <div className="input-icon-wrap">
                <Lock size={16} />
                <input
                  className="input"
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="pw-toggle input-suffix"
                  onClick={() => setShowPw((s) => !s)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <small>Use 12+ characters with a mix of letters, numbers and symbols for sensitive legal accounts.</small>
            </label>
            <label className="field">
              <span className="field-label">
                Confirm new password <em>*</em>
              </span>
              <div className="input-icon-wrap">
                <Lock size={16} />
                <input
                  className="input"
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Repeat your new password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                />
              </div>
            </label>
            <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
              {busy ? (
                <>
                  <span className="spinner" /> Updating password...
                </>
              ) : (
                'Update password'
              )}
            </button>
          </form>
        )}
      </div>
    </AuthShell>
  )
}
