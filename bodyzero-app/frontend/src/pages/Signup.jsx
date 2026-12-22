
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  Crosshair,
  Activity,
  TrendingUp
} from 'lucide-react'
import { Brand } from '../components/AuthLayout'
import { errorText, signup } from '../lib/api'

// ------------------------------------------
// PASSWORD STRENGTH
// ------------------------------------------

export function passwordScore(pw) {
  if (pw.length < 8) return 0

  const points = [
    /[a-z]/.test(pw) && /[A-Z]/.test(pw),
    /\d/.test(pw),
    /[^A-Za-z0-9]/.test(pw),
    pw.length >= 12
  ]

  return Math.max(1, points.filter(Boolean).length)
}

const LEVELS = [
  ['Too short', 'bg-red-500'],
  ['Weak', 'bg-red-500'],
  ['Fair', 'bg-amber-400'],
  ['Good', 'bg-sky-400'],
  ['Strong', 'bg-emerald-400']
]

export function PasswordStrength({ password }) {
  if (!password) return null

  const score = passwordScore(password)

  return (
    <div className="flex items-center gap-3 -mt-2" aria-live="polite">
      <div className="flex gap-1 flex-1" aria-hidden>
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className={`h-1.5 flex-1 rounded ${
              n <= score ? LEVELS[score][1] : 'bg-slate-700'
            }`}
          />
        ))}
      </div>

      <span className="text-xs text-slate-400 w-16 text-right">
        {LEVELS[score][0]}
      </span>
    </div>
  )
}

// ------------------------------------------
// SIGNUP PAGE
// ------------------------------------------

