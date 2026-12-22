
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import {
  ArrowRight, UploadCloud, Search, Play, Clock, Target,
  Trophy, X, CheckCircle2, Loader2,
  FileVideo2, Sparkles, Activity, Trash2
} from 'lucide-react'
import {
  cancelRun, errorText, getAthletes, getSessions,
  runStatus, startRun, uploadVideo,
  deleteSession, mediaToken, mediaUrl
} from '../lib/api'
import Button from '../components/ui/Button'
import Input, { Alert, Select } from '../components/ui/Input'

const VIDEO = /\.(mp4|mov|m4v)$/i
const LABEL = /^[\w .-]{1,60}$/

export const DEFAULTS = {
  frame_step: 1,
  start_min: '',
  baseline: '',
  min_hold: ''
}

export const getDefaults = () => {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('bz-analysis')) }
  } catch {
    return DEFAULTS
  }
}

export const saveDefaults = (d) =>
  localStorage.setItem('bz-analysis', JSON.stringify(d))

const STATUS = {
  processing: 'Processing',
  done: 'Analysed',
  failed: 'Failed',
  cancelled: 'Cancelled'
}

const STATUS_STYLE = {
  processing: 'bg-amber-100 text-amber-800 border-amber-300',
  done: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  failed: 'bg-red-100 text-red-800 border-red-300',
  cancelled: 'bg-slate-200 text-slate-800 border-slate-300'
}

const localDate = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const formatDate = (s) => {
  const match = s?.match(/\d{4}-\d{2}-\d{2}/)
  if (!match) return s || 'Date unavailable'
  return new Date(`${match[0]}T00:00:00`).toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  })
}

const duration = (v) => {
  if (v == null) return '—'
  const h = Math.floor(v / 60)
  const m = Math.round(v % 60)
  return h ? `${h} h ${m} min` : `${m} min`
}

function Panel({ children, className = '' }) {
  return (
    <section className={`rounded-2xl border border-bodyzero-border bg-bodyzero-card ${className}`}>
      {children}
    </section>
  )
}

function VideoThumbnail({ folder }) {
  const [src, setSrc] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true

    mediaToken(folder)
      .then((token) => {
        if (active) setSrc(mediaUrl(folder, token))
      })
      .catch(() => {
        if (active) setFailed(true)
      })

    return () => {
      active = false
    }
  }, [folder])

  if (!src || failed) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-700 to-cyan-950">
        <FileVideo2 size={36} className="text-cyan-300/80" />
      </div>
    )
  }

  return (
    <video
      src={src}
      muted
      playsInline
      preload="metadata"
      onError={() => setFailed(true)}
      className="absolute inset-0 w-full h-full object-cover"
    />
  )
}

