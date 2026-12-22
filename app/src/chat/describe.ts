// Saves a bot's one-line description. Its body runs on the server only (TanStack Start strips it from the browser bundle).
import {createServerFn} from '@tanstack/react-start'
import {ownHosts} from '../server/own-session'
import {isBotId, mainBotId, readBot, sessionOf, setBotField, trusted, write} from '../server/bots'
import {lineOf} from '../components/oneLine'
import {LINE_GONE, LINE_NOT_KEPT, LINE_REFUSED} from './describe-again'

/** As renameBot saves a name: checked first, then only on a record that is the caller's own, and that one field alone
 *  by PATCH set (row-locked), so a name or a conversation saved at the same moment stays. '' takes the line away. */
export const describeBot = createServerFn({method: 'POST'})
  .validator((d: {id: unknown; description: unknown}) => {
    const line = lineOf(d?.description)
    if (typeof d?.id !== 'string' || line === null) throw new Error(LINE_REFUSED)
    return {id: d.id, description: line}
  })
  .handler(async ({data}) => {
    const raw = await readBot(data.id)
    const hosts = await ownHosts()
    // Read, and not there: a bot is saved before any page shows it, so it was removed. But for the Main Bot, which a page
    // can show before it is saved, under the id it will have.
    if (raw === null && isBotId(data.id) && !hosts.some((h) => mainBotId(h.id) === data.id)) throw new Error(LINE_GONE)
    const bot = raw && trusted(data.id, raw, hosts)
    if (!bot || (await sessionOf(bot)).is === 'foreign') throw new Error(LINE_NOT_KEPT)
    // The record was gone by the time of the write (setBotField): this comes after a write, so it is not "nothing written".
    if (!(await write((signal) => setBotField(data.id, 'description', data.description, signal)))) throw new Error(LINE_GONE)
    return {description: data.description}
  })
