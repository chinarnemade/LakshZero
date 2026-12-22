
import { useEffect, useState } from 'react'
import {
  useNavigate,
  useOutletContext,
  useSearchParams,
} from 'react-router-dom'
import { Moon, Sun } from 'lucide-react'

import Card from '../components/ui/Card'
import Button from '../components/ui/Button'
import Input, { Alert, Select } from '../components/ui/Input'
import { PhysicalForm, ProfileForm } from '../components/ProfileForms'

import {
  changePassword,
  deleteAccount,
  errorText,
  getAthleteProfile,
  getSessions,
  tokens,
} from '../lib/api'

import {
  DEFAULT_THEME,
  applyTheme,
  generatePalette,
  getThemeFor,
  saveThemeFor,
  resetThemeFor,
} from '../lib/theme'

import { getDefaults, saveDefaults } from './SessionAnalysis'
import useAuthStore from '../store/auth'

const TABS = [
  ['appearance', 'Appearance'],
  ['analysis', 'Analysis'],
  ['recording', 'Recording'],
  ['account', 'Account'],
]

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

// --------------------------------------------------
// APPEARANCE — INDEPENDENT COLOUR THEME
// --------------------------------------------------

function Appearance({ me }) {
  const [saved, setSaved] = useState(() => getThemeFor(me))
  const [draft, setDraft] = useState(() => getThemeFor(me))
  const [message, setMessage] = useState(['', 'error'])
  const [busy, setBusy] = useState(false)

  const validColour = HEX.test(draft.colour)

  const shades = generatePalette(
    validColour ? draft.colour : DEFAULT_THEME.colour,
    draft.mode
  )

  // Load the saved preference when the active account changes.
  useEffect(() => {
    const current = getThemeFor(me)

    setSaved(current)
    setDraft(current)
    setMessage(['', 'error'])
    applyTheme(current)
  }, [me?.user?.id])

  // Apply changes immediately as a preview.
  useEffect(() => {
    if (validColour) {
      applyTheme(draft)
    }
  }, [draft.colour, draft.mode, validColour])

  const updateColour = (colour) => {
    setDraft(previous => ({
      ...previous,
      colour: colour.toUpperCase(),
    }))
    setMessage(['', 'error'])
  }

  const updateMode = (mode) => {
    setDraft(previous => ({
      ...previous,
      mode,
    }))
    setMessage(['', 'error'])
  }

  const save = () => {
    if (!validColour) {
      setMessage([
        'Enter a valid six-digit HEX colour, such as #2563EB.',
        'error',
      ])
      return
    }

    setBusy(true)
    setMessage(['', 'error'])

    try {
      const preferences = saveThemeFor(me, draft)

      setSaved(preferences)
      setDraft(preferences)

      setMessage([
        'Your BodyZero appearance has been saved.',
        'ok',
      ])
    } catch (err) {
      applyTheme(saved)
      setDraft(saved)
      setMessage([errorText(err), 'error'])
    } finally {
      setBusy(false)
    }
  }

  const discard = () => {
    setDraft(saved)
    applyTheme(saved)
    setMessage(['Changes discarded.', 'ok'])
  }

  const hasChanges =
    draft.colour.toUpperCase() !== saved.colour.toUpperCase() ||
    draft.mode !== saved.mode

  return (
    <div className="flex flex-col gap-4">

      <Card title="Appearance">
        <div className="flex flex-col gap-6">

          <div>
            <h3 className="text-sm font-semibold mb-1">
              Choose your favourite colour
            </h3>

            <p className="text-sm text-bodyzero-muted">
              Select an accent colour for your BodyZero
              application. Your choice generates a complete
              palette of shades used throughout the dashboard,
              navigation, buttons and charts.
            </p>
          </div>

          <div>
            <h4 className="text-sm font-medium mb-3">
              Preset colours
            </h4>

            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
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
                    className={`flex flex-col items-center gap-2 rounded-xl border p-3 transition ${
                      selected
                        ? 'border-bodyzero-accent bg-bodyzero-accent/10'
                        : 'border-bodyzero-border hover:border-bodyzero-accent'
                    }`}
                  >
                    <span
                      className="w-9 h-9 rounded-full border border-black/10"
                      style={{ backgroundColor: colour }}
                    />

                    <span className="text-xs text-bodyzero-muted">
                      {name}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <h4 className="text-sm font-medium mb-3">
              Custom colour
            </h4>

            <div className="flex flex-wrap items-center gap-3">

              <input
                type="color"
                aria-label="Choose custom colour"
                value={
                  validColour
                    ? draft.colour
                    : DEFAULT_THEME.colour
                }
                onChange={e => updateColour(e.target.value)}
                className="w-12 h-11 rounded-lg cursor-pointer bg-transparent"
              />

              <input
                type="text"
                aria-label="HEX colour value"
                value={draft.colour}
                onChange={e => updateColour(e.target.value)}
                placeholder="#2563EB"
                maxLength={7}
                aria-invalid={!validColour}
                className="w-36 px-3 py-2.5 rounded-lg border border-bodyzero-border bg-bodyzero-card text-bodyzero-text font-mono text-sm"
              />

              {!validColour && (
                <span className="text-xs text-red-400">
                  Enter a valid #RRGGBB colour.
                </span>
              )}
            </div>
          </div>

          <div>
            <h4 className="text-sm font-medium mb-3">
              Interface appearance
            </h4>

            <div className="grid grid-cols-2 gap-3">

              <button
                type="button"
                onClick={() => updateMode('light')}
                aria-pressed={draft.mode === 'light'}
                className={`flex items-center justify-center gap-3 rounded-xl border p-4 transition ${
                  draft.mode === 'light'
                    ? 'border-bodyzero-accent bg-bodyzero-accent/10 text-bodyzero-text'
                    : 'border-bodyzero-border text-bodyzero-muted hover:border-bodyzero-accent'
                }`}
              >
                <Sun size={20} />
                <span className="text-sm font-medium">
                  Light
                </span>
              </button>

              <button
                type="button"
                onClick={() => updateMode('dark')}
                aria-pressed={draft.mode === 'dark'}
                className={`flex items-center justify-center gap-3 rounded-xl border p-4 transition ${
                  draft.mode === 'dark'
                    ? 'border-bodyzero-accent bg-bodyzero-accent/10 text-bodyzero-text'
                    : 'border-bodyzero-border text-bodyzero-muted hover:border-bodyzero-accent'
                }`}
              >
                <Moon size={20} />
                <span className="text-sm font-medium">
                  Dark
                </span>
              </button>

            </div>
          </div>

        </div>
      </Card>

      <Card title="Live theme preview">
        <div className="flex flex-col gap-4">

          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">
                Your colour palette
              </h3>
              <p className="text-xs text-bodyzero-muted mt-1">
                Generated automatically from your selected colour.
              </p>
            </div>

            <span
              className="w-9 h-9 rounded-xl border border-bodyzero-border"
              style={{ backgroundColor: draft.colour }}
            />
          </div>

          <div className="grid grid-cols-6 sm:grid-cols-11 gap-2">
            {[50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map(
              shade => (
                <div
                  key={shade}
                  className="flex flex-col items-center gap-1 min-w-0"
                >
                  <div
                    className="w-full aspect-square rounded-md border border-bodyzero-border"
                    style={{ backgroundColor: shades[shade] }}
                    title={`Shade ${shade}`}
                  />

                  <span className="text-[10px] text-bodyzero-muted">
                    {shade}
                  </span>
                </div>
              )
            )}
          </div>

          <div
            className="rounded-xl border border-bodyzero-border p-4 flex flex-col gap-3"
            style={{
              backgroundColor: 'rgb(var(--bz-card))',
            }}
          >
            <div className="flex items-center gap-3">
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{
                  backgroundColor: 'rgb(var(--bz-accent))',
                  color: 'rgb(var(--bz-accent-text))',
                }}
              >
                <Sun size={20} />
              </span>

              <div>
                <p className="font-semibold text-sm">
                  BodyZero Analytics
                </p>
                <p className="text-xs text-bodyzero-muted">
                  Appearance preview
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <span
                className="rounded-lg px-4 py-2 text-xs font-medium"
                style={{
                  backgroundColor: 'rgb(var(--bz-accent))',
                  color: 'rgb(var(--bz-accent-text))',
                }}
              >
                Primary button
              </span>

              <span
                className="rounded-lg px-4 py-2 text-xs font-medium"
                style={{
                  backgroundColor: 'rgb(var(--bz-accent-soft))',
                  color: 'rgb(var(--bz-accent))',
                }}
              >
                Accent highlight
              </span>
            </div>
          </div>

          <Alert kind={message[1]}>
            {message[0]}
          </Alert>

          <div className="flex flex-wrap justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={discard}
              disabled={busy || !hasChanges}
            >
              Discard changes
            </Button>

            <Button
              type="button"
              onClick={save}
              loading={busy}
              disabled={!validColour || !hasChanges}
            >
              Save changes
            </Button>
          </div>

        </div>
      </Card>

    </div>
  )
}

