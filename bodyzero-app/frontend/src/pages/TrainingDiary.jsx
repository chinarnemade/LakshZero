
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Target,
  Lightbulb,
  NotebookPen,
  MessageCircle,
  Image as ImageIcon,
  Save,
  Loader2,
  Clock,
  Sparkles,
  X,
} from 'lucide-react'

import {
  getSessions,
  getSession,
  mediaToken,
  mediaUrl,
  errorText,
} from '../lib/api'

import { Alert } from '../components/ui/Input'

import {
  GOALS,
  getDailyGoal,
  getGoalGuidance,
  getDiaryEntry,
  saveDiaryEntry,
  getDiaryDates,
} from '../lib/dailyFocus'

const pad = (n) => String(n).padStart(2, '0')

const dateKey = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

const today = dateKey(new Date())

const parseDate = (key) => {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

const displayDate = (key) =>
  parseDate(key).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

const minuteFile = (minute) => `minutes/minute_${pad(minute)}.png`

function Panel({ children, className = '' }) {
  return (
    <section
      className={`rounded-2xl border border-bodyzero-border bg-bodyzero-card p-4 sm:p-5 ${className}`}
    >
      {children}
    </section>
  )
}

function Heading({ icon: Icon, title, subtitle }) {
  return (
    <div className="flex items-start gap-3 mb-4">
      <div className="w-10 h-10 rounded-xl bg-bodyzero-accent/10 flex items-center justify-center shrink-0">
        <Icon size={20} className="text-bodyzero-accent-bright" />
      </div>
      <div>
        <h2 className="font-semibold">{title}</h2>
        {subtitle && (
          <p className="text-xs text-bodyzero-muted mt-1">{subtitle}</p>
        )}
      </div>
    </div>
  )
}

function TextField({ label, value, onChange, placeholder, rows = 4 }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium mb-2">{label}</span>
      <textarea
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        placeholder={placeholder}
        className="w-full rounded-xl border border-bodyzero-border bg-bodyzero-bg text-bodyzero-text p-3 text-sm resize-y focus:outline-none focus:border-bodyzero-accent"
      />
    </label>
  )
}