export default function Signup() {
  const navigate = useNavigate()

  const [pw, setPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')

    const f = new FormData(e.target)
    const email = f.get('email')

    if (pw.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }

    if (pw !== confirmPw) {
      setError('Passwords do not match. Please try again.')
      return
    }

    setBusy(true)

    try {
      await signup(email, pw)

      navigate('/verify', {
        state: { email, purpose: 'verify' }
      })
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#041326] text-white">

      {/* BACKGROUND IMAGE */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: "url('/images/login-target-bg.png')"
        }}
      />

      {/* READABILITY OVERLAY */}
      <div className="absolute inset-0 bg-[#041326]/20 pointer-events-none" />

      {/* MAIN LAYOUT */}
      <div className="relative z-10 min-h-screen grid grid-cols-1 min-[900px]:grid-cols-[1.1fr_0.9fr]">

        {/* --------------------------------
            LEFT SIDE - INTRODUCTION
        --------------------------------- */}
        <section className="relative flex flex-col justify-center px-6 sm:px-10 min-[900px]:px-8 xl:px-16 py-12">

          {/* BRAND */}
          <div className="absolute top-7 left-6 sm:left-10 min-[900px]:left-8 xl:left-16">
            <Brand className="text-lg text-white" />
          </div>

          {/* JOURNEY MESSAGE */}
          <div className="relative mt-20 min-[900px]:mt-0 min-[900px]:translate-y-8 max-w-xl">

            <div className="flex items-center gap-3 mb-6">
              <Crosshair className="text-sky-400 shrink-0" size={24} />

              <span className="text-xs tracking-[0.25em] xl:tracking-[0.3em] uppercase text-sky-300">
                Every shot. Every session. Every improvement.
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl min-[900px]:text-4xl xl:text-6xl font-semibold leading-tight tracking-tight">
              Join the
              <br />
              <span className="text-sky-400">LakshZero</span>
              {' '}Journey
            </h1>

            <div className="mt-7 h-1 w-24 rounded-full bg-sky-400 shadow-[0_0_22px_rgba(56,189,248,0.8)]" />

            <p className="mt-7 text-base sm:text-lg text-slate-300 leading-relaxed max-w-lg">
              A smarter way to train, understand your shooting
              performance and work towards consistency with
              computer-vision-powered insights.
            </p>

            {/* KEY BENEFITS */}
            <div className="flex flex-wrap items-center gap-x-5 xl:gap-x-7 gap-y-5 mt-10">

              <div className="flex items-center gap-3">
                <Crosshair className="text-sky-400 shrink-0" size={25} />

                <span className="text-sm text-slate-200 leading-snug">
                  Track
                  <br />
                  Your Form
                </span>
              </div>

              <div className="hidden sm:block h-10 w-px bg-sky-400/30" />

              <div className="flex items-center gap-3">
                <Activity className="text-sky-400 shrink-0" size={25} />

                <span className="text-sm text-slate-200 leading-snug">
                  Analyse
                  <br />
                  Your Stability
                </span>
              </div>

              <div className="hidden sm:block h-10 w-px bg-sky-400/30" />

              <div className="flex items-center gap-3">
                <TrendingUp className="text-sky-400 shrink-0" size={25} />

                <span className="text-sm text-slate-200 leading-snug">
                  Improve
                  <br />
                  Your Performance
                </span>
              </div>

            </div>
          </div>
        </section>

        {/* --------------------------------
            RIGHT SIDE - SIGNUP CARD
        --------------------------------- */}
        <section className="flex items-center justify-center px-5 sm:px-8 min-[900px]:px-5 xl:px-12 py-12">

          <div className="w-full max-w-md min-[900px]:max-w-[420px] rounded-3xl border border-sky-400/40 bg-[#071b31]/90 backdrop-blur-xl p-7 sm:p-10 shadow-[0_0_55px_rgba(0,132,255,0.20)]">

            {/* BRAND */}
            <div className="flex justify-center mb-8">
              <Brand className="text-base text-white" />
            </div>

            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              Create your account
            </h2>

            <p className="text-slate-400 text-sm mt-2">
              Join LakshZero and start your training journey.
            </p>

            <div className="h-1 w-14 rounded-full bg-sky-400 mt-6 mb-7" />

            <form onSubmit={submit} className="flex flex-col gap-4">

              {/* EMAIL */}
              <div>
                <label
                  htmlFor="signup-email"
                  className="block text-sm text-slate-300 mb-2"
                >
                  Email address
                </label>

                <div className="relative">
                  <Mail
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-sky-400"
                    size={19}
                  />

                  <input
                    id="signup-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="Enter your email"
                    required
                    className="w-full rounded-xl border border-slate-600/70 bg-[#0b223a] py-3.5 pl-12 pr-4 text-white placeholder:text-slate-500 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-400/15"
                  />
                </div>
              </div>

              {/* PASSWORD */}
              <div>
                <label
                  htmlFor="signup-password"
                  className="block text-sm text-slate-300 mb-2"
                >
                  Password
                </label>

                <div className="relative">
                  <LockKeyhole
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-sky-400"
                    size={19}
                  />

                  <input
                    id="signup-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Create a password"
                    required
                    minLength={8}
                    value={pw}
                    onChange={(e) => setPw(e.target.value)}
                    className="w-full rounded-xl border border-slate-600/70 bg-[#0b223a] py-3.5 pl-12 pr-12 text-white placeholder:text-slate-500 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-400/15"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-sky-400"
                  >
                    {showPassword
                      ? <EyeOff size={19} />
                      : <Eye size={19} />
                    }
                  </button>
                </div>
              </div>

              {/* PASSWORD STRENGTH */}
              <PasswordStrength password={pw} />

              {/* CONFIRM PASSWORD */}
              <div>
                <label
                  htmlFor="confirm-password"
                  className="block text-sm text-slate-300 mb-2"
                >
                  Confirm password
                </label>

                <div className="relative">
                  <LockKeyhole
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-sky-400"
                    size={19}
                  />

                  <input
                    id="confirm-password"
                    name="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    required
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    className="w-full rounded-xl border border-slate-600/70 bg-[#0b223a] py-3.5 pl-12 pr-12 text-white placeholder:text-slate-500 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-400/15"
                  />

                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-sky-400"
                  >
                    {showConfirmPassword
                      ? <EyeOff size={19} />
                      : <Eye size={19} />
                    }
                  </button>
                </div>
              </div>

              {/* ERROR */}
              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
                >
                  {error}
                </div>
              )}

              {/* SIGNUP BUTTON */}
              <button
                type="submit"
                disabled={busy}
                className="group flex items-center justify-center gap-3 w-full rounded-xl bg-gradient-to-r from-sky-400 to-blue-500 py-4 font-semibold text-[#041326] shadow-lg shadow-sky-500/20 transition hover:brightness-110 hover:shadow-sky-500/30 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {busy ? 'Creating account...' : 'Create account'}

                {!busy && (
                  <ArrowRight
                    size={20}
                    className="transition-transform group-hover:translate-x-1"
                  />
                )}
              </button>

              {/* LOGIN LINK */}
              <p className="text-sm text-center text-slate-400 mt-2">
                Already have an account?{' '}
                <Link
                  to="/login"
                  className="font-medium text-sky-400 hover:text-sky-300 transition"
                >
                  Log in
                </Link>
              </p>

              <p className="text-xs text-center text-slate-500 mt-1">
                We'll send a 6-digit code to verify your email.
              </p>

            </form>
          </div>
        </section>
      </div>
    </main>
  )
}
