import { useState, type FormEvent } from 'react'
import { Database, ShieldCheck } from 'lucide-react'
import { Alert } from '../components/ui'
import { saveRuntimeSupabaseConfig } from '../lib/supabase'

export default function SetupScreen() {
  const [url, setUrl] = useState('')
  const [anonKey, setAnonKey] = useState('')
  const [error, setError] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError('')
    const cleanUrl = url.trim().replace(/\/$/, '')
    const cleanKey = anonKey.trim()
    if (!/^https?:\/\/.+/i.test(cleanUrl)) {
      setError('Enter the full Supabase project URL, for example https://your-project-ref.supabase.co')
      return
    }
    if (cleanKey.length < 30) {
      setError('The anon (publishable) key looks too short. Copy the complete key from Supabase Project Settings → API Keys.')
      return
    }
    saveRuntimeSupabaseConfig(cleanUrl, cleanKey)
    window.location.reload()
  }

  return (
    <div className="setup-wrap">
      <div className="card setup-card">
        <div className="flex items-center gap-1">
          <span className="brand-mark">
            <ShieldCheck size={22} />
          </span>
          <div>
            <div className="brand-name">
              Doc-<span>Vault</span>
            </div>
            <div className="brand-tag">SECURE LEGAL DMS</div>
          </div>
        </div>
        <h1>Connect your Supabase project</h1>
        <p>
          This build does not have Supabase keys yet. Paste the project URL and the public anon key below to activate
          the vault. Both values are public client settings and are stored only in this browser.
        </p>
        <ol className="steps-list">
          <li>Open your project at supabase.com → Project Settings → Data API. Copy the Project URL.</li>
          <li>Open Project Settings → API Keys. Copy the anon / publishable key.</li>
          <li>Run the SQL files in <code className="mono">supabase/migrations</code> in the SQL Editor (once per project).</li>
        </ol>

        {error && <Alert tone="error">{error}</Alert>}

        <form onSubmit={submit}>
          <label className="field">
            <span className="field-label">
              Supabase project URL <em>*</em>
            </span>
            <input
              className="input"
              type="url"
              placeholder="https://abcdefghijklm.supabase.co"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              required
            />
          </label>
          <label className="field">
            <span className="field-label">
              Anon / publishable key <em>*</em>
            </span>
            <textarea
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
              value={anonKey}
              onChange={(e) => setAnonKey(e.target.value)}
              rows={3}
              required
            />
          </label>
          <button className="btn btn-primary btn-block" type="submit">
            <Database size={16} /> Connect and open Doc-Vault
          </button>
        </form>
      </div>
    </div>
  )
}
