// Mark up in the picture viewer: a drawing surface over the shown picture. A pen in three colours,
// Undo, Redo and Done. Strokes are kept in the picture's own pixels, so the canvas over it is drawn at the
// picture's size and shown at the size the picture is drawn. Done flattens the strokes onto a PNG copy
// of the picture at its own size, named "<name> marked.png", and hands it on (Viewer.tsx puts it in the
// conversation's composer). Escape leaves mark-up first (Viewer.tsx's keys), then the viewer.
// Command+Z (Ctrl+Z off a Mac) takes the last stroke away, Shift+Command+Z puts it back; a new stroke
// clears what Redo could put back. Not while focus is in a text field: there the keys edit its words.
// Strokes and what Redo could put back are kept by picture src for the page's life, so leaving
// mark-up (Escape, a second press on Mark up) and coming back to the same picture finds the drawing
// still there; another picture opens blank. Done, which hands the marked copy on, lets them go; a
// message already holding four turns the copy back (onDone false), and the drawing stays, with a line; so it does
// where the browser cannot make the copy (a picture too large for it, or no memory for one).
import {useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent} from 'react'
import {say, sayReady} from './said'

const PENS = [['Red', '#ff3b30'], ['Yellow', '#ffcc00'], ['Blue', '#0a84ff']] as const
const FULL = 'The message holds four pictures and files already: remove one to add this copy'
const NOT_MADE = 'The marked copy could not be made'
type Stroke = {colour: string; width: number; points: [number, number][]}
const kept = new Map<string, {strokes: Stroke[]; undone: Stroke[]}>()

/** The copy's name: the picture's name without its picture extension, then " marked.png". */
export const markedName = (name: string) => `${name.replace(/\.(png|jpe?g|gif|webp)$/i, '') || 'image'} marked.png`

