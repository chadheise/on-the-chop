import { describe, expect, it } from 'vitest'
import { area, clip, makePlan, type Pt } from './geometry'
import { defaultDesign, fromFile, fromToken, sanitize, toFile, toToken, type Design } from './model'
import { boardRows, bounds } from './figures'
import { makeSteps } from './instructions'
import { fieldText, fmt, IN, parseLength } from './units'

const make = (over: Partial<Design>): Design => ({ ...defaultDesign(), ...over })
const inside = ([x, y]: Pt, pts: Pt[]) => {
  let pos = false, neg = false
  pts.forEach(([x1, y1], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length]
    const c = (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)
    if (c > 0) pos = true
    if (c < 0) neg = true
  })
  return !(pos && neg)
}

const cases: [string, Partial<Design>][] = [
  ['striped', { pattern: 'striped' }],
  ['flipped', { pattern: 'flipped', flips: [2, 3] }],
  ['chevron 45', { pattern: 'chevron' }],
  ['chevron 20', { pattern: 'chevron', chevronAngle: 20, flips: [1] }],
  ['cube stacked', { pattern: 'cube', cubeMethod: 'stacked' }],
  ['cube hexagon', { pattern: 'cube', cubeMethod: 'hexagon' }],
  ['interlocking', { pattern: 'interlocking' }],
  ['interlocking open', { pattern: 'interlocking', lockRatio: 6, stock: 10 }],
]

describe('every pattern tiles the board', () => {
  for (const [name, over] of cases) for (const size of [{}, { length: 611, width: 407 }, { length: 200, width: 900, stock: 12 }]) {
    it(`${name} ${JSON.stringify(size)}`, () => {
      const plan = makePlan(make({ ...over, ...size }))
      const total = plan.polys.reduce((n, p) => n + area(clip(p.pts, plan.length, plan.width)), 0)
      expect(total / (plan.length * plan.width)).toBeCloseTo(1, 6)
      for (let i = 1; i < 300; i++) {
        const pt: Pt = [((i * 0.61803) % 1) * plan.length, ((i * 0.41421 + 0.137) % 1) * plan.width]
        expect(plan.polys.filter((p) => inside(pt, p.pts)).length).toBe(1)
      }
      for (const c of plan.costs) expect(c.bought).toBeGreaterThan(c.finished)
    })
  }
})

describe('cut lists', () => {
  it('works out a striped board by hand-checkable numbers', () => {
    const p = makePlan(make({ pattern: 'striped' }))
    expect(p.pitch / IN).toBeCloseTo(11 / 16)
    expect(p.rows).toBe(26)
    expect(p.width / IN).toBeCloseTo(12)
    expect(p.sliceCut / IN).toBeCloseTo(1.625)
    // 26 slices x 1.75" pitch in panels of at most 30": 2 panels of 13, each 23.75" long.
    expect(p.batch).toMatchObject({ panels: 2, perPanel: 13, spare: 0 })
    expect(p.batch.panelLength / IN).toBeCloseTo(23.75)
    expect(p.parts.reduce((n, x) => n + x.count, 0)).toBe(16)
  })
  it('includes kerf and defects in cost', () => {
    const cost = (o: Partial<Design>) => makePlan(make({ pattern: 'striped', ...o })).totalCost
    expect(cost({ kerf: 5 })).toBeGreaterThan(cost({ kerf: 1 }))
    expect(cost({ defects: 20 }) / cost({ defects: 0 })).toBeCloseTo(1.2)
  })
  it('prices a board foot correctly', () => {
    const d = make({ pattern: 'striped', defects: 0, strips: [{ wood: 'maple', width: 50 }] })
    d.woods.forEach((w) => (w.price = 10))
    const p = makePlan(d)
    const bf = p.parts.reduce((n, x) => n + (x.count * x.uses * (x.length + d.kerf)) / IN / IN / 144, 0) * (d.rough / IN)
    expect(p.totalCost).toBeCloseTo(bf * 10, 2)
  })
  it('has equal beams per wood across a full interlocking repeat', () => {
    const p = makePlan(make({ width: 9 * (4.5 * 0.75 * IN) / (Math.sqrt(3) / 2), edgeTrim: 0 }))
    const beams = p.parts.filter((x) => x.label === 'Beam')
    const per = (w: string) => beams.filter((b) => b.wood === w).reduce((n, b) => n + b.count, 0)
    expect(Math.abs(per('maple') - per('cherry'))).toBeLessThanOrEqual(4)
    // Outer length of a beam is the triangle side less one bevelled edge.
    expect(beams[0].width).toBeCloseTo(p.lock!.side - p.lock!.a)
  })
  it('warns when flipping cannot change the pattern', () => {
    expect(makePlan(make({ pattern: 'flipped', width: 10.5 * IN })).warnings.join()).toContain('same in both directions')
    expect(makePlan(make({ pattern: 'flipped' })).warnings.join()).not.toContain('same in both directions')
  })
})

