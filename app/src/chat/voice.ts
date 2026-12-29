// A bot's Voice chat card: its voice, speed and language, kept for the account in one per-account
// pref per bot, read with the page and written whole on a pick (the card as it then reads):
//
//   barkbot.voice.<bot id>    {voice: string, speed: number, language: string}   PATCH set, each field
//   barkbot.voice.default     the same shape and a `mark`: set to the bot's once its own write has landed   PUT, all in one write (giveDefault)
//
// A bot's field with no valid pick of its own reads the account's default's (so a new bot starts on
// the last voice, speed and language picked), else the oracle's fresh bot: Helix 1.0x, Auto-detect.
// The first pick on a bot keeps all three as its own, so a later pick on another bot (which moves
// the default) never changes a bot that was picked on.
// A field holding an unknown voice or language or a speed outside 0.5-2 counts as no pick. A failed
// read of the default reads as no default; a failed read of the bot's own shows Helix 1.0x
// Auto-detect and names why (readFailed), so the page can say the defaults are shown.
// The Voice window draws every bot's picture on the voice it uses: loadVoices reads them in one call,
// and voiceHomes (below) keeps what it read.
// `own` says the bot's own record held all three fields, so no later pick on another bot changes
// what a reload shows (chat/voice-again.ts names that card only then).
import {createServerFn} from '@tanstack/react-start'
import {bp, barkparkRefused} from '../server/barkpark'
import {keyTaken, pooled, prefs, READ_CAP, READ_POOL, write} from '../server/bots'
import {languages, voices} from '../components/overlays/data'
import {inOrder} from './in-order'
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

/** The voice each of these bots speaks with, by bot id: its own kept one, else the account default's,
 *  else Helix. One call from the page; Barkpark is asked for each bot's pref, READ_POOL at a time. A bot
 *  whose voice is not known (its read failed, or it has none and the default's read failed) is left out. */
export const loadVoices = createServerFn({method: 'GET'})
  .validator((ids: unknown) => (Array.isArray(ids) ? [...new Set(ids)].filter((id): id is string => typeof id === 'string' && BOT_ID.test(id)).slice(0, READ_CAP) : []))
  .handler(async ({data: ids}): Promise<Record<string, string>> => {
    if (!ids.length) return {}
    const read = async (key: string) => {
      try {
        return {value: (await bp<{value: unknown}>(prefs(key))).value}
      } catch (e) {
        console.warn(`barkbot: could not read ${key} (${(e as Error).message})`)
        return null
      }
    }
    const usual = read(VOICE_DEFAULT_KEY)
    const found = await pooled(ids, READ_POOL, async (id): Promise<[string, string][]> => {
      const mine = await read(voiceKey(id))
      if (!mine) return []
      const hasOwn = valid.voice((mine.value as Partial<Voice> | null)?.voice)
      const fallback = hasOwn ? null : await usual
      return hasOwn || fallback ? [[id, readVoice(mine.value, fallback?.value).voice]] : []
    })
    return Object.fromEntries(found.flat())
  })

/** The voice each bot was last read or saved with, for the page's life: where the pictures stand in the
 *  Voice window. The window watches its bots while it is open: they are read then, and again after each kept
 *  save, which moves the account default and so every bot with no voice of its own. A refused one moves
 *  nothing. One read at a time. A bot a read does not answer for keeps its last known place. `load` is loadVoices. */
export function voiceHomes(load: (ids: string[]) => Promise<Record<string, string>>) {
  let kept: Record<string, string> = {}
  let watched: string[] = []
  let reading = false
  let again = false
  const told = new Set<() => void>()
  const add = (more: Record<string, string>) => {
    kept = {...kept, ...more}
    told.forEach((f) => f())
  }
  const read = async () => {
    again = true
    if (reading) return
    reading = true
    while (again && watched.length) {
      again = false
      const got = await load(watched).catch((e: Error) => console.warn(`barkbot: could not read the bots' voices (${e.message})`))
      // One a save has overtaken is not shown: the next one is on its way.
      if (got && !again) add(got)
    }
    reading = false
  }
  return {
    now: () => kept,
    subscribe(f: () => void): () => void {
      told.add(f)
      return () => void told.delete(f)
    },
    watch(ids: string[]): () => void {
      const mine = ids.filter((id) => BOT_ID.test(id))
      watched = mine
      if (mine.length) void read()
      return () => {
        if (watched === mine) watched = []
      }
    },
    /** After a save of bot `id` landed. */
    saved(id: string, voice: string) {
      add({[id]: voice})
      if (watched.length) void read()
    },
  }
}
export const homes = voiceHomes((ids) => loadVoices({data: ids}))

