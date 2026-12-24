import { S60, type Plan, type Poly, type Pt } from './geometry'

export type Line = [Pt, Pt]
export interface FigPoly { pts: Pt[]; wood: string | null; tool?: boolean }
export interface Figure {
  caption: string
  polys: FigPoly[]
  cuts?: Line[]
  /** Faces that get glue. */
  glue?: Line[]
  /** Direction to push or turn, tail first. */
  arrows?: Line[]
  labels?: { at: Pt; text: string }[]
  /** Drawn taller, for figures that show whole rows. */
  tall?: boolean
}

const EPS = 0.02
export const rect = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
export const shift = (polys: FigPoly[], dx: number, dy: number): FigPoly[] =>
  polys.map((p) => ({ ...p, pts: p.pts.map(([x, y]) => [x + dx, y + dy] as Pt) }))
const center = (pts: Pt[]): Pt => [pts.reduce((n, p) => n + p[0], 0) / pts.length, pts.reduce((n, p) => n + p[1], 0) / pts.length]

export function bounds(polys: { pts: Pt[] }[]) {
  const all = polys.flatMap((p) => p.pts)
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1])
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}

/** The slanted (or square) left and right ends of a flat-topped group of pieces. */
function ends(polys: FigPoly[]): { left: Line; right: Line } {
  const { y0, y1 } = bounds(polys)
  const pts = polys.flatMap((p) => p.pts)
  const at = (y: number) => pts.filter((p) => Math.abs(p[1] - y) < EPS).map((p) => p[0])
  const [top, bot] = [at(y0), at(y1)]
  return { left: [[Math.min(...top), y0], [Math.min(...bot), y1]], right: [[Math.max(...top), y0], [Math.max(...bot), y1]] }
}

/** Pieces laid out in order with gaps, glue on one side of every joint. */
export function layout(groups: FigPoly[][], caption: string, names?: string[]): Figure {
  const { y0, y1 } = bounds(groups.flat())
  const gap = (y1 - y0) * 0.55
  const moved = groups.map((g, i) => shift(g, i * gap, 0))
  const all = bounds(moved.flat())
  const h = y1 - y0
  return {
    caption, polys: moved.flat(),
    glue: moved.slice(1).map((g) => ends(g).left),
    arrows: [[[all.x0 - h * 1.4, (y0 + y1) / 2], [all.x0 - h * 0.3, (y0 + y1) / 2]], [[all.x1 + h * 1.4, (y0 + y1) / 2], [all.x1 + h * 0.3, (y0 + y1) / 2]]],
    labels: names && moved.map((g, i) => ({ at: center(g.flatMap((p) => p.pts)), text: names[i] })),
  }
}

/** The same pieces closed up between cauls, with scrap blocks shaped to the ends. */
export function clamped(polys: FigPoly[], caption: string): Figure {
  const { x0, x1, y0, y1 } = bounds(polys)
  const h = y1 - y0, caul = h * 0.4, block = h * 0.9, mid = (y0 + y1) / 2
  const { left, right } = ends(polys)
  const [cx, cw] = [x0 + h * 0.5, x1 - x0 - h]
  return {
    caption,
    polys: [
      ...polys,
      { wood: null, tool: true, pts: [[x0 - block, y0], left[0], left[1], [x0 - block, y1]] },
      { wood: null, tool: true, pts: [[x1 + block, y0], right[0], right[1], [x1 + block, y1]] },
      { wood: null, tool: true, pts: rect(cx, y0 - caul, cw, caul) },
      { wood: null, tool: true, pts: rect(cx, y1, cw, caul) },
    ],
    arrows: [
      [[x0 - block - h, mid], [x0 - block - h * 0.1, mid]], [[x1 + block + h, mid], [x1 + block + h * 0.1, mid]],
      ...[0.2, 0.8].flatMap((f): Line[] => [
        [[cx + cw * f, y0 - caul - h * 0.8], [cx + cw * f, y0 - caul - h * 0.08]], [[cx + cw * f, y1 + caul + h * 0.8], [cx + cw * f, y1 + caul + h * 0.08]],
      ]),
    ],
  }
}

