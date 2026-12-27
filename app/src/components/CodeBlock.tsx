// A code block, in a reply (Transcript.tsx Rich) and in your own message (OwnText.tsx) alike, with a Copy
// button in its toolbar, shown on hover, focus or touch (styles/transcript.css). A press copies just
// the code. The status beside Copy says Copied or Could not copy for 2 s while the button stays named
// Copy code (overlays/copied.ts useCopy keeps the focus on Copy).
// A fence's language word ("```ts") shows as a caption at its top left, never copied, and colours
// the block's keywords, strings, numbers and comments when it is one highlight.ts knows.
// A block wider than the bubble takes the keyboard focus (arrow keys scroll it); one that fits stays out of the tab order.
// A screen reader hears the block by its language (codeName.ts): the box is a group named "TypeScript code",
// and so is a wide block's scroll area; the caption itself is hidden from it, so "ts" is not read as letters.
// It reads from the left wherever it stands: in an Arabic list item it took the item's direction before, so "./run.sh;" read
// ";run.sh/." and a wide block opened at the end of its lines.
import {useLayoutEffect, useRef, useState} from 'react'
import {codeName} from './codeName'
import {highlight} from './highlight'
import {useCopy} from './overlays/copied'

export function CodeBlock({text, lang}: {text: string; lang?: string}) {
  const [said, copy] = useCopy()
  const [wide, setWide] = useState(false)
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
  const name = codeName(lang)
  return (
    <div className="code-box" dir="ltr" data-lang={lang} role="group" aria-label={name}>
      <div className="code-toolbar">
        {lang && <span className="code-lang" title={lang} aria-hidden="true">{lang}</span>}
        <span className="code-status" role="status" aria-live="polite">{said ?? ''}</span>
        <button type="button" className="code-copy" aria-label="Copy code" onClick={() => void copy(text)}>
          Copy
        </button>
      </div>
      <pre ref={pre} {...(wide ? {tabIndex: 0, 'aria-label': name} : {})}>
        <code>{highlight(text, lang)}</code>
      </pre>
    </div>
  )
}
