import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import Button from '../components/ui/Button'
import Input, { Alert } from '../components/ui/Input'
import { PasswordStrength } from './Signup'
import { errorText, forgotPassword, resetPassword } from '../lib/api'

/** Step 1: email -> a reset code is sent. Step 2: code + new password. */
export default function ForgotPassword() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [pw, setPw] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (fn) => {
    setError(''); setBusy(true)
    try { await fn() } catch (err) { setError(errorText(err)) } finally { setBusy(false) }
  }
  const request = (e) => { e.preventDefault(); run(async () => { await forgotPassword(email); setSent(true) }) }
  const reset = (e) => {
    e.preventDefault()
    if (pw.length < 8) return setError('Password must be at least 8 characters long')
    run(async () => {
      await resetPassword(email, new FormData(e.target).get('otp'), pw)
      navigate('/login', { replace: true })
    })
  }

  return (
    <AuthLayout title="Reset your password" subtitle={sent ? `Enter the code sent to ${email} and choose a new password.` : 'Enter your email and we will send you a reset code.'}>
      {!sent ? (
        <form onSubmit={request} className="flex flex-col gap-4">
          <Input label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Alert>{error}</Alert>
          <Button type="submit" size="lg" loading={busy}>Send reset code</Button>
        </form>
      ) : (
        <form onSubmit={reset} className="flex flex-col gap-4">
          <Input label="Reset code" name="otp" inputMode="numeric" autoComplete="one-time-code" required pattern="\d{6}" maxLength={6}
            hint="Development mode: the code is printed in the backend terminal." />
          <Input label="New password" type="password" autoComplete="new-password" required minLength={8}
            value={pw} onChange={(e) => setPw(e.target.value)} />
          <PasswordStrength password={pw} />
          <Alert>{error}</Alert>
          <Button type="submit" size="lg" loading={busy}>Set new password</Button>
        </form>
      )}
      <p className="text-sm text-bodyzero-muted text-center mt-4">
        <Link to="/login" className="text-bodyzero-accent-bright hover:underline">Back to log in</Link>
      </p>
    </AuthLayout>
  )
}
