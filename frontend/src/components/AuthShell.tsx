import type { ReactNode } from 'react'
import { CheckCircle2, ShieldCheck } from 'lucide-react'

const POINTS = [
  { title: 'Row-level security', text: 'Every query is filtered by your role, clearance level and case team.' },
  { title: 'Tamper-evident records', text: 'SHA-256 file hashes, digital signatures and a hash-chained audit log.' },
  { title: 'Controlled collaboration', text: 'Share documents with departments or officers with expiry and revoke controls.' },
]

export default function AuthShell({
  title,
  subtitle,
  children,
  wide,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  wide?: boolean
}) {
  return (
    <div className="auth-wrap">
      <section className="auth-visual">
        <a className="auth-logo" href="/" style={{ color: 'inherit', textDecoration: 'none' }}>
          <span className="brand-mark">
            <ShieldCheck size={22} />
          </span>
          <span>
            <span className="brand-name">
              Doc-<span>Vault</span>
            </span>
            <span className="brand-tag">SECURE LEGAL DMS</span>
          </span>
        </a>

        <div className="auth-visual-inner">
          <span className="eyebrow">Protect · Verify · Access</span>
          <h1>
            Every case document. <em>Verified. Protected. Traceable.</em>
          </h1>
          <p>
            Doc-Vault gives police units, forensic labs, prosecutors and courts one secure vault for FIRs, evidence
            records, statements, charge sheets and judgments.
          </p>
          <div className="auth-points">
            {POINTS.map((p) => (
              <div className="auth-point" key={p.title}>
                <CheckCircle2 size={17} />
                <div>
                  <strong>{p.title}</strong>
                  {p.text}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="auth-visual-foot">
          <span>SIH 2026 · Software Edition</span>
          <span>Supabase secured</span>
          <span>Web + Android</span>
        </div>
      </section>

      <section className="auth-panel">
        <div className={`auth-card${wide ? ' wide' : ''}`}>
          <div className="auth-head">
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {children}
        </div>
      </section>
    </div>
  )
}
