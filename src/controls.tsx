import { useEffect, useId, useState, type ReactNode } from 'react'
import { fieldText, fmt, IN, parseLength, type Units } from './units'
import type { Wood } from './model'

/** Text field that commits on blur or Enter and restores the last good value on bad input. */
export function LengthField(props: {
  label: string; value: number; units: Units; limits: readonly [number, number]
  onChange: (mm: number) => void; step?: number; hint?: ReactNode; hideLabel?: boolean
}) {
  const { label, value, units, limits: [lo, hi], onChange } = props
  const [text, setText] = useState(() => fieldText(value, units))
  const [error, setError] = useState('')
  const id = useId()
  useEffect(() => { setText(fieldText(value, units)); setError('') }, [value, units])

  const commit = () => {
    if (text === fieldText(value, units)) return setError('')
    const mm = parseLength(text, units)
    if (mm === null) return setError(units === 'in' ? 'Enter a size like 1 1/2 or 0.75.' : 'Enter a size in mm, like 38.')
    if (mm < lo - 0.01 || mm > hi + 0.01) return setError(`Enter ${fmt(lo, units)} to ${fmt(hi, units)}.`)
    setError('')
    onChange(mm)
  }
  const step = units === 'in' ? (props.step ?? 1 / 8) * IN : (props.step ?? 1 / 8) >= 0.5 ? 10 : (props.step ?? 1 / 8) >= 0.1 ? 1 : 0.5
  const nudge = (dir: number) => {
    const next = (dir > 0 ? Math.floor(value / step + 1e-6) + 1 : Math.ceil(value / step - 1e-6) - 1) * step
    onChange(Math.min(hi, Math.max(lo, next)))
  }
  return (
    <div className="field">
      <label htmlFor={id} className={props.hideLabel ? 'sr' : ''}>{label}</label>
      <div className="stepper">
        <button type="button" onClick={() => nudge(-1)} aria-label={`Decrease ${label}`}>−</button>
        <input id={id} value={text} inputMode={units === 'mm' ? 'decimal' : 'text'} autoComplete="off"
          aria-invalid={!!error} aria-describedby={error ? `${id}e` : undefined}
          onChange={(e) => setText(e.target.value)} onBlur={commit}
          onFocus={(e) => e.target.select()} onKeyDown={(e) => e.key === 'Enter' && commit()} />
        <span className="unit" aria-hidden>{units}</span>
        <button type="button" onClick={() => nudge(1)} aria-label={`Increase ${label}`}>+</button>
      </div>
      {error ? <p className="error" id={`${id}e`} role="alert">{error}</p> : props.hint && <p className="hint">{props.hint}</p>}
    </div>
  )
}

export function NumberField(props: { label: string; value: number; min: number; max: number; suffix?: string; prefix?: string; onChange: (n: number) => void; hideLabel?: boolean; digits?: number }) {
  const { value, min, max, onChange, digits = 2 } = props
  const show = () => String(Number(value.toFixed(digits)))
  const [text, setText] = useState(show)
  const id = useId()
  useEffect(() => setText(show()), [value]) // eslint-disable-line
  const commit = () => {
    const n = Number(text.replace(',', '.'))
    if (!text.trim() || !Number.isFinite(n)) return setText(show())
    if (text === show()) return
    const v = Math.min(max, Math.max(min, n))
    onChange(v)
    setText(String(Number(v.toFixed(digits))))
  }
  return (
    <div className="field">
      <label htmlFor={id} className={props.hideLabel ? 'sr' : ''}>{props.label}</label>
      <div className="stepper plain">
        {props.prefix && <span className="unit" aria-hidden>{props.prefix}</span>}
        <input id={id} value={text} inputMode="decimal" autoComplete="off" onChange={(e) => setText(e.target.value)}
          onBlur={commit} onFocus={(e) => e.target.select()} onKeyDown={(e) => e.key === 'Enter' && commit()} />
        {props.suffix && <span className="unit" aria-hidden>{props.suffix}</span>}
      </div>
    </div>
  )
}

export function WoodPicker(props: { label: string; value: string; woods: Wood[]; onChange: (id: string) => void; hideLabel?: boolean }) {
  const id = useId()
  const wood = props.woods.find((w) => w.id === props.value)
  return (
    <div className="field">
      <label htmlFor={id} className={props.hideLabel ? 'sr' : ''}>{props.label}</label>
      <div className="wood">
        <span className="chip" style={{ background: wood?.color }} aria-hidden />
        <select id={id} value={props.value} onChange={(e) => props.onChange(e.target.value)}>
          {props.woods.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
      </div>
    </div>
  )
}

export function Segmented<T extends string>(props: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === props.value} onClick={() => props.onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  )
}