function Calendar({
  month,
  savedDates,
  sessionDates,
  onSelect,
  onMonthChange,
}) {
  const year = month.getFullYear()
  const monthIndex = month.getMonth()
  const firstDay = new Date(year, monthIndex, 1).getDay()
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()

  const cells = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]

  while (cells.length % 7 !== 0) cells.push(null)

  const monthName = month.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })

  return (
    <div className="space-y-5">
      {/* CALENDAR HEADER */}

      <div className="relative overflow-hidden rounded-3xl border border-bodyzero-border bg-gradient-to-br from-bodyzero-accent/15 via-bodyzero-card to-bodyzero-tint/20 p-6 sm:p-8">
        <div className="absolute right-5 top-3 opacity-[0.07] pointer-events-none">
          <CalendarDays size={150} />
        </div>

        <div className="relative z-10">
          <div className="flex items-center gap-2 text-bodyzero-accent-bright text-xs font-semibold uppercase tracking-[0.2em]">
            <Sparkles size={15} />
            Your practice journey
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold mt-3">
            Training Diary
          </h1>

          <p className="text-sm text-bodyzero-muted mt-2 max-w-lg">
            Every practice has a story. Choose a date to revisit your goals,
            capture your thoughts and track your progress.
          </p>

          <div className="flex flex-wrap gap-3 mt-6">
            <div className="rounded-xl border border-bodyzero-border bg-bodyzero-card/80 px-4 py-3">
              <p className="text-[10px] uppercase tracking-wider text-bodyzero-muted">
                Today
              </p>
              <p className="font-semibold text-sm mt-1">
                {new Date().toLocaleDateString(undefined, {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </p>
            </div>

            <div className="rounded-xl border border-bodyzero-border bg-bodyzero-card/80 px-4 py-3">
              <p className="text-[10px] uppercase tracking-wider text-bodyzero-muted">
                Saved entries
              </p>
              <p className="font-semibold text-sm mt-1">
                {savedDates.length} days
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* MAIN CALENDAR */}

      <Panel className="p-4 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-7">
          <div>
            <p className="text-xs text-bodyzero-muted font-medium">
              YOUR TRAINING HISTORY
            </p>
            <h2 className="text-2xl font-bold mt-1">
              {monthName}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onMonthChange(-1)}
              className="w-10 h-10 rounded-xl border border-bodyzero-border flex items-center justify-center hover:bg-bodyzero-bg transition"
              aria-label="Previous month"
            >
              <ChevronLeft size={19} />
            </button>

            <button
              type="button"
              onClick={() => onMonthChange(1)}
              className="w-10 h-10 rounded-xl border border-bodyzero-border flex items-center justify-center hover:bg-bodyzero-bg transition"
              aria-label="Next month"
            >
              <ChevronRight size={19} />
            </button>

            <button
              type="button"
              onClick={() => onMonthChange(
                (new Date().getFullYear() - year) * 12 +
                (new Date().getMonth() - monthIndex)
              )}
              className="px-4 h-10 rounded-xl bg-bodyzero-accent/10 text-bodyzero-accent-bright text-xs font-semibold hover:bg-bodyzero-accent/20 transition"
            >
              Today
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-3">
          {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((day) => (
            <div
              key={day}
              className="text-center text-[10px] sm:text-xs font-semibold text-bodyzero-muted py-3"
            >
              <span className="hidden sm:inline">{day}</span>
              <span className="sm:hidden">{day.slice(0, 3)}</span>
            </div>
          ))}

          {cells.map((day, index) => {
            if (!day) {
              return <div key={`empty-${index}`} />
            }

            const key = dateKey(new Date(year, monthIndex, day))
            const isToday = key === today
            const hasEntry = savedDates.includes(key)
            const hasSession = sessionDates.includes(key)

            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelect(key)}
                className={`group relative min-h-[65px] sm:min-h-[105px] rounded-xl sm:rounded-2xl border flex flex-col items-center justify-center gap-2 transition-all duration-200 hover:-translate-y-0.5 ${
                  isToday
                    ? 'border-bodyzero-accent bg-bodyzero-accent/10 shadow-sm'
                    : 'border-bodyzero-border/70 bg-bodyzero-card hover:border-bodyzero-accent/60 hover:bg-bodyzero-accent/5'
                }`}
              >
                {isToday && (
                  <span className="absolute top-1.5 sm:top-2 text-[8px] sm:text-[9px] uppercase tracking-wider font-bold text-bodyzero-accent-bright">
                    Today
                  </span>
                )}

                <span
                  className={`text-sm sm:text-lg font-semibold ${
                    isToday
                      ? 'text-bodyzero-accent-bright'
                      : 'text-bodyzero-text'
                  } ${isToday ? 'mt-3 sm:mt-4' : ''}`}
                >
                  {day}
                </span>

                <span className="flex items-center gap-1.5 h-2">
                  {hasEntry && (
                    <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-emerald-400" />
                  )}
                  {hasSession && (
                    <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-cyan-400" />
                  )}
                </span>

                <span className="absolute bottom-1.5 sm:bottom-2 text-[8px] sm:text-[9px] font-medium text-bodyzero-accent-bright opacity-0 group-hover:opacity-100 transition">
                  Open
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-bodyzero-border mt-6 pt-5">
          <span className="flex items-center gap-2 text-xs text-bodyzero-muted">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            Diary entry saved
          </span>

          <span className="flex items-center gap-2 text-xs text-bodyzero-muted">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
            Analysed session
          </span>

          <span className="flex items-center gap-2 text-xs text-bodyzero-muted">
            <span className="w-2.5 h-2.5 rounded-full bg-bodyzero-accent" />
            Today's date
          </span>
        </div>
      </Panel>

      {/* CALENDAR FOOTER */}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Panel className="flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-bodyzero-accent/10 flex items-center justify-center shrink-0">
            <NotebookPen className="text-bodyzero-accent-bright" size={21} />
          </div>
          <div>
            <p className="font-semibold text-sm">Your personal journal</p>
            <p className="text-xs text-bodyzero-muted mt-1">
              Record your practice experience and reflections.
            </p>
          </div>
        </Panel>

        <Panel className="flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-bodyzero-accent/10 flex items-center justify-center shrink-0">
            <ImageIcon className="text-bodyzero-accent-bright" size={21} />
          </div>
          <div>
            <p className="font-semibold text-sm">Remember every moment</p>
            <p className="text-xs text-bodyzero-muted mt-1">
              Add personal notes to your analysed practice images.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  )
}

export default function TrainingDiary() {
  const [selectedDate, setSelectedDate] = useState(null)
  const [month, setMonth] = useState(() => new Date())
  const [entry, setEntry] = useState({})
  const [savedDates, setSavedDates] = useState(() => getDiaryDates())

  const [sessions, setSessions] = useState([])
  const [sessionDetails, setSessionDetails] = useState(null)
  const [selectedFolder, setSelectedFolder] = useState('')
  const [token, setToken] = useState('')

  const [loadingSessions, setLoadingSessions] = useState(true)
  const [loadingImages, setLoadingImages] = useState(false)
  const [error, setError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')

  const dailyGoal = getDailyGoal(GOALS[0])
  const guidance = getGoalGuidance(entry.goal || dailyGoal.goal)

  const selectedSession = sessions.find(
    (session) => session.folder_name === selectedFolder
  )

  useEffect(() => {
    let live = true

    getSessions()
      .then(({ data }) => {
        if (!live) return

        const completed = (data || [])
          .filter((session) => session.status === 'done')
          .sort((a, b) =>
            String(b.processed || b.session_label || '').localeCompare(
              String(a.processed || a.session_label || '')
            )
          )

        setSessions(completed)
      })
      .catch((err) => {
        if (live) setError(errorText(err))
      })
      .finally(() => {
        if (live) setLoadingSessions(false)
      })

    return () => {
      live = false
    }
  }, [])

  const sessionDates = useMemo(
    () =>
      sessions
        .map((session) =>
          session.processed?.match(/\d{4}-\d{2}-\d{2}/)?.[0] ||
          session.session_label?.match(/\d{4}-\d{2}-\d{2}/)?.[0]
        )
        .filter(Boolean),
    [sessions]
  )

  const openDate = (key) => {
    setSelectedDate(key)
    setEntry(getDiaryEntry(key))
    setSaveMessage('')
    setError('')
    setSelectedFolder('')
    setSessionDetails(null)
    setToken('')
  }

  const backToCalendar = () => {
    setSelectedDate(null)
    setEntry({})
    setSaveMessage('')
    setError('')
  }

  const updateEntry = (updates) => {
    setEntry((current) => ({ ...current, ...updates }))
    setSaveMessage('')
  }

  const save = () => {
    if (!selectedDate) return

    const saved = saveDiaryEntry(selectedDate, entry)
    setEntry(saved)
    setSavedDates(getDiaryDates())
    setSaveMessage('Your diary entry has been saved successfully.')
  }

  const loadSession = async (folder) => {
    setSelectedFolder(folder)
    setSessionDetails(null)
    setToken('')
    setError('')

    if (!folder) return

    setLoadingImages(true)

    try {
      const [detail, media] = await Promise.all([
        getSession(folder),
        mediaToken(folder),
      ])

      setSessionDetails(detail.data)
      setToken(media)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setLoadingImages(false)
    }
  }

  const summary = sessionDetails?.summary || {}
  const durationMinutes = Number(
    summary.duration_min || selectedSession?.duration_min || 1
  )
  const minuteCount = Math.min(99, Math.max(1, Math.ceil(durationMinutes)))

  const imageNotes = entry.imageNotes || {}
  const goal = entry.goal || dailyGoal.goal

  const updateImageNote = (minute, note) => {
    const key = `${selectedFolder}:${minute}`

    updateEntry({
      imageNotes: {
        ...imageNotes,
        [key]: note,
      },
    })
  }

  // CALENDAR LANDING SCREEN
  if (!selectedDate) {
    return (
      <div className="w-full min-w-0 flex flex-col gap-5 pb-8">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 text-sm text-bodyzero-muted hover:text-bodyzero-accent-bright"
        >
          <ArrowLeft size={15} />
          Back to dashboard
        </Link>

        <Alert>{error}</Alert>

        <Calendar
          month={month}
          savedDates={savedDates}
          sessionDates={sessionDates}
          onSelect={openDate}
          onMonthChange={(amount) =>
            setMonth((current) =>
              new Date(
                current.getFullYear(),
                current.getMonth() + amount,
                1
              )
            )
          }
        />

        {loadingSessions && (
          <p className="text-xs text-bodyzero-muted flex items-center gap-2">
            <Loader2 size={14} className="animate-spin" />
            Checking your analysed sessions...
          </p>
        )}
      </div>
    )
  }

  // SELECTED DAY'S DIARY
  return (
    <div className="w-full min-w-0 flex flex-col gap-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={backToCalendar}
          className="inline-flex items-center gap-2 text-sm font-medium text-bodyzero-muted hover:text-bodyzero-accent-bright"
        >
          <ArrowLeft size={16} />
          Back to Calendar
        </button>

        <Link
          to="/dashboard"
          className="text-xs text-bodyzero-muted hover:text-bodyzero-accent-bright"
        >
          Dashboard
        </Link>
      </div>

      <header className="rounded-2xl border border-bodyzero-border bg-gradient-to-r from-bodyzero-accent/10 via-bodyzero-card to-bodyzero-tint/10 p-5 sm:p-6">
        <p className="text-xs uppercase tracking-[0.18em] text-bodyzero-accent-bright font-semibold">
          Your daily practice journal
        </p>

        <h1 className="text-2xl sm:text-3xl font-bold mt-2">
          {displayDate(selectedDate)}
        </h1>

        <p className="text-sm text-bodyzero-muted mt-2">
          Your goals, reflections and practice moments.
        </p>
      </header>

      <Alert>{error}</Alert>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-bodyzero-accent-bright">
            Daily entry
          </p>
          <h2 className="text-xl font-bold mt-1">Your practice record</h2>
        </div>

        <button
          type="button"
          onClick={save}
          className="inline-flex items-center gap-2 rounded-xl bg-bodyzero-accent text-bodyzero-accent-text px-4 py-2.5 text-sm font-semibold hover:opacity-90"
        >
          <Save size={16} />
          Save entry
        </button>
      </div>

      {saveMessage && (
        <p className="text-sm text-emerald-500">{saveMessage}</p>
      )}

      {/* 01 BEFORE PRACTICE */}

      <Panel>
        <Heading
          icon={Target}
          title="01 · Before Practice"
          subtitle="Set your focus and prepare mentally."
        />

        <label className="block">
          <span className="block text-sm font-semibold mb-2">
            Today's goal
          </span>
          <select
            value={goal}
            onChange={(e) => updateEntry({ goal: e.target.value })}
            className="w-full rounded-xl border border-bodyzero-border bg-bodyzero-bg text-bodyzero-text p-3 text-sm"
          >
            {GOALS.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </label>

        <p className="text-[11px] text-bodyzero-muted mt-2">
          {entry.goal
            ? 'Your selected goal for this date.'
            : selectedDate === today
              ? 'Suggested by BodyZero. You can change it.'
              : 'Choose a goal for this date.'}
        </p>

        <div className="border-t border-bodyzero-border mt-5 pt-5">
          <div className="flex items-center gap-2 mb-3">
            <Lightbulb size={18} className="text-bodyzero-accent-bright" />
            <h3 className="text-sm font-semibold">Today's visualisation</h3>
          </div>

          <p className="text-sm leading-relaxed text-bodyzero-muted mb-4">
            {guidance.visualisation}
          </p>

          <TextField
            label="Personal visualisation notes"
            value={entry.visualisation || ''}
            onChange={(value) => updateEntry({ visualisation: value })}
            placeholder="Write what you want to picture before practice..."
            rows={3}
          />
        </div>
      </Panel>

      {/* 02 AFTER PRACTICE */}

      <Panel>
        <Heading
          icon={NotebookPen}
          title="02 · After Practice — My Thoughts"
          subtitle="Reflect on how your practice went."
        />

        <div className="space-y-4">
          <TextField
            label="How did today's practice go?"
            value={entry.practiceThoughts || ''}
            onChange={(value) => updateEntry({ practiceThoughts: value })}
            placeholder="Describe how the practice felt..."
          />

          <TextField
            label="What felt good?"
            value={entry.whatWentWell || ''}
            onChange={(value) => updateEntry({ whatWentWell: value })}
            placeholder="What went well today?"
            rows={3}
          />

          <TextField
            label="What was difficult or needs improvement?"
            value={entry.improvements || ''}
            onChange={(value) => updateEntry({ improvements: value })}
            placeholder="What would you like to work on next time?"
            rows={3}
          />
        </div>
      </Panel>

      {/* 03 COACH'S SUGGESTIONS */}

      <Panel>
        <Heading
          icon={MessageCircle}
          title="03 · Coach's Suggestions / Talk"
          subtitle="Coach feedback and suggestions for the next practice."
        />

        <div className="rounded-xl bg-bodyzero-accent/5 border border-bodyzero-border p-3 mb-4">
          <p className="text-xs font-semibold text-bodyzero-accent-bright mb-2">
            Practice guidance
          </p>
          <p className="text-sm leading-relaxed">
            {guidance.suggestion}
          </p>
        </div>

        <div className="space-y-4">
          <TextField
            label="Coach's feedback / discussion notes"
            value={entry.coachNotes || ''}
            onChange={(value) => updateEntry({ coachNotes: value })}
            placeholder="Coach's comments and discussion notes..."
            rows={4}
          />

          <TextField
            label="Suggestions for the next practice"
            value={entry.coachSuggestion || ''}
            onChange={(value) => updateEntry({ coachSuggestion: value })}
            placeholder="What should be the focus next time?"
            rows={3}
          />
        </div>

        <p className="text-[11px] text-bodyzero-muted mt-3">
          The initial suggestion is general BodyZero guidance, not a
          coach-authored comment.
        </p>
      </Panel>

      {/* PRACTICE MOMENTS */}

      <Panel>
        <Heading
          icon={ImageIcon}
          title="Practice Moments"
          subtitle="Add notes to the actual minute images from an analysed session."
        />

        {loadingSessions ? (
          <div className="flex items-center gap-2 text-sm text-bodyzero-muted py-4">
            <Loader2 size={17} className="animate-spin" />
            Loading your analysed sessions...
          </div>
        ) : sessions.length === 0 ? (
          <p className="text-sm text-bodyzero-muted">
            No completed analysed sessions are available yet.
          </p>
        ) : (
          <>
            <label className="block">
              <span className="block text-sm font-medium mb-2">
                Choose an analysed session
              </span>
              <select
                value={selectedFolder}
                onChange={(e) => loadSession(e.target.value)}
                className="w-full rounded-xl border border-bodyzero-border bg-bodyzero-bg text-bodyzero-text p-3 text-sm"
              >
                <option value="">Select a session...</option>
                {sessions.map((session) => (
                  <option
                    key={session.folder_name}
                    value={session.folder_name}
                  >
                    {session.session_label || session.folder_name}
                  </option>
                ))}
              </select>
            </label>

            {selectedSession && (
              <div className="flex items-center gap-2 text-xs text-bodyzero-muted mt-3">
                <Clock size={14} />
                {selectedSession.session_label}
              </div>
            )}

            {loadingImages && (
              <div className="flex items-center gap-2 text-sm text-bodyzero-muted py-5">
                <Loader2 size={17} className="animate-spin" />
                Loading session images...
              </div>
            )}

            {token && sessionDetails && (
              <div className="space-y-4 mt-5">
                {Array.from(
                  { length: minuteCount },
                  (_, i) => i + 1
                ).map((minute) => {
                  const key = `${selectedFolder}:${minute}`
                  const src = mediaUrl(
                    selectedFolder,
                    token,
                    minuteFile(minute)
                  )

                  return (
                    <div
                      key={key}
                      className="rounded-xl border border-bodyzero-border overflow-hidden"
                    >
                      <div className="flex items-center justify-between gap-3 p-3 bg-bodyzero-bg">
                        <div>
                          <p className="text-sm font-semibold">
                            Minute {pad(minute)}
                          </p>
                          <p className="text-xs text-bodyzero-muted">
                            {Math.floor((minute - 1) / 60)}:
                            {pad((minute - 1) % 60)} onwards
                          </p>
                        </div>
                        <ImageIcon
                          size={17}
                          className="text-bodyzero-accent-bright"
                        />
                      </div>

                      <div className="p-3 grid sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-3">
                        <div className="min-h-36 rounded-lg bg-white flex items-center justify-center overflow-hidden">
                          <img
                            src={src}
                            alt={`BodyZero posture image for minute ${minute}`}
                            loading="lazy"
                            className="w-full max-h-64 object-contain"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none'
                            }}
                          />
                        </div>

                        <label className="block">
                          <span className="block text-xs font-semibold mb-2">
                            My note for this moment
                          </span>
                          <textarea
                            value={imageNotes[key] || ''}
                            onChange={(e) =>
                              updateImageNote(minute, e.target.value)
                            }
                            rows={5}
                            placeholder="What did you notice in this image? What would you like to remember?"
                            className="w-full h-full min-h-32 rounded-lg border border-bodyzero-border bg-bodyzero-bg text-bodyzero-text p-3 text-sm resize-y focus:outline-none focus:border-bodyzero-accent"
                          />
                        </label>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}
      </Panel>

      {/* BOTTOM ACTIONS */}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={backToCalendar}
          className="inline-flex items-center gap-2 rounded-xl border border-bodyzero-border px-4 py-3 text-sm font-medium hover:bg-bodyzero-bg"
        >
          <ArrowLeft size={16} />
          Back to Calendar
        </button>

        <button
          type="button"
          onClick={save}
          className="inline-flex items-center gap-2 rounded-xl bg-bodyzero-accent text-bodyzero-accent-text px-5 py-3 text-sm font-semibold hover:opacity-90"
        >
          <Save size={16} />
          Save this day's diary
        </button>
      </div>
    </div>
  )
}
