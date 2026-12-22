
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Plus,
  RotateCcw,
  Check,
  Palette,
  Shirt,
  PersonStanding,
} from 'lucide-react'

import Button from './ui/Button'
import { themeVars, accentOf } from '../lib/theme'

const HEX = /^#[0-9A-Fa-f]{6}$/

const PRESETS = [
  '#FFFFFF', '#171717', '#1E3A8A', '#B91C1C',
  '#6A5ACD', '#0F766E', '#F59E0B', '#9CA3AF',
  '#DB2777', '#15803D', '#38BDF8', '#7C2D12',
]

const DEFAULT_GEAR = {
  jacket_body: '#F2F2F5',
  jacket_left_panel: '#1E3A8A',
  jacket_right_panel: '#F2F2F5',
  jacket_left_sleeve: '#171717',
  jacket_right_sleeve: '#171717',
  jacket_left_shoulder: '#1E3A8A',
  jacket_right_shoulder: '#1E3A8A',
  jacket_collar: '#171717',
  jacket_cuffs: '#171717',
  jacket_pocket: '#1E3A8A',

  trousers_waistband: '#171717',
  trousers_left_leg: '#F2F2F5',
  trousers_right_leg: '#F2F2F5',
  trousers_left_panel: '#1E3A8A',
  trousers_right_panel: '#1E3A8A',
  trousers_left_knee: '#171717',
  trousers_right_knee: '#171717',
  trousers_cuffs: '#171717',
}

const JACKET_PARTS = [
  ['jacket_body', 'Main body', 'Central jacket panel'],
  ['jacket_left_panel', 'Left front panel', 'Front panel'],
  ['jacket_right_panel', 'Right front panel', 'Front panel'],
  ['jacket_left_sleeve', 'Left sleeve', 'Sleeve'],
  ['jacket_right_sleeve', 'Right sleeve', 'Sleeve'],
  ['jacket_left_shoulder', 'Left shoulder', 'Shoulder panel'],
  ['jacket_right_shoulder', 'Right shoulder', 'Shoulder panel'],
  ['jacket_collar', 'Collar', 'Neck section'],
  ['jacket_cuffs', 'Cuffs', 'Sleeve ends'],
  ['jacket_pocket', 'Pocket', 'Front pocket'],
]

const TROUSER_PARTS = [
  ['trousers_waistband', 'Waistband', 'Upper waist section'],
  ['trousers_left_leg', 'Left leg', 'Main fabric'],
  ['trousers_right_leg', 'Right leg', 'Main fabric'],
  ['trousers_left_panel', 'Left side panel', 'Side reinforcement'],
  ['trousers_right_panel', 'Right side panel', 'Side reinforcement'],
  ['trousers_left_knee', 'Left knee patch', 'Knee reinforcement'],
  ['trousers_right_knee', 'Right knee patch', 'Knee reinforcement'],
  ['trousers_cuffs', 'Lower cuffs', 'Ankle section'],
]

function normaliseGear(initial) {
  let source = initial

  if (typeof source === 'string') {
    try {
      source = JSON.parse(source)
    } catch {
      source = null
    }
  }

  if (!source || typeof source !== 'object') {
    return { ...DEFAULT_GEAR }
  }

  // Support the older three-colour format.
  if (source.main) {
    return {
      ...DEFAULT_GEAR,
      jacket_body: source.main,
      jacket_left_panel: source.second || DEFAULT_GEAR.jacket_left_panel,
      jacket_right_panel: source.main,
      jacket_left_sleeve: source.second || DEFAULT_GEAR.jacket_left_sleeve,
      jacket_right_sleeve: source.second || DEFAULT_GEAR.jacket_right_sleeve,
      jacket_collar: source.third || source.second || DEFAULT_GEAR.jacket_collar,
      trousers_left_leg: source.main,
      trousers_right_leg: source.main,
      trousers_left_panel: source.second || DEFAULT_GEAR.trousers_left_panel,
      trousers_right_panel: source.second || DEFAULT_GEAR.trousers_right_panel,
    }
  }

  return {
    ...DEFAULT_GEAR,
    ...source,
    jacket_body: source.jacket_body || source.jacket_front || DEFAULT_GEAR.jacket_body,
    jacket_left_panel: source.jacket_left_panel || source.jacket_side || DEFAULT_GEAR.jacket_left_panel,
    jacket_right_panel: source.jacket_right_panel || source.jacket_front || DEFAULT_GEAR.jacket_right_panel,
  }
}

