// Shared by the Body Zero, Biomechanics and Fatigue pages: pick an analysed session, load it, and chart styling.
import { useEffect, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import { errorText, getSession, getSessions } from '../lib/api'

export const AXIS = { stroke: 'rgb(var(--bz-muted))', fontSize: 11 }
// time axis in minutes for per-hold charts
export const XMIN = { type: 'number', dataKey: 'min', unit: ' min', domain: [0, 'dataMax'], tickFormatter: (v) => Math.round(v), stroke: 'rgb(var(--bz-muted))', fontSize: 11 }
export const GRID = 'rgb(var(--bz-border))'
export const TIP = { contentStyle: { background: 'rgb(var(--bz-card))', border: '1px solid rgb(var(--bz-border))', borderRadius: 8 }, labelStyle: { color: 'rgb(var(--bz-muted))' } }
export const isBaseline = (h) => h.in_baseline === true || h.in_baseline === 'True'
export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
export const fmt = (v, d = 2) => (v == null || Number.isNaN(v) ? '–' : Number(v).toFixed(d))
const mean = (v) => { const x = v.filter((n) => n != null && !Number.isNaN(n)); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null }

const median = (v) => { const x = v.filter((n) => n != null && !Number.isNaN(n)).sort((a, b) => a - b); const m = x.length >> 1; return x.length ? (x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2) : null }

/** First third vs last third of the holds (by count, median), the same split as the pipeline's written summary. */
export function thirds(holds, get, agg = median) {
  const k = Math.max(1, Math.floor(holds.length / 3))
  return holds.length ? [agg(holds.slice(0, k).map(get)), agg(holds.slice(-k).map(get))] : [null, null]
}
export { mean, median }
export const baselineMean = (holds, get) => mean(holds.filter(isBaseline).map(get))

// Possible fatigue onset (rule agreed 2026-11-25): the median BZDI of the last 8 holds reaches 1.5 and stays there
// for at least 5 minutes. 8 holds smooths single bad holds; 5 min ignores a block that recovers (Sanket 40–50 min on the old five-measure BZDI).
// 1.5 is a guess with no ground truth yet: revisit once sessions have Borg CR-10 tiredness ratings.
export const ONSET = { holds: 8, bzdi: 1.5, minS: 300 }
export function fatigueOnset(holds) {
  const med = holds.map((h, i) => (i < ONSET.holds - 1 ? null : median(holds.slice(i - ONSET.holds + 1, i + 1).map((x) => x.BZDI))))
  for (let i = 0; i < holds.length; i++) {
    if (!(med[i] >= ONSET.bzdi)) continue
    let j = i
    while (j + 1 < holds.length && med[j + 1] >= ONSET.bzdi) j++
    if (holds[j].t_start - holds[i].t_start >= ONSET.minS) return { t: holds[i].t_start, until: holds[j].t_start, hold: holds[i].hold }
    i = j
  }
  return null
}

/** Save a Blob as a file (works across origins, unlike <a download> on a media link). */
export function saveBlob(name, blob) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name })
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** Rows (arrays) to CSV text; quotes every cell so commas in labels are safe. */
export const toCsv = (rows) => rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')

/** The session chosen with ?s=folder (default: the latest analysed one) and its full detail. */
export function useAnalysedSession() {
  const me = useOutletContext()
  const [params, setParams] = useSearchParams()
  const [sessions, setSessions] = useState(null)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const folder = params.get('s') || sessions?.[0]?.folder_name

  useEffect(() => {
    getSessions().then(({ data }) => setSessions(data.filter((s) => s.status === 'done'))).catch((err) => setError(errorText(err)))
  }, [])
  useEffect(() => {
    if (!folder) return
    setData(null)
    getSession(folder).then((r) => setData(r.data)).catch((err) => setError(errorText(err)))
  }, [folder])

  const coach = me?.user.role === 'coach'
  const picker = sessions?.length > 0 && (
    <label className="flex items-center gap-2 text-sm text-bodyzero-muted">Session
      <select value={folder} onChange={(e) => setParams({ s: e.target.value })}
        className="bg-bodyzero-card border border-bodyzero-border rounded-lg px-3 py-2 text-bodyzero-text focus:outline-none focus:ring-2 focus:ring-bodyzero-accent">
        {sessions.map((s) => <option key={s.folder_name} value={s.folder_name}>{coach ? `${s.athlete_name} · ` : ''}{s.session_label} ({s.n_holds} holds)</option>)}
      </select>
    </label>
  )
  return { sessions, folder, data, error, picker }
}

/** Page frame: title, session picker, and the loading / empty / error states every analysis page shares. */
export function AnalysisPage({ title, state, children }) {
  const { sessions, data, error, picker } = state
  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <header className="flex flex-wrap justify-between items-end gap-3 print:hidden">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {picker}
      </header>
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p>
        : sessions?.length === 0 ? <p className="text-bodyzero-muted">No analysed sessions yet. Upload one on the Session Analysis page.</p>
          : !data ? <p className="text-bodyzero-muted">Loading…</p> : children(data)}
    </div>
  )
}