function SessionCard({ session, coach, onOpen, onDelete, deleting }) {
  const s = session
  const isDone = s.status === 'done'
  const isProcessing = s.status === 'processing'
  const canDelete = ['failed', 'cancelled'].includes(s.status)

  return (
    <Panel className="overflow-hidden group hover:border-bodyzero-accent/60 transition-all">
      <button
        type="button"
        onClick={onOpen}
        disabled={!isDone && !isProcessing}
        className="relative block w-full h-36 sm:h-44 bg-slate-900 text-left overflow-hidden"
        aria-label={
          isDone
            ? `Open analysis for ${s.session_label}`
            : isProcessing
              ? `View progress for ${s.session_label}`
              : s.session_label
        }
      >
        <VideoThumbnail folder={s.folder_name} />

        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/10" />

        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-16 h-16 rounded-full border border-cyan-300/50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center group-hover:scale-110 transition-transform">
            {isDone ? (
              <Play size={27} className="text-cyan-300 ml-1" />
            ) : isProcessing ? (
              <Loader2 size={26} className="text-cyan-300 animate-spin" />
            ) : (
              <FileVideo2 size={27} className="text-cyan-300" />
            )}
          </div>
        </div>

        <span
          className={`absolute top-3 right-3 text-xs font-bold px-3 py-1.5 rounded-full border shadow-lg ${
            STATUS_STYLE[s.status] || STATUS_STYLE.cancelled
          }`}
        >
          {STATUS[s.status] || s.status}
        </span>

        <span className="absolute bottom-3 left-3 text-xs font-medium text-white drop-shadow-lg">
          {formatDate(s.session_label)}
        </span>
      </button>

      <div className="p-4">
        {coach && (
          <p className="text-xs text-bodyzero-accent-bright mb-1">
            {s.athlete_name}
          </p>
        )}

        <h3 className="font-semibold text-sm sm:text-base truncate">
          {s.session_label}
        </h3>

        <div className="grid grid-cols-3 gap-2 mt-4">
          <div>
            <p className="text-lg font-semibold">{s.n_holds ?? '—'}</p>
            <p className="text-[10px] text-bodyzero-muted">Holds</p>
          </div>

          <div>
            <p className="text-lg font-semibold">
              {duration(s.duration_min)}
            </p>
            <p className="text-[10px] text-bodyzero-muted">Duration</p>
          </div>

          <div>
            <p className="text-lg font-semibold">
              {s.bzdi_mean == null ? '—' : s.bzdi_mean.toFixed(2)}
            </p>
            <p className="text-[10px] text-bodyzero-muted">Mean BZDI</p>
          </div>
        </div>

        {isDone && (
          <Link
            to={`/sessions/${encodeURIComponent(s.folder_name)}`}
            className="mt-4 flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold bg-bodyzero-accent/20 text-bodyzero-accent-bright hover:bg-bodyzero-accent/30 transition-colors"
          >
            View analysis <ArrowRight size={15} />
          </Link>
        )}

        {isProcessing && (
          <button
            type="button"
            onClick={onOpen}
            className="mt-4 w-full flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold bg-amber-400/15 text-amber-300 hover:bg-amber-400/25"
          >
            <Activity size={15} /> View analysis progress
          </button>
        )}

        {canDelete && (
          <div className="mt-4 flex items-center justify-between gap-2">
            <span className="text-xs text-bodyzero-muted">
              Analysis unavailable
            </span>

            <button
              type="button"
              disabled={deleting}
              onClick={onDelete}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-red-400 bg-red-400/10 hover:bg-red-400/20 disabled:opacity-50"
            >
              <Trash2 size={14} />
              {deleting ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        )}
      </div>
    </Panel>
  )
}

function NewSession({ coach, sessions, onStarted, onClose }) {
  const [file, setFile] = useState(null)
  const [label, setLabel] = useState('')
  const [athletes, setAthletes] = useState([])
  const [athlete, setAthlete] = useState('')
  const [defaults] = useState(getDefaults)
  const [fast, setFast] = useState(defaults.frame_step === 2)
  const [start, setStart] = useState(String(defaults.start_min))
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState('')
  const [drag, setDrag] = useState(false)
  const input = useRef()

  useEffect(() => {
    if (coach) {
      getAthletes()
        .then(({ data }) => setAthletes(data))
        .catch(() => {})
    }
  }, [coach])

  useEffect(() => {
    const date = localDate()
    const relevant = (sessions || []).filter((s) =>
      coach ? String(s.athlete_id) === String(athlete) : true
    )
    const number = relevant.length + 1
    setLabel(`${date} - Session ${String(number).padStart(2, '0')}`)
  }, [athlete, sessions, coach])

  const pick = (f) => {
    setError('')
    if (f && !VIDEO.test(f.name)) {
      setError('Please choose an MP4, MOV or M4V video.')
      return
    }
    setFile(f || null)
  }

  const submit = async (e) => {
    e.preventDefault()

    if (!file) return setError('Please choose your shooting video.')
    if (!LABEL.test(label.trim()) || label.includes('..')) {
      return setError("Use letters, numbers, spaces, hyphens, underscores or dots in the session name.")
    }
    if (coach && !athlete) return setError('Please choose the athlete.')

    setError('')

    try {
      setProgress(0)

      const { data } = await uploadVideo(file, (p) => {
        setProgress(p.total ? p.loaded / p.total : 0)
      })

      const run = await startRun({
        video: data.name,
        label: label.trim(),
        athlete_id: coach ? Number(athlete) : null,
        frame_step: fast ? 2 : 1,
        start_min: start === '' ? null : Number(start),
        baseline: defaults.baseline || null,
        min_hold: defaults.min_hold === '' ? null : Number(defaults.min_hold)
      })

      onStarted(run.data.folder)
    } catch (err) {
      setError(errorText(err))
      setProgress(null)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <Panel className="w-full max-w-4xl my-auto overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 sm:px-7 py-5 border-b border-bodyzero-border">
          <div>
            <p className="text-xs uppercase tracking-[.2em] text-bodyzero-accent-bright">
              BodyZero · New recording
            </p>
            <h2 className="text-xl sm:text-2xl font-semibold mt-1">
              Upload a session
            </h2>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-bodyzero-bg" aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={submit} className="grid lg:grid-cols-[1.15fr_.85fr] gap-0">
          <div className="p-5 sm:p-7 flex flex-col justify-center">
            <button
              type="button"
              onClick={() => input.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDrag(false)
                pick(e.dataTransfer.files[0])
              }}
              className={`min-h-72 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-4 p-6 transition-all ${
                drag
                  ? 'border-cyan-300 bg-cyan-300/10'
                  : 'border-bodyzero-border hover:border-cyan-400/70 bg-bodyzero-bg/60'
              }`}
            >
              <div className="w-24 h-24 rounded-full border border-cyan-300/40 bg-cyan-300/10 flex items-center justify-center shadow-[0_0_45px_rgba(34,211,238,.12)]">
                <UploadCloud size={42} className="text-cyan-300" />
              </div>
              <div className="text-center">
                <p className="font-semibold">
                  {file ? file.name : 'Drop your side-on video here'}
                </p>
                <p className="text-sm text-bodyzero-muted mt-2">
                  Or click to browse your computer
                </p>
                <p className="text-xs text-bodyzero-muted mt-4">
                  Supported formats: MP4 · MOV · M4V
                </p>
              </div>
              {file && (
                <span className="text-xs text-cyan-300">
                  {(file.size / (1024 ** 3)).toFixed(2)} GB
                </span>
              )}
            </button>
            <input
              ref={input}
              type="file"
              accept="video/mp4,video/quicktime,.m4v"
              className="hidden"
              onChange={(e) => pick(e.target.files[0])}
            />
          </div>

          <div className="p-5 sm:p-7 bg-bodyzero-bg/50 border-t lg:border-t-0 lg:border-l border-bodyzero-border flex flex-col gap-4">
            <div className="flex items-center gap-2 mb-1">
              <Sparkles size={18} className="text-cyan-300" />
              <h3 className="font-semibold">Session details</h3>
            </div>

            <Input
              label="Session name"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={60}
              hint="You can rename this session."
            />

            {coach && (
              <Select
                label="Athlete"
                value={athlete}
                onChange={(e) => setAthlete(e.target.value)}
                options={[
                  ['', 'Choose athlete…'],
                  ...athletes.map((a) => [a.id, a.full_name])
                ]}
              />
            )}

            <Input
              label="Skip warm-up (minutes, optional)"
              type="number"
              min="0"
              step="0.5"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />

            <label className="flex gap-3 items-start text-sm p-3 rounded-xl border border-bodyzero-border bg-bodyzero-card cursor-pointer">
              <input
                type="checkbox"
                checked={fast}
                onChange={(e) => setFast(e.target.checked)}
                className="mt-1 accent-cyan-400"
              />
              <span>
                <span className="font-medium block">Faster analysis</span>
                <span className="text-xs text-bodyzero-muted">
                  Track every second frame instead of every frame.
                </span>
              </span>
            </label>

            <p className="text-xs text-bodyzero-muted leading-relaxed">
              Body Zero: {defaults.baseline ? `holds ${defaults.baseline}` : 'first 5 steady holds after minute 3'}.
              {' '}Minimum hold: {defaults.min_hold || 2.5} seconds.
              {' '}
              <Link to="/settings?tab=analysis" className="text-bodyzero-accent-bright hover:underline">
                Change defaults
              </Link>
            </p>

            <Alert>{error}</Alert>

            {progress !== null && (
              <div>
                <div className="h-2 rounded-full bg-bodyzero-border overflow-hidden">
                  <div
                    className="h-full bg-cyan-400 transition-all"
                    style={{ width: `${Math.max(2, progress * 100)}%` }}
                  />
                </div>
                <p className="text-xs text-bodyzero-muted mt-2">
                  {progress < 1
                    ? `Uploading video · ${Math.round(progress * 100)}%`
                    : 'Starting analysis…'}
                </p>
              </div>
            )}

            <div className="flex gap-3 mt-auto pt-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={progress !== null} className="flex-1">
                <UploadCloud size={16} /> Upload and analyse
              </Button>
            </div>
          </div>
        </form>
      </Panel>
    </div>
  )
}

function ProcessingScreen({ folder, onComplete, onBack }) {
  const [st, setSt] = useState(null)
  const [cancelled, setCancelled] = useState(false)

  useEffect(() => {
    let live = true

    const tick = () => {
      runStatus(folder).then(({ data }) => {
        if (!live) return
        setSt(data)
        if (data.status !== 'processing') onComplete(data.status)
      }).catch(() => {})
    }

    tick()
    const timer = setInterval(tick, 3000)

    return () => {
      live = false
      clearInterval(timer)
    }
  }, [folder, onComplete])

  const log = st?.log || []
  const latest = log.length ? log[log.length - 1] : 'Preparing your session…'
  const isProcessing = !st || st.status === 'processing'

  return (
    <div className="min-h-[65vh] flex items-center justify-center py-8">
      <Panel className="w-full max-w-4xl p-6 sm:p-10 overflow-hidden relative">
        <div className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="relative">
          <button onClick={onBack} className="text-sm text-bodyzero-muted hover:text-bodyzero-accent-bright flex items-center gap-2 mb-8">
            <ArrowRight size={15} className="rotate-180" /> Back to sessions
          </button>

          <p className="text-xs uppercase tracking-[.2em] text-bodyzero-accent-bright">
            BodyZero · Session analysis
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold mt-3">
            {isProcessing ? 'Analysing your session' : st?.status === 'done' ? 'Analysis complete' : 'Analysis ended'}
          </h1>
          <p className="text-bodyzero-muted mt-2">
            {isProcessing
              ? 'Your shooting video is being transformed into useful performance insights.'
              : st?.status === 'done'
                ? 'Your session is ready. Let’s explore what happened.'
                : 'The analysis did not complete successfully.'}
          </p>

          <div className="grid md:grid-cols-[.9fr_1.1fr] gap-10 items-center mt-12">
            <div className="flex flex-col items-center">
              <div className="relative w-52 h-52 rounded-full border-[12px] border-bodyzero-border flex items-center justify-center">
                <div className="absolute inset-[-12px] rounded-full border-[12px] border-transparent border-t-cyan-400 border-r-cyan-400 animate-spin" />
                <div className="text-center">
                  <Loader2 size={28} className={`mx-auto text-cyan-300 ${isProcessing ? 'animate-spin' : ''}`} />
                  <p className="text-3xl font-bold mt-3">{isProcessing ? '…' : st?.status === 'done' ? '100%' : '—'}</p>
                  <p className="text-xs text-bodyzero-muted mt-1">{isProcessing ? 'Analysing' : STATUS[st?.status]}</p>
                </div>
              </div>
              <p className="text-xs text-bodyzero-muted text-center mt-5 max-w-xs">
                Analysis progress is reported by the pipeline logs. We do not invent a percentage.
              </p>
            </div>

            <div className="space-y-5">
              {[
                ['Video uploaded', true],
                ['Tracking posture', log.some(x => /track|pose|skeleton/i.test(x))],
                ['Calculating metrics', log.some(x => /metric|baseline|BZDI|hold/i.test(x))],
                ['Generating insights', log.some(x => /summary|insight|report/i.test(x))],
                ['Finalising results', st?.status === 'done']
              ].map(([name, done], i) => (
                <div key={name} className="flex items-center gap-4">
                  {done
                    ? <CheckCircle2 className="text-emerald-400" size={23} />
                    : i === 0
                      ? <CheckCircle2 className="text-emerald-400" size={23} />
                      : <span className="w-[23px] h-[23px] rounded-full border-2 border-bodyzero-muted/50" />
                  }
                  <span className={done ? 'font-medium' : 'text-bodyzero-muted'}>{name}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-12 p-4 rounded-xl border border-bodyzero-border bg-bodyzero-bg/60">
            <p className="text-xs text-bodyzero-muted mb-2">LATEST PIPELINE UPDATE</p>
            <p className="text-sm font-mono break-words" aria-live="polite">{latest}</p>
          </div>

          {st?.status === 'failed' && (
            <div className="mt-4">
              <Alert>{(st.errors || []).join('\n') || 'The pipeline could not complete this analysis.'}</Alert>
            </div>
          )}

          {isProcessing && (
            <button
              disabled={cancelled}
              onClick={() => {
                setCancelled(true)
                cancelRun(folder).catch(() => setCancelled(false))
              }}
              className="mt-5 text-sm text-red-300 hover:text-red-200 disabled:opacity-50"
            >
              {cancelled ? 'Cancellation requested…' : 'Cancel analysis'}
            </button>
          )}

          {st?.status === 'done' && (
            <Link
              to={`/sessions/${encodeURIComponent(folder)}`}
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950"
            >
              Open Session Replay & Insights
              <ArrowRight size={16} />
            </Link>
          )}
        </div>
      </Panel>
    </div>
  )
}

export default function SessionAnalysis() {
  const me = useOutletContext()
  const coach = me?.user?.role === 'coach'
  const [sessions, setSessions] = useState(null)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [showUpload, setShowUpload] = useState(false)
  const [activeFolder, setActiveFolder] = useState(null)
  const [deletingFolder, setDeletingFolder] = useState(null)

  const load = useCallback(() => {
    getSessions()
      .then(({ data }) => setSessions(data))
      .catch((err) => setError(errorText(err)))
  }, [])

  useEffect(() => { load() }, [load])

  const refresh = () => load()

    const handleDelete = async (session) => {
    const confirmed = window.confirm(
      `Delete "${session.session_label}"?\n\nThis will permanently remove its analysis results and library entry. The original uploaded video will be kept.`
    )

    if (!confirmed) return

    setDeletingFolder(session.folder_name)
    setError('')

    try {
      await deleteSession(session.folder_name)
      await load()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setDeletingFolder(null)
    }
  }

  const handleComplete = useCallback((status) => {
    if (status !== 'processing') {
      load()
    }
  }, [load])

  const filtered = useMemo(() => {
    const list = sessions || []
    const q = search.trim().toLowerCase()

    return list.filter((s) =>
      !q ||
      s.session_label?.toLowerCase().includes(q) ||
      s.athlete_name?.toLowerCase().includes(q) ||
      s.processed?.toLowerCase().includes(q)
    )
  }, [sessions, search])

  const analysed = (sessions || []).filter(s => s.status === 'done')
  const totalDuration = analysed.reduce((sum, s) => sum + (s.duration_min || 0), 0)
  const totalHolds = analysed.reduce((sum, s) => sum + (s.n_holds || 0), 0)
  const bestBZDI = analysed.reduce((best, s) =>
    s.bzdi_mean != null && (best == null || s.bzdi_mean < best) ? s.bzdi_mean : best, null)

  if (activeFolder) {
    return (
      <ProcessingScreen
        folder={activeFolder}
        onComplete={handleComplete}
        onBack={() => { setActiveFolder(null); load() }}
      />
    )
  }

  return (
    <div className="w-full min-w-0 flex flex-col gap-6 pb-8">
      <header className="relative overflow-hidden rounded-2xl border border-bodyzero-border bg-gradient-to-r from-slate-950 via-[#102c46] to-[#073d4c] p-6 sm:p-8">
        <div className="absolute right-0 top-0 w-64 h-full bg-gradient-to-l from-cyan-400/10 to-transparent pointer-events-none" />
        <div className="relative flex flex-wrap justify-between items-end gap-5">
          <div>
            <p className="text-xs uppercase tracking-[.22em] text-cyan-300">Your training history</p>
            <h1 className="text-3xl sm:text-4xl font-bold mt-2 text-white">
              Session <span className="text-cyan-300">Library</span>
            </h1>
            <p className="text-sm text-slate-300 mt-2">Your training sessions, organised and ready for deeper analysis.</p>
          </div>
          <div className="flex items-center gap-2 text-xs text-cyan-200">
            <Activity size={16} /> Every session moves you forward.
          </div>
        </div>
      </header>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Analysed sessions', value: analysed.length, icon: Play, color: 'text-cyan-300' },
          { label: 'Total analysed time', value: duration(totalDuration), icon: Clock, color: 'text-teal-300' },
          { label: 'Detected holds', value: totalHolds.toLocaleString(), icon: Target, color: 'text-cyan-300' },
          { label: 'Best BZDI', value: bestBZDI == null ? '—' : bestBZDI.toFixed(2), icon: Trophy, color: 'text-amber-300' }
        ].map((stat) => {
          const Icon = stat.icon
          return (
            <Panel key={stat.label} className="p-4 sm:p-5 flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-bodyzero-bg flex items-center justify-center shrink-0">
                <Icon size={21} className={stat.color} />
              </div>
              <div className="min-w-0">
                <p className="text-xl sm:text-2xl font-bold truncate">{stat.value}</p>
                <p className="text-[11px] sm:text-xs text-bodyzero-muted">{stat.label}</p>
              </div>
            </Panel>
          )
        })}
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-bodyzero-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by session name, date or athlete…"
            className="w-full pl-11 pr-4 py-3 rounded-xl bg-bodyzero-card border border-bodyzero-border text-sm focus:outline-none focus:border-bodyzero-accent"
          />
        </div>
        <Button onClick={() => setShowUpload(true)} className="shrink-0">
          <UploadCloud size={17} /> Upload new session
        </Button>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Your sessions</h2>
          <p className="text-xs text-bodyzero-muted mt-1">
            {sessions === null ? 'Loading your library…' : `${filtered.length} session${filtered.length === 1 ? '' : 's'} found`}
          </p>
        </div>
        <button onClick={refresh} className="text-xs text-bodyzero-accent-bright hover:underline">
          Refresh library
        </button>
      </div>

      <Alert>{error}</Alert>

      {sessions === null ? (
        <div className="py-16 text-center text-bodyzero-muted">Loading your sessions…</div>
      ) : filtered.length === 0 ? (
        <Panel className="py-16 px-6 text-center">
          <div className="w-16 h-16 rounded-2xl bg-bodyzero-bg flex items-center justify-center mx-auto mb-4">
            <FileVideo2 size={30} className="text-bodyzero-accent-bright" />
          </div>
          <h3 className="font-semibold text-lg">
            {search ? 'No matching sessions' : 'Your training story starts here'}
          </h3>
          <p className="text-sm text-bodyzero-muted mt-2 max-w-md mx-auto">
            {search
              ? 'Try a different session name or date.'
              : 'Upload your first side-on shooting video to discover your posture, stability and consistency.'}
          </p>
          {!search && (
            <Button onClick={() => setShowUpload(true)} className="mt-5">
              <UploadCloud size={16} /> Upload first session
            </Button>
          )}
        </Panel>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((s) => (
          <SessionCard
            key={s.folder_name}
            session={s}
            coach={coach}
            onOpen={() => {
              if (s.status === 'done') {
                window.location.href = `/sessions/${encodeURIComponent(s.folder_name)}`
              } else if (s.status === 'processing') {
                setActiveFolder(s.folder_name)
              }
            }}
            onDelete={() => handleDelete(s)}
            deleting={deletingFolder === s.folder_name}
          />
        ))}
        </div>
      )}

      {showUpload && (
        <NewSession
          coach={coach}
          sessions={sessions || []}
          onStarted={(folder) => {
            setShowUpload(false)
            setActiveFolder(folder)
            load()
          }}
          onClose={() => setShowUpload(false)}
        />
      )}
    </div>
  )
}
