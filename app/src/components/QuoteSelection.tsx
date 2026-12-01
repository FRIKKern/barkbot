// Quote: words selected inside one reply bubble show a small button just above them; a press (or ⌘⇧.
// while the selection stands) puts them into Prompt as '> ' lines to answer (Composer's QUOTE_EVENT).
// A selection across two bubbles, or none, shows nothing. The live page only: Transcript leaves it
// out of a gate scene.
import {useEffect, useRef, useState} from 'react'
import {QUOTE_EVENT} from './Composer'

type Shown = {text: string; top: number; left: number}

// The reply bubble a node sits in, or null.
const replyOf = (n: Node | null) => (n instanceof Element ? n : n?.parentElement)?.closest('.bubble[data-role="assistant"] .bubble-text') ?? null

const selected = (): Shown | null => {
  const sel = window.getSelection()
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null
  const reply = replyOf(sel.anchorNode)
  if (!reply || replyOf(sel.focusNode) !== reply) return null
  const text = sel.toString().trim()
  if (!text) return null
  const r = sel.getRangeAt(0).getBoundingClientRect()
  return {text, top: Math.max(8, r.top - 36), left: r.left + r.width / 2}
}

/** The selected words as quote lines: each line marked '> ', an empty line kept as '>'. */
export const quoteLines = (text: string) => text.split(/\r\n|\r|\n/).map((l) => (l.trim() ? `> ${l.trimEnd()}` : '>'))

export function QuoteSelection() {
  const [shown, setShown] = useState<Shown | null>(null)
  const now = useRef<Shown | null>(null)
  now.current = shown
  useEffect(() => {
    const update = () => setShown(selected())
    const quote = () => {
      const s = now.current
      if (!s) return
      window.dispatchEvent(new CustomEvent(QUOTE_EVENT, {detail: quoteLines(s.text)}))
    }
    const key = (e: KeyboardEvent) => {
      if (!now.current || !e.metaKey || !e.shiftKey || e.ctrlKey || e.altKey || e.isComposing || e.code !== 'Period') return
      e.preventDefault()
      quote()
    }
    document.addEventListener('selectionchange', update)
    // The transcript scrolls under a standing selection: the button follows it.
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    window.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('selectionchange', update)
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
      window.removeEventListener('keydown', key)
    }
  }, [])
  if (!shown) return null
  return (
    <button
      type="button"
      className="quote-selection"
      style={{top: shown.top, left: shown.left}}
      // A press keeps the selection: the button takes no focus and no mousedown of its own.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => window.dispatchEvent(new CustomEvent(QUOTE_EVENT, {detail: quoteLines(shown.text)}))}
    >
      Quote
    </button>
  )
}
