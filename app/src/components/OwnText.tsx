// Your own message, as typed: no bold, headings or lists are read from your words, and line breaks stay.
// Only two things change: an http(s) address is a link that opens in a new tab, and lines between a ``` line and a closing
// ``` line show in a reply's code box (CodeBlock.tsx: Copy, the fence's language word, colours; an unclosed fence stays text;
// the fence rule is ownParts.ts's).
// A message with no fence is one <p>, as before.
import {Fragment, type CSSProperties, type ReactNode} from 'react'
import {CodeBlock} from './CodeBlock'
import {ownParts} from './ownParts'

export const web = (url: string) => /^https?:\/\//i.test(url)
// A bare address keeps a (...) pair inside it but ends before a ) it did not open or a closing stop or comma.
const ADDRESS = /(https?:\/\/(?:[^\s<>()]|\([^\s<>()]*\))*(?:[^\s<>().,;:!?'"]|\([^\s<>()]*\)))/i

function Linked({text}: {text: string}) {
  return (
    <>
      {text.split(ADDRESS).map((part, j): ReactNode =>
        j % 2 && web(part) ? (
          <a key={j} href={part} target="_blank" rel="noopener noreferrer">
            {part}
          </a>
        ) : (
          <Fragment key={j}>{part}</Fragment>
        ),
      )}
    </>
  )
}

export function OwnText({text, style}: {text: string; style?: CSSProperties}) {
  const parts = ownParts(text)
  if (parts.length === 1 && parts[0].kind === 'p') return <p dir="auto" style={style}><Linked text={text} /></p>
  return (
    <>
      {parts.map((p, j) =>
        p.kind === 'pre' ? (
          <CodeBlock key={j} text={p.text} lang={p.lang} />
        ) : (
          <p key={j} dir="auto"><Linked text={p.text} /></p>
        ),
      )}
    </>
  )
}