export function MarkUp({img, src, name, onDone}: {img: HTMLImageElement; src: string; name: string; onDone: (file: File) => boolean}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const tools = useRef<HTMLDivElement>(null)
  const strokes = useRef<Stroke[]>(kept.get(src)?.strokes ?? [])
  const undone = useRef<Stroke[]>(kept.get(src)?.undone ?? [])
  const drawing = useRef(false)
  const [count, setCount] = useState(strokes.current.length)
  const [redoCount, setRedoCount] = useState(undone.current.length)
  // Every change to the strokes is kept for this picture (a stroke's points grow in place).
  const keep = () => void kept.set(src, {strokes: strokes.current, undone: undone.current})
  const [pen, setPen] = useState<string>(PENS[0][1])
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState('') // why Done added nothing
  // Where the picture is drawn, in the viewer's media area (the canvas's positioned parent).
  const [box, setBox] = useState({left: 0, top: 0, width: 0, height: 0})
  const w = img.naturalWidth, h = img.naturalHeight
  const width = Math.max(3, Math.round(Math.max(w, h) / 160))
  useLayoutEffect(() => {
    const place = () => {
      const parent = canvas.current?.offsetParent
      if (!parent) return
      const p = parent.getBoundingClientRect(), r = img.getBoundingClientRect()
      setBox({left: r.left - p.left, top: r.top - p.top, width: r.width, height: r.height})
    }
    place()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(place)
    watch.observe(img)
    // A small picture keeps its size over an iPhone's keyboard and is only moved, with the stage it stands in.
    if (img.parentElement) watch.observe(img.parentElement)
    window.addEventListener('resize', place)
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [img])
  useEffect(() => void sayReady(), []) // a screen reader knows the region before its first words
  useEffect(() => void tools.current?.querySelector<HTMLElement>('[aria-pressed=true]')?.focus(), [])
  // Strokes kept from an earlier mark-up of this picture are drawn back at once.
  useLayoutEffect(() => draw(), [])
  const draw = () => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const s of strokes.current) {
      ctx.strokeStyle = s.colour
      ctx.lineWidth = s.width
      ctx.beginPath()
      ctx.moveTo(...s.points[0])
      for (const p of s.points) ctx.lineTo(...p)
      ctx.stroke()
    }
  }
  const at = (e: {clientX: number; clientY: number}): [number, number] => {
    const r = canvas.current!.getBoundingClientRect()
    return [((e.clientX - r.left) * w) / (r.width || 1), ((e.clientY - r.top) * h) / (r.height || 1)]
  }
  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 || busy) return
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drawing.current = true
    setSaid('')
    strokes.current = [...strokes.current, {colour: pen, width, points: [at(e)]}]
    undone.current = []
    keep()
    setCount(strokes.current.length)
    setRedoCount(0)
    draw()
  }
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const last = strokes.current[strokes.current.length - 1]
    if (!last || !drawing.current) return
    last.points.push(at(e))
    draw()
  }
  const undo = () => {
    const last = strokes.current[strokes.current.length - 1]
    if (!last || busy) return
    strokes.current = strokes.current.slice(0, -1)
    undone.current = [...undone.current, last]
    keep()
    setCount(strokes.current.length)
    setRedoCount(undone.current.length)
    draw()
  }
  const redo = () => {
    const back = undone.current[undone.current.length - 1]
    if (!back || busy) return
    undone.current = undone.current.slice(0, -1)
    strokes.current = [...strokes.current, back]
    keep()
    setCount(strokes.current.length)
    setRedoCount(undone.current.length)
    draw()
  }
  // The window's keys reach this render's undo and redo (Viewer.tsx's own keys pass these by while marking).
  const steps = useRef({undo, redo})
  steps.current = {undo, redo}
  useEffect(() => {
    const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
    const key = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented || e.altKey || e.key.toLowerCase() !== 'z') return
      if (mac ? !e.metaKey || e.ctrlKey : !e.ctrlKey || e.metaKey) return
      const on = document.activeElement
      if (on instanceof HTMLElement && (on.isContentEditable || on.matches('input, textarea, select'))) return
      e.preventDefault()
      if (e.shiftKey) steps.current.redo()
      else steps.current.undo()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const done = () => {
    if (busy || !strokes.current.length || !canvas.current) return
    setBusy(true)
    setSaid('')
    // Drawn, and said through said.ts: the browser can answer at once, and the same line set again in one drawing changes nothing
    // that a screen reader hears.
    const no = (why: string) => {
      setSaid(why)
      void say(why)
    }
    const made = (blob: Blob | null) => {
      setBusy(false)
      if (!blob) return no(NOT_MADE)
      if (!onDone(new File([blob], markedName(name), {type: 'image/png'}))) return no(FULL)
      kept.delete(src)
    }
    const out = document.createElement('canvas')
    out.width = w
    out.height = h
    const ctx = out.getContext('2d')
    if (!ctx) return made(null) // an empty copy would go in its place
    try {
      ctx.drawImage(img, 0, 0, w, h)
      ctx.drawImage(canvas.current, 0, 0)
      out.toBlob(made, 'image/png')
    } catch {
      made(null)
    }
  }
  return (
    <>
      <canvas ref={canvas} className="markup-canvas" width={w} height={h} aria-label={`Draw on ${name}`} style={box}
        onPointerDown={down} onPointerMove={move} onPointerUp={() => void (drawing.current = false)} onPointerCancel={() => void (drawing.current = false)} />
      <div className="markup-tools" role="toolbar" aria-label="Mark up" ref={tools}>
        {PENS.map(([label, colour]) => (
          <button key={colour} className="markup-pen" aria-label={`${label} pen`} aria-pressed={pen === colour} onClick={() => setPen(colour)}>
            <span style={{background: colour}} />
          </button>
        ))}
        <button className="markup-word" onClick={undo} disabled={count === 0}>Undo</button>
        <button className="markup-word" onClick={redo} disabled={redoCount === 0}>Redo</button>
        <button className="markup-word" onClick={done} disabled={count === 0 || busy}>Done</button>
      </div>
      <p className="markup-said">{said}</p>
    </>
  )
}
