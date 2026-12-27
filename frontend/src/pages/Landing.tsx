import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Database,
  Download,
  FileCheck2,
  FileText,
  Fingerprint,
  FolderLock,
  Gavel,
  History,
  Landmark,
  Lock,
  ScanSearch,
  Scale,
  Share2,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Users,
} from 'lucide-react'

const FEATURES = [
  {
    icon: FolderLock,
    title: 'Centralised case vault',
    text: 'Case files, FIRs, witness statements, forensic reports, charge sheets and judgments live in one organised, searchable repository.',
  },
  {
    icon: Users,
    title: 'Role-based access control',
    text: 'Nine role profiles with security clearance levels. Database row-level security enforces every read and write, not just the interface.',
  },
  {
    icon: Fingerprint,
    title: 'Tamper-evident integrity',
    text: 'Every file gets a SHA-256 checksum on upload. Integrity checks and digital signatures prove that a record was not altered.',
  },
  {
    icon: History,
    title: 'Immutable audit trail',
    text: 'A hash-chained log records every view, upload, signature, share and approval. One click verifies the whole chain.',
  },
  {
    icon: FileCheck2,
    title: 'Version control & signatures',
    text: 'Upload new versions without losing history. Authorised officers sign a specific version with a verifiable signature hash.',
  },
  {
    icon: Share2,
    title: 'Secure collaboration',
    text: 'Share with a department or an officer, set view or download rights, add an expiry date and revoke access at any time.',
  },
]

const STEPS = [
  { no: '01', title: 'Register with your unit', text: 'Create an account with your name, badge number, department and requested role.' },
  { no: '02', title: 'Administrator approves', text: 'The administrator verifies your identity and assigns your role and security clearance.' },
  { no: '03', title: 'Upload & protect', text: 'Files are hashed, stored in a private bucket and recorded with version and audit metadata.' },
  { no: '04', title: 'Collaborate & verify', text: 'Sign, share and track every action. Anyone authorised can verify integrity and the audit chain.' },
]

const ROLES = [
  { icon: UserCheck, name: 'Investigating Officer', text: 'Owns case files, uploads documents and evidence' },
  { icon: Building2, name: 'Station Head / Inspector', text: 'Supervises station cases and custody' },
  { icon: ScanSearch, name: 'Forensic Specialist', text: 'Examines evidence and files reports' },
  { icon: Scale, name: 'Legal / Prosecutor', text: 'Prepares filings and shares with the court' },
  { icon: Gavel, name: 'Judicial Officer', text: 'Manages orders, hearings and judgments' },
  { icon: Lock, name: 'Audit & Compliance', text: 'Read-only oversight and chain verification' },
]

