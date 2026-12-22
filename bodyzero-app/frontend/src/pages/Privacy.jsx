// Coach-only privacy page (Phase 7): uploaded videos older than 30 days, and the audit log of who did what.
import { useEffect, useState } from 'react'
import { Link, Navigate, useOutletContext } from 'react-router-dom'
import Card from '../components/ui/Card'
import { Alert } from '../components/ui/Input'
import { deleteOldVideo, errorText, getAudit, getRetention } from '../lib/api'

const ACTIONS = {
  login: 'Logged in', view_session: 'Viewed session', open_media: 'Opened video / files', start_run: 'Started an analysis',
  cancel_run: 'Cancelled an analysis', delete_video: 'Deleted a video', change_password: 'Changed password', delete_account: 'Deleted their account',
}

export default function Privacy() {
  const me = useOutletContext()
  const [old, setOld] = useState(null)
  const [log, setLog] = useState(null)
  const [msg, setMsg] = useState(['', 'error'])
  const [filter, setFilter] = useState('')
  const load = () => {
    getRetention().then((r) => setOld(r.data)).catch((err) => setMsg([errorText(err), 'error']))
    getAudit().then((r) => setLog(r.data)).catch((err) => setMsg([errorText(err), 'error']))
  }
  useEffect(() => { if (me?.user.role === 'coach') load() }, [me])
  if (me && me.user.role !== 'coach') return <Navigate to="/dashboard" replace />

  const remove = async (v) => {
    if (!window.confirm(`Delete ${v.name} from this computer? Analysis results stay. This cannot be undone.`)) return
    try { await deleteOldVideo(v.name); setMsg([`${v.name} deleted.`, 'ok']); load() } catch (err) { setMsg([errorText(err), 'error']) }
  }
  const q = filter.trim().toLowerCase()
  const rows = (log || []).filter((e) => !q || `${e.email} ${e.folder} ${ACTIONS[e.action] || e.action}`.toLowerCase().includes(q))

  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <h1 className="text-2xl font-semibold">Privacy</h1>
      <Alert kind={msg[1]}>{msg[0]}</Alert>

      <Card title="Uploaded videos older than 30 days">
        <p className="text-sm text-bodyzero-muted mb-3">Raw footage should not be kept longer than needed. Nothing is deleted automatically: delete a video once it has been analysed and any frames you need are labelled. Results stay, and re-runs work from the saved pose data.</p>
        {!old ? <p className="text-sm text-bodyzero-muted">Loading…</p> : old.length === 0 ? <p className="text-sm">None. Every uploaded video is newer than 30 days.</p> : (
          <ul className="flex flex-col divide-y divide-bodyzero-border">
            {old.map((v) => (
              <li key={v.name} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                <span className="font-medium">{v.name}</span>
                <span className="text-bodyzero-muted">{v.age_days} days · {v.size_mb} MB · {v.sessions.length ? v.sessions.map((s) => <Link key={s.folder} to={`/sessions/${encodeURIComponent(s.folder)}`} className="underline mr-2">{s.athlete} · {s.label}</Link>) : 'not analysed'}</span>
                <button onClick={() => remove(v)} className="ml-auto text-xs px-2.5 py-1 rounded border border-red-900 text-red-300 hover:bg-red-950/40">Delete video</button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Audit log (latest 500)">
        <p className="text-sm text-bodyzero-muted mb-3">Who logged in, viewed or downloaded a session, ran or cancelled an analysis, or deleted something. Repeat views by the same person within 10 minutes are counted once.</p>
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by email, session or action" aria-label="Filter the audit log"
          className="w-full max-w-sm mb-3 bg-bodyzero-bg border border-bodyzero-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-bodyzero-accent" />
        {!log ? <p className="text-sm text-bodyzero-muted">Loading…</p> : (
          <div className="overflow-x-auto max-h-[60vh]">
            <table className="w-full text-sm">
              <thead className="text-left text-bodyzero-muted sticky top-0 bg-bodyzero-card"><tr><th className="py-1.5 pr-3 font-normal">When</th><th className="pr-3 font-normal">Who</th><th className="pr-3 font-normal">What</th><th className="font-normal">Session</th></tr></thead>
              <tbody>
                {rows.map((e, k) => (
                  <tr key={k} className="border-t border-bodyzero-border">
                    <td className="py-1.5 pr-3 whitespace-nowrap">{new Date(e.at).toLocaleString()}</td>
                    <td className="pr-3">{e.email || '–'}</td>
                    <td className="pr-3">{ACTIONS[e.action] || e.action}</td>
                    <td>{e.folder || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && <p className="text-sm text-bodyzero-muted mt-2">Nothing recorded{q ? ' for this filter' : ' yet'}.</p>}
          </div>
        )}
      </Card>
    </div>
  )
}
