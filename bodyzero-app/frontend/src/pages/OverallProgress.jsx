
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import {
  Activity,
  ArrowRight,
  CalendarDays,
  ChartNoAxesCombined,
  Clock,
  Lightbulb,
  Target,
  TrendingUp,
  Trophy,
  Video,
  RefreshCw,
  FileVideo2,
  Loader2,
  AlertCircle
} from 'lucide-react'

import { getSessions, errorText } from '../lib/api'

// --------------------------------------------------
// Helpers
// --------------------------------------------------

const formatDate = (value) => {
  const match = value?.match(/\d{4}-\d{2}-\d{2}/)

  if (!match) return value || 'Date unavailable'

  return new Date(`${match[0]}T00:00:00`).toLocaleDateString(
    undefined,
    {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }
  )
}

const getTimestamp = (session) => {
  const match = session.session_label?.match(/\d{4}-\d{2}-\d{2}/)

  return match
    ? new Date(`${match[0]}T00:00:00`).getTime()
    : 0
}

const formatDuration = (minutes) => {
  if (!minutes) return '0 min'

  const hours = Math.floor(minutes / 60)
  const mins = Math.round(minutes % 60)

  return hours
    ? `${hours} h ${mins} min`
    : `${mins} min`
}

const getSessionLink = (session) =>
  `/sessions/${encodeURIComponent(session.folder_name)}`

// --------------------------------------------------
// Reusable components
// --------------------------------------------------

function Panel({ children, className = '' }) {
  return (
    <section
      className={`rounded-2xl border border-bodyzero-border bg-bodyzero-card ${className}`}
    >
      {children}
    </section>
  )
}

function OverviewCard({
  icon: Icon,
  label,
  value,
  description
}) {
  return (
    <Panel className="p-4 flex items-center gap-4 min-w-0">
      <div className="w-12 h-12 rounded-xl bg-bodyzero-accent/10 text-bodyzero-accent-bright flex items-center justify-center shrink-0">
        <Icon size={23} />
      </div>

      <div className="min-w-0">
        <p className="text-sm text-bodyzero-muted">
          {label}
        </p>

        <p className="text-xl font-bold text-bodyzero-text truncate">
          {value}
        </p>

        {description && (
          <p className="text-xs text-bodyzero-muted mt-1">
            {description}
          </p>
        )}
      </div>
    </Panel>
  )
}

function SectionHeading({ icon: Icon, title, description }) {
  return (
    <div className="flex items-start gap-3 mb-5">
      <div className="w-10 h-10 rounded-xl bg-bodyzero-accent/10 text-bodyzero-accent-bright flex items-center justify-center shrink-0">
        <Icon size={21} />
      </div>

      <div>
        <h2 className="text-lg font-bold text-bodyzero-text">
          {title}
        </h2>

        {description && (
          <p className="text-sm text-bodyzero-muted mt-1">
            {description}
          </p>
        )}
      </div>
    </div>
  )
}

function EmptySection({
  icon: Icon,
  title,
  description
}) {
  return (
    <div className="min-h-[190px] flex flex-col items-center justify-center text-center px-5 py-8">
      <div className="w-14 h-14 rounded-2xl bg-bodyzero-accent/10 text-bodyzero-accent-bright flex items-center justify-center mb-4">
        <Icon size={26} />
      </div>

      <h3 className="font-semibold text-bodyzero-text">
        {title}
      </h3>

      <p className="text-sm text-bodyzero-muted max-w-md mt-2">
        {description}
      </p>
    </div>
  )
}

// --------------------------------------------------
// Session journey
// --------------------------------------------------


