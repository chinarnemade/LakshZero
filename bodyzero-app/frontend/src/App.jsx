
import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import AppShell from './components/AppShell'
import useAuth from './hooks/useAuth'
import ForgotPassword from './pages/ForgotPassword'
import Login from './pages/Login'
import Quote from './pages/Quote'
import Signup from './pages/Signup'
import VerifyOtp from './pages/VerifyOtp'
import Welcome from './pages/Welcome'

// Logged-in pages load when first opened, so sign-in pages don't wait for chart libraries.
const Biomechanics = lazy(() => import('./pages/Biomechanics'))
const BodyZero = lazy(() => import('./pages/BodyZero'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const TrainingDiary = lazy(() => import('./pages/TrainingDiary'))
const Fatigue = lazy(() => import('./pages/Fatigue'))
const Privacy = lazy(() => import('./pages/Privacy'))
const Progress = lazy(() => import('./pages/Progress'))
const OverallProgress = lazy(() => import('./pages/OverallProgress'))
const Reports = lazy(() => import('./pages/Reports'))
const Settings = lazy(() => import('./pages/Settings'))
const Onboarding = lazy(() => import('./pages/Onboarding'))
const SessionAnalysis = lazy(() => import('./pages/SessionAnalysis'))
const SessionDetail = lazy(() => import('./pages/SessionDetail'))

function Protected({ children }) {
  return useAuth().isAuthenticated
    ? children
    : <Navigate to="/login" replace />
}

/** Logged-out pages send a logged-in user straight to the dashboard. */
function Public({ children }) {
  return useAuth().isAuthenticated
    ? <Navigate to="/dashboard" replace />
    : children
}

export default function App() {
  return (
    <Suspense fallback={<p className="p-8 text-bodyzero-muted">Loading…</p>}>
      <Routes>
        <Route path="/" element={<Public><Welcome /></Public>} />
        <Route path="/login" element={<Public><Login /></Public>} />
        <Route path="/signup" element={<Public><Signup /></Public>} />
        <Route path="/verify" element={<VerifyOtp />} />
        <Route path="/forgot-password" element={<Public><ForgotPassword /></Public>} />
        <Route path="/quote" element={<Quote />} />

        <Route path="/onboarding" element={<Protected><Onboarding /></Protected>} />

        <Route element={<Protected><AppShell /></Protected>}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/training-diary" element={<TrainingDiary />} />
          <Route path="/session-analysis" element={<SessionAnalysis />} />
          <Route path="/sessions/:folder" element={<SessionDetail />} />

          <Route path="/body-zero" element={<BodyZero />} />
          <Route path="/biomechanics" element={<Biomechanics />} />
          <Route path="/fatigue" element={<Fatigue />} />

          {/* Session-to-session comparison */}
          <Route path="/progress" element={<Progress />} />

          {/* Long-term athlete progress */}
          <Route path="/overall-progress" element={<OverallProgress />} />

          <Route path="/reports" element={<Reports />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/privacy" element={<Privacy />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
