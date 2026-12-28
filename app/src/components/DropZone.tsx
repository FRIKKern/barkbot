// While files are dragged over the conversation (main.convo), a dashed outline covers it and says a
// drop is taken there, with how many more the message can take. The drop itself stays Composer's
// (its window drop listener); this only shows that it will be taken. Words or a link dragged (no
// Files type) show nothing. It goes on a dragleave out of the conversation, on the drop, on the
// drag's end and on Escape. Each place the drag has come into and not left is kept, because each child
// it crosses fires its own pair, the next one's enter before the last one's leave. One that has gone from
// the page counts no more: its leave is heard by nobody (the bot's working line goes as its answer comes).
// The browser gives the dragged count on dragenter (items of kind file): when more are
// dragged than fit, the outline says how many fit and how many will be left out, before the drop.
import {useEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'

export function DropZone({held, max}: {held: number; max: number}) {
  const mark = useRef<HTMLSpanElement>(null)
  const [convo, setConvo] = useState<HTMLElement | null>(null)
  const [over, setOver] = useState(false)
  const [dragged, setDragged] = useState(0)
  useEffect(() => {
    const el = mark.current?.closest<HTMLElement>('main.convo') ?? null
    setConvo(el)
    if (!el) return
    let inside: EventTarget[] = []
    const here = (x: EventTarget | null): x is Node => x instanceof Node && el.contains(x)
    const files = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    const count = (e: DragEvent) => Array.from(e.dataTransfer?.items ?? []).filter((i) => i.kind === 'file').length
    const still = (all: EventTarget[]) => {
      inside = all.filter(here)
      setOver(inside.length > 0)
    }
    // Heard at the window: files that come into another part of the page have left what went from this one.
    const enter = (e: DragEvent) => {
      if (!files(e)) return
      if (here(e.target)) setDragged(count(e))
      still([...inside, ...(e.target ? [e.target] : [])])
    }
    const leave = (e: DragEvent) => {
      if (!files(e)) return
      const at = e.target ? inside.indexOf(e.target) : -1
      still(inside.filter((_, i) => i !== at))
    }
    const end = () => still([])
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') end() }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', end, true)
    window.addEventListener('dragend', end, true)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', end, true)
      window.removeEventListener('dragend', end, true)
      window.removeEventListener('keydown', key, true)
    }
  }, [])
  const left = Math.max(0, max - held)
  return (
    <>
      <span ref={mark} hidden />
      {over && convo && createPortal(
        <div className="drop-zone" role="status">
          {left > 0
            ? <span>Drop to add to your message <span className="drop-zone-room">{dragged > left
              ? `· ${dragged} dragged, ${left} ${left === 1 ? 'fits' : 'fit'}, ${dragged - left} will be left out`
              : `· ${left} more ${left === 1 ? 'fits' : 'fit'}`}</span></span>
            : <span>This message already has four</span>}
        </div>,
        convo,
      )}
    </>
  )
}
