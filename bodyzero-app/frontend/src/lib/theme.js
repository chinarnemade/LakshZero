
const HEX = /^#[0-9A-Fa-f]{6}$/

export const DEFAULT_THEME = {
  colour: '#2563EB',
  mode: 'light',
}

const STORAGE_PREFIX = 'bodyzero-theme-user-'

// --------------------------------------------------
// COLOUR UTILITIES
// --------------------------------------------------

const clamp = (value, min = 0, max = 255) =>
  Math.min(max, Math.max(min, value))

function normaliseHex(value) {
  return typeof value === 'string' && HEX.test(value)
    ? value.toUpperCase()
    : DEFAULT_THEME.colour
}

function rgb(hex) {
  const value = normaliseHex(hex)

  return [
    parseInt(value.slice(1, 3), 16),
    parseInt(value.slice(3, 5), 16),
    parseInt(value.slice(5, 7), 16),
  ]
}

function toHex(values) {
  return (
    '#' +
    values
      .map(value =>
        Math.round(clamp(value))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
      .toUpperCase()
  )
}

function mix(a, b, amount) {
  const first = rgb(a)
  const second = rgb(b)

  return toHex(
    first.map((value, index) =>
      value + (second[index] - value) * amount
    )
  )
}

function luminance(hex) {
  const channels = rgb(hex).map(value => {
    const c = value / 255

    return c <= 0.04045
      ? c / 12.92
      : ((c + 0.055) / 1.055) ** 2.4
  })

  return (
    channels[0] * 0.2126 +
    channels[1] * 0.7152 +
    channels[2] * 0.0722
  )
}

export function contrastRatio(a, b) {
  const values = [luminance(a), luminance(b)]
    .sort((x, y) => y - x)

  return (values[0] + 0.05) / (values[1] + 0.05)
}

function readableText(background) {
  return contrastRatio(background, '#FFFFFF') >=
    contrastRatio(background, '#111827')
    ? '#FFFFFF'
    : '#111827'
}

function toCssRgb(hex) {
  return rgb(hex).join(' ')
}

// --------------------------------------------------
// GENERATE A COMPLETE THEME
// --------------------------------------------------

export function generatePalette(colour, mode = 'light') {
  const primary = normaliseHex(colour)
  const light = mode === 'light'

  // The same chosen colour creates all theme shades.
  const shades = {
    50: mix(primary, '#FFFFFF', 0.94),
    100: mix(primary, '#FFFFFF', 0.86),
    200: mix(primary, '#FFFFFF', 0.70),
    300: mix(primary, '#FFFFFF', 0.48),
    400: mix(primary, '#FFFFFF', 0.24),
    500: primary,
    600: mix(primary, '#000000', 0.16),
    700: mix(primary, '#000000', 0.32),
    800: mix(primary, '#000000', 0.48),
    900: mix(primary, '#000000', 0.65),
    950: mix(primary, '#000000', 0.80),
  }

  let values

  if (light) {
    values = {
      bg: mix('#FFFFFF', shades[50], 0.32),
      sidebar: mix('#FFFFFF', shades[100], 0.25),
      card: '#FFFFFF',
      card2: shades[50],
      border: mix('#E5E7EB', shades[200], 0.35),

      text: '#172033',
      muted: '#647084',

      accent: shades[700],
      'accent-bright': shades[600],
      'accent-2': shades[500],
      'accent-3': shades[300],
      tint: shades[100],

      'accent-soft': shades[50],
      'accent-hover': shades[800],
      'accent-text': readableText(shades[700]),

      surface: '#FFFFFF',
      'surface-raised': shades[50],
      'surface-sunken': shades[100],
    }
  } else {
    values = {
      bg: mix('#10131B', shades[950], 0.28),
      sidebar: mix('#090D16', shades[950], 0.24),
      card: mix('#1B202B', shades[900], 0.18),
      card2: mix('#242B38', shades[800], 0.20),
      border: mix('#343B49', shades[800], 0.22),

      text: '#F4F6FB',
      muted: '#A7B0C0',

      accent: shades[400],
      'accent-bright': shades[300],
      'accent-2': shades[500],
      'accent-3': shades[600],
      tint: mix(shades[900], '#FFFFFF', 0.12),

      'accent-soft': mix(shades[900], '#FFFFFF', 0.12),
      'accent-hover': shades[200],
      'accent-text': readableText(shades[400]),

      surface: mix('#1B202B', shades[900], 0.18),
      'surface-raised': mix('#242B38', shades[800], 0.20),
      'surface-sunken': mix('#10131B', shades[950], 0.28),
    }
  }

  return {
    ...shades,
    ...values,
    primary,
    mode,
  }
}

// --------------------------------------------------
// CSS VARIABLE MAPPING
// --------------------------------------------------

export function themeVars(
  colour = DEFAULT_THEME.colour,
  mode = DEFAULT_THEME.mode
) {
  const palette = generatePalette(colour, mode)

  const variables = {
    '--bz-bg': palette.bg,
    '--bz-sidebar': palette.sidebar,
    '--bz-card': palette.card,
    '--bz-card-2': palette.card2,
    '--bz-border': palette.border,

    '--bz-text': palette.text,
    '--bz-muted': palette.muted,

    '--bz-accent': palette.accent,
    '--bz-accent-bright': palette['accent-bright'],
    '--bz-accent-2': palette['accent-2'],
    '--bz-accent-3': palette['accent-3'],
    '--bz-tint': palette.tint,
    '--bz-accent-text': palette['accent-text'],

    '--bz-accent-soft': palette['accent-soft'],
    '--bz-accent-hover': palette['accent-hover'],

    '--bz-surface': palette.surface,
    '--bz-surface-raised': palette['surface-raised'],
    '--bz-surface-sunken': palette['surface-sunken'],

    // Keep older gear variables available for components
    // that may still reference them.
    '--bz-gear-1': palette.primary,
    '--bz-gear-2': palette[300],
    '--bz-gear-3': palette[600],
    '--bz-gear-4': palette[800],
  }

  Object.entries(palette)
    .filter(([key]) => /^\d{2,3}$/.test(key))
    .forEach(([key, value]) => {
      variables[`--bz-${key}`] = value
    })

  return Object.fromEntries(
    Object.entries(variables).map(([key, value]) => [
      key,
      toCssRgb(value),
    ])
  )
}

// --------------------------------------------------
// USER-SPECIFIC PREFERENCES
// --------------------------------------------------

function userKey(me) {
  const id = me?.user?.id ?? me?.id ?? me?.user?.email

  return id == null ? null : `${STORAGE_PREFIX}${id}`
}

export function getThemeFor(me) {
  const key = userKey(me)

  if (!key) return { ...DEFAULT_THEME }

  try {
    const saved = JSON.parse(localStorage.getItem(key))

    if (!saved || typeof saved !== 'object') {
      return { ...DEFAULT_THEME }
    }

    return {
      colour: normaliseHex(saved.colour),
      mode: ['light', 'dark'].includes(saved.mode)
        ? saved.mode
        : DEFAULT_THEME.mode,
    }
  } catch {
    return { ...DEFAULT_THEME }
  }
}

// --------------------------------------------------
// APPLY AND SAVE
// --------------------------------------------------

export function applyTheme({
  colour = DEFAULT_THEME.colour,
  mode = DEFAULT_THEME.mode,
} = {}) {
  if (typeof document === 'undefined') return

  const safeColour = normaliseHex(colour)
  const safeMode = mode === 'dark' ? 'dark' : 'light'
  const root = document.documentElement

  root.classList.toggle('light', safeMode === 'light')
  root.classList.toggle('dark', safeMode === 'dark')
  root.style.colorScheme = safeMode

  Object.entries(themeVars(safeColour, safeMode)).forEach(
    ([key, value]) => {
      root.style.setProperty(key, value)
    }
  )
}

export function saveThemeFor(me, preferences) {
  const key = userKey(me)

  if (!key) {
    throw new Error('Unable to identify the current user.')
  }

  const safePreferences = {
    colour: normaliseHex(preferences.colour),
    mode: preferences.mode === 'dark' ? 'dark' : 'light',
  }

  localStorage.setItem(key, JSON.stringify(safePreferences))
  applyTheme(safePreferences)

  return safePreferences
}

export function resetThemeFor(me) {
  const key = userKey(me)

  if (key) localStorage.removeItem(key)

  applyTheme(DEFAULT_THEME)
}

// Give the application a valid default palette before user preferences load.
if (typeof document !== 'undefined') {
  applyTheme(DEFAULT_THEME)
}
