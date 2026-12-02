// Mark up in the picture viewer: the stage becomes a drawing surface over the shown picture, a pen in
// three colours, Undo and Done. The surface is one canvas at the picture's own size, drawn with the
// picture and the strokes over it, fitted to the stage as the picture is. Done flattens it to a PNG
// copy ('<name> marked.png') and hands it to the conversation's composer (ATTACH_FILES_EVENT), where it
// waits under the usual four-at-most and 3 MB rules.
import {useEffect, useRef, useState, type PointerEvent as ReactPointerEvent} from 'react'

/** The conversation's composer takes the File[] in this event's detail as if picked. */
export const ATTACH_FILES_EVENT = 'barkbot:attach-files'

const PENS = [['Red', '#ff3b30'], ['Yellow', '#ffcc00'], ['Blue', '#0a84ff']] as const
type Stroke = {colour: string; width: number; points: [number, number][]}

/** The marked copy's name: the picture's name without its picture extension, then " marked.png". */
export const markedName = (name: string) => `${name.replace(/\.(png|jpe?g|gif|webp)$/i, '') || 'image'} marked.png`

export function MarkUp({src, name, onDone}: {src: string; name: string; onDone: (file: File) => void}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const picture = useRef<HTMLImageElement | null>(null)
  const strokes = useRef<Stroke[]>([])
  const drawing = useRef<Stroke | null>(null)
  const [count, setCount] = useState(0)
  const [pen, setPen] = useState(0)
  const [ready, setReady] = useState(false)
  const tools = useRef<HTMLDivElement>(null)
  useEffect(() => tools.current?.querySelector<HTMLElement>('button')?.focus(), [])
  const line = (ctx: CanvasRenderingContext2D, s: Stroke) => {
    ctx.strokeStyle = s.colour
    ctx.lineWidth = s.width
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    s.points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    if (s.points.length === 1) ctx.lineTo(s.points[0][0] + 0.01, s.points[0][1])
    ctx.stroke()
  }
  const redraw = () => {
    const c = canvas.current, img = picture.current
    const ctx = c?.getContext('2d')
    if (!c || !img || !ctx) return
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0)
    strokes.current.forEach((s) => line(ctx, s))
  }
  useEffect(() => {
    let live = true
    const img = new Image()
    img.onload = () => {
      const c = canvas.current
      if (!live || !c) return
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      picture.current = img
      redraw()
      setReady(true)
    }
    img.src = src
    return () => void (live = false)
  }, [src])
  // A pointer's place on the picture's own pixels, whatever size the stage shows it at.
  const at = (e: ReactPointerEvent<HTMLCanvasElement>): [number, number] => {
    const c = e.currentTarget, r = c.getBoundingClientRect()
    return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height]
  }
  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!ready || e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const c = e.currentTarget
    drawing.current = {colour: PENS[pen][1], width: Math.max(3, Math.round(Math.max(c.width, c.height) / 150)), points: [at(e)]}
    const ctx = c.getContext('2d')
    if (ctx) line(ctx, drawing.current)
  }
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const s = drawing.current
    if (!s) return
    s.points.push(at(e))
    const ctx = e.currentTarget.getContext('2d')
    if (ctx) line(ctx, {...s, points: s.points.slice(-2)})
  }
  const up = () => {
    if (!drawing.current) return
    strokes.current.push(drawing.current)
    drawing.current = null
    setCount(strokes.current.length)
  }
  const undo = () => {
    strokes.current.pop()
    setCount(strokes.current.length)
    redraw()
  }
  const done = () => {
    canvas.current?.toBlob((b) => b && onDone(new File([b], markedName(name), {type: 'image/png'})), 'image/png')
  }
  return (
    <>
      <canvas ref={canvas} className="markup-surface" aria-label={`Drawing on ${name}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      <div className="markup-tools" role="toolbar" ref={tools} aria-label="Mark up">
        {PENS.map(([label, colour], i) => (
          <button key={label} className="markup-pen" aria-label={`${label} pen`} aria-pressed={pen === i} style={{background: colour}} onClick={() => setPen(i)} />
        ))}
        <button className="markup-word" onClick={undo} disabled={count === 0}>Undo</button>
        <button className="markup-word" onClick={done} disabled={!ready}>Done</button>
      </div>
    </>
  )
}