function TrainingJourney({ sessions }) {
  if (!sessions.length) {
    return (
      <EmptySection
        icon={Video}
        title="Your training journey starts here"
        description="Once you analyse your first training video, your sessions will appear here in chronological order."
      />
    )
  }

  const getSessionStatus = (session, index) => {
    if (session.bzdi_mean == null) {
      return {
        label: 'Metrics unavailable',
        style: 'bg-gray-500/10 text-bodyzero-muted',
        change: null,
      }
    }

    if (index === 0) {
      return {
        label: 'Starting point',
        style: 'bg-blue-500/10 text-blue-500',
        change: null,
      }
    }

    const previous = sessions[index - 1]

    if (previous.bzdi_mean == null) {
      return {
        label: 'Comparison unavailable',
        style: 'bg-gray-500/10 text-bodyzero-muted',
        change: null,
      }
    }

    const difference =
      Number(session.bzdi_mean) - Number(previous.bzdi_mean)

    if (difference < 0) {
      return {
        label: 'BZDI decreased',
        style: 'bg-emerald-500/10 text-emerald-600',
        change: difference,
      }
    }

    if (difference > 0) {
      return {
        label: 'BZDI increased',
        style: 'bg-amber-500/10 text-amber-600',
        change: difference,
      }
    }

    return {
      label: 'BZDI unchanged',
      style: 'bg-blue-500/10 text-blue-500',
      change: 0,
    }
  }

  return (
    <div className="overflow-x-auto pb-4">
      <div className="flex items-center min-w-max py-2">

        {sessions.map((session, index) => {
          const status = getSessionStatus(session, index)

          return (
            <div
              key={session.folder_name}
              className="flex items-center"
            >
              {/* SESSION CARD */}

              <Link
                to={getSessionLink(session)}
                className="group w-[245px] sm:w-[265px] min-h-[174px] rounded-xl border border-bodyzero-border bg-bodyzero-bg/60 p-4 hover:border-bodyzero-accent/50 hover:shadow-md transition-all"
              >
                {/* Session title */}

                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-sm text-bodyzero-text">
                    Session {String(index + 1).padStart(2, '0')}
                  </h3>

                  <ArrowRight
                    size={16}
                    className="text-bodyzero-muted group-hover:text-bodyzero-accent-bright transition-colors"
                  />
                </div>

                {/* Date */}

                <div className="flex items-center gap-1.5 mt-2 text-xs text-bodyzero-muted">
                  <CalendarDays size={13} />

                  {formatDate(session.session_label)}
                </div>

                {/* Status */}

                <div className="mt-3">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[11px] font-semibold rounded-full px-2.5 py-1 ${status.style}`}
                  >
                    {status.label}
                  </span>
                </div>

                {/* Divider */}

                <div className="h-px bg-bodyzero-border my-3" />

                {/* Session metrics */}

                <p className="text-xs font-medium text-bodyzero-text">
                  Session metrics
                </p>

                <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-xs text-bodyzero-muted">
                  <span>
                    {session.n_holds ?? '—'} holds
                  </span>

                  <span>
                    {formatDuration(session.duration_min)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 mt-2">
                  <span className="text-xs text-bodyzero-muted">
                    BZDI
                  </span>

                  <span className="text-sm font-bold text-bodyzero-text tabular-nums">
                    {session.bzdi_mean == null
                      ? '—'
                      : Number(session.bzdi_mean).toFixed(2)}
                  </span>
                </div>

                {status.change !== null && (
                  <p className="text-[10px] text-bodyzero-muted mt-1 text-right">
                    {status.change > 0 ? '+' : ''}
                    {status.change.toFixed(2)} vs previous
                  </p>
                )}
              </Link>

              {/* CONNECTING TIMELINE */}

              {index !== sessions.length - 1 && (
                <div className="w-12 sm:w-16 flex items-center justify-center">
                  <div className="relative w-full h-[2px] bg-bodyzero-border">
                    <div className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 top-1/2 w-3 h-3 rounded-full bg-bodyzero-accent-bright border-2 border-bodyzero-card" />
                  </div>
                </div>
              )}
            </div>
          )
        })}

      </div>
    </div>
  )
}

// --------------------------------------------------
// BZDI progress chart
// --------------------------------------------------

function ProgressChart({ sessions }) {
  const chartSessions = sessions.filter(
    (s) => s.bzdi_mean != null
  )

  if (!chartSessions.length) {
    return (
      <EmptySection
        icon={TrendingUp}
        title="Progress trends will appear here"
        description="BZDI measurements will be plotted here once completed session analyses provide the required values."
      />
    )
  }

  const values = chartSessions.map((s) => s.bzdi_mean)

  const min = Math.min(...values)
  const max = Math.max(...values)

  const range = max - min

  return (
    <div>
      <div className="flex items-center justify-between flex-wrap gap-2 mb-5">
        <div>
          <p className="text-sm font-semibold text-bodyzero-text">
            BZDI across sessions
          </p>

          <p className="text-xs text-bodyzero-muted mt-1">
            {chartSessions.length} sessions with available measurements
          </p>
        </div>

        <span className="text-xs px-3 py-1.5 rounded-lg bg-bodyzero-accent/10 text-bodyzero-accent-bright">
          BZDI mean
        </span>
      </div>

      <div className="space-y-4">
        {chartSessions.map((session, index) => {
          const value = session.bzdi_mean

          const width = range === 0
            ? 100
            : 15 + ((value - min) / range) * 85

          return (
            <div key={session.folder_name}>
              <div className="flex justify-between items-center gap-3 mb-2">
                <span className="text-xs text-bodyzero-muted truncate">
                  {formatDate(session.session_label)}
                </span>

                <span className="text-sm font-semibold text-bodyzero-text tabular-nums">
                  {value.toFixed(2)}
                </span>
              </div>

              <div className="h-3 rounded-full bg-bodyzero-bg overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-teal-400 transition-all duration-500"
                  style={{ width: `${width}%` }}
                />
              </div>

              <p className="text-[10px] text-bodyzero-muted mt-1">
                Session {index + 1}
              </p>
            </div>
          )
        })}
      </div>

      <p className="text-xs text-bodyzero-muted mt-6 leading-relaxed">
        Note: This chart displays recorded BZDI values. The
        direction and significance of changes should be
        interpreted using the pipeline's metric definition.
      </p>
    </div>
  )
}

// --------------------------------------------------
// Session comparison
// --------------------------------------------------

function SessionComparisons({ sessions }) {
  if (sessions.length < 2) {
    return (
      <EmptySection
        icon={Activity}
        title="More sessions needed"
        description="Complete at least two training sessions to see numerical changes between consecutive analyses."
      />
    )
  }

  const comparisons = sessions
    .filter((s) => s.bzdi_mean != null)
    .slice(0, 4)

  if (comparisons.length < 2) {
    return (
      <EmptySection
        icon={Activity}
        title="Comparison data unavailable"
        description="At least two completed sessions with available BZDI measurements are needed for comparison."
      />
    )
  }

  return (
    <div className="space-y-3">
      {comparisons.slice(0, -1).map((current, index) => {
        const previous = comparisons[index + 1]

        const difference =
          current.bzdi_mean - previous.bzdi_mean

        return (
          <div
            key={current.folder_name}
            className="p-4 rounded-xl border border-bodyzero-border bg-bodyzero-bg/50"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-bodyzero-text">
                Latest vs previous
              </p>

              <span className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${
                difference === 0
                  ? 'bg-bodyzero-bg text-bodyzero-muted'
                  : 'bg-bodyzero-accent/10 text-bodyzero-accent-bright'
              }`}>
                {difference > 0 ? '+' : ''}
                {difference.toFixed(2)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-4">
              <div>
                <p className="text-xs text-bodyzero-muted">
                  Previous BZDI
                </p>

                <p className="text-lg font-bold mt-1">
                  {previous.bzdi_mean.toFixed(2)}
                </p>
              </div>

              <div>
                <p className="text-xs text-bodyzero-muted">
                  Current BZDI
                </p>

                <p className="text-lg font-bold mt-1">
                  {current.bzdi_mean.toFixed(2)}
                </p>
              </div>
            </div>

            <p className="text-xs text-bodyzero-muted mt-3">
              {formatDate(previous.session_label)}
              {' → '}
              {formatDate(current.session_label)}
            </p>
          </div>
        )
      })}
    </div>
  )
}

