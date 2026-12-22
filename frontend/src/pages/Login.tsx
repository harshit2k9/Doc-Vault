import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail } from 'lucide-react'
import AuthShell from '../components/AuthShell'
import { Alert } from '../components/ui'
import { useAuth } from '../lib/auth'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../lib/constants'
import { friendlyDbError } from '../lib/utils'

interface LoginLocationState {
  registered?: boolean
  reset?: boolean
  email?: string
}

export default function Login() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const locationState = (location.state ?? {}) as LoginLocationState

  const [email, setEmail] = useState(locationState.email ?? '')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const expired = searchParams.get('expired') === '1'

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!email.trim() || !password) {
      setError('Enter your email address and password.')
      return
    }
    setBusy(true)
    try {
      const res = await signIn(email, password)
      if (res.mfaRequired) {
        navigate('/mfa', { replace: true })
      } else {
        navigate('/app', { replace: true })
      }
    } catch (err) {
      setError(friendlyDbError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your secure document workspace.">
      {expired && <Alert tone="warn">Your session ended automatically after inactivity. Sign in again to continue.</Alert>}
      {locationState.reset && <Alert tone="success">Your password was changed. Sign in with your new password.</Alert>}
      {locationState.registered && (
        <Alert tone="success">Account created. Sign in to check your approval status.</Alert>
      )}
      {error && <Alert tone="error">{error}</Alert>}

      <div className="card">
        <form onSubmit={handleSubmit} noValidate>
          <label className="field">
            <span className="field-label">
              Email address <em>*</em>
            </span>
            <div className="input-icon-wrap">
              <Mail size={16} />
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
          </label>

          <label className="field">
            <span className="field-label">
              Password <em>*</em>
            </span>
            <div className="input-icon-wrap">
              <Lock size={16} />
              <input
                className="input"
                type={showPw ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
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
          </label>

          <div className="auth-foot-row">
            <span />
            <Link to="/forgot-password">Forgot password?</Link>
          </div>

          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
            {busy ? (
              <>
                <span className="spinner" /> Signing in...
              </>
            ) : (
              <>
                <KeyRound size={16} /> Sign in securely <ArrowRight size={15} />
              </>
            )}
          </button>
        </form>
      </div>

      <details className="demo-box">
        <summary>
          <KeyRound size={14} /> Demo accounts (password: <span className="mono">{DEMO_PASSWORD}</span>)
        </summary>
        <div className="demo-list">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              type="button"
              className="demo-item"
              onClick={() => {
                setEmail(acc.email)
                setPassword(DEMO_PASSWORD)
                setError('')
              }}
            >
              <span>
                <strong>{acc.label}</strong>
                <small>{acc.note}</small>
              </span>
              <span className="demo-email">{acc.email}</span>
            </button>
          ))}
        </div>
      </details>

      <div className="auth-foot">
        New to Doc-Vault? <Link to="/register">Create an account</Link> · <Link to="/">Back to home</Link>
      </div>
    </AuthShell>
  )
}
