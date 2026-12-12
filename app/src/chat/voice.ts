// A bot's Voice chat card: its voice, speed and language, kept for the account in one per-account
// pref per bot, read with the page and written whole on a pick (the card as it then reads):
//
//   barkbot.voice.<bot id>    {voice: string, speed: number, language: string}   PATCH set, each field
//   barkbot.voice.default     the same shape: set to the bot's once its own write has landed
//
// A bot's field with no valid pick of its own reads the account's default's (so a new bot starts on
// the last voice, speed and language picked), else the oracle's fresh bot: Helix 1.0x, Auto-detect.
// The first pick on a bot keeps all three as its own, so a later pick on another bot (which moves
// the default) never changes a bot that was picked on.
// A field holding an unknown voice or language or a speed outside 0.5-2 counts as no pick. A failed
// read of the default reads as no default; a failed read of the bot's own shows Helix 1.0x
// Auto-detect and names why (readFailed), so the page can say the defaults are shown.
// `own` says the bot's own record held all three fields, so no later pick on another bot changes
// what a reload shows (chat/voice-again.ts names that card only then).
import {createServerFn} from '@tanstack/react-start'
import {bp, barkparkRefused} from '../server/barkpark'
import {prefs, write} from '../server/bots'
import {languages, voices} from '../components/overlays/data'
import {keepFields, NOT_A_BOT, NOT_OFFERED, refusedBeforeWrite} from './voice-again'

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
 *  readFailed, why). `own` when every field is the bot's own (none read the account default). Never
 *  throws. */
export const loadVoice = createServerFn({method: 'GET'})
  .validator((id: unknown) => (typeof id === 'string' ? id : ''))
  .handler(async ({data: id}): Promise<Voice & {readFailed?: string; own?: boolean}> => {
    if (!BOT_ID.test(id)) return {...DEFAULT_VOICE}
    const usual = bp<{value: unknown}>(prefs(VOICE_DEFAULT_KEY)).then(
      (r) => r?.value,
      (e: Error) => console.warn(`barkbot: could not read the voice default (${e.message})`),
    )
    try {
      const {value} = await bp<{value: unknown}>(prefs(voiceKey(id)))
      const own = FIELDS.every((f) => valid[f]((value && typeof value === 'object' ? (value as Record<string, unknown>) : {})[f]))
      return {...readVoice(value, await usual), ...(own ? {own} : {})}
    } catch (e) {
      console.warn(`barkbot: could not read a bot's voice (${(e as Error).message})`)
      return {...DEFAULT_VOICE, readFailed: (e as Error).message}
    }
  })

/** A bot's whole voice saved for the account, then as the account's voice default. Throws if a field
 *  is not one the card offers, or the bot's write fails; then the default is not touched. A failed
 *  default write is only warned. The page tells from the words alone whether nothing was written
 *  (chat/voice-again.ts surelyNotSaved): the validator's refusals, and Barkpark refusing the bot's
 *  first field with its own refusal (an answer: not a timeout, a lost connection, or a gateway's bare
 *  status, which may have passed the write on), which comes as REFUSED (<its words>) (keepFields).
 *  A later field refused may leave the first ones written, so it keeps Barkpark's own words. */
export const saveVoice = createServerFn({method: 'POST'})
  .validator((d: {id: unknown} & Record<VoiceField, unknown>) => {
    if (typeof d?.id !== 'string' || !BOT_ID.test(d.id)) throw new Error(NOT_A_BOT)
    if (!FIELDS.every((f) => valid[f](d[f]))) throw new Error(NOT_OFFERED)
    return {id: d.id, voice: {voice: d.voice, speed: d.speed, language: d.language} as Voice}
  })
  .handler(async ({data}): Promise<void> => {
    // One field after another: the first set may create the pref, and two at once could each make it.
    const keep = (key: string) => (f: VoiceField) => write((signal) => bp(prefs(key), {method: 'PATCH', json: {op: 'set', field: f, item: data.voice[f]}, signal}))
    await keepFields(FIELDS, keep(voiceKey(data.id)), (e) => barkparkRefused(e) && refusedBeforeWrite(e.status))
    await keepFields(FIELDS, keep(VOICE_DEFAULT_KEY), () => false).catch((e: Error) => console.warn(`barkbot: could not keep the voice default (${e.message})`))
  })
