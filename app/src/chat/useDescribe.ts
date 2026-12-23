// The bots' one-line descriptions as this page holds them, above the part that is made anew for each bot (Home key), so
// words typed for one bot stay with that bot: shown at once, saved to it, and still there with their note when another
// bot was open meanwhile. A save's answer speaks only for its own bot. Saves of one bot's line go in order (in-order.ts).
import {useCallback, useEffect, useRef, useState} from 'react'
import {botGone, describeBot} from './describe'
import {holds, lineRefused, type LineNote} from './describe-again'
import {inOrder} from './in-order'
import {renamer} from './rename-again'
import {toBox} from '../components/toFind.ts'

export const FIELD = '.bot-page-line'

/** A line as this page holds it. `savedAt`: when its save was answered, null while it is not saved. */
export type HeldLine = {line: string; savedAt: number | null}

/** The line to show: the one held here, until a read that began after it was saved. From then on Barkpark's own, which may
 *  have been changed in another window. An older read, or a page kept from before, never brings the old line back. */
export const shownLine = (held: HeldLine | undefined, read: string | undefined, readAt: number | null): string | undefined =>
  held && !(held.savedAt !== null && readAt !== null && readAt > held.savedAt) ? held.line : read

/** Try again's button goes with its note once bot `id`'s line is saved: the focus goes to the field, or, from the line
 *  over the conversation, to Prompt, but only while that bot's button still has it. */
export function focusAfterLine(doc: Pick<Document, 'activeElement' | 'querySelector'>, id: string): void {
  if (!doc.activeElement?.matches('.line-again') || (doc.activeElement as HTMLElement).dataset.bot !== id) return
  if (doc.activeElement.closest('.bot-page')) doc.querySelector<HTMLElement>(FIELD)?.focus()
  else toBox(doc.querySelector<HTMLElement>('.convo > .composer-wrap .prompt'))
}

/** The saving itself, with nothing of React in it. `show` hears a bot's note, null when it has none. */
export function lineSaver(save: (id: string, line: string) => Promise<unknown>, show: (id: string, note: LineNote | null) => void) {
  const savers = new Map<string, ReturnType<typeof renamer>>()
  // Bots whose words now cannot be kept (too long): an older save's answer says nothing about those.
  const refused = new Set<string>()
  const gone = new Set<string>() // let go of: a save still on its way says nothing of them either
  let flying = 0
  const of = (id: string) => {
    const has = savers.get(id)
    if (has) return has
    const made = renamer(
      (id, line) => {
        flying++
        return inOrder(`line:${id}`, () => save(id, line)).finally(() => flying--)
      },
      (note) => refused.has(id) || gone.has(id) || show(id, note),
    )
    savers.set(id, made)
    return made
  }
  return {
    describe(id: string, line: string): void {
      gone.delete(id)
      const why = lineRefused(line)
      if (why) {
        refused.add(id)
        return show(id, {name: line, why, tries: 0, trying: false})
      }
      if (refused.delete(id)) show(id, null)
      void of(id).rename(id, line)
    },
    again: (id: string): void => void of(id).again(),
    /** Lets go of bot `id`'s words: the server has said that it was removed. */
    forget(id: string): void {
      gone.add(id)
      refused.delete(id)
      show(id, null)
    },
    /** Whether words would be lost now: a save has not answered yet, or a line could not be sent. */
    busy: () => flying > 0 || refused.size > 0,
  }
}

/** `ids`: the bots in the page's list, `readAt` when its read began. */
export function useDescribe(ids: string[], readAt: number | null) {
  const [lines, setLines] = useState<Record<string, HeldLine>>({})
  const [notes, setNotes] = useState<Record<string, LineNote>>({})
  const saver = useRef<ReturnType<typeof lineSaver> | null>(null)
  saver.current ??= lineSaver(
    async (id, description) => {
      await describeBot({data: {id, description}})
      const savedAt = performance.now()
      setLines((l) => (l[id]?.line === description ? {...l, [id]: {line: description, savedAt}} : l))
    },
    (id, note) => {
      if (!note) focusAfterLine(document, id)
      setNotes(({[id]: _, ...rest}) => (note ? {...rest, [id]: note} : rest))
    },
  )
  const describe = useCallback((id: string, line: string) => {
    setLines((l) => ({...l, [id]: {line, savedAt: null}}))
    saver.current!.describe(id, line)
  }, [])
  // Closing or reloading asks first while words would be lost: still in the field, on their way, or not saved. The
  // field is left, so what is in it is on its way if the person stays.
  const unsaved = useRef(notes)
  unsaved.current = notes
  useEffect(() => {
    const stay = (e: BeforeUnloadEvent) => {
      const field = document.querySelector<HTMLInputElement>(FIELD)
      if (field && field === document.activeElement) field.blur()
      if (!saver.current!.busy() && !Object.values(unsaved.current).some(holds)) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', stay)
    return () => window.removeEventListener('beforeunload', stay)
  }, [])
  // A bot with unsaved words that is not in the list has nowhere to show its note, and leaving would ask for ever. The list
  // may be an old one or half read, so the server is asked, at each new list: the words go only if it says the bot was
  // removed. If it could not be read they stay, and nothing is ever sent from here.
  const missing = Object.keys(notes).filter((id) => !ids.includes(id)).join(' ')
  useEffect(() => {
    const letGo = (id: string) => {
      saver.current!.forget(id)
      setLines(({[id]: _, ...rest}) => rest)
    }
    for (const id of missing.split(' ').filter(Boolean)) {
      if (!holds(unsaved.current[id])) letGo(id)
      else void botGone({data: {id}}).then((gone) => gone && letGo(id), () => {})
    }
  }, [missing, readAt])
  return {lines, notes, describe, again: saver.current.again}
}
