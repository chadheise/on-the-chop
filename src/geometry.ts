import { BF_PER_M3 } from './units'
import { isStrips, type Design, type Strip } from './model'

/**
 * Board coordinates: x runs along the board's length, y across its width (down), both in mm.
 * Apart from the hexagon method, every board is a run of "rows": slices crosscut from a glued
 * panel or log, stood end grain up and set side by side along x.
 */
export type Pt = [number, number]
export interface Poly { pts: Pt[]; wood: string; seed: number }

export interface Part {
  label: string
  shape: string
  wood: string
  count: number
  /** Finished rip width, measured on the wide face. */
  width: number
  thickness: number
  length: number
  /** Width of board one piece uses up, including its saw kerf. */
  uses: number
}

export interface WoodCost { wood: string; finished: number; bought: number; cost: number }

/** How the crosscut slices are produced. */
export interface Batch { panels: number; perPanel: number; panelLength: number; needed: number; spare: number }

export interface Plan {
  length: number
  width: number
  polys: Poly[]
  /** Row pitch along the length; rows can be flipped for strip patterns. */
  pitch: number
  rows: number
  sliceCut: number
  batch: Batch
  parts: Part[]
  costs: WoodCost[]
  finishedVolume: number
  boughtVolume: number
  totalCost: number
  warnings: string[]
  /** Pattern-specific numbers used by the instructions. */
  strips: Strip[]
  panelWidth: number
  slant: number
  edge: number
  units: number
  perRow: number
  /** Stacked cubes: stacks per color set, and the strips cut from each. */
  stacks: { count: number; sticksEach: number; width: number }
  lock: { a: number; side: number; pitch: number; even: Tri[]; odd: Tri[]; evenBatch: Batch; oddBatch: Batch } | null
}

export const S60 = Math.sqrt(3) / 2
export const TAN30 = 1 / Math.sqrt(3)
const END_TRIM = 25.4

export function area(pts: Pt[]): number {
  let s = 0
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]
    s += x1 * y2 - x2 * y1
  }
  return Math.abs(s) / 2
}

/** Clip a convex polygon to the rectangle 0..w, 0..h. */
export function clip(pts: Pt[], w: number, h: number): Pt[] {
  const sides: ((p: Pt) => number)[] = [(p) => p[0], (p) => w - p[0], (p) => p[1], (p) => h - p[1]]
  let out = pts
  for (const inside of sides) {
    const next: Pt[] = []
    for (let i = 0; i < out.length; i++) {
      const p = out[i], q = out[(i + 1) % out.length]
      const dp = inside(p), dq = inside(q)
      if (dp >= 0) next.push(p)
      if ((dp >= 0) !== (dq >= 0)) {
        const t = dp / (dp - dq)
        next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
      }
    }
    out = next
    if (!out.length) break
  }
  return out
}

/** Whether a given row is reversed (flipped), turned over (chevron) or left alone. */
export function rowFlipped(d: Design, row: number): boolean {
  const base = d.pattern !== 'striped' && row % 2 === 1
  return base !== d.flips.includes(row)
}

/** Repeat the strip list to the whole number of strips closest to the target width. */
function fitStrips(list: Strip[], target: number): Strip[] {
  const out: Strip[] = []
  let total = 0
  for (let i = 0; total < target - 1e-6; i++) {
    const s = list[i % list.length]
    if (out.length && total + s.width - target > target - total + 1e-6) break
    out.push(s)
    total += s.width
  }
  return out
}

/** Repeat the strip list until it covers the width. */
function coverStrips(list: Strip[], target: number): Strip[] {
  const out: Strip[] = []
  for (let total = 0, i = 0; total < target - 1e-6; i++) {
    out.push(list[i % list.length])
    total += list[i % list.length].width
  }
  return out
}

const sum = (s: Strip[]) => s.reduce((n, x) => n + x.width, 0)

function batchFor(needed: number, pitch: number, maxPanel: number): Batch {
  const fit = Math.max(1, Math.floor((maxPanel - END_TRIM) / pitch + 1e-6))
  const panels = Math.ceil(needed / fit)
  const perPanel = Math.ceil(needed / panels)
  return { panels, perPanel, panelLength: perPanel * pitch + END_TRIM, needed, spare: panels * perPanel - needed }
}

