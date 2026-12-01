// A bot's Voice chat card: its voice, speed and language, kept for the account in one per-account
// pref per bot, read with the page and written one field at a time on a pick:
//
//   barkbot.voice.<bot id>    {voice: string, speed: number, language: string}   PATCH set, one field
//
// A read that fails, or a field holding an unknown voice or language or a speed outside 0.5-2,
// shows that field's default (the oracle's fresh bot: Helix 1.0x, Auto-detect); the page goes on.
// A failed read also names why (readFailed), so the page can say the defaults are shown.
import {createServerFn} from '@tanstack/react-start'
import {bp} from '../server/barkpark'
import {prefs, write} from '../server/bots'
import {languages, voices} from '../components/overlays/data'

export type Voice = {voice: string; speed: number; language: string}
export type VoiceField = keyof Voice
export const DEFAULT_VOICE: Voice = {voice: 'Helix', speed: 1, language: 'Auto-detect'}
export const voiceKey = (id: string) => `barkbot.voice.${id}`
const BOT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

const NAMES = new Set(voices.map(([name]) => name))
const LANGUAGES = new Set(languages)
const valid: Record<VoiceField, (v: unknown) => boolean> = {
  voice: (v) => typeof v === 'string' && NAMES.has(v),
  speed: (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0.5 && v <= 2,
  language: (v) => typeof v === 'string' && LANGUAGES.has(v),
}
const FIELDS = Object.keys(DEFAULT_VOICE) as VoiceField[]

/** The kept values, each the saved one when it is valid, else its default. */
export function readVoice(v: unknown): Voice {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  const out: Record<string, unknown> = {...DEFAULT_VOICE}
  for (const f of FIELDS) if (valid[f](o[f])) out[f] = f === 'speed' ? Math.round((o[f] as number) * 10) / 10 : o[f]
  return out as Voice
}

/** One bot's kept voice; the defaults when the id is not a bot's or the read fails (then with
 *  readFailed, why). Never throws. */
export const loadVoice = createServerFn({method: 'GET'})
  .validator((id: unknown) => (typeof id === 'string' ? id : ''))
  .handler(async ({data: id}): Promise<Voice & {readFailed?: string}> => {
    if (!BOT_ID.test(id)) return {...DEFAULT_VOICE}
    try {
      const {value} = await bp<{value: unknown}>(prefs(voiceKey(id)))
      return readVoice(value)
    } catch (e) {
      console.warn(`barkbot: could not read a bot's voice (${(e as Error).message})`)
      return {...DEFAULT_VOICE, readFailed: (e as Error).message}
    }
  })

/** One of a bot's voice values saved for the account. Throws if it is not one, or the write fails. */
export const saveVoice = createServerFn({method: 'POST'})
  .validator((d: {id: unknown; field: unknown; value: unknown}) => {
    if (typeof d?.id !== 'string' || !BOT_ID.test(d.id)) throw new Error('which bot is not said')
    if (!FIELDS.includes(d.field as VoiceField) || !valid[d.field as VoiceField](d.value)) throw new Error('that is not a voice, speed or language the card offers')
    return {id: d.id, field: d.field as VoiceField, value: d.value as string | number}
  })
  .handler(async ({data}): Promise<void> => {
    await write((signal) => bp(prefs(voiceKey(data.id)), {method: 'PATCH', json: {op: 'set', field: data.field, item: data.value}, signal}))
  })
