
import { useEffect, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Clock3,
  Download,
  GitCompareArrows,
  Gauge,
  MoveHorizontal,
  RefreshCw,
  Target,
} from 'lucide-react'

import Card from '../components/ui/Card'
import Button from '../components/ui/Button'
import {
  AXIS,
  GRID,
  TIP,
  fatigueOnset,
  fmt,
  mmss,
  mean,
  saveBlob,
  toCsv,
} from '../components/analysis'
import { errorText, getSession, getSessions } from '../lib/api'

const FEATURES = [
  ['head_x', 'Head forward', 'cm'],
  ['head_y', 'Head height', 'cm'],
  ['shoulder_y', 'Shoulder height', 'cm'],
  ['trunk_lean', 'Trunk inclination', '°'],
  ['hip_push', 'Hip position', 'cm'],
  ['sway_ap', 'Forward / backward sway', 'cm'],
  ['sway_v', 'Vertical sway', 'cm'],
]

const when = (s) =>
  s.session_label?.match(/\d{4}-\d{2}-\d{2}/)?.[0] ||
  s.processed ||
  ''

const getBZ = (summary, key, unit) => {
  const cm = !!summary?.cm_per_pct_body_height

  if (cm && unit === 'cm') {
    return summary?.baseline_values_cm?.[key] ?? null
  }

  return summary?.baseline_values?.[key] ?? null
}

const getHolds = (detail) => detail?.holds || []

const holdDuration = (hold) => {
  if (Number.isFinite(Number(hold.duration_s))) return Number(hold.duration_s)
  if (Number.isFinite(Number(hold.duration_sec))) return Number(hold.duration_sec)
  if (Number.isFinite(Number(hold.duration))) return Number(hold.duration)

  if (
    Number.isFinite(Number(hold.t_start)) &&
    Number.isFinite(Number(hold.t_end))
  ) {
    return Number(hold.t_end) - Number(hold.t_start)
  }

  return null
}

const averageHoldDuration = (holds) =>
  mean(holds.map(holdDuration).filter((v) => v != null))

const meanBZDI = (detail) => {
  const summaryValue = detail?.summary?.bzdi_mean

  if (summaryValue != null && Number.isFinite(Number(summaryValue))) {
    return Number(summaryValue)
  }

  return mean(getHolds(detail).map((h) => h.BZDI))
}

const headForward = (detail) =>
  getBZ(detail?.summary, 'head_x', 'cm')

const forwardSway = (detail) =>
  getBZ(detail?.summary, 'sway_ap', 'cm')

function formatDuration(value) {
  if (value == null) return '–'
  return `${fmt(value, 1)} s`
}

function difference(a, b, digits = 2) {
  if (a == null || b == null) return null
  return b - a
}

function MetricCard({
  title,
  icon: Icon,
  valueA,
  valueB,
  unit = '',
  description,
  digits = 2,
}) {
  const delta = difference(valueA, valueB, digits)

  return (
    <Card className="min-w-0">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-bodyzero-muted">{title}</p>
          <p className="text-xs text-bodyzero-muted mt-1">{description}</p>
        </div>
        <div className="rounded-lg p-2 bg-sky-500/10 text-sky-400">
          <Icon size={18} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mt-5">
        <div>
          <p className="text-xs text-bodyzero-muted mb-1">Session A</p>
          <p className="text-xl font-semibold tabular-nums">
            {valueA == null ? '–' : `${fmt(valueA, digits)}${unit}`}
          </p>
        </div>

        <div>
          <p className="text-xs text-bodyzero-muted mb-1">Session B</p>
          <p className="text-xl font-semibold tabular-nums">
            {valueB == null ? '–' : `${fmt(valueB, digits)}${unit}`}
          </p>
        </div>
      </div>

      <div className="border-t border-bodyzero-border mt-4 pt-3 flex items-center justify-between gap-2">
        <span className="text-xs text-bodyzero-muted">Difference (B − A)</span>
        <span className="text-sm font-medium tabular-nums">
          {delta == null
            ? 'Not available'
            : `${delta > 0 ? '+' : ''}${fmt(delta, digits)}${unit}`}
        </span>
      </div>
    </Card>
  )
}

