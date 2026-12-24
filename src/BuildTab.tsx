import { useMemo } from 'react'
import type { Plan } from './geometry'
import { makeSteps, type Figure } from './instructions'
import { PATTERNS, type Design } from './model'
import { colorOf, nameOf } from './render'
import { fmt } from './units'

function Drawing({ fig, d }: { fig: Figure; d: Design }) {
  const all = [...fig.polys.flatMap((p) => p.pts), ...(fig.cuts ?? []).flat()]
  const [x0, x1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))]
  const [y0, y1] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))]
  const pad = Math.max(x1 - x0, y1 - y0) * 0.015
  const [w, h] = [x1 - x0 + 2 * pad, y1 - y0 + 2 * pad]
  return (
    <figure className="drawing" style={{ flexBasis: `${Math.min(100, (w / h) * 22)}%`, maxWidth: Math.max(110, Math.min(620, (w / h) * 130)) }}>
      <svg viewBox={`${x0 - pad} ${y0 - pad} ${w} ${h}`} role="img" aria-label={fig.caption}>
        {fig.polys.map((p, i) => <polygon key={i} points={p.pts.map((q) => q.join()).join(' ')} fill={p.wood ? colorOf(d.woods, p.wood) : 'none'} className="piece" />)}
        {fig.cuts?.map(([a, b], i) => <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className="cut" />)}
        {fig.labels?.map((l, i) => (
          <g key={i}><circle cx={l.at[0]} cy={l.at[1]} r={h * 0.09} className="dot" /><text x={l.at[0]} y={l.at[1]} fontSize={h * 0.13} textAnchor="middle" dominantBaseline="central">{l.text}</text></g>
        ))}
      </svg>
      <figcaption>{fig.caption}</figcaption>
    </figure>
  )
}

export function BuildTab({ d, plan, done, toggle }: { d: Design; plan: Plan; done: string[]; toggle: (id: string) => void }) {
  const steps = useMemo(() => makeSteps(d, plan), [d, plan])
  const f = (mm: number) => fmt(mm, d.units)
  const n = steps.filter((s) => done.includes(s.id)).length
  return (
    <div className="stack">
      <section>
        <div className="titleline">
          <h2>{d.name}</h2>
          <button type="button" className="btn noprint" onClick={() => window.print()}>Print plan</button>
        </div>
        <p>{PATTERNS.find((p) => p.id === d.pattern)!.name} board, {f(plan.length)} × {f(plan.width)} × {f(d.thickness)}. Read every step before you cut.</p>
        {plan.warnings.map((w) => <p className="note warn" key={w}>{w}</p>)}
      </section>
      <section>
        <h2>Cut list</h2>
        <div className="scroll">
          <table>
            <thead><tr><th>Piece</th><th className="num">Qty</th><th>Width</th><th>Thickness</th><th>Length</th></tr></thead>
            <tbody>
              {plan.parts.map((p, i) => (
                <tr key={i}>
                  <td><span className="chip" style={{ background: colorOf(d.woods, p.wood) }} aria-hidden />{nameOf(d.woods, p.wood)}<small>{p.label}. {p.shape}.</small></td>
                  <td className="num">{p.count}</td><td>{f(p.width)}</td><td>{f(p.thickness)}</td><td>{f(p.length)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="hint">Widths are measured across the wide face. Kerf is not included.</p>
      </section>
      <section>
        <div className="titleline"><h2>Steps</h2><span className="hint noprint">{n} of {steps.length} done</span></div>
        <ol className="steps">
          {steps.map((s, i) => (
            <li key={s.id} className={done.includes(s.id) ? 'done' : ''}>
              <label className="steptitle">
                <input type="checkbox" checked={done.includes(s.id)} onChange={() => toggle(s.id)} />
                <span className="stepno">{i + 1}</span><h3>{s.title}</h3>
              </label>
              {s.body.map((b) => <p key={b}>{b}</p>)}
              {s.figures && <div className="drawings">{s.figures.map((g) => <Drawing key={g.caption} fig={g} d={d} />)}</div>}
              {s.jig && <p><b className="tag">Jig</b>{s.jig}</p>}
              {s.tips && <ul>{s.tips.map((t) => <li key={t}>{t}</li>)}</ul>}
              {s.safety && <p className="note warn"><b className="tag">Safety</b>{s.safety}</p>}
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
