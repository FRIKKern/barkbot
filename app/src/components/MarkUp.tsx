// Mark up in the picture viewer: the stage becomes a drawing surface over the shown picture. A pen in
// three colours, Undo and Done. The canvas is the picture's own size, shown fitted; strokes are kept
// in the picture's pixels, so Done flattens them onto a PNG copy at full size ('<name> marked.png').
import {useEffect, useRef, useState, type PointerEvent as ReactPointerEvent} from 'react'
import {Icon} from './Composer'

const PENS = [
  {name: 'Red', colour: '#ff3b30'},
  {name: 'Yellow', colour: '#ffcc00'},
  {name: 'Blue', colour: '#0a84ff'},
]
type Stroke = {colour: string; width: number; points: [number, number][]}

/** The copy's name: the picture's name without its picture extension, then " marked.png". */
export const markedName = (name: string) => `${name.replace(/\.(png|jpe?g|gif|webp)$/i, '') || 'image'} marked.png`

export function MarkUp({src, name, onDone}: {src: string; name: string; onDone: (file: File) => void}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const picture = useRef<HTMLImageElement | null>(null)
  const [ready, setReady] = useState(false)
  const [pen, setPen] = useState(PENS[0].colour)
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const drawing = useRef<Stroke | null>(null)
  const draw = (all: Stroke[]) => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx || !picture.current) return
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.drawImage(picture.current, 0, 0)
    for (const s of all) {
      ctx.strokeStyle = ctx.fillStyle = s.colour
      ctx.lineWidth = s.width
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      const [[x0, y0], ...rest] = s.points
      if (!rest.length) {
        ctx.beginPath()
        ctx.arc(x0, y0, s.width / 2, 0, Math.PI * 2)
        ctx.fill()
        continue
      }
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      for (const [x, y] of rest) ctx.lineTo(x, y)
      ctx.stroke()
    }
  }
  useEffect(() => {
    const img = new Image()
    img.onload = () => {
      const c = canvas.current
      if (!c) return
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      picture.current = img
      setReady(true)
      draw([])
    }
    img.src = src
  }, [src])
  useEffect(() => draw(strokes), [strokes])
  // Where a pointer is, in the picture's own pixels.
  const at = (e: ReactPointerEvent<HTMLCanvasElement>): [number, number] => {
    const c = e.currentTarget
    const r = c.getBoundingClientRect()
    return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height]
  }
  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!ready || e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const c = e.currentTarget
    drawing.current = {colour: pen, width: Math.max(3, Math.round(Math.max(c.width, c.height) / 150)), points: [at(e)]}
    draw([...strokes, drawing.current])
  }
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return
    drawing.current.points.push(at(e))
    draw([...strokes, drawing.current])
  }
  const up = () => {
    const s = drawing.current
    drawing.current = null
    if (s) setStrokes((all) => [...all, s])
  }
  const done = () => {
    canvas.current?.toBlob((b) => b && onDone(new File([b], markedName(name), {type: 'image/png'})), 'image/png')
  }
  return (
    <div className="viewer-markup" style={{position: 'absolute', inset: 0, display: 'grid', gridTemplateRows: 'minmax(0, 1fr) auto', placeItems: 'center', gap: 8}}>
      <canvas
        ref={canvas}
        aria-label={`Drawing on ${name}`}
        style={{maxWidth: '100%', maxHeight: '100%', borderRadius: 8, touchAction: 'none', cursor: 'crosshair'}}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
      <div className="viewer-markup-tools" role="toolbar" aria-label="Mark up" style={{display: 'flex', gap: 8, alignItems: 'center'}}>
        {PENS.map((p) => (
          <button key={p.name} className="viewer-round" aria-label={`${p.name} pen`} aria-pressed={pen === p.colour} onClick={() => setPen(p.colour)} style={{outline: pen === p.colour ? '2px solid currentColor' : undefined}}>
            <span style={{display: 'block', width: 16, height: 16, borderRadius: 9999, background: p.colour}} />
          </button>
        ))}
        <button className="viewer-round" aria-label="Undo" disabled={!strokes.length} onClick={() => setStrokes((all) => all.slice(0, -1))}>
          <Icon d="M5.5 3.5L3 6l2.5 2.5M3 6h6.5a3.5 3.5 0 010 7H7" />
        </button>
        <button className="viewer-round" aria-label="Done" disabled={!strokes.length} onClick={done}>
          <Icon d="M3 8.5l3 3 7-7" />
        </button>
      </div>
    </div>
  )
}