function SessionSelector({ label, session, sessions, onChange, disabled }) {
  return (
    <div className="flex-1 min-w-0 rounded-xl border border-bodyzero-border bg-bodyzero-card p-4">
      <p className="text-xs font-semibold tracking-wider text-bodyzero-muted mb-3">
        {label}
      </p>

      <select
        value={session || ''}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="w-full bg-bodyzero-bg border border-bodyzero-border rounded-lg px-3 py-3 text-sm text-bodyzero-text focus:outline-none focus:ring-2 focus:ring-bodyzero-accent disabled:opacity-50"
      >
        {sessions.map((s) => (
          <option key={s.folder_name} value={s.folder_name}>
            {s.session_label} · {s.n_holds ?? 0} holds
          </option>
        ))}
      </select>

      {session && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs text-bodyzero-muted">
          <span>{sessions.find((s) => s.folder_name === session)?.duration_min
            ? `${fmt(sessions.find((s) => s.folder_name === session).duration_min, 0)} min`
            : 'Duration unavailable'}</span>
          <span>{sessions.find((s) => s.folder_name === session)?.n_holds ?? 0} holds</span>
        </div>
      )}
    </div>
  )
}

function ComparisonChart({ detailA, detailB }) {
  const holdsA = getHolds(detailA)
  const holdsB = getHolds(detailB)

  const chartData = useMemo(() => {
    const total = Math.max(holdsA.length, holdsB.length)

    return Array.from({ length: total }, (_, index) => ({
      hold: index + 1,
      sessionA: holdsA[index]?.BZDI ?? null,
      sessionB: holdsB[index]?.BZDI ?? null,
    }))
  }, [detailA, detailB])

  if (!chartData.some((r) => r.sessionA != null || r.sessionB != null)) {
    return (
      <div className="h-60 flex items-center justify-center text-sm text-bodyzero-muted">
        Hold-level BZDI data is unavailable for these sessions.
      </div>
    )
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 12, right: 12, left: -15, bottom: 4 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis
            dataKey="hold"
            {...AXIS}
            tickFormatter={(v) => `H${v}`}
            label={{ value: 'Hold number', position: 'insideBottom', offset: -2, fill: 'rgb(var(--bz-muted))', fontSize: 11 }}
          />
          <YAxis {...AXIS} domain={[0, 'auto']} />
          <Tooltip
            {...TIP}
            labelFormatter={(v) => `Hold ${v}`}
            formatter={(value, name) => [
              fmt(value),
              name === 'sessionA' ? 'Session A' : 'Session B',
            ]}
          />
          <Legend
            formatter={(value) => value === 'sessionA' ? 'Session A' : 'Session B'}
          />
          <ReferenceLine y={1} stroke="#F59E0B" strokeDasharray="4 4" />
          <Line
            type="monotone"
            dataKey="sessionA"
            name="sessionA"
            stroke="#38A5FF"
            strokeWidth={2}
            dot={false}
            connectNulls={false}
            activeDot={{ r: 5 }}
          />
          <Line
            type="monotone"
            dataKey="sessionB"
            name="sessionB"
            stroke="#24D5C0"
            strokeWidth={2}
            dot={false}
            connectNulls={false}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function BodyZeroComparison({ detailA, detailB }) {
  const summaryA = detailA?.summary || {}
  const summaryB = detailB?.summary || {}

  const cmA = !!summaryA.cm_per_pct_body_height
  const cmB = !!summaryB.cm_per_pct_body_height
  const sameUnits = cmA === cmB

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm min-w-[600px]">
        <thead>
          <tr className="text-left text-bodyzero-muted border-b border-bodyzero-border">
            <th className="py-3 pr-3 font-medium">Measurement</th>
            <th className="py-3 px-3 font-medium">Session A</th>
            <th className="py-3 px-3 font-medium">Session B</th>
            <th className="py-3 pl-3 font-medium">Difference</th>
          </tr>
        </thead>

        <tbody>
          {FEATURES.map(([key, label, unit]) => {
            const a = getBZ(summaryA, key, unit)
            const b = getBZ(summaryB, key, unit)
            const delta = sameUnits ? difference(a, b) : null
            const displayUnit = unit === 'cm' && !cmA ? '% BH' : unit

            return (
              <tr key={key} className="border-b border-bodyzero-border last:border-0">
                <td className="py-3 pr-3 font-medium">{label}</td>
                <td className="py-3 px-3 tabular-nums">{fmt(a)} {a == null ? '' : displayUnit}</td>
                <td className="py-3 px-3 tabular-nums">{fmt(b)} {b == null ? '' : displayUnit}</td>
                <td className="py-3 pl-3 tabular-nums">
                  {delta == null
                    ? <span className="text-bodyzero-muted">Not comparable</span>
                    : `${delta > 0 ? '+' : ''}${fmt(delta)} ${displayUnit}`}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {!sameUnits && (
        <p className="text-xs text-amber-300 mt-3">
          These sessions use different measurement units. Direct centimetre-based differences are not calculated.
        </p>
      )}

      <p className="text-xs text-bodyzero-muted mt-3">
        Body Zero measurements represent each session's estimated reference posture.
        Differences may also reflect camera placement, framing and measurement conditions.
      </p>
    </div>
  )
}

function ComparisonInsights({ detailA, detailB, sessionA, sessionB }) {
  const a = meanBZDI(detailA)
  const b = meanBZDI(detailB)

  const swayA = forwardSway(detailA)
  const swayB = forwardSway(detailB)

  const onsetA = fatigueOnset(getHolds(detailA))
  const onsetB = fatigueOnset(getHolds(detailB))

  const observations = []

  if (a != null && b != null) {
    const delta = b - a
    observations.push({
      title: 'Mean BZDI',
      text: `Session B ${delta < 0 ? 'recorded a lower' : delta > 0 ? 'recorded a higher' : 'recorded the same'} mean BZDI than Session A (${fmt(a)} vs ${fmt(b)}). This describes baseline-relative deviation, not a validated performance improvement.`,
    })
  }

  if (swayA != null && swayB != null) {
    observations.push({
      title: 'Forward / backward sway',
      text: `The estimated Body Zero sway measurement changed by ${fmt(swayB - swayA)} between the two sessions.`,
    })
  }

  if (onsetA || onsetB) {
    observations.push({
      title: 'Possible fatigue-associated pattern',
      text: `The existing sustained BZDI threshold rule identified ${[
        onsetA ? `Session A at ${mmss(onsetA.t)}` : null,
        onsetB ? `Session B at ${mmss(onsetB.t)}` : null,
      ].filter(Boolean).join(' and ')}. This is an exploratory indicator, not a clinical fatigue diagnosis.`,
    })
  }

  if (!observations.length) {
    observations.push({
      title: 'Insufficient comparable measurements',
      text: 'More valid measurements are needed to generate a meaningful comparison. Check that both sessions completed analysis successfully.',
    })
  }

  return (
    <div className="space-y-3">
      {observations.map((item, index) => (
        <div key={index} className="rounded-lg bg-bodyzero-bg border border-bodyzero-border p-4">
          <p className="text-sm font-medium mb-1">{item.title}</p>
          <p className="text-sm text-bodyzero-muted leading-relaxed">{item.text}</p>
        </div>
      ))}
    </div>
  )
}

function exportComparison(detailA, detailB, labelA, labelB) {
  const a = detailA.summary || {}
  const b = detailB.summary || {}

  const rows = [
    ['Metric', 'Session A', 'Session B', 'Difference (B - A)'],
    ['Session', labelA, labelB, ''],
    ['Mean BZDI', fmt(meanBZDI(detailA)), fmt(meanBZDI(detailB)),
      fmt(difference(meanBZDI(detailA), meanBZDI(detailB)))],
    ['Average hold duration (s)', fmt(averageHoldDuration(getHolds(detailA))),
      fmt(averageHoldDuration(getHolds(detailB))),
      fmt(difference(averageHoldDuration(getHolds(detailA)), averageHoldDuration(getHolds(detailB))))],
    ['Number of holds', getHolds(detailA).length, getHolds(detailB).length, ''],
    ...FEATURES.map(([key, label, unit]) => {
      const va = getBZ(a, key, unit)
      const vb = getBZ(b, key, unit)
      return [label, fmt(va), fmt(vb), fmt(va != null && vb != null && (!!a.cm_per_pct_body_height === !!b.cm_per_pct_body_height) ? vb - va : null)]
    }),
  ]

  const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8;' })
  saveBlob('bodyzero-session-comparison.csv', blob)
}

export default function Progress() {
  const me = useOutletContext()
  const coach = me?.user?.role === 'coach'

  const [sessions, setSessions] = useState(null)
  const [athlete, setAthlete] = useState('')
  const [sessionA, setSessionA] = useState('')
  const [sessionB, setSessionB] = useState('')
  const [detailA, setDetailA] = useState(null)
  const [detailB, setDetailB] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    getSessions()
      .then(({ data }) => {
        const done = data
          .filter((s) => s.status === 'done')
          .sort((a, b) => when(b).localeCompare(when(a)))

        setSessions(done)

        const firstAthlete = String(done[0]?.athlete_id ?? '')
        setAthlete(firstAthlete)

        const athleteSessions = done.filter(
          (s) => String(s.athlete_id) === firstAthlete
        )

        setSessionA(athleteSessions[0]?.folder_name || '')
        setSessionB(athleteSessions[1]?.folder_name || '')
      })
      .catch((err) => setError(errorText(err)))
  }, [])

  const athletes = useMemo(
    () => [...new Map((sessions || []).map((s) => [
      String(s.athlete_id),
      s.athlete_name,
    ])).entries()],
    [sessions]
  )

  const athleteSessions = useMemo(
    () => (sessions || []).filter((s) => String(s.athlete_id) === athlete),
    [sessions, athlete]
  )

  const selectedA = athleteSessions.find((s) => s.folder_name === sessionA)
  const selectedB = athleteSessions.find((s) => s.folder_name === sessionB)

  useEffect(() => {
    if (!athleteSessions.length) {
      setSessionA('')
      setSessionB('')
      return
    }

    const folders = athleteSessions.map((s) => s.folder_name)

    setSessionA((current) => folders.includes(current) ? current : folders[0] || '')
    setSessionB((current) => folders.includes(current) ? current : folders[1] || '')
  }, [athlete, sessions])

  useEffect(() => {
    if (!sessionA || !sessionB || sessionA === sessionB) {
      setDetailA(null)
      setDetailB(null)
      return
    }

    let active = true
    setLoading(true)
    setError('')
    setDetailA(null)
    setDetailB(null)

    Promise.all([
      getSession(sessionA),
      getSession(sessionB),
    ])
      .then(([a, b]) => {
        if (!active) return

        const summaryA = {
          ...(selectedA || {}),
          ...(a.data.summary || {}),
        }

        const summaryB = {
          ...(selectedB || {}),
          ...(b.data.summary || {}),
        }

        setDetailA({ ...a.data, summary: summaryA })
        setDetailB({ ...b.data, summary: summaryB })
      })
      .catch((err) => {
        if (active) setError(errorText(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [sessionA, sessionB])

  const canCompare = sessionA && sessionB && sessionA !== sessionB
  const holdsA = getHolds(detailA)
  const holdsB = getHolds(detailB)

  const labelA = selectedA?.session_label || 'Session A'
  const labelB = selectedB?.session_label || 'Session B'

  const exportReady = !!detailA && !!detailB && canCompare

  const changeAthlete = (value) => {
    setAthlete(value)
    setDetailA(null)
    setDetailB(null)
    setError('')
  }

  const compareSessions = () => {
    if (sessionA === sessionB) {
      setError('Please select two different sessions.')
      return
    }

    setError('')
  }

  return (
    <div className="flex flex-col gap-6 max-w-7xl fade-in">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sky-400 text-xs font-semibold tracking-widest uppercase mb-2">
            <GitCompareArrows size={15} />
            Biomechanical analysis
          </div>
          <h1 className="text-2xl md:text-3xl font-semibold">
            Session vs Session
          </h1>
          <p className="text-sm text-bodyzero-muted mt-2">
            Compare two analysed shooting sessions and examine changes in biomechanics.
          </p>
        </div>

        {coach && athletes.length > 0 && (
          <label className="flex flex-col gap-1.5 text-xs text-bodyzero-muted">
            Athlete
            <select
              value={athlete}
              onChange={(e) => changeAthlete(e.target.value)}
              className="bg-bodyzero-card border border-bodyzero-border rounded-lg px-3 py-2.5 text-sm text-bodyzero-text"
            >
              {athletes.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
          </label>
        )}
      </header>

      {error && (
        <p role="alert" className="text-sm text-red-300 bg-red-950/30 border border-red-900 rounded-lg p-3">
          {error}
        </p>
      )}

      {sessions?.length === 0 && (
        <Card>
          <div className="py-10 text-center">
            <Activity size={32} className="mx-auto text-bodyzero-muted mb-3" />
            <h2 className="font-medium">No analysed sessions yet</h2>
            <p className="text-sm text-bodyzero-muted mt-2">
              Analyse at least two sessions to start comparing them.
            </p>
          </div>
        </Card>
      )}

      {sessions && sessions.length > 0 && (
        <>
          <Card>
            <div className="flex items-center gap-2 mb-4">
              <GitCompareArrows size={18} className="text-sky-400" />
              <h2 className="font-semibold">Choose sessions to compare</h2>
            </div>

            <div className="flex flex-col md:flex-row items-stretch gap-3">
              <SessionSelector
                label="SESSION A"
                session={sessionA}
                sessions={athleteSessions}
                onChange={setSessionA}
              />

              <div className="flex items-center justify-center text-bodyzero-muted">
                <GitCompareArrows size={22} />
              </div>

              <SessionSelector
                label="SESSION B"
                session={sessionB}
                sessions={athleteSessions}
                onChange={setSessionB}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
              <p className="text-xs text-bodyzero-muted">
                Select two different analysed sessions belonging to the same athlete.
              </p>

              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSessionA(athleteSessions[0]?.folder_name || '')
                    setSessionB(athleteSessions[1]?.folder_name || '')
                  }}
                >
                  <RefreshCw size={15} />
                  Reset
                </Button>

                <Button
                  size="sm"
                  disabled={!canCompare || loading}
                  loading={loading}
                  onClick={compareSessions}
                >
                  <GitCompareArrows size={16} />
                  Compare sessions
                </Button>
              </div>
            </div>
          </Card>

          {athleteSessions.length < 2 && (
            <Card>
              <div className="text-center py-8">
                <Target size={28} className="mx-auto text-bodyzero-muted mb-3" />
                <h3 className="font-medium">One more session needed</h3>
                <p className="text-sm text-bodyzero-muted mt-2">
                  You currently have one analysed session. Complete another session to enable comparison.
                </p>
              </div>
            </Card>
          )}

          {athleteSessions.length >= 2 && sessionA === sessionB && (
            <p className="text-sm text-amber-300">
              Choose two different sessions to view their comparison.
            </p>
          )}

          {loading && (
            <p className="text-sm text-bodyzero-muted">Loading selected session data…</p>
          )}

          {exportReady && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">Comparison overview</h2>
                  <p className="text-xs text-bodyzero-muted mt-1">
                    {labelA} <span className="text-sky-400">vs</span> {labelB}
                  </p>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => exportComparison(detailA, detailB, labelA, labelB)}
                >
                  <Download size={15} />
                  Export comparison
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <MetricCard
                  title="Mean BZDI"
                  icon={Gauge}
                  valueA={meanBZDI(detailA)}
                  valueB={meanBZDI(detailB)}
                  description="Baseline-relative deviation"
                />

                <MetricCard
                  title="Average hold duration"
                  icon={Clock3}
                  valueA={averageHoldDuration(holdsA)}
                  valueB={averageHoldDuration(holdsB)}
                  unit=" s"
                  description="Mean duration per valid hold"
                />

                <MetricCard
                  title="Head forward"
                  icon={MoveHorizontal}
                  valueA={headForward(detailA)}
                  valueB={headForward(detailB)}
                  description="Estimated Body Zero position"
                  unit={detailA.summary?.cm_per_pct_body_height && detailB.summary?.cm_per_pct_body_height ? ' cm' : ''}
                />

                <MetricCard
                  title="Forward / backward sway"
                  icon={Activity}
                  valueA={forwardSway(detailA)}
                  valueB={forwardSway(detailB)}
                  description="Estimated Body Zero position"
                  unit={detailA.summary?.cm_per_pct_body_height && detailB.summary?.cm_per_pct_body_height ? ' cm' : ''}
                />
              </div>

              <Card title="Hold-by-hold BZDI comparison">
                <p className="text-xs text-bodyzero-muted mb-3">
                  Each line represents the sequence of valid holds in one session. The horizontal axis is hold number, not elapsed time.
                </p>

                <ComparisonChart detailA={detailA} detailB={detailB} />
              </Card>

              <Card title="Body Zero measurement comparison">
                <p className="text-xs text-bodyzero-muted mb-3">
                  Compare the estimated reference posture measurements from both sessions.
                </p>

                <BodyZeroComparison detailA={detailA} detailB={detailB} />
              </Card>

              <Card title="Session summary">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[{ detail: detailA, label: 'Session A' }, { detail: detailB, label: 'Session B' }].map(({ detail, label }) => {
                    const verdict = detail.summary?.drift_verdict
                    const onset = verdict === 'too short to judge' ? null : fatigueOnset(getHolds(detail))

                    return (
                      <div key={label} className="rounded-xl bg-bodyzero-bg border border-bodyzero-border p-4">
                        <p className="text-xs text-bodyzero-muted mb-3">{label}</p>
                        <div className="space-y-3 text-sm">
                          <div className="flex justify-between gap-3">
                            <span className="text-bodyzero-muted">Valid holds</span>
                            <span className="font-medium">{getHolds(detail).length}</span>
                          </div>
                          <div className="flex justify-between gap-3">
                            <span className="text-bodyzero-muted">Drift vs noise</span>
                            <span className="font-medium">{fmt(detail.summary?.drift_vs_noise)}</span>
                          </div>
                          <div className="flex justify-between gap-3">
                            <span className="text-bodyzero-muted">Drift verdict</span>
                            <span className="font-medium">{verdict || 'Unavailable'}</span>
                          </div>
                          <div className="flex justify-between gap-3">
                            <span className="text-bodyzero-muted">Possible fatigue onset</span>
                            <span className="font-medium text-amber-300">
                              {verdict === 'too short to judge' ? 'Too short to judge' : onset ? mmss(onset.t) : 'Not detected'}
                            </span>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </Card>

              <Card title="Comparison insights">
                <ComparisonInsights
                  detailA={detailA}
                  detailB={detailB}
                  sessionA={selectedA}
                  sessionB={selectedB}
                />
              </Card>

              <p className="text-xs text-bodyzero-muted leading-relaxed">
                Research note: BZDI and drift indicators are exploratory project metrics.
                They are not clinical diagnoses or independently validated measures of shooting performance.
                Compare sessions recorded with similar camera placement and measurement conditions.
              </p>
            </>
          )}
        </>
      )}
    </div>
  )
}