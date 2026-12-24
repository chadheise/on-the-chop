import { IN, type Units } from './units'

export type PatternId = 'striped' | 'flipped' | 'cube' | 'interlocking' | 'chevron'
export const PATTERNS: { id: PatternId; name: string; blurb: string }[] = [
  { id: 'striped', name: 'Striped', blurb: 'Continuous stripes. Two glue-ups, all square cuts.' },
  { id: 'flipped', name: 'Flipped', blurb: 'Every other row turned end for end. Equal strips make a checkerboard.' },
  { id: 'chevron', name: 'Chevron', blurb: 'Bevel-ripped strips, with every other row turned over.' },
  { id: 'cube', name: 'Cube', blurb: 'Tumbling blocks from three woods and 60° diamonds.' },
  { id: 'interlocking', name: 'Interlocking cube', blurb: 'Open cube frames that weave through each other. The hardest build here.' },
]
export const isStrips = (p: PatternId) => p === 'striped' || p === 'flipped' || p === 'chevron'

export interface Wood { id: string; name: string; color: string; price: number /* per board foot */ }
export interface Strip { wood: string; width: number }

/** Every length is in mm, whatever units are displayed. */
export interface Design {
  name: string
  units: Units
  pattern: PatternId
  length: number
  width: number
  thickness: number
  rough: number
  stock: number
  strips: Strip[]
  flips: number[]
  chevronAngle: number
  cubeMethod: 'hexagon' | 'stacked'
  cubeWoods: { top: string; left: string; right: string }
  lockWoods: { a: string; b: string; c: string; shadow: string }
  /** Triangle side as a multiple of the beam's slanted edge. Must exceed 4. */
  lockRatio: number
  kerf: number
  panelFlatten: number
  sliceFlatten: number
  edgeTrim: number
  maxPanel: number
  defects: number
  woods: Wood[]
}

const W = (id: string, name: string, color: string, price: number): Wood => ({ id, name, color, price })

/** Prices are placeholders to edit, not quotes. */
export const DEFAULT_WOODS: Wood[] = [
  W('maple', 'Hard maple', '#e3c08d', 8),
  W('walnut', 'Walnut', '#4d3426', 14),
  W('cherry', 'Cherry', '#b5693f', 10),
  W('purpleheart', 'Purpleheart', '#6b3355', 15),
  W('padauk', 'Padauk', '#a23c22', 18),
  W('wenge', 'Wenge', '#2e231e', 24),
  W('sapele', 'Sapele', '#8a4a30', 12),
  W('beech', 'Beech', '#cfa077', 7),
  W('hickory', 'Hickory', '#bd925f', 8),
  W('jatoba', 'Jatoba', '#8c3f2a', 13),
]

export function defaultDesign(): Design {
  return {
    name: 'My cutting board', units: 'in', pattern: 'interlocking',
    length: 18 * IN, width: 12 * IN, thickness: 1.5 * IN,
    rough: IN, stock: 0.75 * IN,
    strips: [{ wood: 'walnut', width: 1.5 * IN }, { wood: 'maple', width: 1.5 * IN }],
    flips: [], chevronAngle: 45, cubeMethod: 'stacked',
    cubeWoods: { top: 'maple', left: 'cherry', right: 'walnut' },
    lockWoods: { a: 'maple', b: 'cherry', c: 'walnut', shadow: 'wenge' },
    lockRatio: 4.5,
    kerf: IN / 8, panelFlatten: IN / 16, sliceFlatten: IN / 8, edgeTrim: IN / 8,
    maxPanel: 30 * IN, defects: 10,
    woods: DEFAULT_WOODS.map((w) => ({ ...w })),
  }
}

