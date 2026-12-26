// The person's own name and picture (Settings, Account), kept for the account in Barkpark's store of preferences, as the
// switches are (settings.ts), under a key of its own and one field at a time:
//
//   barkbot.me    {name: string, picture: string}   PATCH set, one field
//
// Barkpark gives a preference only to the account that wrote it, and holds at most 16,384 bytes under one key.
// What is kept here is the person's own: it goes in the body of a POST, never in an address, and no log line or error has it.
import {createServerFn} from '@tanstack/react-start'
import {bp, conf} from '../server/barkpark'
import {prefs, write} from '../server/bots'
import {ME_FIELDS, NO_ME, mayKeep, readMe, type Me, type MeField} from './me-rules'

export const ME_KEY = 'barkbot.me'

type Answer = {key?: unknown; dataset?: unknown; value?: unknown} | null
/** The value in Barkpark's answer for this very key. Anything else is a failed read, never "nothing kept". */
const valueIn = (a: Answer): unknown => {
  if (!a || a.key !== ME_KEY || a.dataset !== conf().dataset || !Object.hasOwn(a, 'value')) throw new Error("Barkpark's answer was not this preference")
  return a.value
}

/** What is kept of the person; nothing, with why, when the read fails. Never throws. */
export const loadMe = createServerFn({method: 'GET'}).handler(async (): Promise<Me & {readFailed?: string}> => {
  try {
    return readMe(valueIn(await bp<Answer>(prefs(ME_KEY))))
  } catch (e) {
    console.warn(`barkbot: could not read the person's own settings (${(e as Error).message})`)
    return {...NO_ME, readFailed: (e as Error).message}
  }
})

/** One field kept for the account ('' takes it away). Throws if it may not be kept. */
export const saveMe = createServerFn({method: 'POST'})
  .validator((d: {field: unknown; value: unknown}) => {
    if (!ME_FIELDS.includes(d?.field as MeField) || !mayKeep(d.field, d.value)) throw new Error('BarkBot can not keep this')
    return {field: d.field as MeField, value: d.value as string}
  })
  .handler(async ({data}): Promise<void> => {
    const answer = await write((signal) => bp<Answer>(prefs(ME_KEY), {method: 'PATCH', json: {op: 'set', field: data.field, item: data.value}, signal}))
    if ((valueIn(answer) as Record<string, unknown> | null)?.[data.field] !== data.value) throw new Error("Barkpark's answer was not what was saved")
  })
