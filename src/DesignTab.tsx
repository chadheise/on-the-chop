import type { ReactNode } from 'react'
import { rowFlipped, type Plan } from './geometry'
import { isStrips, LIMITS, PATTERNS, type Design, type PatternId, type Strip } from './model'
import { fmt, IN } from './units'
import { LengthField, NumberField, Segmented, WoodPicker } from './controls'

type Set = (patch: Partial<Design>) => void

const ICONS: Record<PatternId, ReactNode> = {
  striped: [0, 2].map((i) => <rect key={i} y={i * 8} width="32" height="8" />),
  flipped: [0, 1, 2, 3].flatMap((x) => [0, 1].map((y) => <rect key={`${x}${y}`} x={x * 8} y={y * 16 + (x % 2) * 8} width="8" height="8" />)),
  chevron: [-8, 8, 24].map((y) => <path key={y} d={`M0 ${y}L8 ${y + 8}L16 ${y}L24 ${y + 8}L32 ${y}v8l-8 8l-8-8l-8 8l-8-8z`} />),
  cube: <><path d="M16 2 28 9 16 16 4 9z" opacity=".35" /><path d="M28 9v14l-12 7V16z" /></>,
  interlocking: <path fillRule="evenodd" d="M2 16 30 0v32zM17 13v6l6 4V9z" />,
}

