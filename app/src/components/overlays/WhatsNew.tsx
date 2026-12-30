// Settings > Updates' notes mark on the live page: a button that opens What's new under it, the
// lines of the newest changes in this build (__BARKBOT_CHANGES__, running-build.ts), newest first.
// A second press closes it; so does Escape, wherever in Settings the focus is (Safari gives a pressed
// button none): it is taken here so Settings stays open, and the focus goes back to the mark.
// A press anywhere else (an Updates row, another tab) closes it too,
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
    // Heard on the way in: the overlay host's own Escape, on this same document, closes Settings if this one is not taken.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
      if (e.target instanceof HTMLInputElement && e.target.value) return // Search settings empties its words first
      e.preventDefault()
      setOpen(false)
      mark.current?.focus()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])
  return (
    <span ref={box} className="set-whatsnew">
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
