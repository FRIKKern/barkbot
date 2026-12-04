// A code block, in a reply (Transcript.tsx Rich) and in your own message (OwnText.tsx) alike, with a Copy
// button at its top right, shown on hover or focus (styles/transcript.css): a press puts the block's own
// text on the clipboard (no fences, newlines kept) and reads Copied for 2 s.
// A fence's language word ("```ts") shows as a muted caption at its top left, never copied, and colours
// the block's keywords, strings, numbers and comments when it is one highlight.ts knows.
// A block wider than the bubble takes the keyboard focus (arrow keys scroll it); one that fits stays out of the tab order.
import {useEffect, useId, useLayoutEffect, useRef, useState} from 'react'
import {highlight} from './highlight'

export function CodeBlock({text, lang}: {text: string; lang?: string}) {
  const [copied, setCopied] = useState(false)
  const [wide, setWide] = useState(false)
  const said = useId()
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
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // No clipboard API (an insecure page) or it was refused: a hidden textarea and the old copy command.
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none'
      document.body.append(area)
      area.select()
      const ok = document.execCommand('copy')
      area.remove()
      if (!ok) return
    }
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2000)
  }
  return (
    <div className="code-box" data-lang={lang}>
      {lang && <span className="code-lang">{lang}</span>}
      <pre ref={pre} {...(wide ? {tabIndex: 0, 'aria-label': 'Code'} : {})}>
        <code>{highlight(text, lang)}</code>
      </pre>
      {/* Named Copy code until a press; then its name is its own word, Copied (aria-labelledby wins over aria-label), so a screen reader hears it. */}
      <button type="button" className="code-copy" aria-label="Copy code" aria-labelledby={copied ? said : undefined} onClick={copy}>
        <span id={said}>{copied ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  )
}
