
const STORAGE_KEY = 'bodyzero-daily-diary'

export const GOALS = [
  'Focus on consistent posture',
  'Focus on head position',
  'Focus on spine alignment',
  'Focus on balance',
  'Focus on a stable stance',
  'Focus on controlled movement',
  'Focus on breathing and relaxation',
]

const todayKey = () => {
  const d = new Date()
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}

function readStore() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
  } catch {
    return {}
  }
}

function writeStore(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}

export function getDailyGoal(fallback = GOALS[0]) {
  const entry = readStore()[todayKey()]

  if (entry?.goal) {
    return {
      goal: entry.goal,
      source: entry.goalSource || 'manual',
    }
  }

  return { goal: fallback, source: 'bodyzero' }
}

export function saveDailyGoal(goal) {
  const date = todayKey()
  const store = readStore()
  const entry = store[date] || {}

  store[date] = {
    ...entry,
    goal,
    goalSource: 'manual',
  }

  writeStore(store)

  return { goal, source: 'manual' }
}

export function recommendDailyGoal(summary = {}) {
  const text = [
    summary.summary_text,
    summary.summary,
    summary.recommendation,
    summary.insights,
  ]
    .flat()
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  if (/head|neck|forward head/.test(text)) {
    return 'Focus on head position'
  }

  if (/trunk|spine|lean|upper body/.test(text)) {
    return 'Focus on spine alignment'
  }

  if (/sway|balance|stability/.test(text)) {
    return 'Focus on balance'
  }

  if (/stance|hip|position/.test(text)) {
    return 'Focus on a stable stance'
  }

  return GOALS[0]
}

export function getGoalGuidance(goal = GOALS[0]) {
  const guidance = {
    'Focus on consistent posture': {
      visualisation:
        'Picture yourself returning to the same comfortable posture each time you prepare to shoot. Imagine repeating your setup calmly and consistently from one hold to the next.',
      suggestion:
        'Practise repeating a comfortable position from one hold to the next. Consistency matters more than forcing yourself to stay completely still.',
    },

    'Focus on head position': {
      visualisation:
        'Picture yourself maintaining a comfortable, steady head position throughout your shooting sequence. Imagine setting your head position calmly before each hold.',
      suggestion:
        'Pay attention to your head position during setup and aiming. Practise returning to a comfortable, repeatable position without forcing your neck.',
    },

    'Focus on spine alignment': {
      visualisation:
        'Imagine your upper body settling into a comfortable, balanced alignment. Picture maintaining that position throughout each hold.',
      suggestion:
        'Practise finding a comfortable upper-body position before each shot. Avoid forcing a rigid posture; focus on repeatability.',
    },

    'Focus on balance': {
      visualisation:
        'Picture yourself standing comfortably with your weight balanced and your movements controlled as you prepare to shoot.',
      suggestion:
        'Notice how your body settles before each hold. Practise making small, controlled adjustments rather than sudden movements.',
    },

    'Focus on a stable stance': {
      visualisation:
        'Imagine setting your feet and body position comfortably before each shot, then maintaining a repeatable stance.',
      suggestion:
        'Take a moment to establish your stance before beginning each hold. Focus on a comfortable position that you can repeat.',
    },

    'Focus on controlled movement': {
      visualisation:
        'Picture your movements becoming calm and deliberate as you move into your shooting position.',
      suggestion:
        'Practise moving into your setup smoothly. Notice unnecessary movements and work towards a controlled, repeatable routine.',
    },

    'Focus on breathing and relaxation': {
      visualisation:
        'Imagine breathing calmly as you prepare for each shot, allowing your body to settle into a comfortable position.',
      suggestion:
        'Include a comfortable breathing routine in your preparation. Avoid holding unnecessary tension while settling into position.',
    },
  }

  return guidance[goal] || guidance[GOALS[0]]
}

export function getDiaryEntry(date) {
  return readStore()[date] || {}
}

export function saveDiaryEntry(date, updates) {
  const store = readStore()
  const previous = store[date] || {}

  store[date] = {
    ...previous,
    ...updates,
    updatedAt: new Date().toISOString(),
  }

  writeStore(store)
  return store[date]
}

export function getDiaryDates() {
  return Object.keys(readStore())
}
