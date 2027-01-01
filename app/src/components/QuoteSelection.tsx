// Words selected inside one reply bubble show a small Quote button just above them. A press, or
// ⌘⇧. while the selection stands, sends them to Prompt (Composer.tsx takes QUOTE_EVENT) as '> '
// lines and an empty line after them, so one point of a long reply can be answered. A selection
// that is gone, empty, outside a reply or across two bubbles shows no button. Neither does one that has been
// scrolled away: the button would lie over the message box, or over the name and Share. It is back when the
// words are. The live page only: Transcript.tsx never draws it in a gate scene.
import {useEffect, useLayoutEffect, useRef, useState, type RefObject} from 'react'

export const QUOTE_EVENT = 'barkbot:quote'

/** The words as Prompt takes them: each line marked '> ', an empty line inside them a bare '>'. */
export const quoted = (words: string): string[] => {
  const text = words.replace(/\r\n?/g, '\n').trim()
  return text ? text.split('\n').map((l) => (l.trim() ? `> ${l.trimEnd()}` : '>')) : []
}

const elementOf = (n: Node) => n instanceof Element ? n : n.parentElement
const replyOf = (n: Node) => elementOf(n)?.closest('.bubble-assistant') ?? null
// The button's room under the transcript's top edge: over words scrolled half out of view it stays in sight.
const ROOM = 34

export function QuoteSelection({within}: {within: RefObject<HTMLElement | null>}) {
  const [shown, setShown] = useState<{words: string; x: number; y: number} | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  // A range includes the part of a long code line outside its scroller. Keep the whole
  // button in the transcript, even as the details panel changes the room it has.
  useLayoutEffect(() => {
    const box = within.current, el = button.current
    if (!shown || !box || !el) return
    const place = () => {
      const view = box.getBoundingClientRect()
      const half = Math.ceil(el.getBoundingClientRect().width) / 2
      el.style.left = `${Math.max(view.left + half, Math.min(shown.x, view.right - half))}px`
    }
    place()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(place)
    watch.observe(el)
    return () => watch.disconnect()
  }, [shown, within])
  useEffect(() => {
    const box = within.current
    // The words selected inside one reply in this transcript, and the selection's box; else null.
    const held = () => {
      const sel = window.getSelection()
      if (!box || !sel || sel.isCollapsed || !sel.rangeCount) return null
      const range = sel.getRangeAt(0)
      const reply = replyOf(range.startContainer)
      const words = sel.toString().trim()
      if (!reply || reply !== replyOf(range.endContainer) || !box.contains(reply) || !words) return null
      return {words, rect: range.getBoundingClientRect(), range}
    }
    const read = () => {
      const h = held()
      if (!h) return setShown(null)
      const view = box!.getBoundingClientRect()
      // Only selections wholly inside one code block or table move with its horizontal scroll.
      const clip = elementOf(h.range.commonAncestorContainer)?.closest('pre, .table-box')?.getBoundingClientRect()
      const away = h.rect.top >= view.bottom || h.rect.bottom <= view.top
        || (clip && (h.rect.right <= clip.left || h.rect.left >= clip.right))
      // Taking away a focused button would drop the focus to the page.
      if (away && !document.activeElement?.matches('.quote-selection')) return setShown(null)
      setShown({words: h.words, x: h.rect.left + h.rect.width / 2, y: Math.max(h.rect.top, view.top + ROOM)})
    }
    const quoteKey = (e: KeyboardEvent) => {
      if (!e.metaKey || !e.shiftKey || e.ctrlKey || e.altKey || e.isComposing || e.code !== 'Period') return
      const h = held()
      if (!h) return
      e.preventDefault()
      window.dispatchEvent(new CustomEvent(QUOTE_EVENT, {detail: h.words}))
    }
    // Toggling details can rewrap the reply without a scroll or a window resize.
    // Watch even while Quote is hidden: the same words can come back into view.
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read)
    if (box) watch?.observe(box)
    document.addEventListener('selectionchange', read)
    box?.addEventListener('scroll', read, true) // scroll inside code and tables does not bubble
    window.addEventListener('resize', read)
    window.addEventListener('keydown', quoteKey)
    return () => {
      watch?.disconnect()
      document.removeEventListener('selectionchange', read)
      box?.removeEventListener('scroll', read, true)
      window.removeEventListener('resize', read)
      window.removeEventListener('keydown', quoteKey)
    }
  }, [within])
  if (!shown) return null
  return (
    <button
      type="button"
      className="quote-selection"
      ref={button}
      style={{top: shown.y}}
      title="Quote in Prompt (⌘⇧.)"
      // The selection stays while the button is pressed: a press would otherwise clear it first.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => window.dispatchEvent(new CustomEvent(QUOTE_EVENT, {detail: shown.words}))}
    >
      Quote
    </button>
  )
}
