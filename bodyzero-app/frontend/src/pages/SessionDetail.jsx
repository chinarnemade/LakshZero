import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Loader2,
  Trash2,
  Info,
  GripVertical,
  Sparkles,
  Target,
  Heart,
  Dumbbell,
  Lightbulb
} from 'lucide-react'

import {
  deleteSessionVideo,
  errorText,
  getSession,
  mediaToken,
  mediaUrl
} from '../lib/api'

import { Alert } from '../components/ui/Input'
import Card from '../components/ui/Card'

import {
  NAMES,
  Skeleton,
  bzdiColour,
  frameAt,
  sessionBox,
  useSkeleton
} from '../lib/skeleton'

const GAPS = [
  [1, '1 frame'],
  [30, '1 second'],
  [300, '10 seconds']
]

const REFRESH_MS = 8 * 60 * 1000

const clock = (seconds) => {
  const value = Math.max(0, Math.floor(seconds || 0))
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`
}

const minuteFile = (n) =>
  `minutes/minute_${String(n).padStart(2, '0')}.png`

const number = (value, digits = 1) =>
  Number.isFinite(Number(value))
    ? Number(value).toFixed(digits)
    : null

const firstValue = (...values) =>
  values.find(value => value !== null && value !== undefined)

const diff = (a, b) =>
  a == null || b == null ? null : a - b


// ------------------------------------------------------
// FRAME-BY-FRAME POSTURE COMPARISON
// ------------------------------------------------------

function FramePanel({ sk, i, gap, setGap }) {
  const [tab, setTab] = useState('angles')

  const box = useMemo(() => sessionBox(sk), [sk])

  const cur = frameAt(sk, i)
  const prev = frameAt(sk, Math.max(0, i - gap))

  const pxToCm = sk.cm_per_pct_body_height
    ? sk.cm_per_pct_body_height * 100 / sk.body_height_px
    : null

  const pctUnit = (v) =>
    v == null
      ? '—'
      : pxToCm
        ? `${(v * sk.cm_per_pct_body_height).toFixed(1)} cm`
        : `${v.toFixed(2)} % body height`

  const r = sk.body_height_px / 120

  const angles = [
    ['head_x', 'Head forward', pctUnit],
    ['head_y', 'Head height', pctUnit],
    ['trunk_lean', 'Trunk lean', v => v == null ? '—' : `${v.toFixed(1)}°`],
    ['hip_push', 'Hip push', pctUnit]
  ]

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap justify-between items-start gap-3 mb-5">
        <div>
          <p className="text-xs uppercase tracking-[.18em] text-bodyzero-accent-bright mb-1">
            Detailed analysis
          </p>

          <h2 className="text-xl font-bold">
            Frame-by-frame posture comparison
          </h2>

          <p className="text-sm text-bodyzero-muted mt-1">
            Compare your current posture with an earlier moment.
          </p>
        </div>

        <label className="flex items-center gap-2 text-sm text-bodyzero-muted">
          Compare with

          <select
            value={gap}
            onChange={e => setGap(Number(e.target.value))}
            className="bg-bodyzero-bg border border-bodyzero-border rounded-lg px-3 py-2"
          >
            {GAPS.map(([v, label]) => (
              <option key={v} value={v}>
                {label} earlier
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-4 text-sm mb-4">
        <span className="flex items-center gap-2">
          <span className="w-5 h-0.5 bg-cyan-400" />
          Current frame
        </span>

        <span className="flex items-center gap-2">
          <span className="w-5 border-t border-dashed border-slate-400" />
          Earlier frame
        </span>
      </div>

      <div className="grid lg:grid-cols-2 gap-5 items-center">
        <div className="rounded-xl bg-white p-3 min-w-0">
          <svg
            viewBox={box}
            className="w-full max-h-[480px]"
            role="img"
            aria-label={`Posture comparison at frame ${i + 1}`}
          >
            <Skeleton frame={prev} colour="#94a3b8" faded r={r} />
            <Skeleton frame={cur} colour="#0891b2" r={r} />
          </svg>
        </div>

        <div className="min-w-0">
          <div role="tablist" className="flex flex-wrap gap-2 mb-4">
            <button
              role="tab"
              aria-selected={tab === 'angles'}
              onClick={() => setTab('angles')}
              className={`px-3 py-2 text-xs rounded-lg ${
                tab === 'angles'
                  ? 'bg-bodyzero-accent text-white'
                  : 'bg-bodyzero-bg text-bodyzero-muted'
              }`}
            >
              Posture measurements
            </button>

            <button
              role="tab"
              aria-selected={tab === 'displacement'}
              onClick={() => setTab('displacement')}
              className={`px-3 py-2 text-xs rounded-lg ${
                tab === 'displacement'
                  ? 'bg-bodyzero-accent text-white'
                  : 'bg-bodyzero-bg text-bodyzero-muted'
              }`}
            >
              Movement
            </button>
          </div>

          {tab === 'angles' && (
            <div className="space-y-3">
              {angles.map(([key, label, fmt]) => {
                const current = cur.feats[key]
                const previous = prev.feats[key]
                const change = diff(current, previous)

                return (
                  <div
                    key={key}
                    className="rounded-xl border border-bodyzero-border overflow-hidden"
                  >
                    <div className="grid grid-cols-4 gap-2 p-3 bg-bodyzero-bg text-xs">
                      <span className="font-semibold text-bodyzero-text">
                        {label}
                      </span>

                      <span>
                        <span className="block text-bodyzero-muted mb-1">
                          Current
                        </span>
                        <span className="font-semibold text-bodyzero-text">
                          {fmt(current)}
                        </span>
                      </span>

                      <span>
                        <span className="block text-bodyzero-muted mb-1">
                          Earlier
                        </span>
                        <span className="font-semibold text-bodyzero-text">
                          {fmt(previous)}
                        </span>
                      </span>

                      <span>
                        <span className="block text-bodyzero-muted mb-1">
                          Change
                        </span>
                        <span className="font-semibold text-bodyzero-text">
                          {fmt(change)}
                        </span>
                      </span>
                    </div>
                  </div>
                )
              })}

              {[
                'Shoulder tilt',
                'Pelvic tilt',
                'Rifle cant'
              ].map(label => (
                <div
                  key={label}
                  className="rounded-xl border border-bodyzero-border p-3 text-xs text-bodyzero-muted"
                >
                  <div className="flex justify-between gap-3">
                    <span className="font-medium text-bodyzero-text">
                      {label}
                    </span>
                    <span>Requires a rear camera</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'displacement' && (
            <div className="space-y-3">
              {sk.point_ids.map(id => {
                const a = cur.pts[id]
                const b = prev.pts[id]

                const d = a && b
                  ? Math.hypot(a[0] - b[0], a[1] - b[1])
                  : null

                const movement = d == null
                  ? 'Not tracked'
                  : pxToCm
                    ? `${(d * pxToCm).toFixed(2)} cm`
                    : `${(100 * d / sk.body_height_px).toFixed(2)} % body height`

                return (
                  <div
                    key={id}
                    className="rounded-xl border border-bodyzero-border overflow-hidden"
                  >
                    <div className="flex justify-between items-center gap-3 p-3 bg-bodyzero-bg text-sm">
                      <span className="font-medium">{NAMES[id]}</span>
                      <span className="font-semibold">{movement}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}


// ------------------------------------------------------
// SESSION TIMELINE
// ------------------------------------------------------

function Timeline({ duration, t, holds, resets, seek }) {
  return (
    <div className="p-3 sm:p-4 bg-black border-t border-white/10">
      <div className="flex justify-between items-center gap-3 mb-2 text-xs text-white/70">
        <span>Session timeline</span>
        <span className="font-mono">{clock(duration)}</span>
      </div>

      <div
        className="relative h-5 bg-white/20 rounded-md cursor-pointer overflow-hidden"
        onClick={e => {
          const bounds = e.currentTarget.getBoundingClientRect()

          if (bounds.width > 0) {
            seek(((e.clientX - bounds.left) / bounds.width) * duration)
          }
        }}
        role="presentation"
      >
        {holds.map((h, index) => (
          <div
            key={h.hold ?? index}
            title={`Hold ${h.hold ?? index + 1} · BZDI ${number(h.BZDI, 2) ?? '—'}`}
            className="absolute top-0 bottom-0 rounded-sm"
            style={{
              left: `${(h.t_start / duration) * 100}%`,
              width: `${Math.max(0.2, ((h.t_end - h.t_start) / duration) * 100)}%`,
              background: bzdiColour(h.BZDI)
            }}
          />
        ))}

        {resets.map((reset, index) => (
          <div
            key={reset.t_s ?? index}
            title={`Stance adjustment (${reset.shift_pct_bh}% body height)`}
            className="absolute top-0 bottom-0 w-0.5 bg-red-400 z-10"
            style={{ left: `${(reset.t_s / duration) * 100}%` }}
          />
        ))}

        <div
          className="absolute top-0 bottom-0 w-0.5 bg-white z-20"
          style={{ left: `${(t / duration) * 100}%` }}
        />
      </div>

      <input
        type="range"
        min={0}
        max={duration}
        step={0.1}
        value={Math.min(t, duration)}
        onChange={e => seek(Number(e.target.value))}
        aria-label="Session time"
        className="w-full accent-cyan-400 mt-2"
      />

      <div className="flex flex-wrap gap-x-3 gap-y-2 text-[10px] text-white/65 mt-2">
        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
          BZDI under 1
        </span>

        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
          BZDI 1–2
        </span>

        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-red-400" />
          BZDI 2+
        </span>

        <span className="flex items-center gap-1">
          <span className="w-0.5 h-3 bg-red-400" />
          Stance adjustment
        </span>
      </div>
    </div>
  )
}


// ------------------------------------------------------
// FRIENDLY AI INSIGHTS
// ------------------------------------------------------

function InsightList({ title, items, icon: Icon }) {
  if (!Array.isArray(items) || items.length === 0) return null

  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        {Icon && <Icon size={18} className="text-cyan-400" />}
        <h3 className="font-semibold">{title}</h3>
      </div>

      <ul className="space-y-2">
        {items.map((item, index) => (
          <li
            key={index}
            className="flex gap-2 text-sm leading-relaxed text-bodyzero-muted"
          >
            <span className="text-cyan-400 shrink-0">•</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}


function FriendlyAIInsights({ insights }) {
  if (!insights) return null

  const next = insights.next_session || {}

  return (
    <Card className="overflow-hidden">
      <div className="p-5 sm:p-7 space-y-6">

        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-cyan-400/10 flex items-center justify-center shrink-0">
            <Sparkles size={23} className="text-cyan-400" />
          </div>

          <div className="min-w-0">
            <p className="text-xs uppercase tracking-[.16em] text-cyan-400">
              Your shooting buddy · Powered by local AI
            </p>

            <h2 className="text-xl sm:text-2xl font-bold mt-1">
              {insights.headline || 'A little chat about your practice'}
            </h2>

            <p className="text-sm text-bodyzero-muted mt-2 leading-relaxed">
              Hey! I've had a look at your session. Here's what stood out to me.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-cyan-400/30 bg-cyan-400/[0.06] p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-3">
            <Target size={19} className="text-cyan-400" />
            <p className="text-xs uppercase tracking-[.16em] font-semibold text-cyan-400">
              Your next practice mission
            </p>
          </div>

          <h3 className="text-xl sm:text-2xl font-bold leading-snug">
            {next.goal || 'Keep building consistency in your practice!'}
          </h3>

          {next.how_to_practice?.length > 0 && (
            <div className="mt-4">
              <p className="text-sm font-semibold mb-2">
                Here's our little game plan:
              </p>

              <ul className="space-y-2">
                {next.how_to_practice.map((item, index) => (
                  <li
                    key={index}
                    className="flex gap-2 text-sm leading-relaxed text-bodyzero-muted"
                  >
                    <span className="text-cyan-400 shrink-0">→</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {next.why && (
          <div className="flex gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-400/10 flex items-center justify-center shrink-0">
              <Lightbulb size={18} className="text-amber-400" />
            </div>

            <div>
              <h3 className="font-semibold mb-1">
                Why this mission?
              </h3>

              <p className="text-sm leading-relaxed text-bodyzero-muted">
                {next.why}
              </p>
            </div>
          </div>
        )}

        {insights.overall_summary && (
          <div className="border-t border-bodyzero-border pt-5">
            <h3 className="font-semibold mb-2">
              So, how did practice go?
            </h3>

            <p className="text-sm leading-relaxed text-bodyzero-muted">
              {insights.overall_summary}
            </p>
          </div>
        )}

        <div className="border-t border-bodyzero-border pt-5">
          <InsightList
            title="🌟 Things you did well"
            items={insights.strengths}
            icon={Heart}
          />
        </div>

        <div className="border-t border-bodyzero-border pt-5">
          <InsightList
            title="💪 Something to work on"
            items={insights.areas_to_improve}
            icon={Dumbbell}
          />
        </div>

        {insights.limitations?.length > 0 && (
          <div className="border-t border-bodyzero-border pt-4">
            <p className="text-xs font-semibold text-bodyzero-muted mb-2">
              A little reminder
            </p>

            {insights.limitations.map((item, index) => (
              <p
                key={index}
                className="text-xs leading-relaxed text-bodyzero-muted"
              >
                • {item}
              </p>
            ))}
          </div>
        )}

        <div className="pt-2 text-center">
          <p className="text-sm text-bodyzero-muted">
            One session at a time. Keep showing up — you're making progress! 🎯
          </p>
        </div>
      </div>
    </Card>
  )
}


// ------------------------------------------------------
// MAIN SESSION DETAIL PAGE
// ------------------------------------------------------

export default function SessionDetail() {
  const { folder } = useParams()

  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [aiInsights, setAiInsights] = useState(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState('')

  const [token, setToken] = useState(null)
  const [videoSrc, setVideoSrc] = useState(null)
  const [noVideo, setNoVideo] = useState(false)
  const [videoMsg, setVideoMsg] = useState(['', 'error'])

  const [t, setT] = useState(0)
  const [gap, setGap] = useState(1)
  const [selectedMinute, setSelectedMinute] = useState(1)

  const [split, setSplit] = useState(50)
  const [dragging, setDragging] = useState(false)

  const replayRef = useRef(null)
  const video = useRef(null)
  const tokenAt = useRef(0)

  const sk = useSkeleton(folder, token)


  // Load AI insights independently from the existing session data.

  useEffect(() => {
    let active = true

    const loadAIInsights = async () => {
      setAiLoading(true)
      setAiError('')
      setAiInsights(null)

      try {
        const accessToken = localStorage.getItem('access_token')

        if (!accessToken) {
          throw new Error('Please sign in again to view your practice insights.')
        }

        const response = await fetch(
          `http://localhost:8000/sessions/${encodeURIComponent(folder)}/insights`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json'
            }
          }
        )

        const result = await response.json()

        if (!response.ok) {
          throw new Error(
            result.detail || 'Your shooting buddy could not load the insights.'
          )
        }

        if (active) {
          setAiInsights(result.insights)
        }
      } catch (err) {
        if (active) setAiError(err.message)
      } finally {
        if (active) setAiLoading(false)
      }
    }

    if (folder) loadAIInsights()

    return () => {
      active = false
    }
  }, [folder])


  const newToken = () =>
    mediaToken(folder).then(tok => {
      tokenAt.current = Date.now()
      setToken(tok)
      return tok
    })


  // Load session and signed media token.

  useEffect(() => {
    let live = true

    getSession(folder)
      .then(response => {
        if (live) setData(response.data)
      })
      .catch(err => {
        if (live) setError(errorText(err))
      })

    newToken()
      .then(tok => {
        if (live) setVideoSrc(mediaUrl(folder, tok))
      })
      .catch(err => {
        if (live) setError(errorText(err))
      })

    const id = setInterval(() => {
      newToken().catch(() => {})
    }, REFRESH_MS)

    return () => {
      live = false
      clearInterval(id)
    }
  }, [folder]) // eslint-disable-line react-hooks/exhaustive-deps


  // Keep playback time updated.

  useEffect(() => {
    if (!videoSrc || noVideo) return

    let id

    const loop = () => {
      if (video.current && !video.current.paused) {
        setT(video.current.currentTime)
        id = requestAnimationFrame(loop)
      }
    }

    const start = () => {
      cancelAnimationFrame(id)
      id = requestAnimationFrame(loop)
    }

    const stop = () => cancelAnimationFrame(id)

    const element = video.current

    element?.addEventListener('play', start)
    element?.addEventListener('pause', stop)
    element?.addEventListener('ended', stop)

    return () => {
      stop()
      element?.removeEventListener('play', start)
      element?.removeEventListener('pause', stop)
      element?.removeEventListener('ended', stop)
    }
  }, [videoSrc, noVideo])


  // Resize the two replay panels.

  const updateSplit = (event) => {
    if (!replayRef.current || !dragging) return

    const bounds = replayRef.current.getBoundingClientRect()

    if (!bounds.width) return

    const percentage =
      ((event.clientX - bounds.left) / bounds.width) * 100

    setSplit(Math.min(75, Math.max(25, percentage)))
  }


  // Handle expired video tokens.

  const onVideoError = () => {
    if (Date.now() - tokenAt.current < 9 * 60 * 1000) {
      setNoVideo(true)
      return
    }

    const at = video.current?.currentTime || 0

    newToken()
      .then(tok => {
        setNoVideo(false)
        setVideoSrc(mediaUrl(folder, tok))

        requestAnimationFrame(() => {
          if (video.current) video.current.currentTime = at
        })
      })
      .catch(() => setNoVideo(true))
  }


  // Delete only the original video.

  const removeVideo = async () => {
    if (!window.confirm(
      'Delete the original video from this computer? The analysis results will remain.'
    )) return

    try {
      await deleteSessionVideo(folder)

      setNoVideo(true)

      setVideoMsg([
        'Original video deleted. Analysis results are retained.',
        'ok'
      ])
    } catch (err) {
      setVideoMsg([errorText(err), 'error'])
    }
  }


  if (error) {
    return (
      <div className="w-full">
        <Alert>{error}</Alert>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="py-20 flex flex-col items-center gap-3 text-bodyzero-muted">
        <Loader2 size={30} className="animate-spin text-cyan-300" />
        Loading your session…
      </div>
    )
  }


  const s = data.summary || {}
  const holds = data.holds || []

  const fps = sk?.fps || 30

  const duration = sk
    ? sk.frames / fps
    : (Number(s.duration_min) || 1) * 60

  const minuteCount = Math.min(
    99,
    Math.max(1, Math.ceil(duration / 60))
  )

  const minutes = Array.from(
    { length: minuteCount },
    (_, index) => index + 1
  )

  const seek = seconds => {
    const value = Math.min(Math.max(0, seconds), duration)

    if (video.current && !noVideo) {
      video.current.currentTime = value
    }

    setT(value)

    setSelectedMinute(
      Math.min(
        minuteCount,
        Math.max(1, Math.floor(value / 60) + 1)
      )
    )
  }

  const selectMinute = minute => {
    setSelectedMinute(minute)
    seek((minute - 1) * 60)
  }

  const step = amount => {
    video.current?.pause()
    seek(t + amount / fps)
  }

  const frameIndex = sk
    ? Math.min(
        sk.frames - 1,
        Math.max(0, Math.round((t - sk.t0) * fps))
      )
    : 0

  const hold = holds.find(
    h => t >= h.t_start && t <= h.t_end
  )

  const selectedImage = token
    ? mediaUrl(folder, token, minuteFile(selectedMinute))
    : null

  const athleteName = firstValue(
    s.athlete_name,
    s.shooter,
    'Athlete'
  )

  const sessionName = firstValue(
    s.session_label,
    s.session,
    folder
  )

  const holdCount = firstValue(
    s.n_holds,
    holds.length,
    0
  )


  return (
    <div className="w-full min-w-0 flex flex-col gap-5 pb-8">

      {/* PAGE HEADER */}

      <header className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <Link
            to="/session-analysis"
            className="inline-flex items-center gap-2 text-sm text-bodyzero-muted hover:text-bodyzero-accent-bright mb-3"
          >
            <ArrowLeft size={15} />
            Back to sessions
          </Link>

          <p className="text-xs uppercase tracking-[.18em] text-bodyzero-accent-bright">
            Session analysis
          </p>

          <h1 className="text-2xl sm:text-3xl font-bold mt-1">
            Session Replay <span className="text-cyan-300">& Insights</span>
          </h1>

          <p className="text-sm text-bodyzero-muted mt-2">
            {athleteName} · {sessionName}
          </p>
        </div>
      </header>


      {/* SESSION STATUS */}

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="px-3 py-1.5 rounded-full bg-emerald-400/15 text-emerald-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            Analysis complete
          </span>
        </span>

        <span className="text-bodyzero-muted">{sessionName}</span>
        <span className="text-bodyzero-muted">·</span>
        <span className="text-bodyzero-muted">{clock(duration)}</span>
        <span className="text-bodyzero-muted">·</span>
        <span className="text-bodyzero-muted">{holdCount} holds</span>
      </div>


      {/* VIDEO + TIMELINE + MINUTE IMAGE */}

      <Card className="p-3 sm:p-4">
        <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
          <div>
            <h2 className="font-semibold">Session replay</h2>

            <p className="text-xs text-bodyzero-muted mt-1">
              Watch your recording and explore the posture images generated for each minute.
            </p>
          </div>

          <div className="text-xs font-mono text-bodyzero-muted">
            {clock(t)} / {clock(duration)}
          </div>
        </div>

        <div
          ref={replayRef}
          className="relative grid items-stretch gap-0 select-none"
          style={{
            gridTemplateColumns: `minmax(0, ${split}fr) 12px minmax(0, ${100 - split}fr)`
          }}
          onPointerMove={updateSplit}
          onPointerUp={() => setDragging(false)}
          onPointerLeave={() => setDragging(false)}
        >

          {/* VIDEO COLUMN */}

          <div className="min-w-0 rounded-l-xl overflow-hidden bg-black border border-bodyzero-border flex flex-col">
            {noVideo || !videoSrc ? (
              <div className="aspect-video flex flex-col items-center justify-center text-white/70 gap-3 p-5">
                <p className="text-sm text-center">
                  {noVideo
                    ? 'The original video is unavailable. Your generated posture images are still available.'
                    : 'Loading video…'}
                </p>
              </div>
            ) : (
              <div className="w-full min-h-[260px] max-h-[560px] flex items-center justify-center">
                <video
                  ref={video}
                  src={videoSrc}
                  controls
                  preload="metadata"
                  onError={onVideoError}
                  onTimeUpdate={e => {
                    const value = e.currentTarget.currentTime

                    setT(value)

                    setSelectedMinute(
                      Math.min(
                        minuteCount,
                        Math.max(1, Math.floor(value / 60) + 1)
                      )
                    )
                  }}
                  className="block w-full max-h-[560px] object-contain"
                />
              </div>
            )}

            <Timeline
              duration={duration}
              t={t}
              holds={holds}
              resets={s.stance_resets || []}
              seek={seek}
            />
          </div>


          {/* DRAGGABLE DIVIDER */}

          <div
            className="relative flex items-center justify-center cursor-col-resize touch-none"
            onPointerDown={e => {
              e.preventDefault()
              setDragging(true)
              e.currentTarget.setPointerCapture(e.pointerId)

              const bounds = replayRef.current?.getBoundingClientRect()

              if (bounds?.width) {
                const percentage =
                  ((e.clientX - bounds.left) / bounds.width) * 100

                setSplit(Math.min(75, Math.max(25, percentage)))
              }
            }}
            onPointerMove={updateSplit}
            onPointerUp={() => setDragging(false)}
            onPointerCancel={() => setDragging(false)}
            aria-label="Drag to resize replay panels"
            role="separator"
            aria-orientation="vertical"
          >
            <div className={`h-full w-1 rounded-full transition-colors ${
              dragging ? 'bg-cyan-300' : 'bg-bodyzero-border hover:bg-cyan-400'
            }`} />

            <div className="absolute z-10 w-7 h-12 rounded-full bg-bodyzero-card border border-bodyzero-border shadow-sm flex items-center justify-center text-bodyzero-muted">
              <GripVertical size={16} />
            </div>
          </div>


          {/* SELECTED MINUTE IMAGE */}

          <div className="min-w-0 rounded-r-xl overflow-hidden border border-bodyzero-border bg-bodyzero-bg flex flex-col">
            <div className="flex items-center justify-between gap-2 p-3 border-b border-bodyzero-border">
              <div>
                <p className="font-semibold text-sm">
                  Minute {String(selectedMinute).padStart(2, '0')}
                </p>

                <p className="text-xs text-bodyzero-muted">
                  {clock((selectedMinute - 1) * 60)}
                  {' – '}
                  {clock(Math.min(selectedMinute * 60, duration))}
                </p>
              </div>

              <button
                onClick={() => {
                  if (selectedImage) {
                    window.open(
                      selectedImage,
                      '_blank',
                      'noopener,noreferrer'
                    )
                  }
                }}
                disabled={!selectedImage}
                className="p-2 rounded-lg hover:bg-bodyzero-card disabled:opacity-40"
                aria-label="Open posture image"
              >
                <Maximize2 size={16} />
              </button>
            </div>

            <div className="flex-1 flex items-center justify-center p-2 min-h-[260px]">
              {selectedImage ? (
                <img
                  key={selectedMinute}
                  src={selectedImage}
                  alt={`Pipeline generated posture visualisation for minute ${selectedMinute}`}
                  className="w-full h-full max-h-[520px] object-contain rounded-lg bg-white"
                  onError={e => {
                    e.currentTarget.style.display = 'none'
                  }}
                />
              ) : (
                <Loader2 className="animate-spin text-cyan-300" />
              )}
            </div>

            <div className="p-2 border-t border-bodyzero-border text-xs text-bodyzero-muted text-center">
              Generated posture visualisation
            </div>
          </div>
        </div>


        {/* FRAME CONTROLS */}

        <div className="flex flex-wrap items-center gap-3 mt-3 text-sm">
          <button
            onClick={() => step(-1)}
            className="p-2 rounded-lg border border-bodyzero-border hover:border-cyan-400"
            aria-label="Previous frame"
          >
            <ChevronLeft size={17} />
          </button>

          <button
            onClick={() => step(1)}
            className="p-2 rounded-lg border border-bodyzero-border hover:border-cyan-400"
            aria-label="Next frame"
          >
            <ChevronRight size={17} />
          </button>

          <span className="font-mono text-xs">
            {clock(t)} · Frame {frameIndex + 1}
          </span>

          <span className="text-xs text-bodyzero-muted">
            {hold
              ? `Hold ${hold.hold} · BZDI ${number(hold.BZDI, 2) ?? '—'}`
              : 'Between holds'}
          </span>

          {videoSrc && !noVideo && (
            <button
              onClick={removeVideo}
              className="ml-auto text-xs text-red-300 hover:text-red-200 inline-flex items-center gap-1"
            >
              <Trash2 size={13} />
              Delete original video
            </button>
          )}
        </div>

        {videoMsg[0] && (
          <div className="mt-3">
            <Alert kind={videoMsg[1]}>
              {videoMsg[0]}
            </Alert>
          </div>
        )}
      </Card>


      {/* MINUTE IMAGE GALLERY */}

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
          <div>
            <h2 className="font-semibold">Explore each minute</h2>

            <p className="text-xs text-bodyzero-muted mt-1">
              Select an image to jump to that minute in your video.
            </p>
          </div>

          <span className="text-xs text-bodyzero-muted">
            {minuteCount} minutes
          </span>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-3">
          {minutes.map(minute => (
            <button
              key={minute}
              onClick={() => selectMinute(minute)}
              aria-label={`View minute ${minute}`}
              aria-pressed={selectedMinute === minute}
              className={`shrink-0 w-24 sm:w-28 rounded-xl p-2 border transition-all ${
                selectedMinute === minute
                  ? 'border-cyan-400 bg-cyan-400/10'
                  : 'border-bodyzero-border bg-bodyzero-bg hover:border-cyan-400/50'
              }`}
            >
              <div className="h-20 rounded-lg overflow-hidden bg-white flex items-center justify-center">
                {token && (
                  <img
                    src={mediaUrl(folder, token, minuteFile(minute))}
                    alt={`Posture visualisation for minute ${minute}`}
                    loading="lazy"
                    className="w-full h-full object-contain"
                    onError={e => {
                      e.currentTarget.style.opacity = '0.15'
                    }}
                  />
                )}
              </div>

              <p className="text-xs font-semibold mt-2">
                Minute {String(minute).padStart(2, '0')}
              </p>
            </button>
          ))}
        </div>
      </Card>


      {/* AI INSIGHTS */}

      <section className="space-y-3" aria-live="polite">
        {aiLoading && (
          <Card className="p-6 sm:p-7">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-cyan-400/10 flex items-center justify-center shrink-0">
                <Sparkles size={24} className="text-cyan-400 animate-pulse" />
              </div>

              <div>
                <h2 className="font-semibold text-lg">
                  Your shooting buddy is checking out your practice…
                </h2>

                <p className="text-sm text-bodyzero-muted mt-1">
                  Just a moment! I'm putting together a few thoughts for your next session.
                </p>
              </div>
            </div>
          </Card>
        )}

        {aiError && (
          <Card className="p-5">
            <div className="flex items-start gap-3">
              <Info size={19} className="text-amber-400 mt-0.5 shrink-0" />

              <div>
                <h2 className="font-semibold">
                  Your shooting buddy couldn't join us this time.
                </h2>

                <p className="text-sm text-bodyzero-muted mt-1">
                  {aiError}
                </p>
              </div>
            </div>
          </Card>
        )}

        {aiInsights && (
          <FriendlyAIInsights insights={aiInsights} />
        )}
      </section>


      {/* FRAME-BY-FRAME ANALYSIS */}

      {sk ? (
        <FramePanel
          sk={sk}
          i={frameIndex}
          gap={gap}
          setGap={setGap}
        />
      ) : (
        <Card className="p-5">
          <div className="flex items-center gap-3">
            {sk === false ? (
              <Info size={20} className="text-bodyzero-muted" />
            ) : (
              <Loader2 size={20} className="animate-spin text-cyan-300" />
            )}

            <div>
              <h2 className="font-semibold">
                Frame-by-frame posture comparison
              </h2>

              <p className="text-sm text-bodyzero-muted mt-1">
                {sk === false
                  ? 'This session has no frame-by-frame skeleton data.'
                  : 'Loading detailed posture data…'}
              </p>
            </div>
          </div>
        </Card>
      )}

    </div>
  )
}