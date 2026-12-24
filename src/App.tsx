import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { makePlan } from './geometry'
import { defaultDesign, fromFile, fromToken, sanitize, toFile, toToken, type Design } from './model'
import { boardPng } from './render'
import { Preview } from './Preview'
import { DesignTab } from './DesignTab'
import { BuildTab } from './BuildTab'
import { CostTab } from './CostTab'
import { ExtrasTab } from './ExtrasTab'
import { Segmented } from './controls'

const KEY = 'on-the-chop:design', DONE = 'on-the-chop:done'
const TABS = [['design', 'Design'], ['build', 'Build'], ['cost', 'Cost'], ['extras', 'Extras']] as const
type Tab = (typeof TABS)[number][0]

const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null } }
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* private mode or full: the app still works */ } }
const loadDesign = () => { try { return sanitize(read(KEY)) } catch { return defaultDesign() } }
const loadDone = (): string[] => { const v = read(DONE); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [] }

function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}

export default function App() {
  const [d, setD] = useState<Design>(loadDesign)
  const [done, setDone] = useState<string[]>(loadDone)
  const [tab, setTab] = useState<Tab>('design')
  const [message, setMessage] = useState<{ text: string; undo?: Design; link?: string } | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const latest = useRef(d)
  latest.current = d
  const plan = useMemo(() => makePlan(d), [d])

  const set = useCallback((patch: Partial<Design>) => setD((x) => ({ ...x, ...patch })), [])
  const flip = useCallback((r: number) => setD((x) => ({ ...x, flips: x.flips.includes(r) ? x.flips.filter((i) => i !== r) : [...x.flips, r] })), [])

  useEffect(() => write(KEY, d), [d])
  useEffect(() => write(DONE, done), [done])
  // Progress belongs to one build, so start over when the steps change.
  const build = `${d.pattern}/${d.cubeMethod}`
  const prevBuild = useRef(build)
  useEffect(() => { if (prevBuild.current !== build) { prevBuild.current = build; setDone([]) } }, [build])

  const replace = useCallback((next: Design, text: string) => {
    setMessage({ text, undo: latest.current })
    setD(next)
    setDone([])
    setTab('design')
  }, [])

  useEffect(() => {
    const open = async () => {
      const token = location.hash.match(/^#d=(.+)$/)?.[1]
      if (!token) return
      history.replaceState(null, '', location.pathname + location.search)
      try { const next = await fromToken(token); replace(next, `Opened shared design “${next.name}”.`) }
      catch (e) { setMessage({ text: (e as Error).message }) }
    }
    open()
    window.addEventListener('hashchange', open)
    return () => window.removeEventListener('hashchange', open)
  }, [replace])

  const fileName = d.name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'cutting-board'
  const share = async () => {
    const url = `${location.origin}${location.pathname}#d=${await toToken(d)}`
    if (matchMedia('(pointer: coarse)').matches && navigator.share) {
      try { return await navigator.share({ title: d.name, url }) }
      catch (e) { if ((e as Error).name === 'AbortError') return }
    }
    try { await navigator.clipboard.writeText(url); setMessage({ text: 'Share link copied. It includes your wood prices.' }) }
    catch { setMessage({ text: 'Copy this link:', link: url }) }
  }
  const saveImage = async () => {
    try { download(await boardPng(plan, d.woods), `${fileName}.png`) } catch (e) { setMessage({ text: (e as Error).message }) }
  }
  const importFile = async (f?: File) => {
    if (!f) return
    try {
      if (f.size > 1e6) throw new Error('That file is too large to be a design.')
      const next = fromFile(await f.text())
      replace(next, `Imported “${next.name}”.`)
    } catch (e) { setMessage({ text: (e as Error).message }) }
  }

  return (
    <>
      <header className="top">
        <h1><img src="./icon.svg" alt="" width="28" height="28" />On the Chop</h1>
        <Segmented label="Units" value={d.units} onChange={(units) => set({ units })} options={[{ value: 'in', label: 'Inches' }, { value: 'mm', label: 'mm' }]} />
      </header>

      <main>
        <aside className={`stage on-${tab}`}>
          <Preview design={d} plan={plan} onFlip={flip} />
          <div className="actions">
            <label className="sr" htmlFor="name">Design name</label>
            <input id="name" value={d.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} />
            <div className="buttons">
              <button type="button" className="btn primary" onClick={share}>Share link</button>
              <button type="button" className="btn" onClick={saveImage}>Save image</button>
              <button type="button" className="btn" onClick={() => download(new Blob([toFile(d)], { type: 'application/json' }), `${fileName}.chop.json`)}>Export</button>
              <button type="button" className="btn" onClick={() => file.current!.click()}>Import</button>
              <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = '' }} />
            </div>
          </div>
          {tab !== 'build' && plan.warnings.map((w) => <p className="note warn" key={w}>{w}</p>)}
        </aside>

        <div className="panel">
          <nav className="tabs" aria-label="Sections">
            {TABS.map(([id, label]) => (
              <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); window.scrollTo({ top: 0 }) }}>{label}</button>
            ))}
          </nav>
          {tab === 'design' && <DesignTab d={d} plan={plan} set={set} flip={flip} />}
          {tab === 'build' && <BuildTab d={d} plan={plan} done={done} toggle={(id) => setDone((x) => (x.includes(id) ? x.filter((i) => i !== id) : [...x, id]))} />}
          {tab === 'cost' && <CostTab d={d} plan={plan} set={set} />}
          {tab === 'extras' && <ExtrasTab d={d} />}
        </div>
      </main>

      <div className="toast" role="status">
        {message && (
          <div>
            <span>{message.text}</span>
            {message.link && <input readOnly value={message.link} aria-label="Share link" onFocus={(e) => e.target.select()} />}
            {message.undo && <button type="button" onClick={() => { setD(message.undo!); setMessage(null) }}>Go back to my design</button>}
            <button type="button" aria-label="Dismiss" onClick={() => setMessage(null)}>×</button>
          </div>
        )}
      </div>
    </>
  )
}
