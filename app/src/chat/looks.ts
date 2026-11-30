// The avatar editor's save: a bot's shape or colour, set on its own record. Its body runs on the
// server only (TanStack Start strips it from the browser bundle).
import {createServerFn} from '@tanstack/react-start'
import {ownHosts} from '../server/own-session'
import {readBot, sessionOf, setBotField, trusted, validColour, validShape, write} from '../server/bots'

export type LookField = 'shape' | 'colour'
const NOT_KEPT = 'This bot is not saved yet, so its look is not kept'

/** Saves one of the bot's looks, as renameBot saves its name: only on a record that is the caller's
 *  own, one field by PATCH set (row-locked), so a name or conversation saved at the same moment
 *  stays. Only one of the New Bot dialog's own shapes and colours is taken. */
export const saveLook = createServerFn({method: 'POST'})
  .validator((d: {id: unknown; field: unknown; value: unknown}) => {
    if (typeof d.id !== 'string') throw new Error('which bot is not said')
    if (d.field === 'shape' && !validShape(d.value)) throw new Error('that shape is not one of the shapes')
    if (d.field === 'colour' && !validColour(d.value)) throw new Error('that colour is not one of the colours')
    if (d.field !== 'shape' && d.field !== 'colour') throw new Error('a look is a shape or a colour')
    return {id: d.id, field: d.field as LookField, value: d.value as string}
  })
  .handler(async ({data}) => {
    const raw = await readBot(data.id)
    const bot = raw && trusted(data.id, raw, await ownHosts())
    if (!bot || (await sessionOf(bot)).is === 'foreign') throw new Error(NOT_KEPT)
    if (!(await write((signal) => setBotField(data.id, data.field, data.value, signal)))) throw new Error(NOT_KEPT)
    return {field: data.field, value: data.value}
  })