export const LIMITS = {
  length: [75, 1500], width: [75, 1000], thickness: [10, 150], rough: [6, 110], stock: [6, 100],
  strip: [5, 300], chevronAngle: [15, 45], lockRatio: [4.2, 7], kerf: [0.5, 6],
  panelFlatten: [0, 4], sliceFlatten: [0, 12], edgeTrim: [0, 25], maxPanel: [200, 2500], defects: [0, 60],
} as const

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Turn untrusted data (file, link, storage) into a valid design, or throw. */
export function sanitize(input: unknown): Design {
  if (!isObj(input) || !PATTERNS.some((p) => p.id === input.pattern)) {
    throw new Error('This is not an On the Chop design.')
  }
  const base = defaultDesign()
  const num = (v: unknown, [lo, hi]: readonly [number, number], dflt: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt
  const str = (v: unknown, dflt: string, max = 60) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : dflt)

  const seen = new Set<string>()
  const woods = (Array.isArray(input.woods) ? input.woods : []).slice(0, 60).flatMap((w): Wood[] => {
    if (!isObj(w) || typeof w.id !== 'string' || !w.id || w.id.length > 60 || seen.has(w.id)) return []
    if (typeof w.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(w.color)) return []
    seen.add(w.id)
    return [{ id: w.id, name: str(w.name, 'Unnamed wood'), color: w.color, price: num(w.price, [0, 10000], 0) }]
  })
  const list = woods.length ? woods : base.woods
  const wood = (v: unknown, dflt: string) =>
    list.some((w) => w.id === v) ? (v as string) : list.some((w) => w.id === dflt) ? dflt : list[0].id
  const cw = isObj(input.cubeWoods) ? input.cubeWoods : {}
  const lw = isObj(input.lockWoods) ? input.lockWoods : {}
  const strips = (Array.isArray(input.strips) ? input.strips : []).slice(0, 80).filter(isObj)
    .map((s) => ({ wood: wood(s.wood, 'walnut'), width: num(s.width, LIMITS.strip, 1.5 * IN) }))

  return {
    name: str(input.name, base.name),
    units: input.units === 'mm' ? 'mm' : 'in',
    pattern: input.pattern as PatternId,
    length: num(input.length, LIMITS.length, base.length),
    width: num(input.width, LIMITS.width, base.width),
    thickness: num(input.thickness, LIMITS.thickness, base.thickness),
    rough: num(input.rough, LIMITS.rough, base.rough),
    stock: num(input.stock, LIMITS.stock, base.stock),
    strips: strips.length ? strips : base.strips.map((s) => ({ ...s, wood: wood(s.wood, s.wood) })),
    flips: [...new Set((Array.isArray(input.flips) ? input.flips : [])
      .filter((n): n is number => Number.isInteger(n) && n >= 0 && n < 400))],
    chevronAngle: num(input.chevronAngle, LIMITS.chevronAngle, base.chevronAngle),
    cubeMethod: input.cubeMethod === 'hexagon' ? 'hexagon' : 'stacked',
    cubeWoods: { top: wood(cw.top, 'maple'), left: wood(cw.left, 'cherry'), right: wood(cw.right, 'walnut') },
    lockWoods: { a: wood(lw.a, 'maple'), b: wood(lw.b, 'cherry'), c: wood(lw.c, 'walnut'), shadow: wood(lw.shadow, 'wenge') },
    lockRatio: num(input.lockRatio, LIMITS.lockRatio, base.lockRatio),
    kerf: num(input.kerf, LIMITS.kerf, base.kerf),
    panelFlatten: num(input.panelFlatten, LIMITS.panelFlatten, base.panelFlatten),
    sliceFlatten: num(input.sliceFlatten, LIMITS.sliceFlatten, base.sliceFlatten),
    edgeTrim: num(input.edgeTrim, LIMITS.edgeTrim, base.edgeTrim),
    maxPanel: num(input.maxPanel, LIMITS.maxPanel, base.maxPanel),
    defects: num(input.defects, LIMITS.defects, base.defects),
    woods: list,
  }
}

export const toFile = (d: Design) => JSON.stringify({ app: 'on-the-chop', version: 1, design: d }, null, 2)

export function fromFile(text: string): Design {
  let data: unknown
  try { data = JSON.parse(text) } catch { throw new Error('That file could not be read. Choose a design exported from On the Chop.') }
  if (isObj(data) && data.app === 'on-the-chop') {
    if (typeof data.version === 'number' && data.version > 1) throw new Error('This design was saved by a newer version of On the Chop.')
    return sanitize(data.design)
  }
  throw new Error('That file is not an On the Chop design.')
}

async function pipe(bytes: Uint8Array<ArrayBuffer>, t: GenericTransformStream): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(t)).arrayBuffer())
}

/** Woods a design actually uses. */
export function usedWoods(d: Design): string[] {
  const ids = isStrips(d.pattern) ? d.strips.map((s) => s.wood) : Object.values(d.pattern === 'cube' ? d.cubeWoods : d.lockWoods)
  return [...new Set(ids)]
}

export async function toToken(d: Design): Promise<string> {
  const round = (_k: string, v: unknown) => (typeof v === 'number' ? Number(v.toFixed(4)) : v)
  const out = await pipe(new TextEncoder().encode(JSON.stringify(d, round)), new CompressionStream('deflate-raw'))
  return btoa(String.fromCharCode(...out)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function fromToken(token: string): Promise<Design> {
  try {
    if (token.length > 60000) throw new Error()
    const bin = atob(token.replace(/-/g, '+').replace(/_/g, '/'))
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
    return sanitize(JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw')))))
  } catch {
    throw new Error('That share link is incomplete or damaged. Ask for a fresh copy.')
  }
}
