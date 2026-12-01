// Mark up: the viewer's stage becomes a drawing surface over the shown picture. A pen in three
// colours, Undo and Done; Done flattens the strokes onto a PNG copy at the picture's own size,
// "<name> marked.png", and hands it on. Escape leaves mark-up (the viewer stays open), and the
// arrows do not step pictures while it is open.
import {useEffect, useRef, useState, type PointerEvent as ReactPointerEvent} from 'react'

const COLOURS: [string, string][] = [['Red', '#e5484d'], ['Yellow', '#f5d90a'], ['Blue', '#3e63dd']]
const BAR = 56 // the tool row under the picture
type Stroke = {colour: string; points: [number, number][]}

/** The copy's name: the picture's name without its picture extension, then " marked.png". */
export const markedName = (name: string) => `${name.replace(/\.(png|jpe?g|gif|webp)$/i, '') || 'image'} marked.png`

export function MarkUp({src, name, onDone, onLeave}: {src: string; name: string; onDone: (file: File) => void; onLeave: () => void}) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const picture = useRef<HTMLImageElement | null>(null)
  const strokes = useRef<Stroke[]>([])
  const drawing = useRef<Stroke | null>(null)
  const [count, setCount] = useState(0)
  const [colour, setColour] = useState(COLOURS[0][1])
  const [size, setSize] = useState<[number, number] | null>(null)
  const leave = useRef(onLeave)
  leave.current = onLeave
  const pen = () => Math.max(2, Math.round(Math.max(picture.current?.naturalWidth ?? 0, picture.current?.naturalHeight ?? 0) / 150))
  const line = (c: CanvasRenderingContext2D, s: Stroke) => {
    c.strokeStyle = c.fillStyle = s.colour
    c.lineWidth = pen()
    c.lineCap = c.lineJoin = 'round'
    c.beginPath()
    s.points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
    if (s.points.length === 1) c.lineTo(s.points[0][0] + 0.01, s.points[0][1])
    c.stroke()
  }
  const redraw = () => {
    const c = canvas.current?.getContext('2d'), img = picture.current
    if (!c || !img) return
    c.clearRect(0, 0, c.canvas.width, c.canvas.height)
    c.drawImage(img, 0, 0)
    strokes.current.forEach((s) => line(c, s))
  }
  // The picture at its own size on the canvas, shown fitted to the stage above the tool row.
  const fit = () => {
    const stage = wrap.current?.parentElement, img = picture.current
    if (!stage || !img?.naturalWidth) return
    const k = Math.min(stage.clientWidth / img.naturalWidth, Math.max(stage.clientHeight - BAR, 1) / img.naturalHeight)
    setSize([img.naturalWidth * k, img.naturalHeight * k])
  }
  useEffect(() => {
    const img = new Image()
    img.onload = () => {
      picture.current = img
      if (canvas.current) {
        canvas.current.width = img.naturalWidth
        canvas.current.height = img.naturalHeight
      }
      redraw()
      fit()
    }
    img.src = src
    window.addEventListener('resize', fit)
    // Before the viewer's own keys (window, bubbling): Escape leaves mark-up only, arrows do nothing.
    const key = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented) return
      const typing = e.target instanceof HTMLElement && e.target.isContentEditable
      if (!typing && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) e.preventDefault()
      if (e.key !== 'Escape') return
      e.preventDefault()
      leave.current()
    }
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('resize', fit)
      window.removeEventListener('keydown', key, true)
    }
  }, [src])
  const at = (e: ReactPointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * e.currentTarget.width, ((e.clientY - r.top) / r.height) * e.currentTarget.height]
  }
  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!picture.current || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = {colour, points: [at(e)]}
    const c = e.currentTarget.getContext('2d')
    if (c) line(c, drawing.current)
  }
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const s = drawing.current, c = e.currentTarget.getContext('2d')
    if (!s || !c) return
    s.points.push(at(e))
    line(c, {colour: s.colour, points: s.points.slice(-2)})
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
  const done = () => canvas.current?.toBlob((blob) => blob && onDone(new File([blob], markedName(name), {type: 'image/png'})), 'image/png')
  return (
    <div className="viewer-markup" ref={wrap} style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12}}>
      <canvas
        ref={canvas}
        aria-label={`Draw on ${name}`}
        style={{width: size?.[0], height: size?.[1], touchAction: 'none', cursor: 'crosshair', borderRadius: 8}}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
      <div role="toolbar" aria-label="Mark up" style={{display: 'flex', gap: 8, alignItems: 'center'}}>
        {COLOURS.map(([label, c]) => (
          <button key={c} className="viewer-round" aria-label={label} aria-pressed={colour === c} onClick={() => setColour(c)}>
            <span style={{width: 16, height: 16, borderRadius: 9999, background: c, outline: colour === c ? '2px solid currentColor' : 'none', outlineOffset: 2}} />
          </button>
        ))}
        <button className="viewer-round" aria-label="Undo" disabled={count === 0} onClick={undo}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h6.5a3 3 0 010 6H7M6.5 4.5L4 7l2.5 2.5" /></svg>
        </button>
        <button className="viewer-round" aria-label="Done" onClick={done}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" /></svg>
        </button>
      </div>
    </div>
  )
}