// --------------------------------------------------
// ANALYSIS SETTINGS — PRESERVED
// --------------------------------------------------

const RANGE = /^(\d{1,3})-(\d{1,3})$/

function Analysis() {
  const [d, setD] = useState(getDefaults)
  const [msg, setMsg] = useState(['', 'error'])

  const set = key => e => {
    setD(previous => ({
      ...previous,
      [key]: e.target.value,
    }))
  }

  const save = e => {
    e.preventDefault()

    const m = d.baseline.trim().match(RANGE)

    if (
      d.baseline.trim() &&
      (
        !m ||
        +m[1] < 1 ||
        +m[2] - +m[1] + 1 < 3 ||
        +m[2] - +m[1] + 1 > 20
      )
    ) {
      return setMsg([
        'Body Zero holds: enter a range of 3 to 20 holds, like 10-14, or leave empty.',
        'error',
      ])
    }

    if (
      d.min_hold !== '' &&
      !(d.min_hold >= 1 && d.min_hold <= 10)
    ) {
      return setMsg([
        'Minimum hold: 1 to 10 seconds, or leave empty.',
        'error',
      ])
    }

    if (
      d.start_min !== '' &&
      !(d.start_min >= 0 && d.start_min <= 600)
    ) {
      return setMsg([
        'Skip warm-up: 0 to 600 minutes, or leave empty.',
        'error',
      ])
    }

    saveDefaults({
      ...d,
      baseline: d.baseline.trim(),
      frame_step: Number(d.frame_step),
    })

    setMsg([
      'Saved. New uploads will use these settings.',
      'ok',
    ])
  }

  return (
    <Card title="Defaults for new analyses">
      <form
        onSubmit={save}
        className="flex flex-col gap-4 max-w-xl"
      >

        <Input
          label="Body Zero holds"
          value={d.baseline}
          onChange={set('baseline')}
          placeholder="automatic"
          maxLength={7}
          hint="Leave empty for the first 5 steady holds after minute 3, or give a range such as 10-14."
        />

        <Input
          label="Minimum hold (seconds)"
          type="number"
          step="0.5"
          min="1"
          max="10"
          value={d.min_hold}
          onChange={set('min_hold')}
          placeholder="2.5"
          hint="Shorter still stretches don't count as aiming holds."
        />

        <Input
          label="Skip warm-up (minutes)"
          type="number"
          step="0.5"
          min="0"
          value={d.start_min}
          onChange={set('start_min')}
          placeholder="0"
        />

        <Select
          label="Frames to track"
          value={String(d.frame_step)}
          onChange={set('frame_step')}
          options={[
            ['1', 'Every frame (most accurate)'],
            ['2', 'Every 2nd frame (about half the time)'],
          ]}
        />

        <Alert kind={msg[1]}>
          {msg[0]}
        </Alert>

        <Button type="submit" className="self-start">
          Save defaults
        </Button>

      </form>
    </Card>
  )
}