export function DesignTab({ d, plan, set, flip }: { d: Design; plan: Plan; set: Set; flip: (r: number) => void }) {
  const { units } = d
  const strips = isStrips(d.pattern)
  const setStrip = (i: number, patch: Partial<Strip>) => set({ strips: d.strips.map((s, j) => (j === i ? { ...s, ...patch } : s)) })
  const move = (i: number, by: number) => {
    const next = [...d.strips]
    const [s] = next.splice(i, 1)
    next.splice(i + by, 0, s)
    set({ strips: next })
  }
  const snapped = Math.abs(plan.length - d.length) > 0.5 || Math.abs(plan.width - d.width) > 0.5

  return (
    <div className="stack">
      <section>
        <h2>Pattern</h2>
        <div className="patterns">
          {PATTERNS.map((p) => (
            <button key={p.id} type="button" aria-pressed={d.pattern === p.id} onClick={() => p.id !== d.pattern && set({ pattern: p.id, flips: [] })}>
              <svg viewBox="0 0 32 32" aria-hidden>{ICONS[p.id]}</svg>{p.name}
            </button>
          ))}
        </div>
        <p className="hint">{PATTERNS.find((p) => p.id === d.pattern)!.blurb}</p>
      </section>

      {d.pattern === 'cube' && (
        <section>
          <h2>Build method</h2>
          <Segmented label="Build method" value={d.cubeMethod} onChange={(cubeMethod) => set({ cubeMethod })}
            options={[{ value: 'stacked', label: 'Stacked strips' }, { value: 'hexagon', label: 'Hexagon logs' }]} />
          <p className="hint">{d.cubeMethod === 'stacked'
            ? 'Sandwich each dark wood between light boards, cut the stacks into square-edged strips, and alternate the two sets. Every row has straight edges, so clamping is easy.'
            : 'Glue three diamond sticks into a hexagon, then nest the hexagons. Cube tops are one solid piece.'}</p>
        </section>
      )}

      <section>
        <h2>Finished size</h2>
        <div className="grid3">
          <LengthField label="Length" value={d.length} units={units} limits={LIMITS.length} step={0.5} onChange={(length) => set({ length })} />
          <LengthField label="Width" value={d.width} units={units} limits={LIMITS.width} step={0.5} onChange={(width) => set({ width })} />
          <LengthField label="Thickness" value={d.thickness} units={units} limits={LIMITS.thickness} onChange={(thickness) => set({ thickness })} />
        </div>
        {snapped && <p className="note">Closest buildable size: <strong>{fmt(plan.length, units)} × {fmt(plan.width, units)}</strong>. {strips
          ? `Length moves in rows of ${fmt(plan.pitch, units)}${d.pattern === 'chevron' ? '' : ', and width in whole strips'}.`
          : `Length moves in rows of ${fmt(plan.pitch, units)}.`}</p>}
      </section>

      <section>
        <h2>Lumber thickness</h2>
        <div className="grid2">
          <LengthField label="Rough (as bought)" value={d.rough} units={units} limits={LIMITS.rough} step={1 / 4} onChange={(rough) => set({ rough })} hint="Used for cost." />
          <LengthField label="Milled (after planing)" value={d.stock} units={units} limits={LIMITS.stock} step={1 / 16} onChange={(stock) => set({ stock })}
            hint={strips ? 'Sets the depth of each row.' : 'Sets the scale of the pattern.'} />
        </div>
      </section>

      {strips && (
        <section>
          <h2>Strips</h2>
          <p className="hint">Listed from the top edge down. The list repeats to fill the width.</p>
          <ol className="strips">
            {d.strips.map((s, i) => (
              <li key={i}>
                <WoodPicker label={`Strip ${i + 1} wood`} hideLabel value={s.wood} woods={d.woods} onChange={(wood) => setStrip(i, { wood })} />
                <LengthField label={`Strip ${i + 1} width`} hideLabel value={s.width} units={units} limits={LIMITS.strip} onChange={(width) => setStrip(i, { width })} />
                <div className="rowtools">
                  <button type="button" aria-label={`Move strip ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                  <button type="button" aria-label={`Move strip ${i + 1} down`} disabled={i === d.strips.length - 1} onClick={() => move(i, 1)}>↓</button>
                  <button type="button" aria-label={`Remove strip ${i + 1}`} disabled={d.strips.length === 1} onClick={() => set({ strips: d.strips.filter((_, j) => j !== i) })}>×</button>
                </div>
              </li>
            ))}
          </ol>
          <button type="button" className="btn" disabled={d.strips.length >= 80} onClick={() => {
            const last = d.strips[d.strips.length - 1]
            set({ strips: [...d.strips, { wood: d.strips[Math.max(0, d.strips.length - 2)].wood, width: last.width }] })
          }}>Add strip</button>
          {d.pattern === 'chevron' && (
            <div className="slider">
              <label htmlFor="angle">Chevron angle <output>{Math.round(d.chevronAngle)}°</output></label>
              <input id="angle" type="range" min={15} max={45} step={1} value={d.chevronAngle} onChange={(e) => set({ chevronAngle: Number(e.target.value) })} />
              <p className="hint">This is your blade tilt. Table saws stop at 45°.</p>
            </div>
          )}
          <details>
            <summary>Flip individual rows{d.flips.length ? ` (${d.flips.filter((r) => r < plan.rows).length} changed)` : ''}</summary>
            <div className="rows">
              {Array.from({ length: plan.rows }, (_, r) => (
                <button key={r} type="button" aria-pressed={rowFlipped(d, r)} aria-label={`Row ${r + 1} flipped`} onClick={() => flip(r)}>{r + 1}</button>
              ))}
            </div>
            <button type="button" className="btn" disabled={!d.flips.length} onClick={() => set({ flips: [] })}>Reset rows</button>
          </details>
        </section>
      )}

      {d.pattern === 'cube' && (
        <section>
          <h2>Woods</h2>
          <div className="grid3">
            {(['top', 'left', 'right'] as const).map((k) => (
              <WoodPicker key={k} label={`${k[0].toUpperCase()}${k.slice(1)} face`} value={d.cubeWoods[k]} woods={d.woods} onChange={(v) => set({ cubeWoods: { ...d.cubeWoods, [k]: v } })} />
            ))}
          </div>
          <p className="hint">One light, one medium and one dark wood gives the strongest 3D effect. Each cube is {fmt(2 * d.stock, units)} across.</p>
        </section>
      )}

      {d.pattern === 'interlocking' && plan.lock && (
        <section>
          <h2>Woods</h2>
          <div className="grid2">
            {([['a', 'Light beams'], ['b', 'Medium beams'], ['c', 'Dark beams'], ['shadow', 'Shadow']] as const).map(([k, label]) => (
              <WoodPicker key={k} label={label} value={d.lockWoods[k]} woods={d.woods} onChange={(v) => set({ lockWoods: { ...d.lockWoods, [k]: v } })} />
            ))}
          </div>
          <div className="slider">
            <label htmlFor="ratio">Opening size <output>{fmt(plan.lock.side, units)} triangles</output></label>
            <input id="ratio" type="range" min={4.2} max={7} step={0.1} value={d.lockRatio} onChange={(e) => set({ lockRatio: Number(e.target.value) })} />
            <p className="hint">Beams are as thick as your milled lumber. For smaller cubes, use thinner stock.</p>
          </div>
        </section>
      )}

      <details className="section">
        <summary>Saw and waste allowances</summary>
        <div className="grid2">
          <LengthField label="Saw kerf" value={d.kerf} units={units} limits={LIMITS.kerf} step={1 / 32} onChange={(kerf) => set({ kerf })} />
          <LengthField label="Slice flattening" value={d.sliceFlatten} units={units} limits={LIMITS.sliceFlatten} step={1 / 16} onChange={(sliceFlatten) => set({ sliceFlatten })} hint="Extra slice length, both faces combined." />
          {strips && <LengthField label="Panel flattening" value={d.panelFlatten} units={units} limits={LIMITS.panelFlatten} step={1 / 32} onChange={(panelFlatten) => set({ panelFlatten })} hint="Lost cleaning up the first glue-up." />}
          <LengthField label="Edge trim" value={d.edgeTrim} units={units} limits={LIMITS.edgeTrim} step={1 / 16} onChange={(edgeTrim) => set({ edgeTrim })} hint="Per side." />
          <LengthField label="Longest panel" value={d.maxPanel} units={units} limits={LIMITS.maxPanel} step={1} onChange={(maxPanel) => set({ maxPanel })} hint="Limited by your clamps and sled." />
          <NumberField label="Extra for knots and defects" value={d.defects} min={0} max={60} suffix="%" onChange={(defects) => set({ defects })} />
        </div>
        <button type="button" className="btn" onClick={() => set({ kerf: IN / 8, sliceFlatten: IN / 8, panelFlatten: IN / 16, edgeTrim: IN / 8, maxPanel: 30 * IN, defects: 10 })}>Reset allowances</button>
      </details>
    </div>
  )
}