describe('units', () => {
  it('parses what a woodworker types', () => {
    for (const [t, v] of [['3/4', 0.75], ['1 1/2', 1.5], ['1-1/2"', 1.5], ['.75', 0.75], ['2in', 2]] as const)
      expect(parseLength(t, 'in')! / IN).toBeCloseTo(v)
    expect(parseLength('19 mm', 'in')).toBe(19)
    expect(parseLength('38', 'mm')).toBe(38)
    for (const bad of ['', 'abc', '1/0', '-3', '1..2']) expect(parseLength(bad, 'in')).toBeNull()
  })
  it('formats', () => {
    expect(fmt(1.5 * IN, 'in')).toBe('1\u00a01/2"')
    expect(fmt(0.866 * IN, 'in')).toBe('7/8" (0.866")')
    expect(fmt(19.05, 'mm')).toMatch(/^19\.1? mm$|^19\.1 mm$/)
    expect(parseLength(fieldText(19.05, 'in'), 'in')).toBeCloseTo(19.05)
  })
})

const rounded = (d: Design) => JSON.parse(JSON.stringify(d, (_k, v) => (typeof v === 'number' ? Number(v.toFixed(3)) : v)))

describe('saving and sharing', () => {
  const d = make({ name: 'Été 🌲', pattern: 'chevron', flips: [3, 7] })
  it('round-trips a file', () => expect(fromFile(toFile(d))).toEqual(d))
  it('round-trips a link', async () => {
    const token = await toToken(d)
    expect(token).toMatch(/^[\w-]+$/)
    expect(token.length).toBeLessThan(1500)
    const back = await fromToken(token)
    expect({ ...back, ...rounded(back) }).toEqual({ ...d, ...rounded(d) })
  })
  it('rejects junk', async () => {
    expect(() => fromFile('nope')).toThrow()
    expect(() => fromFile('{"a":1}')).toThrow()
    await expect(fromToken('!!!')).rejects.toThrow('share link')
  })
  it('repairs hostile values', () => {
    const s = sanitize({ pattern: 'cube', length: 1e9, stock: NaN, strips: [{ wood: 'x', width: -4 }], woods: [{ id: 'z', name: 'Z', color: 'url(x)' }], cubeWoods: { top: '__proto__' } })
    expect(s.length).toBe(1500)
    expect(s.strips[0].width).toBe(5)
    expect(s.cubeWoods.top).toBe('maple')
    expect(() => makePlan(s)).not.toThrow()
  })
})

