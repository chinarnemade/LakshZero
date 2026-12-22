import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { randomQuote } from '../lib/quotes'

const SECONDS = 8   // your diagram: a blank page with only a quote, 5-10 s, then the dashboard

/** Shown after every login (and from the Welcome page link). No navigation, no buttons. */
export default function Quote() {
  const navigate = useNavigate()
  const next = useLocation().state?.next || '/dashboard'
  const [quote] = useState(randomQuote)
  useEffect(() => {
    const t = setTimeout(() => navigate(next, { replace: true }), SECONDS * 1000)
    return () => clearTimeout(t)
  }, [navigate, next])
  return (
    <main className="min-h-screen flex items-center justify-center p-8 bg-black">
      <p className="fade-in-scale text-2xl md:text-4xl font-light text-center max-w-3xl leading-relaxed">“{quote}”</p>
    </main>
  )
}
