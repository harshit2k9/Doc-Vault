import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { Clock, LogOut, RefreshCw, ShieldAlert, ShieldX } from 'lucide-react'
import Layout from './components/Layout'
import { Spinner, ToastProvider } from './components/ui'
import { AuthProvider, useAuth } from './lib/auth'
import { isSupabaseConfigured } from './lib/supabase'
import type { Profile } from './lib/types'
import { formatDate } from './lib/utils'

import Landing from './pages/Landing'
import Login from './pages/Login'
import Register from './pages/Register'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Mfa from './pages/Mfa'
import SetupScreen from './pages/SetupScreen'
import Dashboard from './pages/Dashboard'
import Cases from './pages/Cases'
import CaseDetail from './pages/CaseDetail'
import Documents from './pages/Documents'
import DocumentDetail from './pages/DocumentDetail'
import Upload from './pages/Upload'
import SearchPage from './pages/Search'
import Shared from './pages/Shared'
import Audit from './pages/Audit'
import Admin from './pages/Admin'
import Security from './pages/Security'
import ProfilePage from './pages/Profile'

function FullLoader({ label = 'Securing your session...' }: { label?: string }) {
  return (
    <div className="status-screen">
      <Spinner label={label} />
    </div>
  )
}

function AccountStatus({ profile }: { profile: Profile }) {
  const { signOut, reloadProfile } = useAuth()
  const rejected = profile.status === 'rejected' || profile.status === 'suspended'
  return (
    <div className="status-screen">
      <div className="card status-card">
        <div className={`status-icon ${rejected ? 'bad' : 'warn'}`}>
          {rejected ? <ShieldX size={32} /> : <Clock size={32} />}
        </div>
        <span className="eyebrow">Account {profile.status}</span>
        <h2>
          {rejected
            ? profile.status === 'suspended'
              ? 'Your account is suspended'
              : 'Your registration was not approved'
            : 'Waiting for administrator approval'}
        </h2>
        {!rejected && (
          <p>
            Your identity request was received on {formatDate(profile.created_at, true)}. An administrator must verify
            your details and assign your role and security clearance before you can open case documents.
          </p>
        )}
        {rejected && (
          <p>
            {profile.status_reason
              ? `Reason: ${profile.status_reason}`
              : 'Contact your system administrator for more information about this decision.'}
          </p>
        )}
        <div className="meta-grid mt-2" style={{ textAlign: 'left' }}>
          <div className="meta-item">
            <div className="meta-label">Registered email</div>
            <div className="meta-value">{profile.email}</div>
          </div>
          <div className="meta-item">
            <div className="meta-label">Requested role</div>
            <div className="meta-value">{profile.role}</div>
          </div>
        </div>
        <div className="flex gap-1 wrap mt-3" style={{ justifyContent: 'center' }}>
          <button type="button" className="btn btn-secondary" onClick={() => void reloadProfile()}>
            <RefreshCw size={15} /> Check status again
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void signOut()}>
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </div>
    </div>
  )
}

function RequireAuth() {
  const { session, profile, loading, mfaRequired } = useAuth()
  const location = useLocation()

  if (loading) return <FullLoader />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (mfaRequired) return <Navigate to="/mfa" replace />
  if (!profile) {
    return (
      <div className="status-screen">
        <div className="card status-card">
          <div className="status-icon bad">
            <ShieldAlert size={32} />
          </div>
          <h2>Profile not found</h2>
          <p>Your login worked, but no Doc-Vault profile is linked to this account yet. Sign out and register again.</p>
          <SignOutButton />
        </div>
      </div>
    )
  }
  if (profile.status !== 'active') return <AccountStatus profile={profile} />
  return <Layout />
}

function SignOutButton() {
  const { signOut } = useAuth()
  return (
    <button type="button" className="btn btn-secondary mt-2" onClick={() => void signOut()}>
      <LogOut size={15} /> Sign out
    </button>
  )
}

function GuestRoute() {
  const { session, profile, loading, mfaRequired } = useAuth()
  if (loading) return <FullLoader label="Checking your session..." />
  if (session && mfaRequired) return <Navigate to="/mfa" replace />
  if (session && profile?.status === 'active' && !mfaRequired) return <Navigate to="/app" replace />
  return <Outlet />
}

function NotFound() {
  return (
    <div className="status-screen">
      <div className="card status-card">
        <div className="status-icon warn">
          <ShieldAlert size={32} />
        </div>
        <h2>Page not found</h2>
        <p>The page you requested does not exist in Doc-Vault.</p>
        <a className="btn btn-primary mt-2" href="/">
          Back to home
        </a>
      </div>
    </div>
  )
}

export default function App() {
  if (!isSupabaseConfigured) {
    return <SetupScreen />
  }

  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route element={<GuestRoute />}>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
            </Route>
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/mfa" element={<Mfa />} />
            <Route element={<RequireAuth />}>
              <Route path="/app" element={<Dashboard />} />
              <Route path="/app/cases" element={<Cases />} />
              <Route path="/app/cases/:caseId" element={<CaseDetail />} />
              <Route path="/app/documents" element={<Documents />} />
              <Route path="/app/documents/:docId" element={<DocumentDetail />} />
              <Route path="/app/upload" element={<Upload />} />
              <Route path="/app/search" element={<SearchPage />} />
              <Route path="/app/shared" element={<Shared />} />
              <Route path="/app/audit" element={<Audit />} />
              <Route path="/app/admin" element={<Admin />} />
              <Route path="/app/security" element={<Security />} />
              <Route path="/app/profile" element={<ProfilePage />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
