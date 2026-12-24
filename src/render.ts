import type { Plan, Poly, Pt } from './geometry'
import type { Wood } from './model'

const FALLBACK = '#a98a63'
export const colorOf = (woods: Wood[], id: string) => woods.find((w) => w.id === id)?.color ?? FALLBACK
export const nameOf = (woods: Wood[], id: string) => woods.find((w) => w.id === id)?.name ?? 'Unknown wood'

/** Cheap repeatable noise in 0..1. */
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

function shade(hex: string, by: number): string {
  const n = parseInt(hex.slice(1), 16)
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + by * 255)))
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`
}

function trace(ctx: CanvasRenderingContext2D, pts: Pt[]) {
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
}

/** End grain: arcs from a tree centre somewhere off the piece. */
function grain(ctx: CanvasRenderingContext2D, p: Poly, color: string, px: number) {
  const xs = p.pts.map((q) => q[0]), ys = p.pts.map((q) => q[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const reach = Math.hypot(x1 - x0, y1 - y0) / 2
  const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2]
  const angle = rnd(p.seed) * Math.PI * 2
  const dist = reach + 30 + rnd(p.seed + 9) * 70
  const [cx, cy] = [mx + Math.cos(angle) * dist, my + Math.sin(angle) * dist]
  ctx.save()
  trace(ctx, p.pts)
  ctx.clip()
  const n = parseInt(color.slice(1), 16)
  const dark = (n >> 16) + ((n >> 8) & 255) + (n & 255) < 260
  ctx.strokeStyle = shade(color, dark ? 0.1 : -0.13)
  ctx.globalAlpha = 0.55
  ctx.lineWidth = Math.max(0.35, 0.6 / px)
  let r = dist - reach
  for (let i = 0; r < dist + reach && i < 60; i++) {
    r += 1.8 + rnd(p.seed * 3 + i) * 2.6
    ctx.beginPath()
    ctx.arc(cx, cy, r, angle + Math.PI - 1.3, angle + Math.PI + 1.3)
    ctx.stroke()
  }
  ctx.restore()
}

/** Draw the board with its top-left corner at the current origin. px is canvas pixels per mm. */
export function drawBoard(ctx: CanvasRenderingContext2D, plan: Plan, woods: Wood[], px: number) {
  ctx.save()
  ctx.scale(px, px)
  ctx.beginPath()
  ctx.rect(0, 0, plan.length, plan.width)
  ctx.clip()
  const detailed = plan.polys.length < 3500
  for (const p of plan.polys) {
    const base = colorOf(woods, p.wood)
    const fill = shade(base, (rnd(p.seed + 50) - 0.5) * 0.045)
    trace(ctx, p.pts)
    ctx.fillStyle = fill
    ctx.fill()
    // A hairline of the same colour closes anti-aliasing gaps between pieces.
    ctx.strokeStyle = fill
    ctx.lineWidth = 0.6 / px
    ctx.stroke()
    if (detailed) grain(ctx, p, base, px)
  }
  if (detailed) {
    ctx.strokeStyle = 'rgba(25,14,8,.28)'
    ctx.lineWidth = Math.max(0.18, 0.5 / px)
    for (const p of plan.polys) { trace(ctx, p.pts); ctx.stroke() }
  }
  ctx.restore()
}

export function boardPng(plan: Plan, woods: Wood[]): Promise<Blob> {
  const px = 2400 / Math.max(plan.length, plan.width)
  const c = document.createElement('canvas')
  c.width = Math.round(plan.length * px)
  c.height = Math.round(plan.width * px)
  drawBoard(c.getContext('2d')!, plan, woods, px)
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('The image could not be created.'))), 'image/png'))
}