/** Boards stacked face to face, apart and ready for glue. */
export function stackApart(woods: string[], w: number, t: number, caption: string): Figure {
  const gap = t * 0.6
  const n = woods.length
  const bottom = n * t + (n - 1) * gap
  return {
    caption,
    polys: woods.map((wood, i) => ({ wood, pts: rect(0, i * (t + gap), w, t) })),
    glue: woods.slice(1).map((_, i): Line => [[0, (i + 1) * (t + gap)], [w, (i + 1) * (t + gap)]]),
    arrows: [0.25, 0.75].flatMap((f): Line[] => [[[w * f, -t * 1.3], [w * f, -t * 0.15]], [[w * f, bottom + t * 1.3], [w * f, bottom + t * 0.15]]]),
  }
}

/** Pieces pulled straight out from a center point, with glue where each meets the next. */
export function burst(polys: FigPoly[], from: Pt, by: number, glue: Line[][], caption: string, names?: string[]): Figure {
  const arrows: Line[] = [], labels: Figure['labels'] = [], lines: Line[] = []
  const out = polys.map((p, i) => {
    const c = center(p.pts)
    const len = Math.hypot(c[0] - from[0], c[1] - from[1])
    if (len < by * 0.2) return p
    const [ux, uy] = [(c[0] - from[0]) / len, (c[1] - from[1]) / len]
    const move = ([x, y]: Pt): Pt => [x + ux * by, y + uy * by]
    const reach = Math.max(...p.pts.map(([x, y]) => (x - c[0]) * ux + (y - c[1]) * uy))
    const at = (d: number): Pt => [c[0] + ux * (by + reach + d), c[1] + uy * (by + reach + d)]
    arrows.push([at(by * 1.5), at(by * 0.2)])
    if (names?.[i]) labels.push({ at: move(c), text: names[i] })
    lines.push(...(glue[i] ?? []).map((l): Line => [move(l[0]), move(l[1])]))
    return { ...p, pts: p.pts.map(move) }
  })
  return { caption, polys: out, glue: lines, arrows, labels }
}

/** End view of a board being ripped. Angles alternate for trapezoids and triangles. */
export function ripFigure(wood: string, t: number, face: number, slant: number, alternate: boolean, caption: string): Figure {
  const n = 4
  const polys: FigPoly[] = [], cuts: Line[] = []
  // Alternating cuts nest wide face up beside wide face down, so centers sit a mean width apart.
  const pitch = alternate ? face - slant : face
  const line = (i: number): Line => {
    const x = i * pitch
    const lean = alternate && i % 2 ? -slant : slant
    return alternate ? [[x + (i % 2 ? -lean : 0), 0], [x + (i % 2 ? 0 : lean), t]] : [[x, 0], [x + lean, t]]
  }
  for (let i = 0; i <= n; i++) cuts.push(line(i))
  for (let i = 0; i < n; i++) polys.push({ wood, pts: [cuts[i][0], cuts[i + 1][0], cuts[i + 1][1], cuts[i][1]] })
  const over = 0.25
  return {
    caption, polys,
    cuts: cuts.map(([a, b]): Line => [[a[0] - (b[0] - a[0]) * over, a[1] - t * over], [b[0] + (b[0] - a[0]) * over, b[1] + t * over]]),
  }
}

/** Wood bands seen on the top face of a panel, read from its end view. */
export function topBands(polys: FigPoly[]): { from: number; to: number; wood: string | null }[] {
  const y0 = bounds(polys).y0
  return polys.flatMap((p) => {
    const xs = p.pts.filter((q) => Math.abs(q[1] - y0) < EPS).map((q) => q[0])
    const [from, to] = [Math.min(...xs), Math.max(...xs)]
    return xs.length > 1 && to - from > EPS ? [{ from, to, wood: p.wood }] : []
  }).sort((a, b) => a.from - b.from)
}