// ---------------------------------------------------------------- interlocking cube

export type LockKey = 'a' | 'b' | 'c'
export interface TriType { id: string; apex: 'right' | 'left'; top: LockKey; bottom: LockKey; side: LockKey; core: LockKey; coreOn: 'top' | 'bottom' | 'side' }
export interface Tri { type: TriType; cy: number }

const T = (id: string, apex: 'right' | 'left', top: LockKey, bottom: LockKey, side: LockKey, core: LockKey, coreOn: TriType['coreOn']): TriType =>
  ({ id, apex, top, bottom, side, core, coreOn })
/** The six triangles in the order they repeat down a row, each half a side below the last. */
export const LOCK_SEQUENCE: TriType[] = [
  T('A', 'right', 'a', 'c', 'a', 'b', 'side'),
  T('B', 'left', 'b', 'a', 'a', 'c', 'bottom'),
  T('C', 'right', 'c', 'c', 'b', 'a', 'top'),
  T('D', 'left', 'b', 'c', 'b', 'a', 'side'),
  T('E', 'right', 'a', 'b', 'b', 'c', 'bottom'),
  T('F', 'left', 'c', 'c', 'a', 'b', 'top'),
]

const lerp = (p: Pt, q: Pt, t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]

/** The five pieces of one triangle whose straight side sits at x0 (apex right) or x0 + height (apex left). */
export function triPieces(t: TriType, x0: number, cy: number, side: number, a: number): { pts: Pt[]; key: LockKey | 'shadow' }[] {
  const h = side * S60
  const at = (x: number, y: number): Pt => [t.apex === 'right' ? x0 + x : x0 + h - x, cy + y]
  // Corners of the right-pointing version, clockwise: top, apex, bottom.
  const P0: Pt = [0, -side / 2], P1: Pt = [h, 0], P2: Pt = [0, side / 2]
  // The beam on edge s->e owns corner e and stops against the beam that owns corner s.
  const beam = (s: Pt, e: Pt, o: Pt, len: number, w: number): Pt[] => {
    const u = w / len
    const start = lerp(s, e, u)
    return [start, e, lerp(e, o, u), [start[0] + (o[0] - s[0]) * u, start[1] + (o[1] - s[1]) * u]]
  }
  const out: { pts: Pt[]; key: LockKey | 'shadow' }[] = [
    { pts: beam(P0, P1, P2, side, a), key: t.top },
    { pts: beam(P1, P2, P0, side, a), key: t.bottom },
    { pts: beam(P2, P0, P1, side, a), key: t.side },
  ]
  // Core triangle: every edge moved in by one beam.
  const c = (side - 3 * a) / side
  const g: Pt = [h / 3, 0]
  const [C0, C1, C2] = [P0, P1, P2].map((p) => lerp(g, p, c))
  const cs = side - 3 * a
  const [s, e, o] = t.coreOn === 'top' ? [C0, C1, C2] : t.coreOn === 'bottom' ? [C1, C2, C0] : [C2, C0, C1]
  const u = a / cs
  out.push({ pts: [s, e, lerp(e, o, u), lerp(s, o, u)], key: t.core })
  out.push({ pts: [lerp(s, o, u), lerp(e, o, u), o], key: 'shadow' })
  return out.map((p) => ({ key: p.key, pts: p.pts.map(([x, y]) => at(x, y)) }))
}

/** Triangles needed for one row so that it covers -trim .. width + trim. */
function lockRow(width: number, trim: number, side: number, odd: boolean): Tri[] {
  const out: Tri[] = []
  const shift = odd ? 1.5 * side : 0
  const first = Math.floor((-trim - width / 2 - shift) / (side / 2)) - 1
  for (let k = first; ; k++) {
    const cy = width / 2 + shift + (k * side) / 2
    if (cy - side / 2 >= width + trim - 1e-6) break
    if (cy + side / 2 <= -trim + 1e-6) continue
    out.push({ type: LOCK_SEQUENCE[((k % 6) + 6) % 6], cy })
  }
  return out
}