// --------------------------------------------------
// RECORDING TIPS — PRESERVED
// --------------------------------------------------

const TIPS = [
  [
    'Camera side-on',
    'Film the shooter in profile, from the side they face. The analysis measures forward/back and up/down; it cannot see side-to-side sway.',
  ],
  [
    'Whole body, with space at the feet',
    'Keep head to boots in frame with a margin below the feet.',
  ],
  [
    'Tripod, never touched',
    'The camera-shift check flags a moved camera, but a moved camera still spoils the comparison with Body Zero.',
  ],
  [
    'Record the whole session',
    'Fatigue needs at least 10 minutes and 12 holds; 3-minute clips are too short. One continuous file is best.',
  ],
  [
    '60 fps if possible',
    '30 fps is fine for posture and sway; tremor (8–12 Hz) needs 60 fps.',
  ],
  [
    'Clear background',
    'Avoid people walking behind or between the camera and the shooter.',
  ],
  [
    'Say a tiredness rating every 10 minutes',
    '0 to 10 (Borg CR-10), out loud on camera. It lets us check the possible-fatigue-onset rule.',
  ],
  [
    'Eyes-closed Body Zero check',
    'At the start, a natural-point-of-aim check on camera gives a clean reference posture.',
  ],
  [
    'Height in your profile',
    'With your height the results are shown in centimetres instead of % of body height.',
  ],
]

