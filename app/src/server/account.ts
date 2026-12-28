// The mark of the account this server is signed in as, a random id in that account's own prefs: by it a page keeps each account's things
// in a place of their own (chat/account.ts), and a renewed sign-in is still the same account.
//   barkbot.account   {mark: uuid}   PUT once, only while the key is unset (If-None-Match: *)
// Two first loads at once agree on one: those of one server share one ask, and of two servers Barkpark refuses the later write (412),
// and that one reads what the first wrote. The token is the same while the server runs, so a known mark is not asked for again.
import {randomUUID} from 'node:crypto'
import {barkparkRefused, bp} from './barkpark'
import {keyTaken, prefs, read, write} from './bots'

type Value = {mark?: unknown} | null
const KEY = 'barkbot.account', MARK = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const FIRST_MS = 500 // how long a load that is ready waits for the mark's one write, once in an account's life
let mark: string | undefined, asking: Promise<void> | undefined, asked = false, making = false

async function ask() {
  let kept: Value = await read<{mark?: unknown}>(KEY)
  if (kept === null) {
    making = true
    const value = {mark: randomUUID()}
    try {
      kept = (await write((signal) => bp<{value?: Value} | null>(prefs(KEY), {method: 'PUT', json: {value}, headers: {'if-none-match': '*'}, signal})))?.value ?? null
      if (kept?.mark !== value.mark) throw new Error('Barkpark did not say that it kept the mark')
    } catch (e) {
      if (!keyTaken(e)) throw e
      kept = await read<{mark?: unknown}>(KEY)
    }
  }
  if (typeof kept?.mark !== 'string' || !MARK.test(kept.mark)) throw new Error('what is kept there is no mark') // never written over
  mark = kept.mark
}
/** Asks for the mark if it is not known. It never throws, and nothing waits for it. A read that failed is made again by the next question, never by
 *  itself. `again`: also after Barkpark has refused it for good. */
export function askAccount(again = true) {
  if (mark || asking || (asked && !again)) return
  asked = true
  asking = ask().catch((e: Error) => {
    if (!barkparkRefused(e) || e.status >= 500 || [408, 429].includes(e.status)) asked = false // no answer, or one that may be another next time
    console.warn(`barkbot: could not read which account this is (${e.message})`)
  }).finally(() => { asking = undefined; making = false })
}
/** What is known of it by now. A slow read holds no page; only the first write is waited for, and briefly. */
export async function account(): Promise<{account?: string}> {
  if (making) await Promise.race([asking, new Promise((ok) => setTimeout(ok, FIRST_MS))])
  return mark ? {account: mark} : {}
}
