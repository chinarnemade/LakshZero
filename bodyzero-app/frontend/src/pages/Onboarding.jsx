
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Moon, Sun, ArrowLeft } from 'lucide-react'
import clsx from 'clsx'

import AuthLayout from '../components/AuthLayout'
import Button from '../components/ui/Button'
import { Alert } from '../components/ui/Input'
import { PhysicalForm, ProfileForm } from '../components/ProfileForms'

import {
  errorText,
  getAthleteProfile,
  getMe,
  saveGear,
} from '../lib/api'

import {
  DEFAULT_THEME,
  getThemeFor,
  saveThemeFor,
  applyTheme,
} from '../lib/theme'

const STEPS = ['Profile', 'Physical details', 'Appearance']

const COLOURS = [
  ['Blue', '#2563EB'],
  ['Teal', '#0F766E'],
  ['Green', '#16A34A'],
  ['Rose', '#E11D48'],
  ['Orange', '#EA580C'],
  ['Amber', '#D97706'],
  ['Purple', '#9333EA'],
  ['Pink', '#DB2777'],
  ['Cyan', '#0891B2'],
  ['Slate', '#475569'],
  ['Navy', '#1E3A8A'],
  ['Black', '#171717'],
]

const HEX = /^#[0-9A-Fa-f]{6}$/

