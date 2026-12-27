// The shapes and colours picked in the avatar editor, as this page holds them, above the part that is made anew for each bot
// (Home key): a pick is drawn at once in every place, stays with its bot when another is opened, and so does the line of one
// that may not be kept, with its Try again (look-again.ts). The saves of one look of one bot go in order (in-order.ts).
import {useCallback, useRef, useState} from 'react'
import {inOrder} from './in-order'
import type {LookField} from './looks'
import {focusAfterSaved, lookSaver, type Look, type LookChange, type LookNote} from './look-again'

/** A look as this page holds it. `savedAt`: when its save was answered, null while it is not saved. */
type HeldLook = {value: string; savedAt: number | null}
const FIELDS: LookField[] = ['shape', 'colour']

/** The look held here is the one to show, until a read that began after it was saved: from then on Barkpark's own, which may
 *  have been changed in another window. As a description's (useDescribe.ts shownLine). */
const holds =(held: HeldLook | undefined, readAt: number | null): held is HeldLook => !!held && !(held.savedAt !== null && readAt !== null && readAt > held.savedAt)

/** `save` keeps one look of bot `id`, and rejects when it does not (none in a gate scene: a pick there is only shown).
 *  `readAt`: when the read of the page's list of bots began. */
export function useLooks(save?: (id: string, field: LookField, value: string) => Promise<unknown>, readAt: number | null = null) {
  const [held, setHeld] = useState<Record<string, Partial<Record<LookField, HeldLook>>>>({})
  const [notes, setNotes] = useState<Record<string, LookNote>>({})
  // The editor is open: the open bot's line stands there, and not over the conversation as well.
  const [editing, setEditing] = useState(false)
  const now = useRef(save)
  now.current = save
  const saver = useRef<ReturnType<typeof lookSaver> | null>(null)
  saver.current ??= lookSaver(
    (id, field, value) => inOrder(`look:${id}:${field}`, async () => {
      await now.current?.(id, field, value)
      const savedAt = performance.now()
      setHeld((m) => (m[id]?.[field]?.value === value ? {...m, [id]: {...m[id], [field]: {value, savedAt}}} : m))
    }),
    (id, looks) => setHeld((m) => ({...m, [id]: {...m[id], ...Object.fromEntries(Object.entries(looks).map(([field, value]) => [field, {value, savedAt: null}]))}})),
    (note, id) => {
      if (note && !note.trying) console.warn(`barkbot: could not save the avatar look (${note.why})`)
      setNotes(({[id]: _, ...rest}) => (note ? {...rest, [id]: note} : rest))
    },
    (id) => focusAfterSaved(document, id),
  )
  /** A bot of the page's list, with the looks picked here. */
  const shown = <B extends Look & {id: string}>(b: B): B => {
    const its = held[b.id]
    return its ? {...b, ...Object.fromEntries(FIELDS.flatMap((f) => { const h = its[f]; return holds(h, readAt) ? [[f, h.value]] : [] }))} : b
  }
  /** One step of the avatar editor on bot `id` (a pick, Reset, Undo); `look` is what it shows. */
  const pick = (id: string, look: Look, step: LookChange[]) => {
    saver.current!.reread(id, Object.fromEntries(FIELDS.filter((f) => !holds(held[id]?.[f], readAt)).map((f) => [f, look[f]])))
    void saver.current!.pick(id, look, step)
  }
  const again = useCallback((id: string) => void saver.current!.again(id), [])
  return {shown, pick, again, notes, editing, setEditing}
}
