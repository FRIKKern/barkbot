// A bot's Voice chat card: its voice, speed and language, kept for the account in one per-account
// pref per bot, read with the page and written one field at a time on a pick:
//
//   barkbot.voice.<bot id>    {voice: string, speed: number, language: string}   PATCH set, one field
//   barkbot.voice.default     the same shape: every pick on any bot is also set here
//
// A bot's field with no valid pick of its own reads the account's default's (so a new bot starts on
// the last voice, speed and language picked), else the oracle's fresh bot: Helix 1.0x, Auto-detect.
// A field holding an unknown voice or language or a speed outside 0.5-2 counts as no pick. A failed
// read of the default reads as no default; a failed read of the bot's own shows Helix 1.0x
// Auto-detect and names why (readFailed), so the page can say the defaults are shown.
import {createServerFn} from '@tanstack/react-start'
import {bp} from '../server/barkpark'
import {prefs, write} from '../server/bots'
import {languages, voices} from '../components/overlays/data'

export type Voice = {voice: string; speed: number; language: string}
export type VoiceField = keyof Voice
export const DEFAULT_VOICE: Voice = {voice: 'Helix', speed: 1, language: 'Auto-detect'}
export const voiceKey = (id: string) => `barkbot.voice.${id}`
export const VOICE_DEFAULT_KEY = 'barkbot.voice.default'
const BOT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

const NAMES = new Set(voices.map(([name]) => name))
const LANGUAGES = new Set(languages)
const valid: Record<VoiceField, (v: unknown) => boolean> = {
  voice: (v) => typeof v === 'string' && NAMES.has(v),
  speed: (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0.5 && v <= 2,
  language: (v) => typeof v === 'string' && LANGUAGES.has(v),
}
const FIELDS = Object.keys(DEFAULT_VOICE) as VoiceField[]

/** The kept values, each the bot's saved one when it is valid, else the account default's when that
 *  is valid, else DEFAULT_VOICE's. */
export function readVoice(v: unknown, fallback?: unknown): Voice {
  const record = (x: unknown) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {})
  const own = record(v)
  const usual = record(fallback)
  const out: Record<string, unknown> = {...DEFAULT_VOICE}
  for (const f of FIELDS) {
    const pick = valid[f](own[f]) ? own[f] : valid[f](usual[f]) ? usual[f] : undefined
    if (pick !== undefined) out[f] = f === 'speed' ? Math.round((pick as number) * 10) / 10 : pick
  }
  return out as Voice
}

/** One bot's kept voice; the defaults when the id is not a bot's or the read fails (then with
 *  readFailed, why). Never throws. */
export const loadVoice = createServerFn({method: 'GET'})
  .validator((id: unknown) => (typeof id === 'string' ? id : ''))
  .handler(async ({data: id}): Promise<Voice & {readFailed?: string}> => {
    if (!BOT_ID.test(id)) return {...DEFAULT_VOICE}
    const usual = bp<{value: unknown}>(prefs(VOICE_DEFAULT_KEY)).then(
      (r) => r?.value,
      (e: Error) => console.warn(`barkbot: could not read the voice default (${e.message})`),
    )
    try {
      const {value} = await bp<{value: unknown}>(prefs(voiceKey(id)))
      return readVoice(value, await usual)
    } catch (e) {
      console.warn(`barkbot: could not read a bot's voice (${(e as Error).message})`)
      return {...DEFAULT_VOICE, readFailed: (e as Error).message}
    }
  })

/** One of a bot's voice values saved for the account, and as the account's voice default. Throws if
 *  it is not one, or the bot's write fails; a failed default write is only warned. */
export const saveVoice = createServerFn({method: 'POST'})
  .validator((d: {id: unknown; field: unknown; value: unknown}) => {
    if (typeof d?.id !== 'string' || !BOT_ID.test(d.id)) throw new Error('which bot is not said')
    if (!FIELDS.includes(d.field as VoiceField) || !valid[d.field as VoiceField](d.value)) throw new Error('that is not a voice, speed or language the card offers')
    return {id: d.id, field: d.field as VoiceField, value: d.value as string | number}
  })
  .handler(async ({data}): Promise<void> => {
    const set = (key: string) => write((signal) => bp(prefs(key), {method: 'PATCH', json: {op: 'set', field: data.field, item: data.value}, signal}))
    const usual = set(VOICE_DEFAULT_KEY).catch((e: Error) => console.warn(`barkbot: could not keep the voice default (${e.message})`))
    try {
      await set(voiceKey(data.id))
    } finally {
      await usual // a pick's answer comes once both writes have landed, so picks stay in order
    }
  })
