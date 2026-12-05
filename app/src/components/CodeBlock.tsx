// A code block, in a reply (Transcript.tsx Rich) and in your own message (OwnText.tsx) alike, with a Copy
// button at its top right, shown on hover or focus (styles/transcript.css): a press puts the block's own
// text on the clipboard (no fences, newlines kept) and reads Copied for 2 s, or Could not copy when the
// clipboard API and the copy command both refuse (overlays/copied.ts useCopy, which keeps the focus on Copy).
// A fence's language word ("```ts") shows as a muted caption at its top left, never copied, and colours
// the block's keywords, strings, numbers and comments when it is one highlight.ts knows.
// A block wider than the bubble takes the keyboard focus (arrow keys scroll it); one that fits stays out of the tab order.
import {useId, useLayoutEffect, useRef, useState} from 'react'
import {highlight} from './highlight'
import {useCopy} from './overlays/copied'

export function CodeBlock({text, lang}: {text: string; lang?: string}) {
  const [said, copy] = useCopy()
  const [wide, setWide] = useState(false)
  const word = useId()
  const pre = useRef<HTMLPreElement>(null)
  useLayoutEffect(() => {
    const el = pre.current
    if (!el) return
    const measure = () => setWide(el.scrollWidth > el.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [text])
  return (
    <div className="code-box" data-lang={lang}>
      {lang && <span className="code-lang">{lang}</span>}
      <pre ref={pre} {...(wide ? {tabIndex: 0, 'aria-label': 'Code'} : {})}>
        <code>{highlight(text, lang)}</code>
      </pre>
      {/* Named Copy code until a press; then its name is its own word, Copied or Could not copy (aria-labelledby wins over aria-label), so a screen reader hears it. */}
      <button type="button" className="code-copy" aria-label="Copy code" aria-labelledby={said ? word : undefined} onClick={() => void copy(text)}>
        <span id={word}>{said ?? 'Copy'}</span>
      </button>
    </div>
  )
}
