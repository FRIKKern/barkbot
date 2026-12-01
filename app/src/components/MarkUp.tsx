// Mark up in the picture viewer: the shown picture with a drawing surface over it, a pen in three
// colours, Undo and Done. Strokes are kept in the picture's own pixels, so Done flattens them onto a
// PNG copy at the picture's size ("<name> marked.png") and hands it back. Escape leaves mark-up only
// (a capture listener, before the viewer's own, which then sees the key taken).
import {useEffect, useRef, useState, type PointerEvent as ReactPointerEvent} from 'react'
import {Icon} from './Composer'

const COLOURS = [['Red', 'rgb(239 68 68)'], ['Yellow', 'rgb(250 204 21)'], ['Blue', 'rgb(59 130 246)']] as const
const PEN = 4 // on screen, in CSS pixels; drawn at the picture's own scale
type Stroke = {colour: string; width: number; points: [number, number][]}

const draw = (g: CanvasRenderingContext2D, strokes: Stroke[]) => {
  g.lineCap = 'round'
  g.lineJoin = 'round'
  for (const s of strokes) {
    g.strokeStyle = s.colour
    g.lineWidth = s.width
    g.beginPath()
    s.points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    if (s.points.length === 1) g.lineTo(s.points[0][0] + 0.01, s.points[0][1])
    g.stroke()
  }
}

/** The copy's name: the picture's name without its extension, then " marked.png". */
export const markedName = (name: string) => `${name.replace(/\.(png|jpe?g|gif|webp)$/i, '') || 'image'} marked.png`

export function MarkUp({src, name, onDone, onLeave}: {src: string; name: string; onDone: (f: File) => void; onLeave: () => void}) {
  const img = useRef<HTMLImageElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState<[number, number] | null>(null)
  const [colour, setColour] = useState<string>(COLOURS[0][1])
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const live = useRef<Stroke | null>(null)
  const leave = useRef(onLeave)
  leave.current = onLeave
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented) return
      e.preventDefault()
      leave.current()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [])
  const paint = (all: Stroke[]) => {
    const c = canvas.current
    const g = c?.getContext('2d')
    if (!c || !g) return
    g.clearRect(0, 0, c.width, c.height)
    draw(g, all)
  }
  useEffect(() => paint(strokes), [strokes, size])
  // A picture the browser had already loaded may be complete before onLoad is listened for.
  useEffect(() => {
    const i = img.current
    if (i?.complete && i.naturalWidth) setSize([i.naturalWidth, i.naturalHeight])
  }, [])
  // A pointer's place in the picture's own pixels.
  const at = (e: ReactPointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * e.currentTarget.width, ((e.clientY - r.top) / r.height) * e.currentTarget.height]
  }
  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const scale = e.currentTarget.width / e.currentTarget.getBoundingClientRect().width
    live.current = {colour, width: PEN * scale, points: [at(e)]}
    paint([...strokes, live.current])
  }
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!live.current) return
    live.current.points.push(at(e))
    paint([...strokes, live.current])
  }
  const up = () => {
    const s = live.current
    live.current = null
    if (s) setStrokes((all) => [...all, s])
  }
  const done = () => {
    const i = img.current
    if (!i || !size || strokes.length === 0) return
    const c = document.createElement('canvas')
    ;[c.width, c.height] = size
    const g = c.getContext('2d')
    if (!g) return
    g.drawImage(i, 0, 0, size[0], size[1])
    draw(g, strokes)
    c.toBlob((b) => b && onDone(new File([b], markedName(name), {type: 'image/png'})), 'image/png')
  }
  return (
    <div className="markup">
      <div className="markup-room">
        <div className="markup-picture">
          <img
            ref={img}
            src={src}
            alt={name}
            onLoad={(e) => setSize([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])}
          />
          {size && (
            <canvas
              ref={canvas}
              className="markup-surface"
              aria-label={`Draw on ${name}`}
              width={size[0]}
              height={size[1]}
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
            />
          )}
        </div>
      </div>
      <div className="markup-tools" role="toolbar" aria-label="Mark up">
        {COLOURS.map(([label, c]) => (
          <button key={c} className="viewer-round markup-pen" aria-label={`${label} pen`} aria-pressed={colour === c} onClick={() => setColour(c)}>
            <span style={{background: c}} />
          </button>
        ))}
        <button className="viewer-round" aria-label="Undo" disabled={strokes.length === 0} onClick={() => setStrokes((all) => all.slice(0, -1))}>
          <Icon d="M5 3L2.5 5.5 5 8M2.5 5.5H10a3.5 3.5 0 010 7H7" />
        </button>
        <button className="viewer-round" aria-label="Done" disabled={strokes.length === 0 || !size} onClick={done}>
          <Icon d="M3 8.5l3 3 7-7" />
        </button>
      </div>
    </div>
  )
}
