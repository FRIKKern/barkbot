// Dragging files over the conversation (main.convo) outlines it, so people see a drop anywhere
// there is taken (Composer's drop listener), not only one on the box. One line says how many more
// fit, counting what already waits. Words or a link dragged (no Files type) show nothing. The
// outline goes when the drag leaves the conversation, on the drop, and on Escape. The drop itself
// stays Composer's: the outline takes no pointer events.
import {useEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'

const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')

export function DropZone({held, max}: {held: number; max: number}) {
  const anchor = useRef<HTMLSpanElement>(null)
  const [convo, setConvo] = useState<HTMLElement | null>(null)
  const [over, setOver] = useState(false)
  useEffect(() => {
    const el = anchor.current?.closest<HTMLElement>('main.convo') ?? null
    setConvo(el)
    if (!el) return
    // dragenter and dragleave fire for every child crossed: the outline shows while more were
    // entered than left.
    let depth = 0
    const enter = (e: DragEvent) => { if (hasFiles(e)) { depth++; setOver(true) } }
    const leave = (e: DragEvent) => { if (hasFiles(e) && --depth <= 0) { depth = 0; setOver(false) } }
    const end = () => { depth = 0; setOver(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') end() }
    el.addEventListener('dragenter', enter)
    el.addEventListener('dragleave', leave)
    window.addEventListener('drop', end)
    window.addEventListener('dragend', end)
    window.addEventListener('keydown', key)
    return () => {
      el.removeEventListener('dragenter', enter)
      el.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', end)
      window.removeEventListener('dragend', end)
      window.removeEventListener('keydown', key)
    }
  }, [])
  const room = max - held
  const line = room > 0 ? `Drop to add to your message · ${room} more ${room === 1 ? 'fits' : 'fit'}` : 'This message already has four'
  return (
    <>
      <span ref={anchor} hidden />
      {over && convo && createPortal(<div className="drop-zone"><span>{line}</span></div>, convo)}
    </>
  )
}
