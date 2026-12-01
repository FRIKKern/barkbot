import {useEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'

// Files dragged over the conversation (main.convo) outline it and say a drop there is taken, with how
// many more the message can hold. Before, any drop there was taken (Composer.tsx) but nothing showed
// it, so people aimed at the small box. Words or a link (no Files type) show nothing. The drop itself
// stays Composer's; this only shows. It goes on leaving the conversation, on a drop and on Escape.
export function DropZone({held, max}: {held: number; max: number}) {
  const anchor = useRef<HTMLSpanElement>(null)
  const [convo, setConvo] = useState<HTMLElement | null>(null)
  const [over, setOver] = useState(false)
  useEffect(() => {
    const el = anchor.current?.closest<HTMLElement>('main.convo')
    if (!el) return
    setConvo(el)
    // dragenter and dragleave fire for every child crossed: count them, so moving between the
    // transcript and the header does not flicker the outline.
    let depth = 0
    const files = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    const enter = (e: DragEvent) => { if (files(e)) { depth++; setOver(true) } }
    const leave = (e: DragEvent) => {
      if (!files(e) || depth === 0) return
      if (--depth === 0) setOver(false)
    }
    const off = () => { depth = 0; setOver(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') off() }
    el.addEventListener('dragenter', enter)
    el.addEventListener('dragleave', leave)
    window.addEventListener('drop', off, true)
    window.addEventListener('dragend', off, true)
    window.addEventListener('keydown', key, true)
    return () => {
      el.removeEventListener('dragenter', enter)
      el.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', off, true)
      window.removeEventListener('dragend', off, true)
      window.removeEventListener('keydown', key, true)
    }
  }, [])
  const left = Math.max(0, max - held)
  return (
    <>
      <span ref={anchor} hidden />
      {over && convo && createPortal(
        <div className="drop-zone">
          <p className="drop-zone-line">
            {left === 0 ? 'This message already has four' : <>Drop to add to your message <span className="drop-zone-room">{left} more {left === 1 ? 'fits' : 'fit'}</span></>}
          </p>
        </div>,
        convo,
      )}
    </>
  )
}
