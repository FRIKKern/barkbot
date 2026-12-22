// The avatar editor's save: a bot's shape or colour, set on its own record. Its body runs on the
// server only (TanStack Start strips it from the browser bundle).
import {createServerFn} from '@tanstack/react-start'
import {ownHosts} from '../server/own-session'
import {readBot, sessionOf, setBotField, trusted, validColour, validShape, write} from '../server/bots'
import {COLOUR_REFUSED, LOOK_GONE, LOOK_NOT_KEPT, NO_BOT, NOT_A_LOOK, SHAPE_REFUSED} from './look-again'

export type LookField = 'shape' | 'colour'
/** A look taken back (the editor's Reset, or an Undo to a bot that had none). Barkpark's set takes no null and has no
 *  op that removes a field, so the field is emptied; a record's empty shape or colour is read as none (bots.ts trusted). */
export const NO_LOOK = ''
// The refusals' words live in look-again.ts: the page reads them to tell a refusal made before
// anything is written (sure) from a failure that may have come after the write.
const NOT_KEPT = LOOK_NOT_KEPT

/** Saves one of the bot's looks, as renameBot saves its name: only on a record that is the caller's
 *  own, one field by PATCH set (row-locked), so a name or conversation saved at the same moment
 *  stays. Only one of the New Bot dialog's own shapes and colours is taken, or NO_LOOK, which clears it. */
export const saveLook = createServerFn({method: 'POST'})
  .validator((d: {id: unknown; field: unknown; value: unknown}) => {
    if (typeof d.id !== 'string') throw new Error(NO_BOT)
    const clears = d.value === NO_LOOK
    if (d.field === 'shape' && !clears && !validShape(d.value)) throw new Error(SHAPE_REFUSED)
    if (d.field === 'colour' && !clears && !validColour(d.value)) throw new Error(COLOUR_REFUSED)
    if (d.field !== 'shape' && d.field !== 'colour') throw new Error(NOT_A_LOOK)
    return {id: d.id, field: d.field as LookField, value: d.value as string}
  })
  .handler(async ({data}) => {
    const raw = await readBot(data.id)
    const bot = raw && trusted(data.id, raw, await ownHosts())
    if (!bot || (await sessionOf(bot)).is === 'foreign') throw new Error(NOT_KEPT)
    // A record gone by the time of the PATCH: the set made a half record and took it away again
    // (setBotField), so this comes after a write and is not said as "nothing written".
    if (!(await write((signal) => setBotField(data.id, data.field, data.value, signal)))) throw new Error(LOOK_GONE)
    return {field: data.field, value: data.value}
  })
