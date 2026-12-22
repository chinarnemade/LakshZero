import { useEffect, useMemo, useState } from 'react'
import { CartesianGrid, Cell, ReferenceArea, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts'
import Card from '../components/ui/Card'
import { AXIS, XMIN, AnalysisPage, GRID, TIP, fmt, isBaseline, mmss, useAnalysedSession } from '../components/analysis'
import { mediaToken } from '../lib/api'
import { Skeleton, bzdiColour, meanFrame, boxOf, useSkeleton } from '../lib/skeleton'

// the seven BZDI measures (head and shoulder height added 2026-11-25); cm columns exist when the athlete's height is known
const FEATURES = [
  ['head_x', 'Head forward', 'cm'], ['head_y', 'Head height', 'cm'], ['shoulder_y', 'Shoulder height', 'cm'],
  ['trunk_lean', 'Trunk lean', '°'], ['hip_push', 'Hip push', 'cm'], ['sway_ap', 'Sway forward/back', 'cm'], ['sway_v', 'Sway up/down', 'cm'],
]
const VERDICT = { 'possible drift': 'text-amber-300', 'none beyond noise': 'text-green-300' }
const col = (k, unit, cm) => (unit === 'cm' && cm ? `${k}_cm` : k)
const unitOf = (unit, cm) => (unit === 'cm' && !cm ? '% BH' : unit)

function BodyZeroView({ data, folder }) {
  const s = data.summary, holds = data.holds
  const cm = !!s.cm_per_pct_body_height
  const [sel, setSel] = useState(holds.at(-1)?.hold)
  const [token, setToken] = useState(null)
  const sk = useSkeleton(folder, token)
  useEffect(() => { setSel(holds.at(-1)?.hold); mediaToken(folder).then(setToken).catch(() => setToken(null)) }, [folder, holds])

  const base = useMemo(() => holds.filter(isBaseline), [holds])
  const hold = holds.find((h) => h.hold === sel)
  const points = holds.map((h) => ({ ...h, min: h.t_start / 60 }))
  const ref = useMemo(() => sk && base.length ? meanFrame(sk, base.map((h) => [h.t_start, h.t_end])) : null, [sk, base])
  const cur = useMemo(() => sk && hold ? meanFrame(sk, [[hold.t_start, hold.t_end]]) : null, [sk, hold])
  const box = useMemo(() => ref && cur && boxOf([ref, cur]), [ref, cur])
  const d = s.drift || {}

  if (!holds.length) return <Card><p className="text-bodyzero-muted text-sm">This session has no aiming holds, so there is no Body Zero.</p></Card>

  return (
    <>
      <div className="grid md:grid-cols-3 gap-4">
        <Card title="Body Zero (your reference)">
          <p className="text-lg font-semibold">Holds {s.baseline_holds?.join('–')}</p>
          <p className="text-sm text-bodyzero-muted">from {base[0] ? mmss(base[0].t_start) : '–'}, the average of {base.length} steady holds after the warm-up</p>
          <dl className="grid grid-cols-2 gap-y-1 text-sm mt-3">
            {FEATURES.map(([k, l, u]) => [
              <dt key={k} className="text-bodyzero-muted">{l}</dt>,
              <dd key={`${k}v`}>{fmt(cm && u === 'cm' ? s.baseline_values_cm?.[k] : s.baseline_values?.[k])} {unitOf(u, cm)}</dd>,
            ])}
          </dl>
        </Card>
        <Card title={`Hold ${sel ?? '–'} vs Body Zero`}>
          <p className="text-3xl font-semibold" style={{ color: bzdiColour(hold?.BZDI) }}>{fmt(hold?.BZDI)}</p>
          <p className="text-sm text-bodyzero-muted">BZDI at {hold ? mmss(hold.t_start) : '–'} (0 = exactly Body Zero; 2+ = well away)</p>
          <dl className="grid grid-cols-2 gap-y-1 text-sm mt-3">
            {FEATURES.map(([k, l, u]) => {
              const v = hold?.[col(`dev_${k}`, u, cm)]
              return [<dt key={k} className="text-bodyzero-muted">{l}</dt>,
                <dd key={`${k}v`}>{v == null ? '–' : `${v > 0 ? '+' : ''}${fmt(v)} ${unitOf(u, cm)}`}</dd>]
            })}
          </dl>
        </Card>
        <Card title="Drift over the session">
          <p className={`text-lg font-semibold ${VERDICT[s.drift_verdict] || ''}`}>{s.drift_verdict}</p>
          <dl className="grid grid-cols-2 gap-y-1 text-sm mt-3">
            <dt className="text-bodyzero-muted">BZDI first third</dt><dd>{fmt(d.BZDI_first_third)}</dd>
            <dt className="text-bodyzero-muted">BZDI last third</dt><dd>{fmt(d.BZDI_last_third)}</dd>
            <dt className="text-bodyzero-muted">Change per 10 min</dt><dd>{fmt(d.BZDI_slope_per_10min, 3)}</dd>
            <dt className="text-bodyzero-muted">Drift ÷ noise</dt><dd>{fmt(d.drift_vs_noise)}</dd>
          </dl>
          <p className="text-xs text-bodyzero-muted mt-2">Drift ÷ noise of 2 or more suggests real drift. Sessions under 10 min or 12 holds get no verdict.</p>
        </Card>
      </div>

      <Card title="BZDI per hold (click a hold to compare it)">
        <div className="h-72" role="img" aria-label={`BZDI for ${holds.length} holds; Body Zero holds shaded`}>
          <ResponsiveContainer>
            <ScatterChart margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
              <CartesianGrid stroke={GRID} />
              <XAxis {...XMIN} name="Minute" />
              <YAxis type="number" dataKey="BZDI" name="BZDI" {...AXIS} domain={[0, 'auto']} />
              <ZAxis range={[40, 40]} />
              {base.length > 0 && <ReferenceArea x1={base[0].t_start / 60} x2={base.at(-1).t_end / 60} fill="rgb(var(--bz-accent))" fillOpacity={0.2} label={{ value: 'Body Zero', fill: 'rgb(var(--bz-accent-bright))', fontSize: 11, position: 'insideTop' }} />}
              <ReferenceLine y={1} stroke="#F59E0B" strokeDasharray="4 4" />
              <ReferenceLine y={2} stroke="#EF4444" strokeDasharray="4 4" />
              {s.stance_resets.map((r) => <ReferenceLine key={r.t_s} x={r.t_s / 60} stroke="#EF4444" label={{ value: 'stance re-set', fill: '#EF4444', fontSize: 10, position: 'top' }} />)}
              <Tooltip {...TIP} formatter={(v, n) => [fmt(v), n]} />
              <Scatter data={points} onClick={(p) => setSel(p.hold)} cursor="pointer">
                {points.map((p) => <Cell key={p.hold} fill={bzdiColour(p.BZDI)} stroke={p.hold === sel ? '#fff' : 'none'} strokeWidth={2} />)}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        </div>
        <label className="text-sm text-bodyzero-muted flex items-center gap-2 mt-2">Hold
          <select value={sel} onChange={(e) => setSel(Number(e.target.value))} className="bg-bodyzero-bg border border-bodyzero-border rounded px-2 py-1">
            {holds.map((h) => <option key={h.hold} value={h.hold}>{h.hold} · {mmss(h.t_start)} · BZDI {fmt(h.BZDI)}</option>)}
          </select>
        </label>
      </Card>

      <Card title={`Body Zero vs hold ${sel ?? '–'} (average posture over each)`}>
        {sk === false ? <p className="text-sm text-bodyzero-muted">No frame-by-frame skeleton for this session. Re-run its analysis to add one.</p>
          : !ref || !cur ? <p className="text-sm text-bodyzero-muted">Loading the skeleton…</p> : (
            <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-4 items-start">
              <svg viewBox={box} className="w-full max-h-96 bg-bodyzero-bg rounded-lg" role="img" aria-label={`Body Zero posture dashed, hold ${sel} solid`}>
                <Skeleton frame={ref} colour="rgb(var(--bz-muted))" faded r={sk.body_height_px / 120} />
                <Skeleton frame={cur} colour={bzdiColour(hold?.BZDI)} r={sk.body_height_px / 120} />
              </svg>
              <div className="text-sm">
                <div className="flex gap-4 mb-3">
                  <span className="flex items-center gap-1.5"><span className="w-4 border-t border-dashed border-bodyzero-muted" /> Body Zero</span>
                  <span className="flex items-center gap-1.5"><span className="w-4 h-0.5" style={{ background: bzdiColour(hold?.BZDI) }} /> hold {sel}</span>
                </div>
                <table className="w-full">
                  <thead className="text-bodyzero-muted text-left"><tr><th className="font-normal py-1">Measure</th><th className="font-normal">Body Zero</th><th className="font-normal">Hold</th><th className="font-normal" title="change ÷ Body Zero spread">z</th></tr></thead>
                  <tbody>
                    {FEATURES.map(([k, l, u]) => (
                      <tr key={k} className="border-t border-bodyzero-border">
                        <td className="py-1.5">{l}</td>
                        <td>{fmt(cm && u === 'cm' ? s.baseline_values_cm?.[k] : s.baseline_values?.[k])}</td>
                        <td>{fmt(hold?.[col(k, u, cm)])}</td>
                        <td className={Math.abs(hold?.[`z_${k}`]) >= 2 ? 'text-red-300' : ''}>{fmt(hold?.[`z_${k}`], 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-xs text-bodyzero-muted mt-2">z = how many “normal hold-to-hold differences” away from Body Zero. BZDI combines the seven.</p>
              </div>
            </div>
          )}
      </Card>
    </>
  )
}

export default function BodyZero() {
  const state = useAnalysedSession()
  return <AnalysisPage title="Body Zero Tracking" state={state}>{(data) => <BodyZeroView data={data} folder={state.folder} />}</AnalysisPage>
}
