
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Brand } from '../components/AuthLayout'
import { getNewQuote } from '../lib/quotes'

const DURATION = 8000

export default function Welcome() {
  const [quote] = useState(() => getNewQuote())
  const navigate = useNavigate()

  useEffect(() => {
    const timer = setTimeout(() => {
      navigate('/login', { replace: true })
    }, DURATION)

    return () => clearTimeout(timer)
  }, [navigate])

  return (
    <main className="relative min-h-screen overflow-hidden flex items-center justify-center bg-[#041326] text-white">

      {/* Shooter background */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: "url('/images/bodyzero-shooter-bg.png')"
        }}
      />

      {/* Dark overlay for text readability */}
      <div className="absolute inset-0 bg-[#041326]/35" />

      {/* Blue lighting */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_55%_45%,rgba(0,112,220,0.20),transparent_65%)]" />

      {/* Main content */}
      <div className="relative z-10 w-full max-w-5xl px-6 flex flex-col items-center text-center">

        {/* Brand */}
        <Brand className="mb-24 text-lg text-white" />

        {/* Quote */}
        <div className="min-h-[210px] flex flex-col items-center justify-center">

          <h1
            key={quote.text}
            className="fade-in text-3xl md:text-5xl font-semibold italic leading-tight tracking-tight max-w-4xl"
          >
            <span className="text-sky-400 font-serif mr-2">“</span>
            {quote.text}
            <span className="text-sky-400 font-serif ml-2">”</span>
          </h1>

          <p className="mt-4 text-sm tracking-widest uppercase text-slate-300">
            {quote.author}
          </p>

        </div>

        {/* Eight-second progress bar */}
        <div className="w-64 md:w-96 h-2 mt-16 rounded-full bg-slate-700/70 overflow-hidden">
          <div className="h-full rounded-full bg-sky-400 welcome-progress" />
        </div>

        <p className="mt-8 text-xs tracking-[0.3em] uppercase text-slate-300">
          Your journey begins here
        </p>

      </div>
    </main>
  )
}
