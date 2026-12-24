import { useEffect, useRef, useState } from 'react'
import type { Plan } from './geometry'
import { drawBoard } from './render'
import { isStrips, type Design } from './model'
import { fmt } from './units'

export function Preview({ design, plan, onFlip }: { design: Design; plan: Plan; onFlip: (row: number) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [room, setRoom] = useState({ w: 0, h: 0 })
  const editable = isStrips(design.pattern)

  useEffect(() => {
    const el = box.current!
    const ro = new ResizeObserver(() => setRoom({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const scale = Math.max(0, Math.min(room.w / plan.length, room.h / plan.width))
  const [w, h] = [Math.floor(plan.length * scale), Math.floor(plan.width * scale)]

  useEffect(() => {
    const c = canvas.current
    if (!c || w < 2) return
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    c.width = w * dpr
    c.height = h * dpr
    drawBoard(c.getContext('2d')!, plan, design.woods, (w * dpr) / plan.length)
  }, [plan, design.woods, w, h])

  return (
    <figure className="preview">
      <div className="bench" ref={box}>
        <canvas ref={canvas} style={{ width: w, height: h }} className={editable ? 'editable' : ''} role="img"
          aria-label={`${design.pattern} end-grain board, ${fmt(plan.length, design.units)} by ${fmt(plan.width, design.units)}`}
          onClick={editable ? (e) => {
            const r = e.currentTarget.getBoundingClientRect()
            onFlip(Math.min(plan.rows - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * plan.rows))))
          } : undefined} />
      </div>
      <figcaption>
        <strong>{fmt(plan.length, design.units)} × {fmt(plan.width, design.units)} × {fmt(design.thickness, design.units)}</strong>
        {editable && <span>Select a row on the board to flip it.</span>}
      </figcaption>
    </figure>
  )
}