/** The panel from above with every crosscut marked. */
export function crosscutFigure(bands: { from: number; to: number; wood: string | null }[], length: number, pitch: number, count: number, trim: number, caption: string): Figure {
  const x0 = Math.min(...bands.map((b) => b.from)), x1 = Math.max(...bands.map((b) => b.to))
  const over = (x1 - x0) * 0.05
  return {
    caption, tall: true,
    polys: bands.map((b) => ({ wood: b.wood, pts: rect(0, b.from - x0, length, b.to - b.from) })),
    cuts: Array.from({ length: count + 1 }, (_, i): Line => [[trim + i * pitch, -over], [trim + i * pitch, x1 - x0 + over]]),
    // Number every slice when there is room, otherwise just the ends.
    labels: Array.from({ length: count }, (_, i) => ({ at: [trim + (i + 0.5) * pitch, (x1 - x0) / 2] as Pt, text: String(i + 1) }))
      .filter((_, i) => count <= 9 || i === 0 || i === count - 1),
  }
}

/** One slice as it leaves the saw, and again rolled so the end grain faces up. */
export function rollFigures(polys: FigPoly[], depth: number): Figure[] {
  const { x0, x1, y0, y1 } = bounds(polys)
  const h = y1 - y0
  type Edge = { a: Pt; b: Pt; wood: string | null }
  const edges = (up: boolean): Edge[] => polys.flatMap((p) => {
    const c = center(p.pts)
    return p.pts.flatMap((a, i): Edge[] => {
      const b = p.pts[(i + 1) % p.pts.length]
      if (Math.abs(a[0] - b[0]) < EPS) return []
      const above = (a[1] + b[1]) / 2 < c[1]
      // Only faces on the outside of the slice can be seen.
      const outer = Math.abs(a[1] - b[1]) > EPS ? false : Math.abs(a[1] - (up ? y0 : y1)) < EPS
      return above === up && outer ? [{ a, b, wood: p.wood }] : []
    })
  })
  const [dx, dy] = [depth * 0.45, depth * 0.45]
  const side: FigPoly[] = edges(true).map((e) => ({ wood: e.wood, pts: [e.a, e.b, [e.b[0] + dx, e.b[1] - dy], [e.a[0] + dx, e.a[1] - dy]] }))
  // Rolled back a quarter turn: the old top edge is now at the rear.
  const lay = ([x, y]: Pt): Pt => [x + (y1 - y) * 0.45, y0 + (y - y0) * 0.6]
  const front: FigPoly[] = edges(false).map((e) => {
    const [a, b] = [lay(e.a), lay(e.b)]
    return { wood: e.wood, pts: [a, b, [b[0], b[1] + depth * 0.8], [a[0], a[1] + depth * 0.8]] }
  })
  const room = (x1 - x0) * 0.02
  return [
    { caption: 'As cut: end grain faces the saw blade', polys: [...side, ...polys], arrows: [[[x1 + dx + room + h * 1.6, y1], [x1 + dx + room + h * 1.6, y0 - dy]]] },
    { caption: 'Rolled 90°: end grain faces up', polys: [...front, ...polys.map((p) => ({ ...p, pts: p.pts.map(lay) }))] },
  ]
}