// --------------------------------------------------
// COLOUR CONVERSION
// --------------------------------------------------

const toHex = (h, s, v) => {
  const f = n => {
    const k = (n + h / 60) % 6
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
  }

  return '#' + [5, 3, 1]
    .map(n => Math.round(f(n) * 255).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
}

const toHsv = value => {
  const [r, g, b] = [1, 3, 5].map(
    i => parseInt(value.slice(i, i + 2), 16) / 255
  )

  const v = Math.max(r, g, b)
  const d = v - Math.min(r, g, b)

  const h = d === 0
    ? 0
    : v === r
      ? ((g - b) / d) % 6
      : v === g
        ? (b - r) / d + 2
        : (r - g) / d + 4

  return [(h * 60 + 360) % 360, v ? d / v : 0, v]
}

// --------------------------------------------------
// COLOUR WHEEL
// --------------------------------------------------

function ColourWheel({ value, onChange }) {
  const ref = useRef(null)
  const [h, s, v] = toHsv(value)

  const pick = e => {
    if (!ref.current) return

    const rect = ref.current.getBoundingClientRect()
    const x = e.clientX - rect.left - rect.width / 2
    const y = e.clientY - rect.top - rect.height / 2

    const hue = (Math.atan2(y, x) * 180 / Math.PI + 450) % 360
    const saturation = Math.min(1, Math.hypot(x, y) / (rect.width / 2))

    onChange(toHex(hue, saturation, v || 1))
  }

  const pointerAngle = (h - 90) * Math.PI / 180

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        ref={ref}
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId)
          pick(e)
        }}
        onPointerMove={e => {
          if (e.buttons === 1) pick(e)
        }}
        role="application"
        aria-label="Colour wheel"
        className="relative h-44 w-44 rounded-full cursor-crosshair touch-none"
        style={{
          background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)',
          filter: `brightness(${0.25 + 0.75 * v})`,
        }}
      >
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background: 'radial-gradient(circle, white 0%, transparent 72%)',
          }}
        />

        <span
          className="absolute h-5 w-5 -ml-2.5 -mt-2.5 rounded-full border-2 border-white shadow-lg ring-2 ring-black/30"
          style={{
            left: `${50 + 50 * s * Math.cos(pointerAngle)}%`,
            top: `${50 + 50 * s * Math.sin(pointerAngle)}%`,
            background: value,
          }}
        />
      </div>

      <label className="flex w-48 items-center gap-3 text-xs text-bodyzero-muted">
        <span>Brightness</span>
        <input
          type="range"
          min="0"
          max="100"
          value={Math.round(v * 100)}
          onChange={e => onChange(toHex(h, s, Number(e.target.value) / 100))}
          className="flex-1 accent-bodyzero-accent"
        />
      </label>
    </div>
  )
}

// --------------------------------------------------
// GARMENT PARTS
// --------------------------------------------------

function TechnicalPart({ part, gear, selected, onSelect }) {
  const [key, label, d, extra] = part

  return (
    <path
      d={d}
      fill={gear[key]}
      stroke={selected ? '#38BDF8' : '#8994A8'}
      strokeWidth={selected ? 3 : 1.5}
      strokeLinejoin="round"
      className="cursor-pointer transition-all hover:brightness-125"
      onClick={() => onSelect(key)}
      role="button"
      tabIndex={0}
      aria-label={`Change ${label} colour`}
      aria-pressed={selected}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect(key)
        }
      }}
    >
      <title>{label}{extra ? ` — ${extra}` : ''}</title>
    </path>
  )
}