export default function Onboarding() {
  const navigate = useNavigate()

  const [step, setStep] = useState(null)
  const [me, setMe] = useState(null)
  const [profile, setProfile] = useState(null)
  const [draft, setDraft] = useState({ ...DEFAULT_THEME })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true

    getMe()
      .then(async ({ data }) => {
        if (!active) return

        if (!data.needs_onboarding) {
          navigate('/dashboard', { replace: true })
          return
        }

        setMe(data)
        setDraft(getThemeFor(data))

        const currentStep = Math.min(
          Number(data.onboarding_step || 0),
          2
        )

        setStep(currentStep)

        if (currentStep > 0) {
          try {
            const result = await getAthleteProfile()
            if (active) setProfile(result.data)
          } catch (err) {
            if (active) setError(errorText(err))
          }
        }
      })
      .catch((err) => {
        if (active) setError(errorText(err))
      })

    return () => {
      active = false
    }
  }, [navigate])

  useEffect(() => {
    if (step === 2) {
      applyTheme(draft)
    }
  }, [step, draft])

  const updateColour = (colour) => {
    setDraft((previous) => ({
      ...previous,
      colour: colour.toUpperCase(),
    }))
    setError('')
  }

  const updateMode = (mode) => {
    setDraft((previous) => ({
      ...previous,
      mode,
    }))
    setError('')
  }

  const finishOnboarding = async () => {
    if (!HEX.test(draft.colour)) {
      setError('Please enter a valid six-digit HEX colour.')
      return
    }

    setBusy(true)
    setError('')

    try {
      saveThemeFor(me, draft)
      await saveGear(null)
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const backToPhysical = () => {
    setError('')
    setStep(1)
  }

  // Preview colours change with the selected interface mode.
  const isDark = draft.mode === 'dark'

  const preview = {
    background: isDark ? '#0b2038' : '#F1F5F9',
    surface: isDark ? '#102b4a' : '#FFFFFF',
    card: isDark ? '#183653' : '#FFFFFF',
    text: isDark ? '#F8FAFC' : '#172033',
    muted: isDark ? '#A8BED3' : '#64748B',
    border: isDark ? '#31516D' : '#DCE4EE',
    track: isDark ? '#40556B' : '#E2E8F0',
  }

  return (
    <AuthLayout
      wide={step === 2}
      onboarding
      title="Set up your profile"
      subtitle="Let's personalise your BodyZero experience."
    >

      {/* PROGRESS */}
      <ol className="flex gap-3 mb-7" aria-label="Onboarding progress">
        {STEPS.map((label, index) => (
          <li
            key={label}
            className="flex-1 min-w-0"
            aria-current={index === step ? 'step' : undefined}
          >
            <div
              className={clsx(
                'h-1.5 rounded-full',
                index <= step ? 'bg-sky-400' : 'bg-slate-600/70'
              )}
            />

            <span
              className={clsx(
                'text-xs mt-2 block',
                index === step
                  ? 'text-sky-300 font-semibold'
                  : 'text-slate-400'
              )}
            >
              {index < step && (
                <Check size={12} className="inline mr-1" />
              )}
              {label}
            </span>
          </li>
        ))}
      </ol>

      <Alert>{error}</Alert>

      {step === null && !error && (
        <p className="text-sm text-slate-300">
          Loading your profile...
        </p>
      )}

      {/* STEP 1: PROFILE */}
      {step === 0 && me && (
        <ProfileForm
          profile={profile}
          email={me.user.email}
          onSaved={(savedProfile) => {
            setProfile(savedProfile)
            setStep(1)
          }}
        />
      )}

      {/* STEP 2: PHYSICAL DETAILS */}
      {step === 1 && profile && (
        <PhysicalForm
          profile={profile}
          onBack={() => setStep(0)}
          onSaved={(savedProfile) => {
            setProfile(savedProfile)
            setStep(2)
          }}
        />
      )}

      {/* STEP 3: APPEARANCE */}
      {step === 2 && (
        <div className="flex flex-col gap-6">

          <div>
            <h2 className="text-lg font-semibold text-white">
              Choose your favourite colour
            </h2>
            <p className="text-sm text-slate-300 mt-1">
              Your favourite colour will create your personal
              BodyZero theme throughout your dashboard,
              navigation, buttons and charts.
            </p>
          </div>

          {/* PRESET COLOURS */}
          <div>
            <h3 className="text-sm font-medium text-slate-100 mb-3">
              Choose a colour
            </h3>

            <div className="grid grid-cols-4 sm:grid-cols-6 gap-3">
              {COLOURS.map(([name, colour]) => {
                const selected =
                  draft.colour.toUpperCase() === colour

                return (
                  <button
                    key={colour}
                    type="button"
                    onClick={() => updateColour(colour)}
                    aria-label={`Choose ${name}`}
                    aria-pressed={selected}
                    className={clsx(
                      'flex flex-col items-center gap-2 rounded-xl p-3 border transition-all',
                      selected
                        ? 'border-sky-300 bg-sky-400/15 shadow-[0_0_15px_rgba(56,189,248,0.18)]'
                        : 'border-slate-500/60 bg-[#0b2038]/60 hover:border-sky-400/60'
                    )}
                  >
                    <span
                      className="w-9 h-9 rounded-full border border-white/20"
                      style={{ backgroundColor: colour }}
                    />
                    <span className="text-xs text-slate-200">
                      {name}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* CUSTOM HEX */}
          <div>
            <label
              htmlFor="onboarding-hex"
              className="block text-sm font-medium text-slate-100 mb-2"
            >
              Or enter your own HEX colour
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <input
                type="color"
                value={
                  HEX.test(draft.colour)
                    ? draft.colour
                    : DEFAULT_THEME.colour
                }
                onChange={(e) => updateColour(e.target.value)}
                aria-label="Choose custom colour"
                className="w-12 h-11 rounded-lg cursor-pointer bg-transparent"
              />

              <input
                id="onboarding-hex"
                type="text"
                value={draft.colour}
                onChange={(e) => updateColour(e.target.value)}
                maxLength={7}
                placeholder="#2563EB"
                className="w-36 px-3 py-2.5 rounded-lg border border-sky-400/40 bg-[#071a30] text-slate-100 font-mono text-sm focus:outline-none focus:border-sky-300 focus:ring-2 focus:ring-sky-400/20"
                aria-invalid={!HEX.test(draft.colour)}
              />

              {!HEX.test(draft.colour) && (
                <span className="text-xs text-red-300">
                  Enter a valid #RRGGBB value.
                </span>
              )}
            </div>
          </div>

          {/* LIGHT / DARK */}
          <div>
            <h3 className="text-sm font-medium text-slate-100 mb-3">
              Interface appearance
            </h3>

            <div className="grid grid-cols-2 gap-3">
              {[
                ['light', 'Light', Sun],
                ['dark', 'Dark', Moon],
              ].map(([mode, label, Icon]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => updateMode(mode)}
                  aria-pressed={draft.mode === mode}
                  className={clsx(
                    'flex items-center justify-center gap-3 rounded-xl border p-4 transition-all',
                    draft.mode === mode
                      ? 'border-sky-300 bg-sky-400/15 text-sky-200 shadow-[0_0_15px_rgba(56,189,248,0.15)]'
                      : 'border-slate-500/50 bg-[#0b2038]/50 text-slate-300 hover:border-sky-400/60'
                  )}
                >
                  <Icon size={20} />
                  <span className="text-sm font-medium">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* LIVE THEME PREVIEW */}
          <div
            className="rounded-xl border p-5 transition-colors duration-200"
            style={{
              backgroundColor: preview.background,
              borderColor: preview.border,
              boxShadow: `0 0 22px ${draft.colour}22`,
            }}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <p
                  className="text-sm font-semibold"
                  style={{ color: preview.text }}
                >
                  Live theme preview
                </p>
                <p
                  className="text-xs mt-1"
                  style={{ color: preview.muted }}
                >
                  See how your selected theme will look.
                </p>
              </div>

              <span
                className="w-10 h-10 rounded-full border-2 border-white/20"
                style={{
                  backgroundColor: draft.colour,
                  boxShadow: `0 0 18px ${draft.colour}66`,
                }}
              />
            </div>

            <div
              className="rounded-lg border p-4 transition-colors duration-200"
              style={{
                backgroundColor: preview.surface,
                borderColor: preview.border,
              }}
            >
              {/* BRAND */}
              <div className="flex items-center gap-3 mb-5">
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold"
                  style={{ backgroundColor: draft.colour }}
                >
                  B
                </div>

                <div>
                  <p
                    className="text-sm font-semibold"
                    style={{ color: preview.text }}
                  >
                    BodyZero Analytics
                  </p>
                  <p
                    className="text-xs"
                    style={{ color: preview.muted }}
                  >
                    Dashboard appearance
                  </p>
                </div>
              </div>

              {/* DASHBOARD CARDS */}
              <div className="grid grid-cols-3 gap-2 mb-4">
                {[
                  ['Posture', '92%', '92%'],
                  ['Stability', '86%', '86%'],
                  ['Progress', '+12%', '65%'],
                ].map(([label, value, width]) => (
                  <div
                    key={label}
                    className="rounded-lg p-3 border"
                    style={{
                      backgroundColor: preview.card,
                      borderColor: preview.border,
                    }}
                  >
                    <p
                      className="text-[10px] mb-2"
                      style={{ color: preview.muted }}
                    >
                      {label}
                    </p>

                    <p
                      className="text-sm font-semibold"
                      style={{ color: preview.text }}
                    >
                      {value}
                    </p>

                    <div
                      className="h-1.5 rounded-full mt-2 overflow-hidden"
                      style={{ backgroundColor: preview.track }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          backgroundColor: draft.colour,
                          width,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* SAMPLE BUTTON */}
              <div className="flex items-center justify-between gap-3">
                <span
                  className="text-xs"
                  style={{ color: preview.muted }}
                >
                  Selected accent
                </span>

                <span
                  className="rounded-lg px-4 py-2 text-xs font-semibold text-white"
                  style={{
                    backgroundColor: draft.colour,
                    boxShadow: `0 0 12px ${draft.colour}55`,
                  }}
                >
                  Sample button
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between mt-4">
              <span
                className="text-xs"
                style={{ color: preview.muted }}
              >
                {isDark ? 'Dark mode' : 'Light mode'}
              </span>

              <span
                className="text-xs font-mono"
                style={{ color: preview.text }}
              >
                {draft.colour.toUpperCase()}
              </span>
            </div>
          </div>

          {/* NAVIGATION */}
          <div className="flex flex-wrap justify-between items-center gap-3 pt-2">
            <button
              type="button"
              onClick={backToPhysical}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-sky-400/50 bg-[#0b2742] px-5 py-2.5 text-sm font-medium text-sky-300 shadow-[0_0_12px_rgba(56,189,248,0.10)] transition-all hover:border-sky-300 hover:bg-sky-400/15 hover:shadow-[0_0_18px_rgba(56,189,248,0.20)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ArrowLeft size={15} />
              Back
            </button>

            <Button
              onClick={finishOnboarding}
              loading={busy}
              disabled={!HEX.test(draft.colour)}
            >
              Finish setup
            </Button>
          </div>

        </div>
      )}

    </AuthLayout>
  )
}
