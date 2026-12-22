import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, MailCheck, Send } from 'lucide-react'
import AuthShell from '../components/AuthShell'
import { Alert } from '../components/ui'
import { supabase } from '../lib/supabase'
import { friendlyDbError } from '../lib/utils'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!email.trim()) {
      setError('Enter your registered email address.')
      return
    }
    setBusy(true)
    try {
      const redirectTo = `${window.location.origin}/reset-password`
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo })
      if (resetError) throw resetError
      setSent(true)
    } catch (err) {
      setError(friendlyDbError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter your registered email and we will send you a secure reset link."
      wide
    >
      <div className="card">
        {sent ? (
          <div style={{ textAlign: 'center' }}>
            <div className="status-icon" style={{ margin: '0 auto 16px' }}>
              <MailCheck size={30} />
            </div>
            <h3 style={{ fontSize: 19, marginBottom: 8 }}>Check your inbox</h3>
            <p className="text-sm text-muted" style={{ marginBottom: 8 }}>
              If an account exists for <strong style={{ color: 'var(--text)' }}>{email}</strong>, a password reset link
              is on its way. The link is valid for a short time and works only once.
            </p>
            <p className="text-sm text-muted" style={{ marginBottom: 18 }}>
              No email yet? Check the spam folder, then try again in a minute.
            </p>
            <div className="flex gap-1 wrap" style={{ justifyContent: 'center' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setSent(false)}>
                Use another email
              </button>
              <Link className="btn btn-primary" to="/login">
                Back to sign in
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            {error && <Alert tone="error">{error}</Alert>}
            <label className="field">
              <span className="field-label">
                Registered email address <em>*</em>
              </span>
              <div className="input-icon-wrap">
                <MailCheck size={16} />
                <input
                  className="input"
                  type="email"
                  autoComplete="email"
                  placeholder="name@docvault.gov.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <small>The reset link is sent by Supabase Auth to your registered address.</small>
            </label>
            <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
              {busy ? (
                <>
                  <span className="spinner" /> Sending reset link...
                </>
              ) : (
                <>
                  <Send size={15} /> Send reset link
                </>
              )}
            </button>
          </form>
        )}
      </div>

      <div className="auth-foot">
        <Link to="/login">
          <ArrowLeft size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> Back to sign in
        </Link>
      </div>
    </AuthShell>
  )
}
