import { useEffect, useState } from 'react'
import { mediaUrl } from './api'

// MediaPipe point ids kept by the pipeline (fingers and mouth dropped)
export const NAMES = { 0: 'Nose', 7: 'Left ear', 8: 'Right ear', 11: 'Left shoulder', 12: 'Right shoulder', 13: 'Left elbow', 14: 'Right elbow',
  15: 'Left wrist', 16: 'Right wrist', 23: 'Left hip', 24: 'Right hip', 25: 'Left knee', 26: 'Right knee', 27: 'Left ankle',
  28: 'Right ankle', 29: 'Left heel', 30: 'Right heel', 31: 'Left toe', 32: 'Right toe' }
export const BONES = [[0, 7], [0, 8], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27],
  [27, 29], [29, 31], [27, 31], [24, 26], [26, 28], [28, 30], [30, 32], [28, 32]]
// BZDI colours used on every page: under 1 close to Body Zero, 1-2 noticeable, 2+ well away
export const bzdiColour = (b) => (b == null ? 'rgb(var(--bz-muted))' : b < 1 ? '#22C55E' : b < 2 ? '#F59E0B' : '#EF4444')

/** skeleton.bin: one row of int16 per frame = 19 points × (x, y) × 2, then 4 features × 100; -32768 = not tracked */
export function useSkeleton(folder, token) {
  const [sk, setSk] = useState(null)
  useEffect(() => {
    if (!token || sk) return
    Promise.all([fetch(mediaUrl(folder, token, 'skeleton.json')).then((r) => r.json()),
      fetch(mediaUrl(folder, token, 'skeleton.bin')).then((r) => r.arrayBuffer())])
      .then(([meta, buf]) => setSk({ ...meta, data: new Int16Array(buf), cols: meta.point_ids.length * 2 + meta.features.length }))
      .catch(() => setSk(false))
  }, [folder, token, sk])
  return sk
}

export function frameAt(sk, i) {
  const row = sk.data.subarray(i * sk.cols, (i + 1) * sk.cols)
  const val = (k, scale) => (row[k] === sk.missing ? null : row[k] / scale)
  const pts = {}
  sk.point_ids.forEach((id, k) => {
    const x = val(2 * k, sk.xy_scale), y = val(2 * k + 1, sk.xy_scale)
    pts[id] = x == null || y == null ? null : [x, y]
  })
  const feats = Object.fromEntries(sk.features.map((f, k) => [f, val(sk.point_ids.length * 2 + k, sk.feature_scale)]))
  return { pts, feats }
}

/** viewBox around the given frames' points, with a margin. */
export function boxOf(frames) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const f of frames) {
    for (const p of Object.values(f.pts)) {
      if (!p) continue
      x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1])
    }
  }
  const pad = 0.08 * Math.max(x1 - x0, y1 - y0)
  return `${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`
}

/** The body's box over the whole session (sampled once a second), so the drawing doesn't zoom as it moves. */
export function sessionBox(sk) {
  const frames = []
  for (let i = 0; i < sk.frames; i += Math.round(sk.fps)) frames.push(frameAt(sk, i))
  return boxOf(frames)
}

export function Skeleton({ frame, colour, faded, r }) {
  return (
    <g opacity={faded ? 0.45 : 1}>
      {BONES.map(([a, b]) => frame.pts[a] && frame.pts[b] && (
        <line key={`${a}-${b}`} x1={frame.pts[a][0]} y1={frame.pts[a][1]} x2={frame.pts[b][0]} y2={frame.pts[b][1]}
          stroke={colour} strokeWidth={r * 0.8} strokeDasharray={faded ? `${r * 2} ${r * 1.5}` : undefined} strokeLinecap="round" />
      ))}
      {Object.entries(frame.pts).map(([id, p]) => p && <circle key={id} cx={p[0]} cy={p[1]} r={r} fill={colour} />)}
    </g>
  )
}

/** Average skeleton over a time span (e.g. the Body Zero holds), skipping untracked frames per point. */
export function meanFrame(sk, spans) {
  const sum = {}, n = {}
  for (const [t0, t1] of spans) {
    const a = Math.max(0, Math.round((t0 - sk.t0) * sk.fps)), b = Math.min(sk.frames - 1, Math.round((t1 - sk.t0) * sk.fps))
    for (let i = a; i <= b; i++) {
      for (const [id, p] of Object.entries(frameAt(sk, i).pts)) {
        if (!p) continue
        sum[id] = [(sum[id]?.[0] || 0) + p[0], (sum[id]?.[1] || 0) + p[1]]; n[id] = (n[id] || 0) + 1
      }
    }
  }
  return { pts: Object.fromEntries(sk.point_ids.map((id) => [id, n[id] ? [sum[id][0] / n[id], sum[id][1] / n[id]] : null])), feats: {} }
}
