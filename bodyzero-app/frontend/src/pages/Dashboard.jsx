
import { useEffect, useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Clock,
  Lightbulb,
  Target,
  Trophy,
  Pencil,
  MessageCircle,
  Plus,
  Trash2,
  CheckCircle2,
  Save,
  X,
} from 'lucide-react'

import { errorText, getSession, getSessions } from '../lib/api'
import { Alert } from '../components/ui/Input'

import {
  getDailyGoal,
  recommendDailyGoal,
  saveDailyGoal,
  getGoalGuidance,
  GOALS,
} from '../lib/dailyFocus'

const MIN_HOLDS = 5

// --------------------------------------------------
// GENERAL HELPERS
// --------------------------------------------------

const greeting = () => {
  const hour = new Date().getHours()

  return hour < 12
    ? 'Good morning'
    : hour < 17
      ? 'Good afternoon'
      : 'Good evening'
}

const longDate = (date) =>
  date.toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

const formatDate = (value) => {
  if (!value) return 'No sessions yet'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return value

  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

const formatDuration = (minutes) => {
  const total = Math.round(minutes || 0)
  const hours = Math.floor(total / 60)
  const mins = total % 60

  if (hours && mins) return `${hours} h ${mins} min`
  if (hours) return `${hours} h`

  return `${mins} min`
}

const sessionDate = (session) =>
  session?.processed ||
  session?.session_label?.match(/\d{4}-\d{2}-\d{2}/)?.[0] ||
  ''

const getToday = () => {
  const date = new Date()

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

const daysBetween = (from, to) => {
  const start = new Date(`${from}T00:00:00`)
  const end = new Date(`${to}T00:00:00`)

  return Math.ceil((end - start) / 86400000)
}

// --------------------------------------------------
// LONG-TERM GOAL STORAGE
// --------------------------------------------------

const loadCurrentGoal = (storageKey) => {
  try {
    const saved = localStorage.getItem(storageKey)
    return saved ? JSON.parse(saved) : null
  } catch {
    return null
  }
}

// --------------------------------------------------
// REUSABLE COMPONENTS
// --------------------------------------------------

function Card({ children, className = '', id }) {
  return (
    <section
      id={id}
      className={`min-w-0 rounded-2xl border border-bodyzero-border bg-bodyzero-card p-4 md:p-5 ${className}`}
    >
      {children}
    </section>
  )
}

function SectionHeading({ icon: Icon, title, subtitle, action }) {
  return (
    <div className="flex items-start justify-between gap-3 mb-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <Icon
            size={18}
            className="text-bodyzero-accent-bright shrink-0"
          />
          <h2 className="font-semibold text-sm md:text-base">
            {title}
          </h2>
        </div>

        {subtitle && (
          <p className="text-xs text-bodyzero-muted mt-1">
            {subtitle}
          </p>
        )}
      </div>

      {action}
    </div>
  )
}

function StatCard({ icon: Icon, label, value, description }) {
  return (
    <Card className="flex items-center gap-3 md:gap-4">
      <div className="w-11 h-11 rounded-xl bg-bodyzero-accent/10 flex items-center justify-center shrink-0">
        <Icon
          size={21}
          className="text-bodyzero-accent-bright"
        />
      </div>

      <div className="min-w-0">
        <p className="text-xs text-bodyzero-muted">{label}</p>

        <p className="text-xl md:text-2xl font-bold mt-1 tabular-nums">
          {value}
        </p>

        <p className="text-xs text-bodyzero-muted mt-1">
          {description}
        </p>
      </div>
    </Card>
  )
}

function ChartCard({
  title,
  subtitle,
  data,
  dataKey,
  colour,
  explanation,
  emptyMessage,
  suffix = '',
}) {
  const hasData = data.length > 0

  return (
    <Card className="flex flex-col min-w-0">
      <SectionHeading
        icon={Activity}
        title={title}
        subtitle={subtitle}
      />

      {hasData ? (
        <>
          <div
            className="w-full h-48 md:h-52 min-w-0"
            role="img"
            aria-label={`${title} across training sessions`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={data}
                margin={{
                  top: 10,
                  right: 12,
                  left: -18,
                  bottom: 4,
                }}
              >
                <CartesianGrid
                  stroke="rgb(var(--bz-border))"
                  strokeDasharray="4 4"
                  vertical={false}
                />

                <XAxis
                  dataKey="name"
                  stroke="rgb(var(--bz-muted))"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                />

                <YAxis
                  stroke="rgb(var(--bz-muted))"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                  width={38}
                  domain={['auto', 'auto']}
                />

                <Tooltip
                  formatter={(value) => [
                    `${Number(value).toFixed(3)}${suffix}`,
                    title,
                  ]}
                  contentStyle={{
                    background: 'rgb(var(--bz-card))',
                    border: '1px solid rgb(var(--bz-border))',
                    borderRadius: 10,
                    color: 'rgb(var(--bz-text))',
                    fontSize: 12,
                  }}
                  labelStyle={{
                    color: 'rgb(var(--bz-muted))',
                  }}
                />

                <Line
                  type="monotone"
                  dataKey={dataKey}
                  stroke={colour}
                  strokeWidth={2.5}
                  dot={{
                    r: 3,
                    fill: colour,
                    strokeWidth: 0,
                  }}
                  activeDot={{ r: 5 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 rounded-lg bg-bodyzero-accent/5 border border-bodyzero-border p-3">
            <p className="text-xs leading-relaxed text-bodyzero-muted">
              <span className="font-semibold text-bodyzero-text">
                What does this mean?
              </span>{' '}
              {explanation}
            </p>
          </div>
        </>
      ) : (
        <div className="min-h-48 flex flex-col items-center justify-center text-center px-4">
          <Activity
            size={26}
            className="text-bodyzero-muted mb-2"
          />

          <p className="text-sm font-medium">
            Not enough data yet
          </p>

          <p className="text-xs text-bodyzero-muted mt-1">
            {emptyMessage}
          </p>
        </div>
      )}
    </Card>
  )
}

function JournalEntry({ icon: Icon, title, description }) {
  return (
    <div className="flex items-start gap-3">
      <div className="w-9 h-9 rounded-lg bg-bodyzero-accent/10 flex items-center justify-center shrink-0">
        <Icon
          size={17}
          className="text-bodyzero-accent-bright"
        />
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>

        <p className="text-xs text-bodyzero-muted mt-0.5 leading-relaxed">
          {description}
        </p>
      </div>

      <ArrowRight
        size={15}
        className="text-bodyzero-muted shrink-0 mt-1"
      />
    </div>
  )
}

// --------------------------------------------------
// CURRENT GOAL COMPONENT
// --------------------------------------------------

function CurrentGoal({ storageKey }) {
  const [goal, setGoal] = useState(() =>
    loadCurrentGoal(storageKey)
  )

  const [editing, setEditing] = useState(false)

  const [goalTitle, setGoalTitle] = useState('')
  const [startDate, setStartDate] = useState(getToday())
  const [endDate, setEndDate] = useState('')
  const [focusPoints, setFocusPoints] = useState([])
  const [newPoint, setNewPoint] = useState('')

  // Save goal whenever it changes.
  useEffect(() => {
    try {
      if (goal) {
        localStorage.setItem(storageKey, JSON.stringify(goal))
      } else {
        localStorage.removeItem(storageKey)
      }
    } catch (error) {
      console.error('Unable to save current goal:', error)
    }
  }, [goal, storageKey])

  // Calculate completion percentage.
  const completedPoints =
    goal?.focusPoints?.filter((point) => point.done).length || 0

  const totalPoints = goal?.focusPoints?.length || 0

  const progress = totalPoints
    ? Math.round((completedPoints / totalPoints) * 100)
    : 0

  const today = getToday()

  const isCompleted =
    totalPoints > 0 && completedPoints === totalPoints

  const isExpired =
    goal?.endDate && today > goal.endDate && !isCompleted

  const isUpcoming =
    goal?.startDate && today < goal.startDate

  const daysRemaining = goal?.endDate
    ? daysBetween(today, goal.endDate)
    : null

  const daysUntilStart = goal?.startDate
    ? daysBetween(today, goal.startDate)
    : null

  // Open goal editor.
  const openEditor = () => {
    setGoalTitle(goal?.title || '')
    setStartDate(goal?.startDate || getToday())
    setEndDate(goal?.endDate || '')

    setFocusPoints(
      goal?.focusPoints?.map((point) => ({ ...point })) || []
    )

    setNewPoint('')
    setEditing(true)
  }

  // Add a new focus point.
  const addFocusPoint = () => {
    const text = newPoint.trim()

    if (!text) return

    setFocusPoints((previous) => [
      ...previous,
      {
        id: `${Date.now()}-${Math.random()}`,
        text,
        done: false,
      },
    ])

    setNewPoint('')
  }

  // Remove a focus point.
  const removeFocusPoint = (id) => {
    setFocusPoints((previous) =>
      previous.filter((point) => point.id !== id)
    )
  }

  // Save the goal.
  const saveGoal = (event) => {
    event.preventDefault()

    if (
      !goalTitle.trim() ||
      !startDate ||
      !endDate ||
      !focusPoints.length ||
      endDate < startDate
    ) {
      return
    }

    setGoal({
      title: goalTitle.trim(),
      startDate,
      endDate,
      focusPoints,
    })

    setEditing(false)
  }

  // Toggle checklist completion.
  const togglePoint = (id) => {
    setGoal((previous) => {
      if (!previous) return previous

      return {
        ...previous,
        focusPoints: previous.focusPoints.map((point) =>
          point.id === id
            ? { ...point, done: !point.done }
            : point
        ),
      }
    })
  }

  // ----------------------------------------------
  // GOAL CREATION / EDITING
  // ----------------------------------------------

  if (!goal || editing) {
    return (
      <Card id="goals">
        <SectionHeading
          icon={Trophy}
          title="My Current Goal"
          subtitle="Set your next milestone and track your preparation."
        />

        <form
          onSubmit={saveGoal}
          className="flex flex-col gap-4"
        >
          <div>
            <label className="block text-xs font-medium mb-2">
              What is your next goal?
            </label>

            <input
              type="text"
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              placeholder="e.g. Prepare for the National Championship"
              required
              className="w-full rounded-lg border border-bodyzero-border bg-bodyzero-card px-3 py-3 text-sm text-bodyzero-text outline-none focus:border-bodyzero-accent"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-2">
                Start date
              </label>

              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                className="w-full min-w-0 rounded-lg border border-bodyzero-border bg-bodyzero-card px-3 py-3 text-sm text-bodyzero-text"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-2">
                Target completion date
              </label>

              <input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
                className="w-full min-w-0 rounded-lg border border-bodyzero-border bg-bodyzero-card px-3 py-3 text-sm text-bodyzero-text"
              />
            </div>
          </div>

          <div>
            <div className="mb-2">
              <label className="block text-xs font-semibold">
                Focus points / Milestones
              </label>

              <p className="text-xs text-bodyzero-muted mt-1">
                Break your goal into smaller, achievable tasks.
              </p>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newPoint}
                onChange={(e) => setNewPoint(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addFocusPoint()
                  }
                }}
                placeholder="e.g. Improve aiming stability"
                className="flex-1 min-w-0 rounded-lg border border-bodyzero-border bg-bodyzero-card px-3 py-2.5 text-sm text-bodyzero-text"
              />

              <button
                type="button"
                onClick={addFocusPoint}
                disabled={!newPoint.trim()}
                className="flex items-center justify-center gap-1 rounded-lg bg-bodyzero-accent/10 text-bodyzero-accent-bright px-3 py-2.5 text-xs font-semibold disabled:opacity-40"
              >
                <Plus size={16} />
                Add
              </button>
            </div>

            <div className="flex flex-col gap-2 mt-3">
              {focusPoints.map((point, index) => (
                <div
                  key={point.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-bodyzero-border p-3"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs text-bodyzero-muted">
                      {index + 1}.
                    </span>

                    <span className="text-sm break-words">
                      {point.text}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeFocusPoint(point.id)}
                    aria-label="Remove focus point"
                    className="text-bodyzero-muted hover:text-red-500 shrink-0"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}

              {focusPoints.length === 0 && (
                <p className="text-xs text-bodyzero-muted text-center py-4 border border-dashed border-bodyzero-border rounded-lg">
                  Your focus points will appear here.
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 justify-end pt-2">
            {goal && (
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-bodyzero-border text-xs font-semibold"
              >
                <X size={14} />
                Cancel
              </button>
            )}

            <button
              type="submit"
              disabled={
                !goalTitle.trim() ||
                !startDate ||
                !endDate ||
                endDate < startDate ||
                focusPoints.length === 0
              }
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-bodyzero-accent text-bodyzero-accent-text text-xs font-semibold disabled:opacity-40"
            >
              <Save size={15} />
              Save Goal
            </button>
          </div>
        </form>
      </Card>
    )
  }

  // ----------------------------------------------
  // GOAL DISPLAY / TRACKING
  // ----------------------------------------------

  return (
    <Card id="goals">
      <SectionHeading
        icon={Trophy}
        title="My Current Goal"
        subtitle="Your next milestone. One step at a time."
        action={
          <button
            type="button"
            onClick={openEditor}
            className="flex items-center gap-1.5 text-xs font-semibold text-bodyzero-accent-bright hover:underline shrink-0"
          >
            <Pencil size={13} />
            Edit
          </button>
        }
      />

      {/* GOAL DETAILS */}

      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-xl bg-bodyzero-accent/10 flex items-center justify-center shrink-0">
          <Trophy
            size={22}
            className="text-bodyzero-accent-bright"
          />
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-base leading-snug">
            {goal.title}
          </h3>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs text-bodyzero-muted">
            <span className="flex items-center gap-1">
              <CalendarDays size={13} />
              {formatDate(goal.startDate)}
            </span>

            <span className="text-bodyzero-muted">→</span>

            <span>{formatDate(goal.endDate)}</span>
          </div>
        </div>
      </div>

      {/* STATUS */}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span
          className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
            isCompleted
              ? 'bg-green-500/10 text-green-500'
              : isExpired
                ? 'bg-red-500/10 text-red-500'
                : isUpcoming
                  ? 'bg-blue-500/10 text-blue-500'
                  : 'bg-bodyzero-accent/10 text-bodyzero-accent-bright'
          }`}
        >
          {isCompleted
            ? 'Goal completed'
            : isExpired
              ? 'Target date passed'
              : isUpcoming
                ? 'Upcoming goal'
                : 'In progress'}
        </span>

        <span className="text-xs text-bodyzero-muted">
          {isCompleted
            ? 'Congratulations!'
            : isExpired
              ? 'Review your goal'
              : isUpcoming
                ? `${daysUntilStart} days until start`
                : daysRemaining === 0
                  ? 'Target date is today'
                  : `${daysRemaining} days remaining`}
        </span>
      </div>

      {/* PROGRESS BAR */}

      <div className="mt-5">
        <div className="flex justify-between items-end gap-2 mb-2">
          <div>
            <p className="text-xs text-bodyzero-muted">
              Goal completion
            </p>

            <p className="text-2xl font-bold mt-1 tabular-nums">
              {progress}%
            </p>
          </div>

          <p className="text-xs text-bodyzero-muted">
            {completedPoints} of {totalPoints} completed
          </p>
        </div>

        <div
          className="h-2.5 rounded-full bg-bodyzero-border overflow-hidden"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Goal completion"
        >
          <div
            className="h-full rounded-full bg-bodyzero-accent transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* FOCUS POINTS CHECKLIST */}

      <div className="border-t border-bodyzero-border mt-5 pt-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Target
              size={17}
              className="text-bodyzero-accent-bright"
            />

            <h3 className="text-sm font-semibold">
              Focus Points
            </h3>
          </div>

          <span className="text-[10px] text-bodyzero-muted">
            Tick when completed
          </span>
        </div>

        <div className="flex flex-col gap-2">
          {goal.focusPoints.map((point, index) => (
            <label
              key={point.id}
              className={`flex items-start gap-3 p-3 rounded-xl border transition cursor-pointer ${
                point.done
                  ? 'border-bodyzero-accent/20 bg-bodyzero-accent/5'
                  : 'border-bodyzero-border hover:bg-bodyzero-accent/5'
              }`}
            >
              <input
                type="checkbox"
                checked={point.done}
                onChange={() => togglePoint(point.id)}
                className="mt-0.5 w-4 h-4 shrink-0 accent-[rgb(var(--bz-accent))] cursor-pointer"
              />

              <span
                className={`text-xs leading-relaxed flex-1 ${
                  point.done
                    ? 'line-through text-bodyzero-muted'
                    : 'text-bodyzero-text'
                }`}
              >
                <span className="text-bodyzero-muted mr-1">
                  {index + 1}.
                </span>

                {point.text}
              </span>

              {point.done && (
                <CheckCircle2
                  size={15}
                  className="text-bodyzero-accent-bright shrink-0"
                />
              )}
            </label>
          ))}
        </div>
      </div>

      {/* COMPLETION MESSAGE */}

      {isCompleted && (
        <div className="mt-4 rounded-xl bg-bodyzero-accent/10 border border-bodyzero-accent/20 p-3 flex items-center gap-3">
          <CheckCircle2
            size={22}
            className="text-bodyzero-accent-bright shrink-0"
          />

          <div>
            <p className="text-sm font-semibold">
              Milestone achieved!
            </p>

            <p className="text-xs text-bodyzero-muted mt-0.5">
              You have completed all your focus points. Celebrate your progress!
            </p>
          </div>
        </div>
      )}
    </Card>
  )
}

// --------------------------------------------------
// MAIN DASHBOARD
// --------------------------------------------------

export default function Dashboard() {
  const me = useOutletContext()

  const athleteKey =
    me?.user?.id ||
    me?.athlete_id ||
    me?.user?.email ||
    'default'

  const goalStorageKey = `bodyzero-current-goal-${athleteKey}`

  const [sessions, setSessions] = useState(null)
  const [details, setDetails] = useState({})
  const [error, setError] = useState('')

  const [dailyGoal, setDailyGoal] = useState(() =>
    getDailyGoal('Focus on consistent posture')
  )

  const [editingGoal, setEditingGoal] = useState(false)

  const coach = me?.user?.role === 'coach'

  const name = coach
    ? 'Coach'
    : (me?.athlete_name || '').split(' ')[0]

  useEffect(() => {
    let cancelled = false

    async function loadDashboard() {
      try {
        const { data } = await getSessions()

        if (cancelled) return

        const completed = (data || [])
          .filter((session) => session.status === 'done')
          .sort((a, b) =>
            sessionDate(b).localeCompare(sessionDate(a))
          )

        setSessions(completed)

        if (!completed.length) {
          setDetails({})
          setDailyGoal(
            getDailyGoal('Focus on consistent posture')
          )
          return
        }

        // Fetch existing summaries only.
        // This does not start or rerun the analysis pipeline.

        const results = await Promise.allSettled(
          completed.map(async (session) => {
            const response = await getSession(session.folder_name)

            return {
              folder: session.folder_name,
              summary: response.data?.summary || {},
            }
          })
        )

        if (cancelled) return

        const mapped = {}

        results.forEach((result) => {
          if (result.status === 'fulfilled') {
            mapped[result.value.folder] = result.value.summary
          }
        })

        setDetails(mapped)

        const latest = completed[0]

        const latestSummary = latest
          ? mapped[latest.folder_name]
          : null

        const recommendation = recommendDailyGoal(
          latestSummary || {}
        )

        setDailyGoal(getDailyGoal(recommendation))
      } catch (err) {
        if (!cancelled) {
          setError(errorText(err))
          setSessions([])
        }
      }
    }

    loadDashboard()

    return () => {
      cancelled = true
    }
  }, [])

  const completed = sessions || []
  const latest = completed[0]

  const dailyGuidance = getGoalGuidance(dailyGoal.goal)

  const totalDuration = useMemo(
    () =>
      completed.reduce(
        (total, session) =>
          total + (Number(session.duration_min) || 0),
        0
      ),
    [completed]
  )

  const bzdiData = useMemo(
    () =>
      completed
        .filter(
          (session) =>
            session.bzdi_mean != null &&
            Number(session.n_holds) >= MIN_HOLDS
        )
        .slice()
        .reverse()
        .map((session, index) => ({
          name: `S${index + 1}`,
          value: Number(session.bzdi_mean),
          label: session.session_label,
        })),
    [completed]
  )

  const swayData = useMemo(
    () =>
      completed
        .slice()
        .reverse()
        .map((session, index) => {
          const summary = details[session.folder_name] || {}
          const baseline = summary.baseline_values || {}

          return {
            name: `S${index + 1}`,
            value:
              baseline.sway_ap == null
                ? null
                : Number(baseline.sway_ap),
            label: session.session_label,
          }
        })
        .filter((point) => point.value != null),
    [completed, details]
  )

  const lastSessionDate = latest
    ? formatDate(sessionDate(latest))
    : 'No sessions yet'

  const changeGoal = (goal) => {
    setDailyGoal(saveDailyGoal(goal))
    setEditingGoal(false)
  }

  return (
    <div className="w-full min-w-0 flex flex-col gap-4 md:gap-5">

      {/* WELCOME BANNER */}

      <header className="relative overflow-hidden rounded-2xl border border-bodyzero-border bg-gradient-to-r from-bodyzero-accent/15 via-bodyzero-card to-bodyzero-tint/20 p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-bodyzero-accent-bright">
              Your performance space
            </p>

            <h1 className="text-2xl md:text-3xl font-bold mt-2">
              {greeting()}{name ? `, ${name}` : ''}!
            </h1>

            <p className="text-sm text-bodyzero-muted mt-1">
              Your journey continues. Make today count.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-bodyzero-muted rounded-full border border-bodyzero-border bg-bodyzero-card/70 px-3 py-2">
            <CalendarDays size={15} />
            {longDate(new Date())}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
          <div className="flex items-center gap-3 rounded-xl border border-bodyzero-border bg-bodyzero-card/70 p-3">
            <CalendarDays
              size={20}
              className="text-bodyzero-accent-bright shrink-0"
            />

            <div>
              <p className="text-xs text-bodyzero-muted">
                Last session
              </p>

              <p className="text-sm font-semibold mt-0.5">
                {lastSessionDate}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-bodyzero-border bg-bodyzero-card/70 p-3">
            <Target
              size={21}
              className="text-bodyzero-accent-bright shrink-0"
            />

            <div className="min-w-0">
              <p className="text-xs text-bodyzero-muted">
                Today's goal
              </p>

              <p className="text-sm font-semibold mt-0.5">
                {dailyGoal.goal}
              </p>
            </div>
          </div>
        </div>
      </header>

      <Alert>{error}</Alert>

      {sessions === null ? (
        <div className="rounded-xl border border-bodyzero-border p-8 text-center text-sm text-bodyzero-muted">
          Loading your performance data...
        </div>
      ) : (
        <>
          {/* QUICK STATISTICS */}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
            <StatCard
              icon={Activity}
              label="Sessions analysed"
              value={completed.length}
              description="Successfully completed analyses"
            />

            <StatCard
              icon={Clock}
              label="Total video duration"
              value={formatDuration(totalDuration)}
              description="Combined duration of analysed videos"
            />
          </div>

          {/* GRAPHS AND TRAINING JOURNAL */}

          <div className="grid grid-cols-1 xl:grid-cols-[1.1fr_0.9fr] gap-4 items-stretch">

            {/* LEFT: GRAPHS */}

            <div className="flex flex-col gap-4 min-w-0">
              <ChartCard
                title="Body Zero Deviation Index (BZDI)"
                subtitle="How closely your shooting posture follows your personal Body Zero."
                data={bzdiData}
                dataKey="value"
                colour="rgb(var(--bz-accent-3))"
                explanation="BZDI measures how much your aiming posture differs from your own Body Zero reference. A lower value generally means you are closer to your reference posture."
                emptyMessage="At least 5 aiming holds are needed for a meaningful session comparison."
              />

              <ChartCard
                title="Forward / Backward Sway"
                subtitle="Changes in your forward and backward Body Zero reference movement."
                data={swayData}
                dataKey="value"
                colour="#A78BFA"
                suffix=" % BH"
                explanation="This tracks the forward/backward sway component of your Body Zero reference across sessions. It helps you observe whether your reference position is changing."
                emptyMessage="Sway reference values will appear when session summary data is available."
              />
            </div>

            {/* RIGHT: JOURNAL AND CURRENT GOAL */}

            <div className="flex flex-col gap-4 min-w-0">

              {/* TRAINING JOURNAL */}

              <Card className="flex-1">
                <SectionHeading
                  icon={BookOpen}
                  title="My Training Journal"
                  subtitle="Your daily practice focus and guidance."
                />

                <div className="flex flex-col gap-3">

                  {/* TODAY'S GOAL */}

                  <div className="rounded-xl border border-bodyzero-accent/30 bg-bodyzero-accent/5 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Target
                          size={18}
                          className="text-bodyzero-accent-bright"
                        />

                        <p className="text-sm font-semibold">
                          Today's goal
                        </p>
                      </div>

                      <span className="text-[10px] font-semibold text-bodyzero-accent-bright">
                        {dailyGoal.source === 'manual'
                          ? 'Your choice'
                          : 'BodyZero suggested'}
                      </span>
                    </div>

                    <p className="text-lg font-bold mt-3">
                      {dailyGoal.goal}
                    </p>

                    <button
                      type="button"
                      onClick={() => setEditingGoal(!editingGoal)}
                      className="inline-flex items-center gap-2 mt-3 text-xs font-semibold text-bodyzero-accent-bright hover:underline"
                    >
                      <Pencil size={13} />

                      {editingGoal
                        ? 'Close goal selector'
                        : "Change today's goal"}
                    </button>

                    {editingGoal && (
                      <div className="mt-3">
                        <label className="block text-xs text-bodyzero-muted mb-2">
                          Choose your practice focus
                        </label>

                        <select
                          value={dailyGoal.goal}
                          onChange={(e) => changeGoal(e.target.value)}
                          className="w-full rounded-lg border border-bodyzero-border bg-bodyzero-card p-3 text-sm text-bodyzero-text"
                        >
                          {GOALS.map((goal) => (
                            <option key={goal} value={goal}>
                              {goal}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* TODAY'S VISUALISATION */}

                  <Link
                    to="/training-diary"
                    className="rounded-xl border border-bodyzero-border p-3 hover:bg-bodyzero-accent/5 transition"
                  >
                    <JournalEntry
                      icon={Lightbulb}
                      title="Today's visualisation"
                      description={dailyGuidance.visualisation}
                    />
                  </Link>

                  {/* COACH'S SUGGESTION */}

                  <Link
                    to="/training-diary"
                    className="rounded-xl border border-bodyzero-border p-3 hover:bg-bodyzero-accent/5 transition"
                  >
                    <JournalEntry
                      icon={MessageCircle}
                      title="Coach's suggestion for today"
                      description="Suggestions for the next practice."
                    />
                  </Link>
                </div>

                <Link
                  to="/training-diary"
                  className="inline-flex items-center gap-2 mt-4 text-xs font-semibold text-bodyzero-accent-bright hover:underline"
                >
                  Open Training Diary
                  <ArrowRight size={14} />
                </Link>
              </Card>

              {/* LONG-TERM GOAL */}

              <CurrentGoal
                key={goalStorageKey}
                storageKey={goalStorageKey}
              />

            </div>
          </div>

          {/* EMPTY STATE */}

          {completed.length === 0 && (
            <Card className="text-center py-8">
              <Activity
                size={30}
                className="mx-auto text-bodyzero-muted mb-3"
              />

              <h2 className="font-semibold">
                Your journey starts here
              </h2>

              <p className="text-sm text-bodyzero-muted mt-2">
                No analysed sessions are linked to your account yet.
              </p>

              <Link
                to="/session-analysis"
                className="inline-flex items-center gap-2 mt-4 px-4 py-2 rounded-lg bg-bodyzero-accent text-bodyzero-accent-text text-sm font-medium"
              >
                Start a session analysis
                <ArrowRight size={15} />
              </Link>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