// ---------------------------------------------------------------- the plan

export function makePlan(d: Design): Plan {
  const sliceCut = d.thickness + d.sliceFlatten
  const slicePitch = sliceCut + d.kerf
  const bevelKerf = d.kerf / S60
  const warnings: string[] = []
  const polys: Poly[] = []
  const parts: Part[] = []
  const e = d.stock / S60

  const plan = {
    length: d.length, width: d.width, pitch: d.stock, rows: 0, sliceCut,
    strips: [] as Strip[], panelWidth: 0, slant: 0, edge: e, units: 0, perRow: 0,
    stacks: { count: 0, sticksEach: 0, width: 0 }, lock: null as Plan['lock'],
    batch: { panels: 0, perPanel: 0, panelLength: 0, needed: 0, spare: 0 } as Batch,
  }

  if (isStrips(d.pattern)) {
    const chevron = d.pattern === 'chevron'
    const p = Math.max(1, d.stock - d.panelFlatten)
    const rows = Math.max(1, Math.round(d.length / p))
    const tan = Math.tan((d.chevronAngle * Math.PI) / 180)
    const slant = chevron ? p * tan : 0
    const strips = chevron ? coverStrips(d.strips, d.width + slant + 2 * d.edgeTrim) : fitStrips(d.strips, d.width)
    const total = sum(strips)
    const batch = batchFor(rows, slicePitch, d.maxPanel)
    Object.assign(plan, { pitch: p, rows, length: rows * p, width: chevron ? d.width : total, strips, slant, batch,
      panelWidth: chevron ? total : total + 2 * d.edgeTrim })

    const y0 = chevron ? -d.edgeTrim : 0
    for (let r = 0; r < rows; r++) {
      const flip = rowFlipped(d, r)
      const [x1, x2] = [r * p, (r + 1) * p]
      let y = y0
      strips.forEach((s, i) => {
        let a = y, b = y + s.width
        y = b
        if (!chevron && flip) [a, b] = [total - b, total - a]
        const [l, q] = chevron ? (flip ? [slant, 0] : [0, slant]) : [0, 0]
        polys.push({ pts: [[x1, a - l], [x2, a - q], [x2, b - q], [x1, b - l]], wood: s.wood, seed: i * 31 + (r % 3) })
      })
    }

    const kerf = chevron ? d.kerf / Math.cos((d.chevronAngle * Math.PI) / 180) : d.kerf
    const groups = new Map<string, Part>()
    strips.forEach((s, i) => {
      const extra = chevron ? 0 : (i === 0 ? d.edgeTrim : 0) + (i === strips.length - 1 ? d.edgeTrim : 0)
      const width = s.width + extra
      const key = `${s.wood}|${width.toFixed(3)}`
      const g = groups.get(key)
      if (g) g.count += batch.panels
      else groups.set(key, { label: extra ? 'Edge strip' : 'Strip', shape: chevron ? `Parallelogram, both edges at ${Math.round(d.chevronAngle)}°` : 'Square-edged',
        wood: s.wood, count: batch.panels, width, thickness: d.stock, length: batch.panelLength, uses: width + kerf })
    })
    parts.push(...groups.values())

    if (d.pattern === 'flipped') {
      const same = strips.every((s, i) => {
        const o = strips[strips.length - 1 - i]
        return o.wood === s.wood && Math.abs(o.width - s.width) < 0.01
      })
      if (same) warnings.push('Your strips read the same in both directions, so flipping rows changes nothing. Make the board one strip wider or narrower, or change one strip.')
    }
    if (strips.some((s) => s.width < 12)) warnings.push('Some strips are narrower than 1/2" (12 mm). Rip them with a thin-rip jig so they fall away from the blade.')
  }

  if (d.pattern === 'cube') {
    const t = d.stock
    const { top, left, right } = d.cubeWoods
    const stacked = d.cubeMethod === 'stacked'
    const hexAt = (cx: number, cy: number, seed: number) => {
      const P = (x: number, y: number): Pt => [cx + x * t, cy + y * e]
      polys.push({ pts: [P(0, 0), P(1, -0.5), P(0, -1), P(-1, -0.5)], wood: top, seed })
      polys.push({ pts: [P(0, 0), P(1, -0.5), P(1, 0.5), P(0, 1)], wood: right, seed: seed + 1 })
      polys.push({ pts: [P(0, 0), P(0, 1), P(-1, 0.5), P(-1, -0.5)], wood: left, seed: seed + 2 })
    }
    if (stacked) {
      const rows = Math.max(1, Math.round(d.length / t))
      const units = Math.ceil((d.width + 2 * d.edgeTrim) / (3 * e) - 1e-6)
      const batch = batchFor(rows, slicePitch, d.maxPanel)
      Object.assign(plan, { rows, length: rows * t, units, batch, panelWidth: units * 3 * e })
      // Square-edged strips, t x 1.5e: a half triangle, a full dark diamond, a half triangle.
      // Set 1 and set 2 alternate down each row and trade places in the next one.
      const y0 = (d.width - units * 3 * e) / 2
      for (let c = 0; c < rows; c++)
        for (let k = 0; k < units * 2; k++) {
          const one = (c + k) % 2 === 0
          const P = (x: number, y: number): Pt => [(c + (one ? x : 1 - x)) * t, y0 + (k * 1.5 + y) * e]
          const seed = (c % 2 ? units * 2 - 1 - k : k) * 7
          polys.push({ pts: [P(0, 0), P(1, 0), P(0, 0.5)], wood: top, seed })
          polys.push({ pts: [P(0, 0.5), P(1, 0), P(1, 1), P(0, 1.5)], wood: one ? right : left, seed: seed + 1 })
          polys.push({ pts: [P(1, 1), P(1, 1.5), P(0, 1.5)], wood: top, seed: seed + 2 })
        }

      const sticks = units * batch.panels
      const each = e + bevelKerf
      const lead = 3 * t * TAN30 + bevelKerf
      const perStack = Math.max(1, Math.floor((152.4 - lead) / each))
      const count = Math.ceil(sticks / perStack)
      const sticksEach = Math.ceil(sticks / count)
      const width = sticksEach * each + lead
      plan.stacks = { count, sticksEach, width }
      const board = { shape: 'Flat board', thickness: t, length: batch.panelLength, width, uses: width + d.kerf }
      parts.push({ ...board, label: 'Outer stack board (cube tops, both sets)', wood: top, count: count * 4 })
      parts.push({ ...board, label: 'Middle stack board (right faces, set 1)', wood: right, count })
      parts.push({ ...board, label: 'Middle stack board (left faces, set 2)', wood: left, count })
      if (3 * t > 66) warnings.push('A three-board stack this thick is more than a 10" table saw can cut with the blade tilted 30°. Use thinner stock, a bandsaw, or the hexagon method.')
    } else {
      const rows = Math.ceil((d.width + 2 * d.edgeTrim - e) / (1.5 * e) - 1e-6) + 1
      const perRow = Math.ceil((d.length + 2 * d.edgeTrim + t) / (2 * t) - 1e-6)
      const batch = batchFor(rows, slicePitch, d.maxPanel)
      Object.assign(plan, { rows, perRow, batch, pitch: 1.5 * e, panelWidth: perRow * 2 * t })
      for (let r = 0; r < rows; r++)
        for (let j = 0; j < perRow; j++) hexAt(-d.edgeTrim + (2 * j + (r % 2)) * t, -d.edgeTrim + 0.5 * e + r * 1.5 * e, j * 13)
      const count = perRow * batch.panels
      for (const [label, wood] of [['Diamond stick (tops)', top], ['Diamond stick (left faces)', left], ['Diamond stick (right faces)', right]])
        parts.push({ label, shape: '60° diamond', wood, count, width: e, thickness: t, length: batch.panelLength, uses: e + bevelKerf })
    }
  }

  if (d.pattern === 'interlocking') {
    const side = d.lockRatio * e
    const pitch = side * S60
    const rows = Math.max(1, Math.ceil((d.length + 2 * d.edgeTrim) / pitch - 1e-6))
    const x0 = (d.length - rows * pitch) / 2
    const even = lockRow(d.width, d.edgeTrim, side, false)
    const odd = lockRow(d.width, d.edgeTrim, side, true)
    const evenBatch = batchFor(Math.ceil(rows / 2), slicePitch, d.maxPanel)
    const oddBatch = batchFor(Math.max(1, Math.floor(rows / 2)), slicePitch, d.maxPanel)
    const lock = { a: e, side, pitch, even, odd, evenBatch, oddBatch }
    Object.assign(plan, { pitch, rows, lock, batch: evenBatch, panelWidth: d.width + 2 * d.edgeTrim })
    for (let r = 0; r < rows; r++)
      (r % 2 ? odd : even).forEach((tri, i) =>
        triPieces(tri.type, x0 + r * pitch, tri.cy, side, e).forEach((p, j) =>
          polys.push({ pts: p.pts, wood: d.lockWoods[p.key], seed: i * 7 + j })))

    // Count sticks by wood for each of the two log layouts.
    const layouts: [Tri[], Batch][] = rows > 1 ? [[even, evenBatch], [odd, oddBatch]] : [[even, evenBatch]]
    const same = rows > 1 && Math.abs(evenBatch.panelLength - oddBatch.panelLength) < 0.01
    const jobs = same ? [{ logs: layouts, length: evenBatch.panelLength }] : layouts.map((l) => ({ logs: [l], length: l[1].panelLength }))
    for (const job of jobs) {
      const n = { beam: { a: 0, b: 0, c: 0 }, core: { a: 0, b: 0, c: 0 }, shadow: 0 }
      for (const [tris, b] of job.logs) for (const { type } of tris) {
        for (const k of [type.top, type.bottom, type.side]) n.beam[k] += b.panels
        n.core[type.core] += b.panels
        n.shadow += b.panels
      }
      const add = (label: string, shape: string, wood: string, count: number, width: number, uses: number, thickness = d.stock) => {
        if (count) parts.push({ label, shape, wood, count, width, thickness, length: job.length, uses })
      }
      for (const k of ['a', 'b', 'c'] as const) add('Beam', '60° trapezoid', d.lockWoods[k], n.beam[k], side - e, side - 1.5 * e + bevelKerf)
      for (const k of ['a', 'b', 'c'] as const) add('Core stick', '60° trapezoid', d.lockWoods[k], n.core[k], side - 3 * e, side - 3.5 * e + bevelKerf)
      const s = side - 4 * e
      add('Shadow stick', '60° triangle', d.lockWoods.shadow, n.shadow, s, Math.max(s, s * S60) + bevelKerf, s * S60)
      if (s < 8) warnings.push('The shadow triangles are very small. Raise the opening size, or cut them on a bandsaw and hold them with a push block.')
    }
  }

  if (d.rough < d.stock) warnings.push('Milled thickness is greater than rough thickness. You can only remove wood when milling, so raise the rough size.')
  if (d.thickness < 25) warnings.push('End-grain boards under 1" (25 mm) are prone to warping and splitting. 1 1/4" (32 mm) or more is safer.')

  // Finished volume by wood comes from the drawn pattern, purchases from the cut list.
  const woods = [...new Set(parts.map((p) => p.wood))]
  const m3 = 1e-9
  const costs = woods.map((id): WoodCost => {
    const face = polys.reduce((n, p) => (p.wood === id ? n + area(clip(p.pts, plan.length, plan.width)) : n), 0)
    const bought = parts.reduce((n, p) => (p.wood === id ? n + p.count * p.uses * (p.length + d.kerf) : n), 0) * d.rough * (1 + d.defects / 100) * m3
    return { wood: id, finished: face * d.thickness * m3, bought, cost: bought * BF_PER_M3 * (d.woods.find((w) => w.id === id)?.price ?? 0) }
  })

  return {
    ...plan, polys, parts, costs, warnings: [...new Set(warnings)],
    finishedVolume: costs.reduce((n, c) => n + c.finished, 0),
    boughtVolume: costs.reduce((n, c) => n + c.bought, 0),
    totalCost: costs.reduce((n, c) => n + c.cost, 0),
  }
}
