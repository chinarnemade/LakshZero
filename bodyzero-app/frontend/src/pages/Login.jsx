
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  Crosshair
} from 'lucide-react'
import { Brand } from '../components/AuthLayout'
import useAuth from '../hooks/useAuth'
import { errorText } from '../lib/api'

export default function Login() {
  const { login, isLoading } = useAuth()
  const navigate = useNavigate()

  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')

    const f = new FormData(e.target)
    const email = f.get('email')

    try {
      const { needsOnboarding } = await login(
        email,
        f.get('password'),
        f.get('remember') === 'on'
      )

      navigate(needsOnboarding ? '/onboarding' : '/dashboard', {
        replace: true
      })
    } catch (err) {
      if (err.response?.status === 403) {
        navigate('/verify', {
          state: { email, purpose: 'verify', unverified: true }
        })
      } else {
        setError(errorText(err))
      }
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#041326] text-white">

      {/* BACKGROUND IMAGE - SAME AS SIGNUP */}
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
            LEFT SIDE - BRAND & TAGLINE
        --------------------------------- */}
        <section className="relative flex flex-col justify-center px-6 sm:px-10 min-[900px]:px-8 xl:px-16 py-12">

          {/* BRAND */}
          <div className="absolute top-7 left-6 sm:left-10 min-[900px]:left-8 xl:left-16">
            <Brand className="text-lg text-white" />
          </div>

          {/* TAGLINE */}
          <div className="relative mt-20 min-[900px]:mt-0 min-[900px]:translate-y-8 max-w-xl">

            <div className="flex items-center gap-3 mb-6">
              <Crosshair
                className="text-sky-400 shrink-0"
                size={24}
              />

              <span className="text-xs tracking-[0.25em] xl:tracking-[0.3em] uppercase text-sky-300">
                Precision. Consistency. Progress.
              </span>
            </div>

            <h1 className="whitespace-nowrap text-3xl sm:text-4xl min-[900px]:text-4xl xl:text-5xl 2xl:text-6xl font-semibold leading-tight tracking-tight">
              Train
              <span className="text-sky-400 mx-2 xl:mx-3">·</span>
              <span className="text-sky-400">Analyse</span>
              <span className="text-sky-400 mx-2 xl:mx-3">·</span>
              Improve
            </h1>

            <div className="mt-7 h-1 w-24 rounded-full bg-sky-400 shadow-[0_0_22px_rgba(56,189,248,0.8)]" />

          </div>
        </section>

        {/* --------------------------------
            RIGHT SIDE - LOGIN CARD
        --------------------------------- */}
        <section className="flex items-center justify-center px-5 sm:px-8 min-[900px]:px-5 xl:px-12 py-12">

          <div className="w-full max-w-md min-[900px]:max-w-[420px] rounded-3xl border border-sky-400/40 bg-[#071b31]/90 backdrop-blur-xl p-7 sm:p-10 shadow-[0_0_55px_rgba(0,132,255,0.20)]">

            {/* BRAND */}
            <div className="flex justify-center mb-8">
              <Brand className="text-base text-white" />
            </div>

            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              Welcome back
            </h2>

            <p className="text-slate-400 text-sm mt-2">
              Log in to continue your training journey.
            </p>

            <div className="h-1 w-14 rounded-full bg-sky-400 mt-6 mb-7" />

            <form onSubmit={submit} className="flex flex-col gap-4">

              {/* EMAIL */}
              <div>
                <label
                  htmlFor="login-email"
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
                    id="login-email"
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
                  htmlFor="login-password"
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
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    required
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

              {/* REMEMBER ME & FORGOT PASSWORD */}
              <div className="flex items-center justify-between gap-3 text-sm">

                <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    name="remember"
                    defaultChecked
                    className="h-4 w-4 accent-sky-400"
                  />
                  Remember me
                </label>

                <Link
                  to="/forgot-password"
                  className="text-sky-400 hover:text-sky-300 transition"
                >
                  Forgot password?
                </Link>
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

              {/* LOGIN BUTTON */}
              <button
                type="submit"
                disabled={isLoading}
                className="group flex items-center justify-center gap-3 w-full rounded-xl bg-gradient-to-r from-sky-400 to-blue-500 py-4 font-semibold text-[#041326] shadow-lg shadow-sky-500/20 transition hover:brightness-110 hover:shadow-sky-500/30 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isLoading ? 'Logging in...' : 'Log in'}

                {!isLoading && (
                  <ArrowRight
                    size={20}
                    className="transition-transform group-hover:translate-x-1"
                  />
                )}
              </button>

              {/* SIGNUP LINK */}
              <p className="text-sm text-center text-slate-400 mt-2">
                New here?{' '}
                <Link
                  to="/signup"
                  className="font-medium text-sky-400 hover:text-sky-300 transition"
                >
                  Create an account
                </Link>
              </p>

            </form>
          </div>
        </section>
      </div>
    </main>
  )
}
