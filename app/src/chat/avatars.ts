// A bot's uploaded picture (the avatar editor's Upload tab), kept for the account in one per-account
// pref, one field per bot, read with the page and written one bot at a time:
//
//   barkbot.avatars    {<bot id>: data:image/jpeg|png URL under 24 KB, or '' when removed}   PATCH set, one field
//
// Barkpark refuses a null item, so Remove picture sets ''. A read that fails, or a field that is not
// such a picture, shows no picture: the bot's shape stays its face.
import {createServerFn} from '@tanstack/react-start'
import {bp} from '../server/barkpark'
import {prefs, write} from '../server/bots'

export const AVATARS_KEY = 'barkbot.avatars'
export const PICTURE_MAX = 24 * 1024
const BOT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const PICTURE = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/

export const validPicture = (v: unknown): v is string => typeof v === 'string' && v.length < PICTURE_MAX && PICTURE.test(v)

/** The kept pictures by bot id; only valid ones. */
export function readAvatars(v: unknown): Record<string, string> {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  return Object.fromEntries(Object.entries(o).filter(([id, p]) => BOT_ID.test(id) && validPicture(p))) as Record<string, string>
}

/** Every bot's kept picture; none when the read fails. Never throws. */
export const loadAvatars = createServerFn({method: 'GET'}).handler(async (): Promise<Record<string, string>> => {
  try {
    const {value} = await bp<{value: unknown}>(prefs(AVATARS_KEY))
    return readAvatars(value)
  } catch (e) {
    console.warn(`barkbot: could not read the bots' pictures (${(e as Error).message})`)
    return {}
  }
})

/** One bot's picture saved for the account, or removed (picture ''). Throws if it is not one, or the write fails. */
export const saveAvatar = createServerFn({method: 'POST'})
  .validator((d: {id: unknown; picture: unknown}) => {
    if (typeof d?.id !== 'string' || !BOT_ID.test(d.id)) throw new Error('which bot is not said')
    if (d.picture !== '' && !validPicture(d.picture)) throw new Error('that is not a JPEG or PNG picture under 24 KB')
    return {id: d.id, picture: d.picture as string}
  })
  .handler(async ({data}): Promise<void> => {
    await write((signal) => bp(prefs(AVATARS_KEY), {method: 'PATCH', json: {op: 'set', field: data.id, item: data.picture}, signal}))
  })
