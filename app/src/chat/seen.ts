// What you have seen of a conversation: the highest stored row number (seq) the page showed while
// its tab was visible, kept per conversation in the browser (barkbot.seen.<conversation id>).
// Transcript.tsx draws a New line above the first reply past it. Blocked storage: no line, no error.
import {useEffect, useRef, useState} from 'react'
import type {Bubble} from './useConversation'

const KEY = 'barkbot.seen.'

export function readSeen(id: string): number | null {
  try {
    const n = Number(localStorage.getItem(KEY + id) ?? NaN)
    return Number.isFinite(n) ? n : null
  } catch {
    return null
  }
}

function writeSeen(id: string, seq: number) {
  try {
    if (seq > (readSeen(id) ?? -Infinity)) localStorage.setItem(KEY + id, String(seq))
  } catch {}
}

/** The key of the first reply you had not seen when the conversation opened, or null. Rows the page
 *  showed before their seq came (your sends, a reply heard live) are seen; a send of yours drops the line. */
export function useNewLine(id: string | undefined, bubbles: Bubble[]): string | null {
  const [opened, setOpened] = useState<{id: string; base: number | null; gone: boolean} | null>(null)
  const live = useRef(new Set<string>())
  const was = useRef<string | undefined>(undefined)
  useEffect(() => {
    live.current = new Set()
    setOpened(id ? {id, base: readSeen(id), gone: false} : null)
  }, [id])
  const now = opened && opened.id === id ? opened : null
  useEffect(() => {
    // The first pass for another conversation still holds the last one's rows: none of them counts.
    if (was.current !== id) {
      was.current = id
      for (const b of bubbles) if (b.seq === undefined) live.current.add(b.key)
      return
    }
    let sent = false
    for (const b of bubbles)
      if (b.seq === undefined && !live.current.has(b.key)) {
        live.current.add(b.key)
        if (b.role === 'user' && !b.answered) sent = true
      }
    if (sent) setOpened((o) => (o && !o.gone ? {...o, gone: true} : o))
    if (!id) return
    const write = () => {
      if (document.visibilityState !== 'visible') return
      const top = Math.max(-Infinity, ...bubbles.map((b) => b.seq ?? -Infinity))
      if (Number.isFinite(top)) writeSeen(id, top)
    }
    write()
    document.addEventListener('visibilitychange', write)
    return () => document.removeEventListener('visibilitychange', write)
  }, [id, bubbles])
  if (!now || now.gone || now.base === null) return null
  const base = now.base
  return bubbles.find((b) => b.role === 'assistant' && !b.answered && b.seq !== undefined && b.seq > base && !live.current.has(b.key))?.key ?? null
}