/** saveVoiceFn; once it is kept the Voice window's pictures hear of it. */
export const saveVoice = (d: {data: {id: string} & Voice}): Promise<void> => saveVoiceFn(d).then(() => homes.saved(d.data.id, d.data.voice))

// The default's writes on this server, from every page and bot: one at a time, and the newest pick is the last one written.
// Picks are numbered as they come in, and `given` is the newest one the default has gone to.
let picks = 0
let given = 0
let giving = 0

/** Writes the default over the value just read and no other (If-Match; If-None-Match: * while it is unset), so a write given up
 *  at `signal` that lands late is refused once a newer pick is there. A tag names a value, not a write: `mark` makes each write's
 *  value its own, else a newer pick of the very card that stood there would leave the late write its tag. Refused (412), it is
 *  tried once more on the fresh value while it is the newest pick. A Barkpark that gives no tag gets the plain PUT. */
async function giveDefault(voice: Voice, pick: number, signal: AbortSignal): Promise<void> {
  const key = prefs(VOICE_DEFAULT_KEY)
  for (let tries = 1; ; tries++) {
    let tag = ''
    // identity: a proxy that packs an answer changes its tag.
    const now = await bp<{value?: unknown} | null>(key, {signal, headers: {'accept-encoding': 'identity'}, answered: (res) => void (tag = res.headers.get('etag') ?? '')})
    const headers: Record<string, string> = tag ? {'if-match': tag} : now?.value == null ? {'if-none-match': '*'} : {}
    try {
      return void (await bp(key, {method: 'PUT', json: {value: {...voice, mark: crypto.randomUUID()}}, headers, signal}))
    } catch (e) {
      if (!keyTaken(e)) throw e
      if (pick < given) return
      if (tries > 1) throw e
    }
  }
}

/** A bot's whole voice saved for the account, then as the account's voice default. Throws if a field
 *  is not one the card offers, or the bot's write fails; then the default is not touched. A failed
 *  default write is only warned. The page tells from the words alone whether nothing was written
 *  (chat/voice-again.ts surelyNotSaved): the validator's refusals, and Barkpark refusing the bot's
 *  first field with its own refusal (an answer: not a timeout, a lost connection, or a gateway's bare
 *  status, which may have passed the write on), which comes as REFUSED (<its words>) (keepFields).
 *  A later field refused may leave the first ones written, so it keeps Barkpark's own words. */
export const saveVoiceFn = createServerFn({method: 'POST'})
  .validator((d: {id: unknown} & Record<VoiceField, unknown>) => {
    if (typeof d?.id !== 'string' || !BOT_ID.test(d.id)) throw new Error(NOT_A_BOT)
    if (!FIELDS.every((f) => valid[f](d[f]))) throw new Error(NOT_OFFERED)
    return {id: d.id, voice: {voice: d.voice, speed: d.speed, language: d.language} as Voice}
  })
  .handler(async ({data}): Promise<void> => {
    const pick = ++picks
    // One field after another: the first set may create the pref, and two at once could each make it.
    const keep = (key: string) => (f: VoiceField) => write((signal) => bp(prefs(key), {method: 'PATCH', json: {op: 'set', field: f, item: data.voice[f]}, signal}))
    await keepFields(FIELDS, keep(voiceKey(data.id)), (e) => barkparkRefused(e) && refusedBeforeWrite(e.status))
    // The three in one write, so the default is always one whole pick; not at all when a newer pick has gone there meanwhile.
    if (pick < given) return
    given = pick
    const wait = !giving++
    const kept = inOrder(VOICE_DEFAULT_KEY, () => write((signal) => giveDefault(data.voice, pick, signal)))
      .catch((e: Error) => console.warn(`barkbot: could not keep the voice default (${e.message})`))
      .finally(() => void giving--)
    // This bot's own voice is kept by now: another pick's default, slow or failing, does not hold its answer.
    if (wait) await kept
  })
