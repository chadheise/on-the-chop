import type { Plan } from './geometry'
import { usedWoods, type Design, type Wood } from './model'
import { colorOf, nameOf } from './render'
import { BF_PER_M3 } from './units'
import { NumberField } from './controls'

const money = (n: number) => `$${n.toFixed(2)}`

export function CostTab({ d, plan, set }: { d: Design; plan: Plan; set: (p: Partial<Design>) => void }) {
  const metric = d.units === 'mm'
  const vol = (m3: number) => (metric ? `${m3.toFixed(4)} m³` : `${(m3 * BF_PER_M3).toFixed(2)} bd ft`)
  const setWood = (id: string, patch: Partial<Wood>) => set({ woods: d.woods.map((w) => (w.id === id ? { ...w, ...patch } : w)) })
  const waste = plan.boughtVolume ? 1 - plan.finishedVolume / plan.boughtVolume : 0
  const inUse = new Set([...usedWoods(d), ...d.strips.map((s) => s.wood), ...Object.values(d.cubeWoods), ...Object.values(d.lockWoods)])
  const sorted = [...d.woods].sort((a, b) => Number(usedWoods(d).includes(b.id)) - Number(usedWoods(d).includes(a.id)))

  return (
    <div className="stack">
      <section>
        <h2>Lumber cost</h2>
        <p className="total">{money(plan.totalCost)}</p>
        <p>Buy {vol(plan.boughtVolume)}. {Math.round(waste * 100)}% becomes sawdust, shavings and offcuts.</p>
        <div className="usebar" role="img" aria-label={`${Math.round((1 - waste) * 100)}% ends up in the board`}><span style={{ width: `${(1 - waste) * 100}%` }} /></div>
        <p className="legend"><span className="k1" />In the board<span className="k2" />Waste</p>
        <div className="scroll">
          <table>
            <thead><tr><th>Wood</th><th className="num">In board</th><th className="num">Buy</th><th className="num">Cost</th></tr></thead>
            <tbody>
              {plan.costs.map((c) => (
                <tr key={c.wood}>
                  <td><span className="chip" style={{ background: colorOf(d.woods, c.wood) }} aria-hidden />{nameOf(d.woods, c.wood)}</td>
                  <td className="num">{vol(c.finished)}</td><td className="num">{vol(c.bought)}</td><td className="num">{money(c.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="hint">Priced at rough thickness, and includes saw kerf, planing, flattening, trimming and {d.defects}% for defects. Change these under Saw and waste allowances on the Design tab. Lumberyards sell whole boards, so expect to buy a little more.</p>
      </section>
      <section>
        <h2>Woods and prices</h2>
        <p className="hint">Starting prices are examples. Enter what your lumberyard charges per {metric ? 'cubic metre' : 'board foot'}.</p>
        <ul className="woods">
          {sorted.map((w) => (
            <li key={w.id}>
              <input type="color" value={w.color} aria-label={`${w.name} color`} onChange={(e) => setWood(w.id, { color: e.target.value })} />
              <input type="text" value={w.name} aria-label="Wood name" maxLength={60} onChange={(e) => setWood(w.id, { name: e.target.value })} onBlur={(e) => !e.target.value.trim() && setWood(w.id, { name: 'Unnamed wood' })} />
              <NumberField label={`${w.name} price`} hideLabel prefix="$" suffix={metric ? '/m³' : '/bf'} min={0} max={metric ? 4000000 : 10000}
                value={metric ? w.price * BF_PER_M3 : w.price} digits={metric ? 0 : 2} onChange={(v) => setWood(w.id, { price: metric ? v / BF_PER_M3 : v })} />
              <button type="button" aria-label={`Remove ${w.name}`} disabled={inUse.has(w.id)} title={inUse.has(w.id) ? 'Used in this design' : undefined}
                onClick={() => set({ woods: d.woods.filter((x) => x.id !== w.id) })}>×</button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn" disabled={d.woods.length >= 60} onClick={() => set({ woods: [...d.woods, { id: `w${Date.now().toString(36)}`, name: 'New wood', color: '#a98a63', price: 10 }] })}>Add wood</button>
      </section>
    </div>
  )
}
