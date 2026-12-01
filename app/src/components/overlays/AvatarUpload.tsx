// The avatar editor's Upload tab: Choose picture, or drop one on the zone. The picture fills a square
// frame; drag it to place it and the slider zooms. Use picture draws what the frame shows at 96x96
// and hands it on as a JPEG data: URL under chat/avatars.ts PICTURE_MAX (Shell saves it for the bot).
import {useEffect, useRef, useState, type PointerEvent} from 'react'
import {PICTURE_MAX} from '../../chat/avatars'

const FRAME = 192, OUT = 96

export function AvatarUpload({onUse}: {onUse?: (picture: string) => void}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [zoom, setZoom] = useState(1)
  const [at, setAt] = useState({x: 0, y: 0})
  const [note, setNote] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const drag = useRef<{x: number; y: number} | null>(null)
  const url = useRef<string | null>(null)
  useEffect(() => () => void (url.current && URL.revokeObjectURL(url.current)), [])
  const take = (file?: File) => {
    if (!file) return
    if (!/^image\//.test(file.type)) return setNote('That file is not a picture')
    if (url.current) URL.revokeObjectURL(url.current)
    const i = new Image()
    i.onload = () => (setImg(i), setZoom(1), setAt({x: 0, y: 0}), setNote(null))
    i.onerror = () => setNote('That picture could not be read')
    i.src = url.current = URL.createObjectURL(file)
  }
  // The picture covers the frame at zoom 1; its centre may move only as far as it still covers it.
  const base = img ? FRAME / Math.min(img.naturalWidth, img.naturalHeight) : 1
  const w = (img?.naturalWidth ?? 0) * base * zoom, h = (img?.naturalHeight ?? 0) * base * zoom
  const clamp = (p: {x: number; y: number}, z = zoom) => {
    const mx = ((img?.naturalWidth ?? 0) * base * z - FRAME) / 2, my = ((img?.naturalHeight ?? 0) * base * z - FRAME) / 2
    return {x: Math.max(-mx, Math.min(mx, p.x)), y: Math.max(-my, Math.min(my, p.y))}
  }
  const left = (FRAME - w) / 2 + at.x, top = (FRAME - h) / 2 + at.y
  const use = () => {
    if (!img) return
    const c = document.createElement('canvas')
    c.width = c.height = OUT
    const g = c.getContext('2d')
    if (!g) return setNote('This browser cannot make the picture')
    const k = OUT / FRAME
    g.fillStyle = '#fff'
    g.fillRect(0, 0, OUT, OUT)
    g.drawImage(img, left * k, top * k, w * k, h * k)
    for (let q = 0.9; q > 0.2; q -= 0.1) {
      const data = c.toDataURL('image/jpeg', q)
      if (data.length < PICTURE_MAX) return onUse?.(data)
    }
    setNote('That picture is too large to keep')
  }
  const move = (e: PointerEvent) => {
    if (!drag.current) return
    setAt(clamp({x: e.clientX - drag.current.x, y: e.clientY - drag.current.y}))
  }
  return (
    <div className="avatar-upload">
      <input ref={input} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={(e) => (take(e.target.files?.[0]), (e.target.value = ''))} />
      {img ? (
        <>
          <div
            className="upload-frame"
            aria-label="Picture frame, drag to place"
            style={{width: FRAME, height: FRAME}}
            onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), (drag.current = {x: e.clientX - at.x, y: e.clientY - at.y}))}
            onPointerMove={move}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}>
            <img src={img.src} alt="" draggable={false} style={{left, top, width: w, height: h}} />
          </div>
          <input type="range" className="upload-zoom" aria-label="Zoom" min={1} max={4} step={0.01} value={zoom} onChange={(e) => {
              const z = Number(e.target.value)
              setZoom(z)
              setAt((p) => clamp(p, z))
            }} />
          <div className="upload-actions">
            <button className="upload-btn" onClick={() => input.current?.click()}>Choose another</button>
            <button className="upload-btn upload-use" onClick={use}>Use picture</button>
          </div>
        </>
      ) : (
        <div className="upload-zone" onDragOver={(e) => e.preventDefault()} onDrop={(e) => (e.preventDefault(), take(e.dataTransfer.files[0]))}>
          <button className="upload-btn" onClick={() => input.current?.click()}>Choose picture</button>
          <span>or drop one here</span>
        </div>
      )}
      {note && <p className="avatar-failed" role="alert">{note}</p>}
    </div>
  )
}