function Recording() {
  return (
    <Card title="Recording tips for the next session">

      <ul className="flex flex-col gap-3">
        {TIPS.map(([title, description]) => (
          <li key={title}>
            <p className="font-medium text-sm">
              {title}
            </p>

            <p className="text-sm text-bodyzero-muted">
              {description}
            </p>
          </li>
        ))}
      </ul>

      <p className="text-xs text-bodyzero-muted mt-4">
        Footage of club members stays on this computer:
        don't upload or share it without Lakshya Shooting
        Club's written permission.
      </p>

    </Card>
  )
}

// --------------------------------------------------
// ACCOUNT SETTINGS — PRESERVED
// --------------------------------------------------

function Account({ me }) {
  const navigate = useNavigate()

  const [profile, setProfile] = useState(null)
  const [nSessions, setNSessions] = useState(null)
  const [pw, setPw] = useState(['', 'error'])
  const [del, setDel] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState('')

  useEffect(() => {
    if (!me.athlete_name) return

    getAthleteProfile()
      .then(r => setProfile(r.data))
      .catch(() => {})

    getSessions()
      .then(r => setNSessions(r.data.length))
      .catch(() => {})
  }, [me.athlete_name])

  const onSaved = p => {
    setProfile(p)
    setSaved('Saved.')
    me.reload()
  }

  const submitPw = async e => {
    e.preventDefault()

    const f = Object.fromEntries(new FormData(e.target))

    if (f.new_password !== f.repeat) {
      return setPw([
        "The new passwords don't match.",
        'error',
      ])
    }

    setBusy(true)

    try {
      const { data } = await changePassword(
        f.current,
        f.new_password
      )

      tokens.replace(
        data.access_token,
        data.refresh_token
      )

      e.target.reset()

      setPw([
        'Password changed. Other browsers and devices have been logged out.',
        'ok',
      ])
    } catch (err) {
      setPw([errorText(err), 'error'])
    } finally {
      setBusy(false)
    }
  }

  const submitDelete = async e => {
    e.preventDefault()

    const f = Object.fromEntries(new FormData(e.target))

    if (f.confirm !== 'DELETE') {
      return setDel('Type DELETE to confirm.')
    }

    setBusy(true)

    try {
      await deleteAccount(f.password)

      resetThemeFor(me)

      useAuthStore.getState().clearAuth()

      navigate('/', { replace: true })
    } catch (err) {
      setDel(errorText(err))
      setBusy(false)
    }
  }

  return (
    <>

      {me.athlete_name && (
        <div className="grid lg:grid-cols-2 gap-4">

          <Card title="Profile">
            {profile ? (
              <ProfileForm
                profile={profile}
                email={me.user.email}
                onSaved={onSaved}
                submitLabel="Save profile"
              />
            ) : (
              <p className="text-sm text-bodyzero-muted">
                Loading…
              </p>
            )}
          </Card>

          <Card title="Physical details">
            {profile ? (
              <PhysicalForm
                profile={profile}
                onSaved={onSaved}
                submitLabel="Save details"
              />
            ) : (
              <p className="text-sm text-bodyzero-muted">
                Loading…
              </p>
            )}

            <p className="text-xs text-bodyzero-muted mt-3">
              New analyses use these. Sessions already analysed
              keep the height they were run with.
            </p>
          </Card>

        </div>
      )}

      <Alert kind="ok">
        {saved}
      </Alert>

      <Card title="Change password">
        <form
          onSubmit={submitPw}
          className="flex flex-col gap-3 max-w-md"
        >

          <Input
            label="Current password"
            name="current"
            type="password"
            autoComplete="current-password"
            required
          />

          <Input
            label="New password"
            name="new_password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            hint="At least 8 characters."
          />

          <Input
            label="Repeat new password"
            name="repeat"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
          />

          <Alert kind={pw[1]}>
            {pw[0]}
          </Alert>

          <Button
            type="submit"
            loading={busy}
            className="self-start"
          >
            Change password
          </Button>

        </form>
      </Card>

      <Card title="Delete account">
        <form
          onSubmit={submitDelete}
          className="flex flex-col gap-3 max-w-md"
        >

          <p className="text-sm">
            {me.athlete_name ? (
              <>
                This deletes your login, your profile, your{' '}
                {nSessions ?? ''} analysed session
                {nSessions === 1 ? '' : 's'} with all their
                results, and any videos uploaded through this
                app. Videos kept elsewhere on this computer
                are not touched.
              </>
            ) : (
              <>
                This deletes your coach login. Athletes'
                profiles and sessions stay.
              </>
            )}

            <strong className="block mt-1 text-red-300">
              This cannot be undone.
            </strong>
          </p>

          <Input
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />

          <Input
            label="Type DELETE to confirm"
            name="confirm"
            autoComplete="off"
            required
          />

          <Alert>
            {del}
          </Alert>

          <Button
            type="submit"
            variant="danger"
            loading={busy}
            className="self-start"
          >
            Delete my account
          </Button>

        </form>
      </Card>

    </>
  )
}