describe('instructions', () => {
  const turn = (pts: Pt[]) => pts.reduce((n, [x, y], i) => n + x * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * y, 0)
  for (const [name, over] of cases) for (const units of ['in', 'mm'] as const) {
    it(`${name} in ${units} has complete text`, () => {
      const d = make({ ...over, units })
      const steps = makeSteps(d, makePlan(d))
      expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length)
      expect(JSON.stringify(steps)).not.toMatch(/NaN|undefined|Infinity|null pieces/)
    })
  }
  it('draws row logs unmirrored, matching the triangle drawings', () => {
    const d = make({})
    const steps = makeSteps(d, makePlan(d))
    const tri = steps.find((s) => s.id === 'triangles')!.figures!.find((f) => f.caption === 'Triangle C')!.polys
    const log = steps.find((s) => s.id === 'panel')!.figures!.find((f) => f.caption.startsWith('Odd-row log'))!.polys // starts with triangle C
    for (let i = 0; i < 5; i++) expect(Math.sign(turn(log[i].pts))).toBe(Math.sign(turn(tri[i].pts)))
  })
  for (const [name, over] of cases) for (const size of [{}, { length: 200, width: 700, stock: 12 }, { length: 80, width: 80, stock: 30 }]) {
    it(`${name} drawings are sound ${JSON.stringify(size)}`, () => {
      const d = make({ ...over, ...size })
      for (const s of makeSteps(d, makePlan(d))) for (const f of s.figures ?? []) {
        expect(f.polys.length, f.caption).toBeGreaterThan(0)
        const nums = [...f.polys.map((p) => p.pts), ...(f.cuts ?? []), ...(f.glue ?? []), ...(f.arrows ?? []), (f.labels ?? []).map((l) => l.at)].flat(2)
        expect(nums.every(Number.isFinite), f.caption).toBe(true)
      }
    })
  }
  it('splits the board into rows that match the glued panels', () => {
    for (const cubeMethod of ['stacked', 'hexagon'] as const) {
      const plan = makePlan(make({ pattern: 'cube', cubeMethod }))
      const rows = boardRows(plan, cubeMethod)
      expect(rows).toHaveLength(plan.rows)
      const each = cubeMethod === 'stacked' ? plan.panelWidth * plan.pitch : plan.perRow * 3 * (0.75 * IN) * plan.edge
      for (const r of rows) expect(r.reduce((n, p) => n + area(p.pts), 0) / each).toBeCloseTo(1, 5)
    }
    const lock = makePlan(make({}))
    boardRows(lock, 'lock').forEach((r, i) => expect(r).toHaveLength((i % 2 ? lock.lock!.odd : lock.lock!.even).length * 5))
  })
  it('dry-fits one of each triangle around a corner', () => {
    const d = make({})
    const fig = makeSteps(d, makePlan(d)).find((s) => s.id === 'triangles')!.figures!.at(-1)!
    expect(fig.labels!.map((l) => l.text).sort().join('')).toBe('ABCDEF')
  })

  it('builds stacked cubes from square-edged strips in two alternating sets', () => {
    const d = make({ pattern: 'cube' })
    const plan = makePlan(d)
    const { top, left, right } = d.cubeWoods
    const count = (w: string) => plan.parts.filter((p) => p.wood === w).reduce((n, p) => n + p.count, 0)
    expect(count(left)).toBe(count(right))
    expect(count(top)).toBe(2 * (count(left) + count(right)))
    const strips = makeSteps(d, plan).find((s) => s.id === 'panel')!.figures![0].polys
    for (let i = 0; i < 12; i += 3) {
      const group = strips.slice(i, i + 3)
      expect(group.map((p) => p.wood)).toEqual([top, i % 2 ? left : right, top])
      const b = bounds(group)
      expect(b.x1 - b.x0).toBeCloseTo(1.5 * plan.edge)
      expect(b.y1 - b.y0).toBeCloseTo(d.stock)
      expect(group.reduce((n, p) => n + area(p.pts), 0)).toBeCloseTo(1.5 * plan.edge * d.stock) // fills the rectangle
    }
  })
  it('makes every second cube row by spinning the same slice end for end', () => {
    const plan = makePlan(make({ pattern: 'cube' }))
    const [first, second] = boardRows(plan, 'stacked')
    const key = (p: { pts: Pt[]; wood: string | null }) => p.wood + p.pts.map(([x, y]) => `${Math.round(x * 100)},${Math.round(y * 100)}`).sort().join(' ')
    // A half turn about the center of row 1, then moved over one row.
    const spun = first.map((p) => ({ ...p, pts: p.pts.map(([x, y]) => [2 * plan.pitch - x, plan.width - y] as Pt) }))
    expect(spun.map(key).sort()).toEqual(second.map(key).sort())
  })
  it('shows the same cubes from either build method', () => {
    // Areas by wood must match to within the edge pieces.
    const share = (cubeMethod: 'stacked' | 'hexagon') => makePlan(make({ pattern: 'cube', cubeMethod, length: 900, width: 700 })).costs.map((c) => c.finished)
    const [s, h] = [share('stacked'), share('hexagon')]
    for (const list of [s, h]) for (const v of list) expect(v / (list[0] + list[1] + list[2])).toBeCloseTo(1 / 3, 1)
  })
})