export default function Landing() {
  return (
    <div className="lp">
      <header className="lp-nav">
        <div className="lp-nav-inner">
          <Link to="/" className="brand-lockup flex items-center gap-1" style={{ color: 'inherit', textDecoration: 'none' }}>
            <span className="brand-mark small">
              <ShieldCheck size={19} />
            </span>
            <span>
              <span className="brand-name">
                Doc-<span>Vault</span>
              </span>
              <span className="brand-tag">SECURE LEGAL DMS</span>
            </span>
          </Link>
          <nav className="lp-links">
            <a href="#features">Features</a>
            <a href="#workflow">How it works</a>
            <a href="#roles">Roles</a>
            <a href="#security">Security</a>
          </nav>
          <div className="lp-actions">
            <Link className="btn btn-ghost btn-sm" to="/login">
              Sign in
            </Link>
            <Link className="btn btn-primary btn-sm" to="/register">
              Get access <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </header>

      <section className="lp-hero">
        <div>
          <span className="lp-eyebrow">
            <ShieldCheck size={13} /> SIH 2026 · Legal & Investigation DMS
          </span>
          <h1 className="lp-title">
            Every case document. <span className="grad">Verified. Protected. Traceable.</span>
          </h1>
          <p className="lp-lead">
            Doc-Vault is a secure digital document management system for law enforcement agencies, forensic labs,
            prosecution offices and courts. Store sensitive legal records, control who can see them, prove they were
            never altered and track every single action.
          </p>
          <div className="lp-cta">
            <Link className="btn btn-primary" to="/login">
              Open secure workspace <ArrowRight size={16} />
            </Link>
            <Link className="btn btn-secondary" to="/register">
              Request an account
            </Link>
            <a
              className="btn btn-secondary"
              href="https://github.com/harshit2k9/Doc-Vault/releases/latest/download/Doc-Vault.apk"
              aria-label="Download the latest Doc-Vault Android APK"
            >
              <Download size={16} /> Download Android APK
            </a>
          </div>
          <div className="lp-trust">
            <span>
              <CheckCircle2 size={15} /> Row-level security in Postgres
            </span>
            <span>
              <CheckCircle2 size={15} /> SHA-256 integrity checks
            </span>
            <span>
              <CheckCircle2 size={15} /> Hash-chained audit log
            </span>
            <span>
              <CheckCircle2 size={15} /> Android app included
            </span>
          </div>
        </div>

        <div className="lp-visual">
          <div className="vault-card">
            <div className="vault-head">
              <div>
                <strong>Case CR-2026-0001 · Digital Payment Fraud Network</strong>
                <small>Case team access · L3 Confidential</small>
              </div>
              <span className="badge badge-amber">Under Investigation</span>
            </div>
            <div className="vault-list">
              <div className="vault-row">
                <span className="vr-icon">
                  <FileText size={16} />
                </span>
                <span className="vr-main">
                  <strong>Forensic Report - Seized Mobile Phone</strong>
                  <small>v2 · SHA-256 verified · signed by FSL</small>
                </span>
                <span className="badge badge-green">Verified</span>
              </div>
              <div className="vault-row">
                <span className="vr-icon gold">
                  <FileText size={16} />
                </span>
                <span className="vr-main">
                  <strong>FIR-2026-0142 - First Information Report</strong>
                  <small>v1 · locked · restricted to CIU</small>
                </span>
                <span className="badge badge-violet">L3</span>
              </div>
              <div className="vault-row">
                <span className="vr-icon green">
                  <FileText size={16} />
                </span>
                <span className="vr-main">
                  <strong>Witness Statement - Complainant</strong>
                  <small>v1 · shared with District Prosecution Office</small>
                </span>
                <span className="badge badge-cyan">Shared</span>
              </div>
              <div className="vault-row">
                <span className="vr-icon violet">
                  <History size={16} />
                </span>
                <span className="vr-main">
                  <strong>Audit chain integrity</strong>
                  <small>1,284 entries verified · 0 breaks</small>
                </span>
                <span className="badge badge-green">Valid</span>
              </div>
            </div>
          </div>
          <div className="vault-float">
            <BadgeCheck size={22} />
            <span>
              <strong>Evidence custody trail</strong>
              <small>Every transfer logged with time and officer</small>
            </span>
          </div>
        </div>
      </section>

      <section className="lp-stats">
        <div className="lp-stats-inner">
          <div className="lp-stat">
            <strong>5 levels</strong>
            <span>of confidentiality with clearance checks</span>
          </div>
          <div className="lp-stat">
            <strong>9 roles</strong>
            <span>from investigating officer to public user</span>
          </div>
          <div className="lp-stat">
            <strong>SHA-256</strong>
            <span>checksum on every file and audit entry</span>
          </div>
          <div className="lp-stat">
            <strong>100%</strong>
            <span>of document actions written to the audit chain</span>
          </div>
        </div>
      </section>

      <section className="lp-section" id="features">
        <div className="lp-section-head">
          <span className="eyebrow">Built for evidence integrity</span>
          <h2>Paper files slow cases down. Leaked files end them.</h2>
          <p>
            Doc-Vault replaces scattered paper and shared drives with one controlled vault where access, integrity and
            accountability are enforced by the database itself.
          </p>
        </div>
        <div className="lp-grid">
          {FEATURES.map((f) => {
            const Icon = f.icon
            return (
              <div className="lp-feature" key={f.title}>
                <span className="lf-icon">
                  <Icon size={21} />
                </span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            )
          })}
        </div>
      </section>

      <section className="lp-section" id="workflow">
        <div className="lp-section-head">
          <span className="eyebrow">How it works</span>
          <h2>From registration to courtroom in four controlled steps.</h2>
        </div>
        <div className="lp-steps">
          {STEPS.map((s) => (
            <div className="lp-step" key={s.no}>
              <span className="step-no">STEP {s.no}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="lp-section" id="roles">
        <div className="lp-section-head">
          <span className="eyebrow">Role based by design</span>
          <h2>The right access for every stakeholder.</h2>
          <p>
            Each role gets a different view of the vault. Security clearance and case membership decide which
            documents a person can open, download, sign or share.
          </p>
        </div>
        <div className="lp-roles">
          {ROLES.map((r) => {
            const Icon = r.icon
            return (
              <div className="lp-role" key={r.name}>
                <Icon size={18} />
                <div>
                  <strong>{r.name}</strong>
                  <span>{r.text}</span>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section className="lp-section" id="security">
        <div className="lp-section-head">
          <span className="eyebrow">Defence in depth</span>
          <h2>Security that does not depend on the honour system.</h2>
        </div>
        <div className="lp-grid">
          <div className="lp-feature">
            <span className="lf-icon">
              <Database size={21} />
            </span>
            <h3>Database enforced policy</h3>
            <p>
              Row-level security policies check role, clearance, case membership and active shares on every query.
              Private storage buckets allow signed, short-lived links only.
            </p>
          </div>
          <div className="lp-feature">
            <span className="lf-icon">
              <Fingerprint size={21} />
            </span>
            <h3>Signature & integrity proof</h3>
            <p>
              Each signature binds the file checksum, signer and signing time. A verification check recomputes the
              file hash in your browser and compares it with the vault record.
            </p>
          </div>
          <div className="lp-feature">
            <span className="lf-icon">
              <Landmark size={21} />
            </span>
            <h3>Two-factor & session control</h3>
            <p>
              Optional TOTP authenticator, one-time recovery and automatic sign out after inactivity keep unattended
              terminals from leaking case data.
            </p>
          </div>
        </div>
      </section>

      <section className="lp-cta-band">
        <div className="lp-cta-inner">
          <div>
            <h2>Ready for the field and the courtroom.</h2>
            <p>
              Use Doc-Vault in the browser on any desktop, or install the Android app for officers on patrol. One
              Supabase backend, one audit trail, every action covered.
            </p>
          </div>
          <div className="lp-cta">
            <Link className="btn btn-gold" to="/login">
              Sign in to Doc-Vault <ArrowRight size={16} />
            </Link>
            <a className="btn btn-secondary" href="#features">
              <Smartphone size={16} /> Explore features
            </a>
          </div>
        </div>
      </section>

      <footer className="lp-footer">
        <div className="flex items-center gap-1">
          <span className="brand-mark small">
            <ShieldCheck size={18} />
          </span>
          <span>© 2026 Doc-Vault · Secure Digital Document Management System</span>
        </div>
        <div className="lp-links">
          <Link to="/login">Sign in</Link>
          <Link to="/register">Register</Link>
          <Link to="/forgot-password">Forgot password</Link>
          <a href="https://github.com/harshit2k9/Doc-Vault/releases/latest/download/Doc-Vault.apk">Download Android APK</a>
        </div>
      </footer>
    </div>
  )
}
