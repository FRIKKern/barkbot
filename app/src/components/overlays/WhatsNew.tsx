// Settings > Updates' notes mark on the live page: a button that opens What's new under it, the
// subjects of the newest commits in this build (__BARKBOT_CHANGES__, vite.config.ts), newest first.
// A second press closes it; so does Escape, which is taken here so Settings stays open, and the
// focus goes back to the mark. A press anywhere else (an Updates row, another tab) closes it too,
// leaving Settings open, so the list never sits over the rows being clicked. A gate scene, or a build with no changes known, keeps the plain mark.
import {useEffect, useId, useRef, useState, type ReactNode} from 'react'

export function WhatsNew({changes, children}: {changes: string[]; children: ReactNode}) {
  const [open, setOpen] = useState(false)
  const mark = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLSpanElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Node && box.current?.contains(e.target)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [open])
  return (
    <span
      ref={box}
      className="set-whatsnew"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open || e.nativeEvent.isComposing) return
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
        mark.current?.focus()
      }}
    >
      <button
        ref={mark}
        type="button"
        className="set-info set-notes"
        aria-label="What's new"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        {children}
      </button>
      {open && (
        <div id={id} className="set-whatsnew-list" role="region" aria-label="What's new">
          <h3>What's new</h3>
          <ol>
            {changes.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ol>
        </div>
      )}
    </span>
  )
}
