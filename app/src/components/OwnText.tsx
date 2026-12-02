// Your own message as typed: an http(s) address is a link that opens in a new tab, and lines between
// two ``` fences are a code block, as in the bot's replies (Transcript.tsx Rich). Nothing else is read
// from your words (no bold, headings or lists), line breaks are kept, and a fence never closed stays text.
import {Fragment, type CSSProperties, type ReactNode} from 'react'

// A bare address, as a reply reads one: it keeps a (...) pair inside it but ends before a ) it did not
// open or a closing full stop, so "(see https://example.com/a)." links only the address.
const LINK = /(https?:\/\/(?:[^\s<>()]|\([^\s<>()]*\))*(?:[^\s<>().,;:!?'"]|\([^\s<>()]*\)))/i
const FENCE = /^\s*```/
const CLOSE = /^\s*```\s*$/

type Part = {kind: 'p' | 'pre'; text: string}

/** The message in runs of words and fenced blocks; the fence lines themselves are not shown, and a
 *  blank line beside a block is the block's own gap, not an empty line in the words. */
export function ownParts(text: string): Part[] {
  const lines = text.split('\n')
  const out: Part[] = []
  let words: string[] = []
  const flush = (beforeBlock: boolean) => {
    if (out.at(-1)?.kind === 'pre') while (words[0] === '') words.shift()
    if (beforeBlock) while (words.at(-1) === '') words.pop()
    if (words.length) out.push({kind: 'p', text: words.join('\n')})
    words = []
  }
  for (let i = 0; i < lines.length; i++) {
    const end = FENCE.test(lines[i]) ? lines.findIndex((l, j) => j > i && CLOSE.test(l)) : -1
    if (end < 0) {
      words.push(lines[i])
      continue
    }
    flush(true)
    out.push({kind: 'pre', text: lines.slice(i + 1, end).join('\n')})
    i = end
  }
  flush(false)
  return out
}

function Linked({text}: {text: string}) {
  return (
    <>
      {text.split(LINK).map((part, j): ReactNode =>
        j % 2 ? (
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

/** style sizes the first paragraph (a gate scene's measured height); a scene's words hold no fence or address. */
export function OwnText({text, style}: {text: string; style?: CSSProperties}) {
  const parts = ownParts(text)
  if (!parts.length) return <p style={style} />
  return (
    <>
      {parts.map((p, i) =>
        p.kind === 'pre' ? (
          <pre key={i}>
            <code>{p.text}</code>
          </pre>
        ) : (
          <p key={i} style={i === 0 ? style : undefined}>
            <Linked text={p.text} />
          </p>
        ),
      )}
    </>
  )
}