/** The finished drawing split back into its rows, untrimmed. */
export function boardRows(plan: Plan, kind: 'strips' | 'stacked' | 'hexagon' | 'lock'): FigPoly[][] {
  const rows: FigPoly[][] = Array.from({ length: plan.rows }, () => [])
  const put = (r: number, p: Poly) => rows[r]?.push({ pts: p.pts, wood: p.wood })
  if (kind === 'strips') plan.polys.forEach((p, i) => put(Math.floor(i / plan.strips.length), p))
  else if (kind === 'hexagon') {
    const per = plan.perRow * 3 // three diamonds per hexagon
    plan.polys.forEach((p, i) => put(Math.floor(i / per), p))
  } else if (kind === 'lock') {
    const x0 = (plan.length - plan.rows * plan.pitch) / 2
    for (const p of plan.polys) put(Math.floor((center(p.pts)[0] - x0) / plan.pitch), p)
  } else {
    // Keep only the pieces that belong to each glued panel, which starts on a slanted joint.
    const e = plan.edge, t = plan.pitch
    const start = plan.panelStart
    for (const p of plan.polys) {
      const [x, y] = center(p.pts)
      const r = Math.floor(x / t)
      const v = y - ((x - r * t) / t) * 0.5 * e - (start - (r % 2 ? 1.5 * e : 0))
      if (v > 0 && v < plan.panelWidth) put(r, p)
    }
  }
  return rows
}

/** Rows pulled apart along the board. `across` spreads them down the page instead. */
export function rowsApart(rows: FigPoly[][], opts: { from?: number; count: number; gap: number; across?: boolean; caption: string; names?: string[]; glue?: boolean }): Figure {
  const part = rows.slice(opts.from ?? 0, (opts.from ?? 0) + opts.count)
  const move = (i: number): Pt => (opts.across ? [0, i * opts.gap] : [i * opts.gap, 0])
  const moved = part.map((r, i) => shift(r, ...move(i)))
  const all = bounds(moved.flat())
  const glue: Line[] = opts.glue && !opts.across ? moved.slice(1).map((r) => {
    const b = bounds(r)
    const ys = r.flatMap((p) => p.pts).filter((p) => Math.abs(p[0] - b.x0) < EPS).map((p) => p[1])
    return [[b.x0, Math.min(...ys)], [b.x0, Math.max(...ys)]]
  }) : []
  return {
    caption: opts.caption, polys: moved.flat(), glue, tall: true,
    labels: opts.names?.slice(0, part.length).map((text, i) => {
      const b = bounds(moved[i])
      const off = (all.y1 - all.y0) * 0.05
      return { text, at: opts.across ? [all.x0 - off, (b.y0 + b.y1) / 2] : [(b.x0 + b.x1) / 2, all.y0 - off] }
    }),
  }
}

/** Whole board as sub-assemblies about to be joined, with clamp pressure from both ends. */
export function finalGlue(rows: FigPoly[][], size: number, across: boolean): Figure {
  const total = bounds(rows.flat())
  const span = across ? total.y1 - total.y0 : total.x1 - total.x0
  const gap = span * 0.035
  const polys = rows.flatMap((r, i) => { const g = Math.floor(i / size) * gap; return shift(r, across ? 0 : g, across ? g : 0) })
  const b = bounds(polys)
  const [cx, cy] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]
  const [w, h] = [b.x1 - b.x0, b.y1 - b.y0]
  const reach = span * 0.09, off = span * 0.015
  return {
    caption: size === 1 ? 'From above: bring the rows together' : 'From above: join the dry groups', polys, tall: true,
    arrows: [-0.25, 0.25].flatMap((f): Line[] => across
      ? [[[cx + w * f, b.y0 - reach], [cx + w * f, b.y0 - off]], [[cx + w * f, b.y1 + reach], [cx + w * f, b.y1 + off]]]
      : [[[b.x0 - reach, cy + h * f], [b.x0 - off, cy + h * f]], [[b.x1 + reach, cy + h * f], [b.x1 + off, cy + h * f]]]),
  }
}

export function trimFigure(rows: FigPoly[][], w: number, h: number): Figure {
  const c = rect(0, 0, w, h)
  return { caption: 'From above: trim to the dashed line', polys: rows.flat(), cuts: c.map((p, i): Line => [p, c[(i + 1) % 4]]), tall: true }
}

/** Equilateral triangle lean for stock of thickness t. */
export const leanOf = (t: number) => (t / S60) / 2
