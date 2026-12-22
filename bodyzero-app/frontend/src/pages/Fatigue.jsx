import { Bar, CartesianGrid, ComposedChart, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Card from '../components/ui/Card'
import { AXIS, XMIN, AnalysisPage, GRID, TIP, ONSET, fatigueOnset, fmt, mean, mmss, thirds, useAnalysedSession } from '../components/analysis'

const VERDICT = { 'possible drift': 'text-amber-300', 'none beyond noise': 'text-green-300' }
const pct = (v) => (v == null ? '–' : `${Math.round(v)}%`)

function View({ data }) {
  const s = data.summary, holds = data.holds, d = s.drift || {}, m = s.motion || {}
  const cmf = s.cm_per_pct_body_height
  const move = (h) => (cmf ? h.move_upper_cm_s : h.move_upper)
  const unit = cmf ? 'cm/s' : '% BH/s'
  const rhythm = (s.holds_by_10min || []).map((b) => ({ ...b, block: `${b.start_min}–${b.start_min + 10}` }))
  // same test as the pipeline's summary: the last 1.5 s moved less than the head did over the whole hold
  const steadier = (h) => (h.move_final == null || h.move_nose == null ? null : h.move_final < h.move_nose ? 100 : 0)
  const [steadyFirst, steadyLast] = thirds(holds, steadier, mean)
  const [moveFirst, moveLast] = thirds(holds, move)
  const judged = s.drift_verdict !== 'too short to judge'
  const onset = judged ? fatigueOnset(holds) : null

  if (!holds.length) return <Card><p className="text-bodyzero-muted text-sm">This session has no aiming holds.</p></Card>
  return (
    <>
      <div className="grid md:grid-cols-3 gap-4">
        <Card title="Posture drift">
          <p className={`text-lg font-semibold ${VERDICT[s.drift_verdict] || ''}`}>{s.drift_verdict}</p>
          <p className="text-sm text-bodyzero-muted mt-1">BZDI {fmt(d.BZDI_first_third)} → {fmt(d.BZDI_last_third)} (first → last third); drift ÷ noise {fmt(d.drift_vs_noise)}. 2 or more suggests real drift.</p>
        </Card>
        <Card title="Movement above tracking noise">
          <p className="text-lg font-semibold">{fmt(moveFirst)} → {fmt(moveLast)} {unit}</p>
          <p className="text-sm text-bodyzero-muted mt-1">Upper-body movement during holds, first → last third. {pct(m.hold_frames_below_noise_pct)} of hold frames move less than tracking noise.</p>
        </Card>
        <Card title="Final 1.5 s steadiness">
          <p className="text-lg font-semibold">{pct(m.final_steadier_than_hold_pct)} of holds</p>
          <p className="text-sm text-bodyzero-muted mt-1">ended steadier than the rest of the hold. First third {pct(steadyFirst)} → last third {pct(steadyLast)}; a fall can mean tiring before the shot.</p>
        </Card>
      </div>

      <Card title="Rhythm per 10 minutes">
        {rhythm.length === 0 ? <p className="text-sm text-bodyzero-muted">Too short to split into 10-minute blocks.</p> : (
          <div className="h-64" role="img" aria-label={`Holds per 10 minutes: ${rhythm.map((b) => b.holds).join(', ')}; median hold length ${rhythm.map((b) => b.median_hold_s).join(', ')} s`}>
            <ResponsiveContainer>
              <ComposedChart data={rhythm} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="block" unit=" min" {...AXIS} />
                <YAxis yAxisId="n" {...AXIS} allowDecimals={false} />
                <YAxis yAxisId="s" orientation="right" unit=" s" {...AXIS} />
                <Tooltip {...TIP} cursor={{ fill: GRID }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar yAxisId="n" dataKey="holds" name="Holds" fill="rgb(var(--bz-accent))" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Line yAxisId="s" dataKey="median_hold_s" name="Median hold length (s)" stroke="#F59E0B" strokeWidth={2} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
        {rhythm.length > 0 && <p className="text-sm mt-2">Median BZDI per block: {rhythm.map((b) => fmt(b.median_BZDI)).join(' → ')}</p>}
        <p className="text-xs text-bodyzero-muted mt-2">Fewer, longer holds late in a session can mean slower shot routines; a rising BZDI means posture moving away from Body Zero.</p>
      </Card>

      <Card title={`Upper-body movement per hold (${unit}, tracking noise removed)`}>
        <div className="h-56" role="img" aria-label={`Upper-body movement per hold, ${fmt(moveFirst)} to ${fmt(moveLast)} ${unit}`}>
          <ResponsiveContainer>
            <LineChart data={holds.map((h) => ({ min: h.t_start / 60, v: move(h) }))} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid stroke={GRID} />
              <XAxis {...XMIN} />
              <YAxis {...AXIS} domain={[0, 'auto']} />
              <Tooltip {...TIP} labelFormatter={(x) => `${fmt(x, 1)} min`} formatter={(v) => [`${fmt(v)} ${unit}`, 'Movement']} />
              {onset && <ReferenceLine x={onset.t / 60} stroke="#F59E0B" strokeDasharray="4 4" label={{ value: 'possible fatigue onset', fill: '#F59E0B', fontSize: 10, position: 'insideTopRight' }} />}
              <Line dataKey="v" stroke="rgb(var(--bz-accent-bright))" strokeWidth={1.5} dot={{ r: 2 }} connectNulls isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title="Possible fatigue onset">
        {!judged ? <p className="text-sm text-bodyzero-muted">Too short to judge (needs at least 10 minutes and 12 holds).</p>
          : onset ? <p className="text-lg font-semibold text-amber-300">from {mmss(onset.t)} (hold {onset.hold})</p>
            : <p className="text-lg font-semibold text-green-300">none found</p>}
        <p className="text-sm text-bodyzero-muted mt-1">
          Marked when the median BZDI of the last {ONSET.holds} holds reaches {ONSET.bzdi} and stays there for at least {ONSET.minS / 60} minutes
          {onset && ` (here until ${mmss(onset.until)})`}. This asks whether posture moved away from Body Zero and stayed away;
          the drift verdict above asks whether it changed steadily across the whole session, so the two can differ.
          The {ONSET.bzdi} cut-off is provisional until it is checked against the shooter's own tiredness ratings.
        </p>
      </Card>
    </>
  )
}

export default function Fatigue() {
  const state = useAnalysedSession()
  return <AnalysisPage title="Fatigue Monitoring" state={state}>{(data) => <View data={data} />}</AnalysisPage>
}