// --------------------------------------------------
// Main page
// --------------------------------------------------

export default function OverallProgress() {
  const [sessions, setSessions] = useState(null)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)

  const loadSessions = useCallback(async () => {
    setRefreshing(true)
    setError('')

    try {
      const { data } = await getSessions()

      setSessions(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(errorText(err))
    } finally {
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadSessions()
  }, [loadSessions])

  // Sort sessions newest first.
  const sortedSessions = useMemo(() => {
    return [...(sessions || [])]
      .filter((s) => s.status === 'done')
      .sort((a, b) => getTimestamp(b) - getTimestamp(a))
  }, [sessions])

  // Statistics.
  const totalSessions = sortedSessions.length

  const totalDuration = sortedSessions.reduce(
    (sum, s) => sum + (s.duration_min || 0),
    0
  )

  const totalHolds = sortedSessions.reduce(
    (sum, s) => sum + (s.n_holds || 0),
    0
  )

  const latestSession = sortedSessions[0]

  const latestBZDI = latestSession?.bzdi_mean

  const previousSession = sortedSessions[1]

  const bzdiDifference =
    latestBZDI != null && previousSession?.bzdi_mean != null
      ? latestBZDI - previousSession.bzdi_mean
      : null

  // ------------------------------------------------
  // Loading state
  // ------------------------------------------------

  if (sessions === null && refreshing) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 text-bodyzero-muted">
        <Loader2 size={32} className="animate-spin text-bodyzero-accent-bright" />

        <p className="text-sm">
          Loading your overall progress...
        </p>
      </div>
    )
  }

  // ------------------------------------------------
  // Page
  // ------------------------------------------------

  return (
    <div className="max-w-[1600px] mx-auto space-y-6 pb-8">

      {/* PAGE HEADER */}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">

        <div>
          <p className="text-xs uppercase tracking-[.2em] text-bodyzero-accent-bright font-semibold">
            Your performance journey
          </p>

          <h1 className="text-3xl font-bold text-bodyzero-text mt-2">
            Overall Progress
          </h1>

          <p className="text-sm sm:text-base text-bodyzero-muted mt-1">
            See how your biomechanics evolve across every training session.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">

          <div className="flex items-center gap-2 text-sm text-bodyzero-muted border border-bodyzero-border rounded-xl px-4 py-2.5 bg-bodyzero-card">
            <CalendarDays size={17} />
            All analysed sessions
          </div>

          <button
            onClick={loadSessions}
            disabled={refreshing}
            className="flex items-center gap-2 text-sm font-semibold text-bodyzero-accent-bright border border-bodyzero-border rounded-xl px-4 py-2.5 hover:bg-bodyzero-accent/10 disabled:opacity-50 transition-colors"
          >
            <RefreshCw
              size={16}
              className={refreshing ? 'animate-spin' : ''}
            />

            Refresh
          </button>
        </div>
      </div>

      {/* ERROR */}

      {error && (
        <div className="flex items-start gap-3 p-4 rounded-xl border border-red-400/30 bg-red-400/10 text-red-400">
          <AlertCircle size={19} className="shrink-0 mt-0.5" />

          <div className="flex-1">
            <p className="text-sm font-semibold">
              Unable to load progress data
            </p>

            <p className="text-sm mt-1">
              {error}
            </p>
          </div>

          <button
            onClick={loadSessions}
            className="text-xs font-semibold underline shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* OVERVIEW CARDS */}

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">

        <OverviewCard
          icon={ChartNoAxesCombined}
          label="Sessions analysed"
          value={totalSessions}
          description="Completed training sessions"
        />

        <OverviewCard
          icon={Clock}
          label="Total training time"
          value={formatDuration(totalDuration)}
          description="Combined analysed duration"
        />

        <OverviewCard
          icon={Target}
          label="Detected holds"
          value={totalHolds.toLocaleString()}
          description="Across completed sessions"
        />

        <OverviewCard
          icon={Trophy}
          label="Latest BZDI"
          value={
            latestBZDI == null
              ? '—'
              : latestBZDI.toFixed(2)
          }
          description={
            latestSession
              ? formatDate(latestSession.session_label)
              : 'Awaiting first analysis'
          }
        />

      </section>

      {/* TRAINING JOURNEY */}

      <Panel className="p-4 sm:p-5">

        <SectionHeading
          icon={Video}
          title="Your training journey"
          description="A chronological record of your completed training sessions."
        />

        <TrainingJourney
            sessions={[...sortedSessions].reverse()}
        />

        {totalSessions > 0 && (
          <div className="mt-5 pt-4 border-t border-bodyzero-border flex justify-end">
            <Link
              to="/sessions"
              className="inline-flex items-center gap-2 text-sm font-semibold text-bodyzero-accent-bright hover:underline"
            >
              View all sessions
              <ArrowRight size={16} />
            </Link>
          </div>
        )}

      </Panel>

      {/* TRENDS AND COMPARISONS */}

      <section className="grid grid-cols-1 xl:grid-cols-5 gap-4">

        {/* PROGRESS TRENDS */}

        <Panel className="xl:col-span-3 p-4 sm:p-5">

          <SectionHeading
            icon={ChartNoAxesCombined}
            title="How your focus areas changed"
            description="Track recorded BZDI measurements across training sessions."
          />

          <ProgressChart sessions={[...sortedSessions].reverse()} />

        </Panel>

        {/* SESSION COMPARISONS */}

        <Panel className="xl:col-span-2 p-4 sm:p-5">

          <SectionHeading
            icon={Activity}
            title="Session comparisons"
            description="See numerical differences between consecutive sessions."
          />

          <SessionComparisons sessions={sortedSessions} />

        </Panel>

      </section>

      {/* RECOMMENDED NEXT FOCUS */}

      <section className="rounded-2xl border border-bodyzero-border bg-bodyzero-accent/10 p-5 sm:p-6">

        <div className="flex flex-col md:flex-row md:items-center gap-4">

          <div className="w-14 h-14 rounded-2xl bg-bodyzero-card text-bodyzero-accent-bright flex items-center justify-center shrink-0">
            <Lightbulb size={30} />
          </div>

          <div className="flex-1 min-w-0">

            <p className="font-bold text-bodyzero-accent-bright">
              Recommended next focus
            </p>

            {latestSession ? (
              <>
                <h2 className="text-lg font-bold text-bodyzero-text mt-1">
                  Continue from your latest session.
                </h2>

                <p className="text-sm text-bodyzero-muted mt-1">
                  Review your latest analysis to identify the
                  biomechanics and performance areas that need
                  further attention.
                </p>
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold text-bodyzero-text mt-1">
                  Your next training goal will appear here.
                </h2>

                <p className="text-sm text-bodyzero-muted mt-1">
                  After your first analysis, LakshZero can use
                  your available session findings to help
                  identify areas to focus on next.
                </p>
              </>
            )}

            {bzdiDifference != null && (
              <p className="text-xs text-bodyzero-muted mt-2">
                Latest BZDI numerical change: {
                  bzdiDifference > 0 ? '+' : ''
                }{bzdiDifference.toFixed(2)} compared with the previous session.
              </p>
            )}

          </div>

          {latestSession && (
            <Link
              to={getSessionLink(latestSession)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-bodyzero-accent text-white px-5 py-3 text-sm font-semibold hover:opacity-90 transition-opacity shrink-0"
            >
              View latest analysis
              <ArrowRight size={16} />
            </Link>
          )}

        </div>

      </section>

    </div>
  )
}