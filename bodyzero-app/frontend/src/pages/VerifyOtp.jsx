
import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  MailCheck,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  Crosshair
} from 'lucide-react'

import { Brand } from '../components/AuthLayout'
import useAuth from '../hooks/useAuth'
import { errorText, resendOtp, verifyOtp } from '../lib/api'

/** Six-digit email verification. On success, the user is logged in. */
export default function VerifyOtp() {
  const { state } = useLocation()
  const navigate = useNavigate()
  const { acceptTokens } = useAuth()

  const [otp, setOtp] = useState('')
  const [error, setError] = useState('')
  const [note, setNote] = useState(
    state?.unverified
      ? 'Your email is not verified yet. Request a new code below.'
      : ''
  )
  const [busy, setBusy] = useState(false)
  const [resending, setResending] = useState(false)
  const [wait, setWait] = useState(state?.unverified ? 0 : 60)

  // Resend countdown
  useEffect(() => {
    if (wait <= 0) return

    const timer = setTimeout(() => {
      setWait((current) => current - 1)
    }, 1000)

    return () => clearTimeout(timer)
  }, [wait])

  // No email in navigation state: return to signup
  if (!state?.email) {
    return <Navigate to="/signup" replace />
  }

  // Accept digits only, maximum six
  const handleOtpChange = (e) => {
    const value = e.target.value.replace(/\D/g, '').slice(0, 6)
    setOtp(value)
    setError('')
  }

  // Verify OTP
  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setNote('')

    if (otp.length !== 6) {
      setError('Please enter the complete 6-digit verification code.')
      return
    }

    setBusy(true)

    try {
      const { data } = await verifyOtp(state.email, otp)

      acceptTokens(data)

      navigate(data.needs_onboarding ? '/onboarding' : '/dashboard', {
        replace: true
      })
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  // Resend verification code
  const resend = async () => {
    if (wait > 0 || resending) return

    setError('')
    setNote('')
    setResending(true)

    try {
      await resendOtp(state.email)

      setNote('A new verification code has been sent to your email.')
      setOtp('')
      setWait(60)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setResending(false)
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#041326] text-white">

      {/* SAME BACKGROUND AS LOGIN AND SIGNUP */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: "url('/images/login-target-bg.png')"
        }}
      />

      {/* READABILITY OVERLAY */}
      <div className="absolute inset-0 bg-[#041326]/35 pointer-events-none" />

      {/* SUBTLE BLUE HALO */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 50% 45%, rgba(0,112,220,0.14), transparent 65%)'
        }}
      />

      {/* PAGE CONTENT */}
      <div className="relative z-10 min-h-screen flex flex-col items-center justify-center px-4 py-4 sm:py-5">

        {/* BRAND */}
        <div className="mb-4">
          <Brand className="text-lg text-white" />
        </div>

        {/* VERIFICATION CARD */}
        <div className="w-full max-w-md rounded-3xl border border-sky-400/40 bg-[#071b31]/95 backdrop-blur-xl px-6 py-6 sm:px-8 sm:py-7 shadow-[0_0_55px_rgba(0,132,255,0.20)]">

          {/* ICON */}
          <div className="flex justify-center mb-4">
            <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-sky-400/10 border border-sky-400/25">
              <MailCheck
                size={25}
                className="text-sky-400"
                strokeWidth={1.7}
              />
            </div>
          </div>

          {/* HEADING */}
          <div className="text-center">

            <div className="flex items-center justify-center gap-2 mb-3">
              <Crosshair size={15} className="text-sky-400" />

              <span className="text-[10px] sm:text-xs tracking-[0.25em] uppercase text-sky-300">
                Account verification
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              Check your email
            </h1>

            <p className="text-slate-400 text-sm leading-relaxed mt-3">
              We've sent a 6-digit verification code to
            </p>

            <p className="text-sky-400 text-sm font-medium mt-1 break-all">
              {state.email}
            </p>
          </div>

          {/* ACCENT LINE */}
          <div className="h-1 w-14 rounded-full bg-sky-400 mx-auto mt-4 mb-5" />

          {/* OTP FORM */}
          <form onSubmit={submit} className="flex flex-col gap-3">

            {/* OTP INPUT */}
            <div>
              <label
                htmlFor="verification-otp"
                className="block text-sm text-slate-300 mb-3"
              >
                Verification code
              </label>

              <input
                id="verification-otp"
                name="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="000000"
                value={otp}
                onChange={handleOtpChange}
                required
                autoFocus
                disabled={busy}
                className="w-full rounded-xl border border-slate-600/70 bg-[#0b223a] py-3.5 px-4 text-center text-2xl font-semibold tracking-[0.65em] text-white placeholder:text-slate-600 placeholder:tracking-[0.65em] outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-400/15 disabled:opacity-60"              />

              <p className="text-xs text-slate-500 mt-3">
                Enter the 6-digit code sent to your inbox.
              </p>
            </div>

            {/* DEVELOPMENT MODE NOTE */}
            <div className="flex items-start gap-2 rounded-lg border border-sky-400/15 bg-sky-400/5 px-3 py-3">
              <ShieldCheck
                size={16}
                className="text-sky-400 shrink-0 mt-0.5"
              />

              <p className="text-xs text-slate-400 leading-relaxed">
                Development mode: the verification code is printed in the backend terminal.
              </p>
            </div>

            {/* ERROR MESSAGE */}
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
              >
                {error}
              </div>
            )}

            {/* SUCCESS MESSAGE */}
            {note && (
              <div
                role="status"
                className="rounded-lg border border-emerald-400/25 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-300"
              >
                {note}
              </div>
            )}

            {/* VERIFY BUTTON */}
            <button
              type="submit"
              disabled={busy || otp.length !== 6}
              className="group flex items-center justify-center gap-3 w-full rounded-xl bg-gradient-to-r from-sky-400 to-blue-500 py-4 font-semibold text-[#041326] shadow-lg shadow-sky-500/20 transition hover:brightness-110 hover:shadow-sky-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {busy ? 'Verifying...' : 'Verify email'}

              {!busy && (
                <ArrowRight
                  size={20}
                  className="transition-transform group-hover:translate-x-1"
                />
              )}
            </button>

            {/* RESEND CODE */}
            <div className="text-center pt-2">

              <p className="text-sm text-slate-400 mb-3">
                Didn't receive the code?
              </p>

              <button
                type="button"
                onClick={resend}
                disabled={wait > 0 || resending}
                className="inline-flex items-center justify-center gap-2 text-sm font-medium text-sky-400 hover:text-sky-300 transition disabled:text-slate-500 disabled:cursor-not-allowed"
              >
                <RefreshCw
                  size={15}
                  className={resending ? 'animate-spin' : ''}
                />

                {resending
                  ? 'Sending new code...'
                  : wait > 0
                    ? `Resend code in ${wait}s`
                    : 'Resend verification code'}
              </button>
            </div>

            {/* BACK TO LOGIN */}
            <div className="border-t border-slate-700/60 pt-5 mt-1 text-center">
              <Link
                to="/login"
                className="text-sm text-slate-400 hover:text-sky-400 transition"
              >
                Wrong email? <span className="font-medium text-sky-400">Back to login</span>
              </Link>
            </div>

          </form>
        </div>

        {/* FOOTER */}
        <p className="text-[10px] text-slate-500 mt-4 tracking-wide text-center">
          LAKSHZERO · SECURE EMAIL VERIFICATION
        </p>

      </div>
    </main>
  )
}
