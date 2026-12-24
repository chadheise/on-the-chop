import { LOCK_SEQUENCE, rowFlipped, S60, TAN30, triPieces, type Plan, type Pt } from './geometry'
import { boardRows, burst, clamped, crosscutFigure, finalGlue, layout, leanOf, rect, ripFigure, rollFigures, rowsApart, shift, stackApart, topBands, trimFigure, type Figure, type FigPoly, type Line } from './figures'
import { DEFAULT_WOODS, type Design } from './model'
import { nameOf } from './render'
import { fmt } from './units'

export interface Step {
  id: string
  title: string
  body: string[]
  jig?: string
  tips?: string[]
  safety?: string
  figures?: Figure[]
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Built-in wood names read as common nouns mid-sentence; custom names keep their capitals. */
const prose = (name: string) => (DEFAULT_WOODS.some((w) => w.name === name) ? name.toLowerCase() : name)

export function makeSteps(d: Design, plan: Plan): Step[] {
  const f = (mm: number) => fmt(mm, d.units)
  const wood = (id: string) => prose(nameOf(d.woods, id))
  const steps: Step[] = []
  const t = d.stock
  const e = plan.edge
  const b = plan.batch
  const deg = Math.round(d.chevronAngle)
  const woodNames = [...new Set(plan.parts.map((p) => wood(p.wood)))]
  const longest = Math.max(...plan.parts.map((p) => p.length))

  steps.push({
    id: 'mill', title: 'Mill the lumber',
    body: [
      `Joint one face and one edge of the ${woodNames.join(', ')}, then plane every board to exactly ${f(t)}. Run all the boards through at the same planer setting so they match.`,
      `Crosscut to at least ${f(longest)}, the longest piece in the cut list. Mill one extra length to use for test cuts.`,
    ],
    tips: ['Let the wood sit in your shop for a few days first. All species should be at a similar moisture content, ideally 6–8%.',
      ...(t !== d.rough ? [] : ['Your rough and milled sizes are the same, so this plan leaves nothing to plane away. That only works with stock that is already flat.'])],
  })

  const slicePitch = plan.sliceCut + d.kerf
  const rows = boardRows(plan, plan.lock ? 'lock' : plan.strips.length ? 'strips' : d.cubeMethod)
  const hexRows = d.pattern === 'cube' && d.cubeMethod === 'hexagon'
  const crosscut = (what: string, count: string, figures: Figure[]): Step => ({
    id: 'crosscut', title: 'Crosscut into slices',
    body: [
      `Square one end, then crosscut ${what} into slices ${f(plan.sliceCut)} long. ${count}`,
      `That is your ${f(d.thickness)} finished thickness plus ${f(d.sliceFlatten)} for flattening.`,
    ],
    jig: 'Crosscut sled with a stop block. Use a spacer against the stop, or a flip stop, so slices are never trapped between the block and the blade.',
    tips: ['Number the slices as they come off so the grain stays in sequence.', 'Put tape or a backer board on the exit side to prevent tearout.'],
    safety: 'Clamp or firmly hold short pieces to the sled. Never use the rip fence as a stop for a crosscut.',
    figures,
  })
  const countText = (x: typeof b) => `You need ${x.needed}; ${plural(x.panels, 'panel')} at ${x.perPanel} each gives ${x.panels * x.perPanel}${x.spare ? `, so ${x.spare} spare` : ''}.`

  const cutPanel = (polys: FigPoly[], x = b, name = 'Panel from above') => crosscutFigure(topBands(polys), x.panelLength, slicePitch, x.perPanel, (x.panelLength - x.perPanel * slicePitch) / 2, `${name}: ${plural(x.perPanel, 'slice')}`)

  if (plan.strips.length) {
    const chevron = d.pattern === 'chevron'
    const rip = plan.parts.map((p) => `${p.count} × ${wood(p.wood)} at ${f(p.width)}${p.label === 'Edge strip' ? ' (edge strip, includes trim)' : ''}`).join('; ')
    const tan = chevron ? plan.slant / plan.pitch : 0
    const trim = chevron ? 0 : d.edgeTrim
    let x = 0
    const end = plan.strips.length - 1
    const section = plan.strips.map((s, i) => {
      const w = s.width + (i === 0 ? trim : 0) + (i === end ? trim : 0)
      const k = t * tan
      const poly = { wood: s.wood, pts: [[x, 0], [x + w, 0], [x + w + k, t], [x + k, t]] as Pt[] }
      x += w
      return poly
    })
    steps.push({
      id: 'rip', title: chevron ? `Rip strips with the blade tilted ${deg}°` : 'Rip the strips',
      body: [
        `Rip: ${rip}. Each is ${f(b.panelLength)} long.`,
        chevron
          ? `Tilt the blade to ${deg}° and bevel one edge of each board first. Then set the fence for the strip width, measured across the face, and keep the same face down for every pass. Each strip comes out as a parallelogram with two parallel slanted edges.`
          : 'Set the fence once for each width and rip every strip of that width before moving it.',
      ],
      jig: chevron ? 'Digital angle gauge on the blade, plus a sacrificial fence sitting tight to the table so the sharp edge cannot slip under it.' : 'Thin-rip jig for narrow strips, and a push block that covers the full strip.',
      tips: chevron ? ['Set two offcuts edge to edge before cutting good stock. Their faces should lie dead flat.'] : ['A sharp rip blade leaves edges ready for glue. If you see burn marks or ridges, joint them off.'],
      safety: chevron ? 'Tilt the blade away from the fence so the strip is not trapped under the blade.' : undefined,
      figures: chevron ? [ripFigure(plan.strips[0].wood, t, plan.strips[0].width, t * tan, false, 'End view: every cut slants the same way')] : undefined,
    })
    steps.push({
      id: 'panel', title: `Glue-up 1: ${b.panels === 1 ? 'the panel' : `${b.panels} matching panels`}`,
      body: [`Lay out ${plural(plan.strips.length, 'strip')} in this order: ${describe(plan, d)}. Glue them edge to edge into a panel about ${f(plan.panelWidth)} wide and ${f(b.panelLength)} long.`,
        ...(b.panels > 1 ? ['Keep the strip order identical in every panel.'] : [])],
      jig: 'Flat clamping cauls wrapped in packing tape, top and bottom, to stop the strips sliding.',
      tips: ['Dry-clamp first. Spread a thin, even coat on every joint; you want a small bead of squeeze-out along the full length.',
        chevron ? 'Slanted edges want to climb over each other. Tighten the cauls lightly first, then the bar clamps, then go back and forth.' : 'Alternate clamps above and below the panel to keep it flat.',
        'Use a water-resistant glue such as a Type I PVA. Leave it in clamps for at least an hour, and wait a day before machining.'],
      figures: [
        layout(section.map((p) => [p]), 'End view: lay the strips out in order and glue each joint', section.length <= 14 ? section.map((_, i) => String(i + 1)) : undefined),
        clamped(section, chevron ? 'Clamped: cauls hold it flat, bevelled scrap protects the ends' : 'Clamped: cauls hold it flat, scrap protects the edges'),
      ],
    })
    steps.push({
      id: 'flatten', title: 'Flatten the panel',
      body: [`Scrape off the glue, then plane or sand both faces to ${f(plan.pitch)}. This becomes the depth of each row, so keep every panel the same.`,
        ...(chevron ? ['Take equal amounts off each face, or the points of the chevron will not meet.'] : [])],
      jig: 'Planer or drum sander. This is still long grain, so a planer is safe here.',
    })
    steps.push(crosscut(b.panels === 1 ? 'the panel' : 'each panel', countText(b), [cutPanel(section)]))
    const flips = d.flips.filter((r) => r < plan.rows).sort((m, n) => m - n).map((r) => r + 1)
    steps.push({
      id: 'arrange', title: 'Stand the slices up and arrange the rows',
      body: [
        'Roll every slice 90° so its end grain faces up, and line the rows up side by side.',
        d.pattern === 'striped' ? 'Keep every slice facing the same way so the stripes run through.'
          : chevron ? 'Turn every second slice over so its bottom face is on top, keeping the strip order the same from front to back. The slants now mirror each other and form points.'
            : 'Spin every second slice end for end, so its strip order is reversed.',
        ...(flips.length ? [`Your custom rows go against that rule. Turn ${flips.length === 1 ? 'row' : 'rows'} ${flips.join(', ')} the opposite way.`] : []),
      ],
      tips: ['Check the layout against the preview, then draw a large triangle across all the rows in chalk so you can put them back in order.'],
      figures: [
        ...rollFigures(section, plan.sliceCut),
        rowsApart(rows, { count: 6, gap: plan.pitch * 0.7, glue: true, caption: `From above: first ${plural(Math.min(6, plan.rows), 'row')}${d.pattern === 'striped' && !flips.length ? '' : '. * means turned'}`,
          names: rows.map((_, i) => `${i + 1}${rowFlipped(d, i) ? '*' : ''}`) }),
        rowsApart(rows, { count: 6, gap: 0, caption: 'Pushed together' }),
      ],
    })
  }

  if (d.pattern === 'cube' && d.cubeMethod === 'stacked') {
    const { top, left, right } = d.cubeWoods
    const sticks = plan.units * b.panels
    const s = plan.stacks
    const H = 3 * t
    const lean = H * TAN30
    const cutStep = e + d.kerf / S60
    const stackW = s.width
    const cuts: [Pt, Pt][] = Array.from({ length: s.sticksEach + 1 }, (_, i) => [[lean + i * cutStep, -4], [i * cutStep - 4 * TAN30, H + 4]] as [Pt, Pt])
    // One stick, shown lying on its sawn face.
    const dia = (i: number): Pt[] => [[i * e + t * TAN30, 0], [(i + 1) * e + t * TAN30, 0], [(i + 1) * e, t], [i * e, t]]
    const stick = [0, 1, 2].map((i) => ({ pts: dia(i), wood: i === 1 ? right : top }))
    const trims: [Pt, Pt][] = [0, 2].map((i) => [[i * e + t * TAN30, 0], [(i + 1) * e, t]] as [Pt, Pt])
    const row: Figure['polys'] = []
    for (let k = 0; k < plan.units; k++) {
      const X = k * 3 * e, q = e / 2
      row.push({ pts: [[X, 0], [X + e, 0], [X + q, t]], wood: top })
      row.push({ pts: [[X + e, 0], [X + 2 * e, 0], [X + 1.5 * e, t], [X + q, t]], wood: right })
      row.push({ pts: [[X + 2 * e, 0], [X + 2.5 * e, t], [X + 1.5 * e, t]], wood: top })
      row.push({ pts: [[X + 2 * e, 0], [X + 3 * e, 0], [X + 3.5 * e, t], [X + 2.5 * e, t]], wood: left })
    }
    const panel = row.map((p) => ({ ...p, pts: p.pts.map(([x, y]) => [x, t - y] as Pt) }))
    const pairs = Array.from({ length: plan.units }, (_, k) => [panel.slice(k * 4, k * 4 + 3), panel.slice(k * 4 + 3, k * 4 + 4)]).flat()
    steps.push({
      id: 'stack', title: `Glue-up 1: ${plural(s.count, 'stack')} of three`,
      body: [`Glue three boards face to face: ${wood(top)}, ${wood(right)}, ${wood(top)}. Each board is ${f(t)} thick, ${f(s.width)} wide and ${f(b.panelLength)} long. Make ${plural(s.count, 'stack')}.`],
      jig: 'Thick, flat cauls top and bottom, with clamps every 6" (150 mm).',
      tips: ['A pinch of table salt or two brad nails in the waste at each end stops the boards sliding. Keep nails well clear of every saw cut.',
        'Do not plane the stack afterward. All three layers must stay the same thickness.'],
      figures: [stackApart([top, right, top], stackW, t, 'End view: glue the three boards face to face'), { caption: 'Glued stack, with the angled cuts to come', polys: [top, right, top].map((w, i) => ({ pts: rect(0, i * t, stackW, t), wood: w })), cuts }],
    })
    steps.push({
      id: 'slab', title: 'Cut the stacks into angled strips',
      body: [`Tilt the blade 30° and rip each stack into strips. Make one cleanup pass to establish the angle, then set the fence for ${f(e)} measured along the face of the stack. Cut ${plural(sticks, 'strip')} in total${s.count > 1 ? `, up to ${s.sticksEach} per stack` : ''}.`,
        `Each strip is ${f(t)} thick and shows three identical diamonds in a line.`],
      jig: 'Digital angle gauge and a tall sacrificial fence. A bandsaw with a tilted table also works; clean up the faces with a light sanding pass.',
      tips: [`Check the first strip: the diamond's four sides should all measure ${f(e)}.`],
      safety: `The blade must cut through ${f(3 * t / S60)} of wood at an angle. Take it in two passes if your saw labors, with the blade tilted away from the fence.`,
      figures: [{ caption: 'One strip lying flat, with the two trim cuts', polys: stick, cuts: trims }],
    })
    steps.push({
      id: 'trim', title: 'Trim both ends of each strip',
      body: [`Lay a strip on its sawn face. With the blade still at 30°, cut each outer ${wood(top)} diamond in half, corner to corner across its short diagonal. Do both ends of all ${plural(sticks, 'strip')}. The two new edges are parallel and slant the opposite way to the glue lines.`,
        `Each trimmed strip measures ${f(2 * e)} across its face: half a diamond of ${wood(top)}, a full diamond of ${wood(right)}, then another half of ${wood(top)}.`],
      jig: 'Sacrificial fence with a stop, or a narrow carrier board with a cleat that holds the strip at the same place for each cut.',
      tips: ['Cut a test strip first. The kerf must fall on the waste side of the diagonal.', `The offcuts are small ${wood(top)} triangles. The cost estimate counts them as waste.`],
      figures: [{
        caption: 'Keep the middle piece. The gray ends are offcuts.',
        polys: [
          { wood: top, pts: [[e / 2, 0], [1.5 * e, 0], [e, t]] },
          stick[1],
          { wood: top, pts: [[2.5 * e, 0], [3 * e, t], [2 * e, t]] },
          ...shift([{ wood: null, tool: true, pts: [[e / 2, 0], [e, t], [0, t]] }], -t * 0.4, 0),
          ...shift([{ wood: null, tool: true, pts: [[2.5 * e, 0], [3.5 * e, 0], [3 * e, t]] }], t * 0.4, 0),
        ],
      }],
    })
    steps.push({
      id: 'single', title: `Rip the single ${wood(left)} diamonds`,
      body: [`With the same 30° tilt and ${f(e)} fence setting, rip ${plural(sticks, 'stick')} of ${wood(left)}, ${f(b.panelLength)} long. Keep the same face down for every pass so both edges stay parallel.`],
      safety: 'Use a push block that supports the full stick, and tilt the blade away from the fence.',
      figures: [ripFigure(left, t, e, e / 2, false, 'End view: every cut slants the same way')],
    })
    steps.push({
      id: 'panel', title: `Glue-up 2: ${b.panels === 1 ? 'the row panel' : `${b.panels} row panels`}`,
      body: [`Alternate one trimmed strip and one ${wood(left)} stick until you have ${plan.units} of each. All the joints slant the same way. Glue them into a flat panel ${f(t)} thick and about ${f(plan.panelWidth)} wide.`],
      jig: 'A flat, waxed board with a fence along one edge, plus taped cauls across the top.',
      tips: ['Mark the end that matches the drawing. Seen from the other end, the left and right faces swap.', 'Lightly tighten the cauls before the bar clamps, because slanted joints like to ride up.', 'Scrape off glue while it is rubbery. Sand the faces only enough to clean them, since the panel must stay the same thickness.'],
      figures: [layout(pairs.slice(0, 4), 'End view: trimmed strips (1) and single sticks (2) alternate', ['1', '2', '1', '2']), clamped(panel, 'Whole row panel, clamped')],
    })
    steps.push(crosscut(b.panels === 1 ? 'the row panel' : 'each row panel', countText(b), [cutPanel(panel)]))
    steps.push({
      id: 'arrange', title: 'Stand the rows up and line up the cubes',
      body: [`Turn every slice end grain up, with the marked faces showing. Shift every second row by ${f(1.5 * e)}, exactly half a repeat. The half diamonds of ${wood(top)} meet across the joint and the cubes appear.`],
      tips: ['Line up the points by eye at the middle of the board, then work outward so any error is shared between both ends.', 'The edges will be stepped. They get trimmed after the final glue-up.'],
      figures: [...rollFigures(panel, plan.sliceCut),
        rowsApart(rows, { count: 6, gap: t * 0.7, glue: true, names: rows.map((_, i) => String(i + 1)), caption: `From above: even rows shift by ${f(1.5 * e)}` }),
        rowsApart(rows, { count: 6, gap: 0, caption: 'Pushed together: the cubes appear' })],
    })
  }

  if (d.pattern === 'cube' && d.cubeMethod === 'hexagon') {
    const { top, left, right } = d.cubeWoods
    const sticks = plan.perRow * b.panels
    const hex = (cx: number, cy: number): Figure['polys'] => {
      const P = (x: number, y: number): Pt => [cx + x * t, cy + y * e]
      return [
        { pts: [P(0, 0), P(1, -0.5), P(0, -1), P(-1, -0.5)], wood: top },
        { pts: [P(0, 0), P(1, -0.5), P(1, 0.5), P(0, 1)], wood: right },
        { pts: [P(0, 0), P(0, 1), P(-1, 0.5), P(-1, -0.5)], wood: left },
      ]
    }
    steps.push({
      id: 'rip', title: 'Rip the diamond sticks',
      body: [`Tilt the blade 30°. Bevel one edge of each board, then set the fence for ${f(e)} measured across the face. Keep the same face down for every pass.`,
        `Cut ${plural(sticks, 'stick')} each of ${wood(top)}, ${wood(left)} and ${wood(right)}, ${f(b.panelLength)} long.`],
      jig: 'Digital angle gauge and a sacrificial fence sitting tight to the table.',
      tips: [`All four sides of each stick should measure ${f(e)}. Hold three offcuts together: they must close into a hexagon with no gap.`],
      safety: 'Tilt the blade away from the fence and use a push block that covers the stick.',
      figures: [ripFigure(top, t, e, e / 2, false, 'End view: every cut slants the same way')],
    })
    steps.push({
      id: 'hex', title: `Glue-up 1: ${plural(sticks, 'hexagon log')}`,
      body: [`Glue one stick of each wood into a hexagon, with the wide corners meeting in the center. It should measure ${f(2 * t)} across the flats. Make ${sticks}, all with the woods in the same position.`],
      jig: 'Painter\'s tape: lay the sticks side by side on it, glue, then roll them closed. Hold with rubber bands or hose clamps.',
      tips: ['Wipe off squeeze-out at once. Dried glue on the outside will stop the logs fitting together.', 'Mark the top wood on the end of each log.'],
      figures: [
        burst(hex(t, e), [t, e], e * 0.35, [[[[t, e], [2 * t, e / 2]]], [[[t, e], [t, 2 * e]]], [[[t, e], [0, e / 2]]]], 'End view: glue the three inside joints'),
        { caption: 'Closed up into a hexagon', polys: hex(t, e) },
      ],
    })
    steps.push({
      id: 'panel', title: `Glue-up 2: ${b.panels === 1 ? 'one row of logs' : `${b.panels} rows of logs`}`,
      body: [`Glue ${plural(plan.perRow, 'hexagon log')} side by side, flat to flat, with the ${wood(top)} diamonds all pointing the same way.`],
      jig: 'A cradle: a flat board with 60° notches or V-shaped strips that keeps each log upright.',
      tips: ['Glue in groups of three or four, then join the groups.', 'Check the row stays straight against a fence.'],
      figures: [
        { caption: 'End view: glue the flat sides',
          polys: Array.from({ length: Math.min(4, plan.perRow) }, (_, i) => hex(t + 2.7 * t * i, e)).flat(),
          glue: Array.from({ length: Math.min(4, plan.perRow) - 1 }, (_, i): Line => [[2.7 * t * (i + 1), e / 2], [2.7 * t * (i + 1), 1.5 * e]]) },
        { caption: 'Part of a row, closed up', polys: Array.from({ length: Math.min(4, plan.perRow) }, (_, i) => hex(t + 2 * t * i, e)).flat() },
      ],
    })
    steps.push(crosscut(b.panels === 1 ? 'the row' : 'each row', countText(b), [
      crosscutFigure(Array.from({ length: plan.perRow }, (_, i) => ({ from: i * 2 * t, to: (i + 1) * 2 * t, wood: top })), b.panelLength, slicePitch, b.perPanel, (b.panelLength - b.perPanel * slicePitch) / 2, `Row from above: ${plural(b.perPanel, 'slice')}`)]))
    steps.push({
      id: 'arrange', title: 'Nest the rows',
      body: [`Stand the slices end grain up. The zigzag edge of each row fits into the next, shifted by half a hexagon (${f(t)}). These rows run along the length of the board.`],
      tips: ['Dry-fit the whole board. If a row will not seat, look for dried glue in the valleys first.'],
      figures: [
        rowsApart(rows, { count: 4, gap: e * 0.8, across: true, names: rows.map((_, i) => String(i + 1)), caption: `From above: even rows shift by ${f(t)}` }),
        rowsApart(rows, { count: 4, gap: 0, across: true, caption: 'Nested together' }),
      ],
    })
  }

  if (plan.lock) {
    const { a, side, pitch, even, odd, evenBatch: eb, oddBatch: ob } = plan.lock
    const w = d.lockWoods
    const both = plan.rows > 1
    const sum = both ? eb.panels + ob.panels : eb.panels
    const triFig = (i: number, x: number): Figure => {
      const type = LOCK_SEQUENCE[i]
      return {
        caption: `Triangle ${type.id}`,
        polys: triPieces(type, x, side / 2, side, a).map((p) => ({ pts: p.pts, wood: w[p.key] })),
      }
    }
    const need = LOCK_SEQUENCE.map((s) => ({ id: s.id, n: even.filter((x) => x.type === s).length * eb.panels + (both ? odd.filter((x) => x.type === s).length * ob.panels : 0) }))
    const seq = (l: typeof even) => l.map((x) => x.type.id).join(' ')
    const rowFig = (l: typeof even, caption: string): Figure => ({
      caption,
      // Lying on its side. This must stay a rotation, not a transpose: a mirrored drawing gets glued up backwards.
      polys: l.flatMap((x) => triPieces(x.type, 0, x.cy, side, a).map((p) => ({ pts: p.pts.map(([m, n]) => [n, pitch - m] as Pt), wood: w[p.key] }))),
      labels: l.map((x) => ({ at: [x.cy, x.type.apex === 'right' ? (2 * pitch) / 3 : pitch / 3] as Pt, text: x.type.id })),
    })
    const s = side - 4 * a
    const counts = (label: string) => plan.parts.filter((p) => p.label === label).map((p) => `${p.count} × ${wood(p.wood)}${both && Math.abs(eb.panelLength - ob.panelLength) > 0.01 ? ` at ${f(p.length)} long` : ''}`).join('; ')
    steps.push({
      id: 'rip', title: 'Rip the beams and core sticks',
      body: [
        `Every beam and core stick is a symmetrical 60° trapezoid ${f(t)} thick. Tilt the blade 30° and bevel the first edge. Turn the board over between cuts so the two edges lean toward each other.`,
        `Beams, ${f(side - a)} across the wide face: ${counts('Beam')}.`,
        `Core sticks, ${f(side - 3 * a)} across the wide face: ${counts('Core stick')}.`,
        `Lengths are in the cut list. Rip from long boards, then crosscut the sticks to length.`,
      ],
      jig: 'Digital angle gauge and a sacrificial fence that touches the table, so sharp edges cannot slip underneath.',
      tips: ['Every beam must be the same width. Rip them all at one fence setting.', 'Cut three beams from scrap and check they close around a core before cutting good stock.'],
      safety: 'Tilt the blade away from the fence. Rip pieces at least 12" (300 mm) long, and use a push block.',
      figures: [ripFigure(w.a, t, side - a, leanOf(t), true, 'End view of beams: turn the board over after every cut')],
    })
    steps.push({
      id: 'shadow', title: 'Rip the shadow triangles',
      body: [`Cut the shadow sticks: ${counts('Shadow stick')}. Each is an equilateral triangle with ${f(s)} sides. First plane or resaw the stock to ${f(s * S60)} thick, then rip with the blade at 30°, turning the board over between cuts.`],
      jig: 'Zero-clearance insert. A bandsaw is the safer choice for sticks this small.',
      safety: 'These pieces are small enough to fall into the throat plate. Leave the last cut attached to a wider board until you can control it.',
      figures: [ripFigure(w.shadow, s * S60, s, s / 2, true, 'End view: turn the board over after every cut')],
    })
    steps.push({
      id: 'core', title: 'Glue-up 1: the cores',
      body: [`Glue a shadow triangle to the narrow face of each core stick. Together they make a small equilateral triangle with ${f(side - 3 * a)} sides.`],
      tips: ['Tape is enough pressure. Rub the joint together and tape across it.', 'Sand off any lip so all three sides are flat.'],
      figures: (() => {
        const c = side - 3 * a
        const low = c * S60 - t
        const stick: FigPoly = { pts: [[0, c * S60], [c, c * S60], [c - a / 2, low], [a / 2, low]], wood: w.b }
        const tip: FigPoly = { pts: [[a / 2, low], [c - a / 2, low], [c / 2, 0]], wood: w.shadow }
        const up = t * 0.5
        return [
          { caption: 'End view: glue the narrow face', polys: [stick, ...shift([tip], 0, -up)], glue: [[[a / 2, low], [c - a / 2, low]] as Line], arrows: [[[c / 2, -up - t], [c / 2, -up - t * 0.1]] as Line] },
          { caption: 'Finished core', polys: [stick, tip] },
        ]
      })(),
    })
    steps.push({
      id: 'triangles', title: 'Glue-up 2: the triangles',
      body: [
        `Glue three beams around each core in a pinwheel: each beam covers the end of the one before it. The result is an equilateral triangle with ${f(side)} sides.`,
        `Match these layouts and make: ${need.filter((x) => x.n).map((x) => `${x.n} of ${x.id}`).join(', ')}.`,
        'A, C and E pinwheel one way; B, D and F pinwheel the other. The drawings show the end you should be looking at. Write the letter on that end.',
      ],
      jig: 'Tape hinge: lay the beams on painter\'s tape and roll them around the core. Three 60° V-blocks with band clamps give even pressure.',
      tips: ['Build one of each letter and dry-fit them as a hexagon before gluing the rest.', 'Once dry, lightly sand the outside faces. Take off only the glue, because a small size error adds up along a row.'],
      figures: [
        (() => {
          // Pull the beams off triangle A. Beam pieces come first, then the two core pieces.
          const polys = triFig(0, 0).polys
          const faces = polys.slice(0, 3).map((p): Line[] => [[p.pts[2], p.pts[3]], [p.pts[3], p.pts[0]]])
          const fig = burst(polys.slice(0, 3), [pitch / 3, side / 2], a * 0.7, faces, 'Triangle A apart: glue the inside face and one end of each beam', ['1', '2', '3'])
          return { ...fig, polys: [...fig.polys, ...polys.slice(3)], tall: true }
        })(),
        ...LOCK_SEQUENCE.map((_, i) => triFig(i, 0)),
        (() => {
          // The six letters around the corner where an odd and an even row meet.
          const mid = even.find((x) => x.type.apex === 'right' && x.type.id === 'C') ?? even.find((x) => x.type.apex === 'right')!
          const near = (l: typeof even, x0: number) => [-1, 0, 1].map((k) => {
            const cy = mid.cy + (k * side) / 2
            const at = l[0].cy
            const n = Math.round((cy - at) / (side / 2))
            const first = LOCK_SEQUENCE.indexOf(l[0].type)
            const type = LOCK_SEQUENCE[(((first + n) % 6) + 6) % 6]
            return { type, cy, x0 }
          })
          const six = [...near(even, 0), ...near(odd, pitch)]
          return {
            caption: 'Dry fit: one of each letter closes into a hexagon', tall: true,
            polys: six.flatMap((x) => triPieces(x.type, x.x0, x.cy, side, a).map((p) => ({ pts: p.pts, wood: w[p.key] }))),
            labels: six.map((x) => ({ text: x.type.id, at: [x.x0 + (x.type.apex === 'right' ? pitch / 3 : (2 * pitch) / 3), x.cy] as Pt })),
          }
        })(),
      ],
    })
    steps.push({
      id: 'panel', title: `Glue-up 3: ${plural(sum, 'row log')}`,
      body: [
        `Glue triangles side by side, alternating up and down, into a straight-edged log ${f(pitch)} deep. Work from the marked ends.`,
        `Odd rows, make ${eb.panels}: ${seq(even)}.`,
        ...(both ? [`Even rows, make ${ob.panels}: ${seq(odd)}.`] : []),
      ],
      jig: 'A straight fence on a flat, waxed board. Press the row against the fence with cauls while you clamp from the ends.',
      tips: ['The two log types are the same sequence started half a repeat apart. That is what makes the frames interlock.', 'Check both long faces are flat and the points line up before the glue grabs.'],
      figures: [
        layout(even.slice(0, 4).map((x) => rowFig([x], '').polys), 'End view: start of an odd-row log, glue on each slanted joint', even.slice(0, 4).map((x) => x.type.id)),
        rowFig(even, 'Odd-row log, end view'), ...(both ? [rowFig(odd, 'Even-row log, end view')] : []),
        clamped(rowFig(even, '').polys, 'Clamped: cauls keep it flat, 60° scrap blocks fill the ends'),
      ],
    })
    steps.push(crosscut('each log', `Odd rows: ${eb.needed} needed, ${eb.panels * eb.perPanel} cut. ${both ? `Even rows: ${ob.needed} needed, ${ob.panels * ob.perPanel} cut.` : ''}`, [cutPanel(rowFig(even, '').polys, eb, 'Odd-row log from above')]))
    const logs = both ? [eb, ob] : [eb]
    if (logs.some((x) => x.panelLength < 305)) {
      const last = steps[steps.length - 1]
      last.tips = [...last.tips!, 'These logs are short. Building them 12" (300 mm) or longer makes ripping and crosscutting safer, and gives you slices for a second board.']
    }
    steps.push({
      id: 'arrange', title: 'Stand the rows up and lock the pattern together',
      body: ['Turn the slices end grain up with the marked faces showing. Alternate odd and even rows, starting with an odd row. Every row edge is straight, and the triangle corners should meet at a single point.'],
      tips: ['Start from the middle of the board and work out.', 'Compare with the preview before gluing. One reversed row breaks every frame it touches.'],
      figures: [
        rowsApart(rows, { count: 4, gap: pitch * 0.3, glue: true, names: rows.map((_, i) => (i % 2 ? 'Even' : 'Odd')), caption: 'From above: odd and even rows alternate' }),
        rowsApart(rows, { count: 4, gap: 0, caption: 'Pushed together: the frames lock' }),
      ],
    })
  }

  steps.push({
    id: 'final', title: 'Final glue-up',
    body: [`Glue the ${plural(plan.rows, 'row')} together. ${plan.rows > 8 ? 'Work in groups of four to six rows, let them dry, then join the groups.' : ''}`.trim()],
    jig: 'Taped cauls above and below, and parallel clamps on both sides of the board.',
    tips: ['The joints between rows are long grain to long grain, so they are strong. The end grain faces up and down.',
      'Pull rows into line with light pressure and a mallet before fully tightening.',
      'Wait 24 hours before flattening so the joints do not sink later.'],
    figures: rows.length > 1 && plan.polys.length <= 2500 ? [finalGlue(rows, plan.rows > 8 ? 5 : 1, hexRows)] : undefined,
  })
  steps.push({
    id: 'surface', title: 'Flatten and trim',
    body: [`Flatten both faces to ${f(d.thickness)}, removing about ${f(d.sliceFlatten)} in total. Then trim the board to ${f(plan.length)} × ${f(plan.width)}.`],
    jig: 'Router sled with a wide flat-bottom bit, or a drum sander with 60–80 grit and very light passes.',
    tips: ['Clamp or glue scrap around the edges while you rout so the last rows do not chip.'],
    safety: 'Do not run end grain through a planer. It can shatter the board and kick back.',
    figures: !plan.strips.length && plan.polys.length <= 2500 ? [trimFigure(rows, plan.length, plan.width)] : undefined,
  })
  steps.push({
    id: 'finish', title: 'Sand and finish',
    body: ['Sand through 80, 120, 150 and 220 grit. Wipe with a damp cloth, let it dry, then sand at 220 again to remove raised grain.',
      'Break the edges and add any grooves, handles or feet now. See the Extras tab.',
      'Flood with food-grade mineral oil until it stops soaking in, wait overnight, then buff in a mix of mineral oil and beeswax.'],
    tips: ['Most sanding time goes into the first grit. Do not move on until every router or saw mark is gone.'],
    safety: 'Wear a respirator. Dust from walnut, padauk, wenge and other tropical woods is a common irritant.',
  })
  return steps
}

/** "walnut 1 1/2", maple 1 1/2"" collapsed to its shortest repeat. */
function describe(plan: Plan, d: Design): string {
  const all = plan.strips
  const one = (s: (typeof all)[number]) => `${prose(nameOf(d.woods, s.wood))} ${fmt(s.width, d.units)}`
  const n = d.strips.length
  if (all.length <= n) return all.map(one).join(', ')
  return `${d.strips.map(one).join(', ')}, repeated until you have ${all.length} strips`
}

