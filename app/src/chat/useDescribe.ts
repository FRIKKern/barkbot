// The bots' one-line descriptions as this page holds them, above the part that is made anew for each bot (Home key), so
// words typed for one bot stay with that bot: shown at once, saved to it, and still there with their note when another
// bot was open meanwhile. A save's answer speaks only for its own bot. Saves of one bot's line go in order (in-order.ts).
import {useCallback, useEffect, useRef, useState} from 'react'
import {describeBot} from './describe'
import {lineRefused, type LineNote} from './describe-again'
import {inOrder} from './in-order'
import {renamer} from './rename-again'

export const FIELD = '.bot-page-line'

/** Try again's button goes with its note once the line is saved: the focus goes to the field, or, from the line over the
 *  conversation, to Prompt, but only while the button still has it. */
export function focusAfterLine(doc: Pick<Document, 'activeElement' | 'querySelector'>): void {
  if (doc.activeElement?.matches('.line-again')) doc.querySelector<HTMLElement>(doc.activeElement.closest('.bot-page') ? FIELD : '.convo > .composer-wrap .prompt')?.focus()
}

/** The saving itself, with nothing of React in it. `show` hears a bot's note, null when it has none. */
export function lineSaver(save: (id: string, line: string) => Promise<unknown>, show: (id: string, note: LineNote | null) => void) {
  const savers = new Map<string, ReturnType<typeof renamer>>()
  // Bots whose words now cannot be kept (too long): an older save's answer says nothing about those.
  const refused = new Set<string>()
  let flying = 0
  const of = (id: string) => {
    const has = savers.get(id)
    if (has) return has
    const made = renamer(
      (id, line) => {
        flying++
        return inOrder(`line:${id}`, () => save(id, line)).finally(() => flying--)
      },
      (note) => refused.has(id) || show(id, note),
    )
    savers.set(id, made)
    return made
  }
  return {
    describe(id: string, line: string): void {
      const why = lineRefused(line)
      if (why) {
        refused.add(id)
        return show(id, {name: line, why, tries: 0, trying: false})
      }
      if (refused.delete(id)) show(id, null)
      void of(id).rename(id, line)
    },
    again: (id: string): void => void of(id).again(),
    /** Whether words would be lost now: a save has not answered yet, or a line could not be sent. */
    busy: () => flying > 0 || refused.size > 0,
  }
}

export function useDescribe() {
  const [lines, setLines] = useState<Record<string, string>>({})
  const [notes, setNotes] = useState<Record<string, LineNote>>({})
  const saver = useRef<ReturnType<typeof lineSaver> | null>(null)
  saver.current ??= lineSaver(
    (id, description) => describeBot({data: {id, description}}),
    (id, note) => {
      if (!note) focusAfterLine(document)
      setNotes(({[id]: _, ...rest}) => (note ? {...rest, [id]: note} : rest))
    },
  )
  const describe = useCallback((id: string, line: string) => {
    setLines((l) => ({...l, [id]: line}))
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
      if (!saver.current!.busy() && !Object.keys(unsaved.current).length) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', stay)
    return () => window.removeEventListener('beforeunload', stay)
  }, [])
  return {lines, notes, describe, again: saver.current.again}
}
