
import { Crosshair } from 'lucide-react'

const APP_NAME = 'LakshZero'
const TAGLINE = 'See the movement behind every shot'

export function Brand({ className = '' }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <Crosshair
        className="text-sky-400 shrink-0"
        size={30}
        strokeWidth={1.9}
        aria-hidden
      />

      <div className="flex flex-col">
        <span className="font-extrabold tracking-tight text-2xl leading-tight">
          {APP_NAME}
        </span>

        <span className="text-slate-300 font-normal text-xs leading-snug mt-1">
          {TAGLINE}
        </span>
      </div>
    </div>
  )
}

/** Shared authentication layout with a dedicated onboarding theme. */
export default function AuthLayout({
  title,
  subtitle,
  children,
  wide = false,
  onboarding = false,
}) {
  return (
    <main
      className={`min-h-screen flex items-center justify-center p-4 ${
        onboarding
          ? 'bg-cover bg-center bg-no-repeat'
          : 'bg-[radial-gradient(ellipse_at_top,_rgb(var(--bz-accent)/0.22)_0%,_rgb(var(--bz-bg))_60%)]'
      }`}
      style={
        onboarding
          ? {
              backgroundImage: "url('/images/onboarding-bg.png')",
            }
          : undefined
      }
    >
      <div className={`w-full ${wide ? 'max-w-3xl' : 'max-w-md'}`}>

        {/* Brand */}
        <Brand
          className={`justify-center mb-8 ${
            onboarding ? 'text-slate-100' : ''
          }`}
        />

        {/* Main content */}
        <div
          className={`rounded-2xl p-7 fade-in ${
            onboarding
              ? 'border border-sky-300/45 bg-[#102b4a]/95 backdrop-blur-xl text-slate-100 shadow-[0_0_20px_rgba(56,189,248,0.20),0_0_55px_rgba(14,165,233,0.22),0_20px_60px_rgba(0,0,0,0.45)]'
              : 'bg-bodyzero-card/90 border border-bodyzero-border shadow-2xl shadow-black/40'
          }`}
        >
          <h1 className="text-2xl font-semibold mb-1">
            {title}
          </h1>

          {subtitle && (
            <p
              className={`text-sm mb-6 ${
                onboarding
                  ? 'text-slate-300'
                  : 'text-bodyzero-muted'
              }`}
            >
              {subtitle}
            </p>
          )}

          {children}
        </div>

        {/* Onboarding footer */}
        {onboarding && (
          <p className="text-center text-xs tracking-wider text-slate-300/75 mt-5">
            LakshZero · Built for precision
          </p>
        )}

      </div>
    </main>
  )
}