// --------------------------------------------------
// SETTINGS PAGE
// --------------------------------------------------

export default function Settings() {
  const me = useOutletContext()
  const [params, setParams] = useSearchParams()

  const tab = TABS.some(
    ([key]) => key === params.get('tab')
  )
    ? params.get('tab')
    : 'appearance'

  return (
    <div className="flex flex-col gap-5 max-w-5xl">

      <h1 className="text-2xl font-semibold">
        Settings & Profile
      </h1>

      <div
        role="tablist"
        aria-label="Settings sections"
        className="flex flex-wrap gap-2"
      >
        {TABS.map(([key, label]) => (
          <button
            key={key}
            id={`tab-${key}`}
            type="button"
            role="tab"
            aria-selected={tab === key}
            aria-controls="settings-panel"
            onClick={() => setParams({ tab: key })}
            className={`px-4 py-2 rounded-lg text-sm border transition-colors ${
              tab === key
                ? 'border-bodyzero-accent font-semibold'
                : 'border-transparent text-bodyzero-muted hover:bg-bodyzero-card hover:text-bodyzero-text'
            }`}
            style={tab === key ? {
              backgroundColor: 'rgb(var(--bz-accent))',
              color: 'rgb(var(--bz-accent-text, 255 255 255))',
            } : undefined}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        id="settings-panel"
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        className="flex flex-col gap-4"
      >
        {!me ? (
          <p className="text-bodyzero-muted">
            Loading…
          </p>
        ) : tab === 'appearance' ? (
          <Appearance me={me} />
        ) : tab === 'analysis' ? (
          <Analysis />
        ) : tab === 'recording' ? (
          <Recording />
        ) : (
          <Account me={me} />
        )}
      </div>

    </div>
  )
}