const JACKET_SHAPES = [
  ['jacket_body', 'Main body', 'M76 65 L100 78 L124 65 L137 204 L63 204 Z'],
  ['jacket_left_panel', 'Left front panel', 'M77 69 L100 80 L100 204 L63 204 L68 112 Z'],
  ['jacket_right_panel', 'Right front panel', 'M100 80 L123 69 L132 112 L137 204 L100 204 Z'],
  ['jacket_left_sleeve', 'Left sleeve', 'M63 78 L45 86 L17 191 L36 201 L67 122 Z'],
  ['jacket_right_sleeve', 'Right sleeve', 'M137 78 L155 86 L183 191 L164 201 L133 122 Z'],
  ['jacket_left_shoulder', 'Left shoulder', 'M76 65 L61 78 L69 111 L92 91 Z'],
  ['jacket_right_shoulder', 'Right shoulder', 'M124 65 L139 78 L131 111 L108 91 Z'],
  ['jacket_collar', 'Collar', 'M81 49 L119 49 L124 65 L100 80 L76 65 Z'],
  ['jacket_cuffs', 'Cuffs', 'M17 191 L36 201 L32 220 L12 211 Z M164 201 L183 191 L188 211 L168 220 Z'],
  ['jacket_pocket', 'Pocket', 'M108 151 L128 151 L126 174 L108 174 Z'],
]

const TROUSER_SHAPES = [
  ['trousers_waistband', 'Waistband', 'M55 45 L145 45 L151 82 L49 82 Z'],
  ['trousers_left_leg', 'Left leg', 'M49 82 L99 82 L94 355 L53 355 L42 190 Z'],
  ['trousers_right_leg', 'Right leg', 'M101 82 L151 82 L158 190 L147 355 L106 355 Z'],
  ['trousers_left_panel', 'Left side panel', 'M49 85 L63 85 L57 343 L44 343 L42 190 Z'],
  ['trousers_right_panel', 'Right side panel', 'M137 85 L151 85 L158 190 L156 343 L143 343 Z'],
  ['trousers_left_knee', 'Left knee patch', 'M51 220 L94 220 L92 276 L50 276 Z'],
  ['trousers_right_knee', 'Right knee patch', 'M106 220 L149 220 L150 276 L108 276 Z'],
  ['trousers_cuffs', 'Lower cuffs', 'M53 337 L94 337 L94 355 L53 355 Z M106 337 L147 337 L147 355 L106 355 Z'],
]

function GarmentIllustration({
  type,
  gear,
  selected,
  onSelect,
  compact = false,
}) {
  const shapes = type === 'jacket' ? JACKET_SHAPES : TROUSER_SHAPES

  return (
    <div
      className={`relative flex items-center justify-center rounded-2xl border border-bodyzero-border bg-bodyzero-sidebar/70 ${
        compact ? 'p-2' : 'min-h-[330px] p-5'
      }`}
    >
      <div className="absolute left-4 top-4 text-[10px] font-semibold uppercase tracking-[0.22em] text-bodyzero-muted">
        Technical front view
      </div>

      <svg
        viewBox={type === 'jacket' ? '0 0 200 240' : '0 0 200 390'}
        className={
          compact
            ? 'h-28 w-20'
            : type === 'jacket'
              ? 'h-[300px] w-full max-w-[260px]'
              : 'h-[330px] w-full max-w-[230px]'
        }
        aria-label={`${type} colour editor illustration`}
      >
        {type === 'jacket' && (
          <>
            <path
              d="M76 65 L100 78 L124 65 L137 204 L63 204 Z"
              fill="none"
              stroke="#94A3B8"
              strokeWidth="2"
              strokeDasharray="4 4"
            />
            <path
              d="M100 80 L100 203"
              stroke="#D5DFEA"
              strokeWidth="1.5"
              strokeDasharray="3 4"
            />
          </>
        )}

        {type === 'trousers' && (
          <>
            <path
              d="M100 80 L100 350"
              stroke="#D5DFEA"
              strokeWidth="1.5"
              strokeDasharray="3 4"
            />
            <path
              d="M50 82 L150 82"
              stroke="#D5DFEA"
              strokeWidth="1"
            />
          </>
        )}

        {shapes.map(shape => (
          <TechnicalPart
            key={shape[0]}
            part={shape}
            gear={gear}
            selected={selected === shape[0]}
            onSelect={onSelect}
          />
        ))}

        <path
          d={
            type === 'jacket'
              ? 'M100 80 L100 204 M76 65 L100 80 L124 65'
              : 'M49 82 L151 82 M100 82 L100 355'
          }
          fill="none"
          stroke="#CBD5E1"
          strokeWidth="1.2"
          opacity=".65"
          pointerEvents="none"
        />

        <text
          x="100"
          y={type === 'jacket' ? '232' : '380'}
          textAnchor="middle"
          fill="#94A3B8"
          fontSize="7"
          letterSpacing="2"
        >
          BODYZERO / TECHNICAL VIEW
        </text>
      </svg>

      {!compact && (
        <div className="absolute bottom-3 right-4 flex items-center gap-2 text-[10px] text-bodyzero-muted">
          <span className="h-2 w-2 rounded-full bg-sky-400" />
          Select a component to edit
        </div>
      )}
    </div>
  )
}

