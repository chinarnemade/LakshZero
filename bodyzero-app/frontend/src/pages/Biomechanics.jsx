import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Card from '../components/ui/Card'
import { AXIS, XMIN, AnalysisPage, GRID, TIP, baselineMean, fmt, thirds, useAnalysedSession } from '../components/analysis'

// per-hold posture measures from the side camera. unit 'cm' falls back to % body height when the height is unknown
const MEASURES = [
  ['trunk_lean', 'Trunk lean', '°', 'Backward lean of the trunk; more negative = leaning further back.'],
  ['hip_push', 'Hip push', 'cm', 'How far the hips are pushed forward of the ankles.'],
  ['head_x', 'Head forward', 'cm', 'Head position forward of the ankles.'],
  ['head_y', 'Head height', 'cm', 'Head height above the ankles. A head sinking onto the stock shows here.'],
  ['shoulder_y', 'Shoulder height', 'cm', 'Shoulder height above the ankles; a drop can mean slumping.'],
  ['sway_ap', 'Sway forward/back', 'cm', 'Head movement forward/back within each hold.'],
  ['sway_v', 'Sway up/down', 'cm', 'Head movement up/down within each hold.'],
  ['knee', 'Knee angle', '°', '180° = straight; above 180 = knee bent forward, below = pushed back.'],
]

function Measure({ holds, s, k, label, unit, note }) {
  const f = s.cm_per_pct_body_height
  const cm = unit === 'cm' && f
  const get = (h) => (cm ? h[`${k}_cm`] ?? (h[k] == null ? null : h[k] * f) : h[k])
  const u = unit === 'cm' && !f ? '% BH' : unit
  const data = holds.map((h) => ({ min: h.t_start / 60, v: get(h), hold: h.hold }))
  const bz = baselineMean(holds, get)
  const sigma = s.baseline_sigma?.[k] == null ? null : s.baseline_sigma[k] * (cm ? f : 1)
  const [first, last] = thirds(holds, get)
  return (
    <Card>
      <div className="flex justify-between gap-2">
        <h2 className="font-medium">{label}</h2>
        <span className="text-sm text-bodyzero-muted">{fmt(first, 1)} → {fmt(last, 1)} {u}
          {first != null && last != null && <span className={Math.abs(last - first) > (sigma ?? Infinity) ? ' text-amber-300' : ''}> ({last - first > 0 ? '+' : ''}{fmt(last - first, 1)})</span>}
        </span>
      </div>
      <p className="text-xs text-bodyzero-muted mb-2">{note} First third → last third.</p>
      <div className="h-40" role="img" aria-label={`${label} per hold, first third ${fmt(first, 1)}, last third ${fmt(last, 1)} ${u}`}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid stroke={GRID} />
            <XAxis {...XMIN} />
            <YAxis {...AXIS} domain={['auto', 'auto']} />
            {bz != null && sigma != null && <ReferenceArea y1={bz - sigma} y2={bz + sigma} fill="rgb(var(--bz-accent))" fillOpacity={0.15} />}
            {bz != null && <ReferenceLine y={bz} stroke="rgb(var(--bz-accent-bright))" strokeDasharray="4 4" />}
            <Tooltip {...TIP} labelFormatter={(m) => `${fmt(m, 1)} min`} formatter={(v) => [`${fmt(v)} ${u}`, label]} />
            <Line dataKey="v" stroke="rgb(var(--bz-text))" strokeWidth={1.5} dot={{ r: 2 }} connectNulls isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}

function View({ data }) {
  const s = data.summary
  if (!data.holds.length) return <Card><p className="text-bodyzero-muted text-sm">This session has no aiming holds.</p></Card>
  return (
    <>
      <p className="text-sm text-bodyzero-muted">One point per aiming hold. Dashed line = your Body Zero; shaded band = normal hold-to-hold variation around it. A change bigger than the band is shown in amber.</p>
      <div className="grid md:grid-cols-2 gap-4">
        {MEASURES.map(([k, label, unit, note]) => <Measure key={k} holds={data.holds} s={s} k={k} label={label} unit={unit} note={note} />)}
      </div>
      <Card title="Needs a rear camera">
        <p className="text-sm text-bodyzero-muted">Shoulder tilt, pelvic tilt and rifle cant can't be measured from the side. Record a session with a second camera behind the shooter to add them.</p>
      </Card>
    </>
  )
}

export default function Biomechanics() {
  const state = useAnalysedSession()
  return <AnalysisPage title="Biomechanics Analysis" state={state}>{(data) => <View data={data} />}</AnalysisPage>
}