// --------------------------------------------------
// LIVE THEME PREVIEW
// --------------------------------------------------

function ThemePreview({ gear, light }) {
  const vars = useMemo(
    () => themeVars(gear, light),
    [gear, light]
  )

  const palette = accentOf(gear)
  const colour = name => `rgb(${vars[`--bz-${name}`]})`

  return (
    <div
      style={vars}
      className="rounded-xl border border-bodyzero-border bg-bodyzero-bg p-4 text-bodyzero-text"
    >
      <div className="mb-3 flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold">Your live theme</p>
          <p className="text-xs text-bodyzero-muted">
            Generated from your gear colours
          </p>
        </div>

        <span
          className="h-5 w-5 rounded-full border border-bodyzero-border"
          style={{ background: palette.primary }}
        />
      </div>

      <div className="flex gap-2">
        <div
          className="w-16 shrink-0 rounded-lg p-2"
          style={{ background: colour('sidebar') }}
        >
          <div
            className="mb-3 h-2 w-8 rounded"
            style={{ background: colour('accent') }}
          />
          {[1, 2, 3].map(n => (
            <div
              key={n}
              className="mb-2 h-1 rounded"
              style={{
                background: colour('muted'),
                opacity: 0.45,
              }}
            />
          ))}
        </div>

        <div
          className="min-w-0 flex-1 rounded-lg border p-3"
          style={{
            background: colour('card'),
            borderColor: colour('border'),
          }}
        >
          <div
            className="mb-3 h-2 w-2/3 rounded"
            style={{ background: colour('text'), opacity: 0.65 }}
          />

          <div className="flex h-12 items-end gap-1">
            {palette.colours.slice(0, 5).map((c, i) => (
              <div
                key={`${c}-${i}`}
                className="flex-1 rounded-t"
                style={{
                  height: `${45 + i * 10}%`,
                  background: c,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {palette.colours.map((c, i) => (
          <span
            key={`${c}-${i}`}
            className="h-5 w-5 rounded-full border border-bodyzero-border"
            title={c}
            style={{ background: c }}
          />
        ))}
      </div>
    </div>
  )
}

// --------------------------------------------------
// MAIN GEAR EDITOR
// --------------------------------------------------

export default function GearEditor({
  initial,
  light,
  onApply,
  onPreview,
  busy,
  children,
}) {
  const [gear, setGear] = useState(() => normaliseGear(initial))
  const [activeTab, setActiveTab] = useState('jacket')
  const [selected, setSelected] = useState('jacket_body')
  const [hexText, setHexText] = useState(
    () => normaliseGear(initial).jacket_body
  )

  // Keep the editor in sync when Settings loads saved gear.
  useEffect(() => {
    const next = normaliseGear(initial)
    setGear(next)
    setHexText(next[selected] || next.jacket_body)
  }, [initial])

  const parts = activeTab === 'jacket'
    ? JACKET_PARTS
    : TROUSER_PARTS

  const selectedPart =
    parts.find(([key]) => key === selected) || parts[0]

  const selectedColour = gear[selected] || '#FFFFFF'

  const selectPart = key => {
    setSelected(key)
    setHexText(gear[key] || '#FFFFFF')
  }

  const updateColour = value => {
    setHexText(value)

    if (!HEX.test(value)) return

    const next = {
      ...gear,
      [selected]: value.toUpperCase(),
    }

    setGear(next)
    onPreview?.(next)
  }

  const changeTab = tab => {
    setActiveTab(tab)
    selectPart(
      tab === 'jacket'
        ? 'jacket_body'
        : 'trousers_left_leg'
    )
  }

  const reset = () => {
    const next = { ...DEFAULT_GEAR }

    setGear(next)
    setHexText(next[selected])
    onPreview?.(next)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-bodyzero-text">
            Personalise your shooting gear
          </h3>
          <p className="mt-1 text-sm text-bodyzero-muted">
            Select a garment, then click any section to customise its colour.
          </p>
        </div>

        <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-bodyzero-border px-3 py-1.5 text-xs text-bodyzero-muted">
          <Palette size={13} />
          Live customisation
        </span>
      </div>

      {/* GARMENT TABS */}
      <div className="grid grid-cols-2 rounded-xl border border-bodyzero-border bg-bodyzero-sidebar p-1">
        <button
          type="button"
          onClick={() => changeTab('jacket')}
          aria-pressed={activeTab === 'jacket'}
          className={`flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-medium transition ${
            activeTab === 'jacket'
              ? 'shadow-lg'
              : 'text-bodyzero-muted hover:text-bodyzero-text'
          }`}
          style={activeTab === 'jacket' ? {
            backgroundColor: 'rgb(var(--bz-accent))',
            color: 'rgb(var(--bz-accent-text, 255 255 255))',
          } : undefined}
        >
          <Shirt size={17} />
          Jacket
        </button>

        <button
          type="button"
          onClick={() => changeTab('trousers')}
          aria-pressed={activeTab === 'trousers'}
          className={`flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-medium transition ${
            activeTab === 'trousers'
              ? 'shadow-lg'
              : 'text-bodyzero-muted hover:text-bodyzero-text'
          }`}
          style={activeTab === 'trousers' ? {
            backgroundColor: 'rgb(var(--bz-accent))',
            color: 'rgb(var(--bz-accent-text, 255 255 255))',
          } : undefined}
        >
          <PersonStanding size={18} />
          Trousers
        </button>
      </div>

      {/* MAIN EDITOR */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(280px,.9fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <GarmentIllustration
            type={activeTab}
            gear={gear}
            selected={selected}
            onSelect={selectPart}
          />

          <div className="rounded-xl border border-bodyzero-border bg-bodyzero-sidebar/50 p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold text-bodyzero-text">
                  {activeTab === 'jacket'
                    ? 'Jacket components'
                    : 'Trouser components'}
                </h4>
                <p className="mt-1 text-xs text-bodyzero-muted">
                  Select a component to change its colour.
                </p>
              </div>

              <span className="text-xs text-bodyzero-muted">
                {parts.length} parts
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {parts.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => selectPart(key)}
                  aria-pressed={selected === key}
                  className={`flex min-w-0 items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                    selected === key
                      ? 'border-bodyzero-accent-bright bg-bodyzero-accent/15 text-bodyzero-text'
                      : 'border-bodyzero-border bg-bodyzero-card text-bodyzero-muted hover:border-bodyzero-accent'
                  }`}
                >
                  <span
                    className="h-5 w-5 shrink-0 rounded-full border border-bodyzero-border shadow-inner"
                    style={{ background: gear[key] }}
                  />

                  <span className="truncate">{label}</span>

                  {selected === key && (
                    <Check
                      size={13}
                      className="ml-auto shrink-0 text-bodyzero-accent-bright"
                    />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* COLOUR CONTROLS */}
        <div className="flex flex-col gap-4">
          <div className="rounded-xl border border-bodyzero-border bg-bodyzero-sidebar/60 p-4">
            <div className="mb-4 flex items-center gap-3">
              <span
                className="h-10 w-10 rounded-xl border border-bodyzero-border shadow-inner"
                style={{ background: selectedColour }}
              />

              <div className="min-w-0">
                <p className="text-sm font-semibold text-bodyzero-text">
                  {selectedPart[1]}
                </p>
                <p className="text-xs text-bodyzero-muted">
                  {selectedPart[2]}
                </p>
              </div>
            </div>

            <div className="mb-4 flex justify-center">
              <ColourWheel
                value={selectedColour}
                onChange={updateColour}
              />
            </div>

            <label className="mb-2 block text-xs font-medium text-bodyzero-muted">
              HEX colour value
            </label>

            <div className="flex items-center gap-2">
              <input
                value={hexText}
                onChange={e => updateColour(e.target.value.trim())}
                maxLength={7}
                spellCheck={false}
                aria-label={`HEX colour for ${selectedPart[1]}`}
                aria-invalid={!HEX.test(hexText)}
                className="min-w-0 flex-1 rounded-lg border border-bodyzero-border bg-bodyzero-bg px-3 py-2.5 font-mono text-sm text-bodyzero-text outline-none focus:border-bodyzero-accent-bright focus:ring-2 focus:ring-bodyzero-accent/20"
              />

              <span
                className="h-10 w-10 shrink-0 rounded-lg border border-bodyzero-border"
                style={{
                  background: HEX.test(hexText)
                    ? hexText
                    : selectedColour,
                }}
              />
            </div>

            {!HEX.test(hexText) && (
              <p className="mt-1 text-xs text-red-400">
                Enter a valid HEX value, e.g. #1E3A8A
              </p>
            )}

            <div className="mt-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-medium text-bodyzero-muted">
                  Colour presets
                </span>
                <span className="text-[10px] text-bodyzero-muted">
                  Quick selection
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {PRESETS.map(colour => (
                  <button
                    key={colour}
                    type="button"
                    onClick={() => updateColour(colour)}
                    aria-label={`Set colour to ${colour}`}
                    title={colour}
                    className={`h-8 w-8 rounded-full border-2 transition hover:scale-110 ${
                      selectedColour.toUpperCase() === colour
                        ? 'border-bodyzero-accent-bright ring-2 ring-bodyzero-accent/30'
                        : 'border-bodyzero-border'
                    }`}
                    style={{ background: colour }}
                  />
                ))}

                <label
                  title="Choose a custom colour"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-dashed border-bodyzero-muted text-bodyzero-muted hover:border-bodyzero-accent-bright hover:text-bodyzero-text"
                >
                  <Plus size={16} />

                  <input
                    type="color"
                    value={selectedColour}
                    onChange={e => updateColour(e.target.value.toUpperCase())}
                    className="sr-only"
                    aria-label="Choose custom colour"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* COMBINED GARMENT PREVIEW */}
          <div className="rounded-xl border border-bodyzero-border bg-bodyzero-sidebar/50 p-4">
            <h4 className="mb-3 text-sm font-semibold text-bodyzero-text">
              Your gear preview
            </h4>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <GarmentIllustration
                  type="jacket"
                  gear={gear}
                  compact
                  selected={null}
                  onSelect={() => {}}
                />
                <p className="mt-2 text-center text-xs text-bodyzero-muted">
                  Jacket
                </p>
              </div>

              <div>
                <GarmentIllustration
                  type="trousers"
                  gear={gear}
                  compact
                  selected={null}
                  onSelect={() => {}}
                />
                <p className="mt-2 text-center text-xs text-bodyzero-muted">
                  Trousers
                </p>
              </div>
            </div>
          </div>

          <ThemePreview gear={gear} light={light} />
        </div>
      </div>

      {/* ACTIONS */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-bodyzero-border pt-4">
        <Button
          variant="ghost"
          onClick={reset}
          disabled={busy}
        >
          <RotateCcw size={15} className="mr-2" />
          Reset colours
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          {children}

          <Button
            loading={busy}
            disabled={busy}
            onClick={() => onApply(gear)}
          >
            Apply theme
          </Button>
        </div>
      </div>

      <p className="text-center text-xs text-bodyzero-muted">
        Your gear colours personalise the application theme.
        You can change them later in Settings.
      </p>
    </div>
  )
}
