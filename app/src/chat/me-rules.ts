// The person's own name and picture, as they set them in Settings (components/overlays/Account.tsx): what may be kept, what is
// shown while it is being saved, and what is said when it may not be. Asked by the page and by the server (chat/me.ts), so the
// two cannot drift apart. Both are the person's own: no line here and no error holds them.
// No imports but blankName, so Node runs it as it is (scripts/own-name.test.mjs).
import {blankName} from '../components/blankName.ts'

/** `picture`: a small JPEG as a data: address (chat/own-picture.ts draws it), '' for none. */
export type Me = {name: string; picture: string}
export type MeField = keyof Me
export const NO_ME: Me = {name: '', picture: ''}
export const ME_FIELDS = Object.keys(NO_ME) as MeField[]

/** The most letters a name has, as a bot's (Details.tsx BotName; server/bots.ts validName). */
export const NAME_MAX = 200
// Line breaks and control characters, the marks that turn text around for what comes after it, and half an emoji.
const NOT_IN_A_NAME = /[\p{Cc}\p{Zl}\p{Zp}\p{Cs}\u202A-\u202E\u2066-\u2069]/gu

/** A name as it is kept: trimmed, without what a name cannot hold. '' for none: nothing to see is none. */
export function nameOf(typed: string): string {
  const name = typed.replace(NOT_IN_A_NAME, '').trim()
  return blankName(name) ? '' : name
}

/** The most characters a picture has. Barkpark holds 16,384 bytes under one key, and a name takes at most about 1,200 of them. */
export const PICTURE_MAX = 12_000
const JPEG = 'data:image/jpeg;base64,'

/** A JPEG in full base64 and nothing else: its first three bytes read /9j/. So no SVG, no web address and no words come this way. */
const isPicture = (v: string) => v.length <= PICTURE_MAX && v.startsWith(`${JPEG}/9j/`) && (v.length - JPEG.length) % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(v.slice(JPEG.length))

/** Whether `value` may be kept as `field`: a name just as nameOf leaves it, and no longer than NAME_MAX; a picture as
 *  chat/own-picture.ts draws it; '' for none. */
export function mayKeep(field: unknown, value: unknown): boolean {
  if (field === 'name') return typeof value === 'string' && value.length <= NAME_MAX && nameOf(value) === value
  if (field === 'picture') return typeof value === 'string' && (value === '' || isPicture(value))
  return false
}

/** What the store holds, each field as it may be kept, else none. */
export function readMe(value: unknown): Me {
  const o = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  return Object.fromEntries(ME_FIELDS.map((f) => [f, mayKeep(f, o[f]) ? o[f] : NO_ME[f]])) as unknown as Me
}

/** Said when a save failed. It may have landed all the same (no answer in time), so it never says that it did not. */
export function meWords(field: MeField, value: string, why: string): string {
  return `Your ${field} may not be ${value ? 'saved' : 'removed'}: ${why}`
}

/** A line under the person: `again` when Try again saves it once more. */
export type MeLine = {text: string; again: boolean}
/** `unread`: why what is kept could not be read. `refused`: why a chosen file is no picture here; nothing was saved, so it is
 *  said in Settings alone. `said`: for a screen reader, that a save went well. */
export type MeShown = Me & {lines: Partial<Record<MeField, MeLine>>; unread?: string; refused?: string; said: string}

/** A chosen file drawn as the small picture, or in words why it can not be. */
export type Drawn = {picture: string} | {why: string}

/** Keeps the person's own fields. `save` rejects when one may not be kept; `read` reads what Barkpark holds; `show` draws;
 *  `tell` lets the other open windows know that something was kept: they read it themselves, so what is told holds nothing
 *  of the person's, and all windows end on what Barkpark holds, whichever of two saves landed last.
 *  What was written stays on the screen when its save fails, and nothing heard or read takes its place. */
export function meSaver(first: MeShown, {save, read, show, tell}: {save: (field: MeField, value: string) => Promise<unknown>; read: () => Promise<Me & {readFailed?: string}>; show: (now: MeShown) => void; tell: () => void}) {
  let now = first, reads = 0, heard = false, picks = 0
  const turns: Partial<Record<MeField, number>> = {}
  const waits = new Set<MeField>() // being saved, or not known to be kept
  const put = (more: Partial<MeShown>) => show((now = {...now, ...more}))
  const whyOf = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Barkpark gave no reason')
  const reread = async (): Promise<void> => {
    const n = ++reads, at = {...turns}
    let got: Me & {readFailed?: string}
    try {
      got = await read()
    } catch (e) {
      got = {...NO_ME, readFailed: whyOf(e)}
    }
    if (n !== reads) return
    if (got.readFailed !== undefined) return void (now.unread !== undefined && put({unread: got.readFailed}))
    // A field saved since this read began, or still waiting, keeps what it shows.
    const free = ME_FIELDS.filter((f) => !waits.has(f) && turns[f] === at[f])
    put({...(Object.fromEntries(free.map((f) => [f, got[f]])) as Partial<Me>), unread: undefined})
  }
  const keep = async (field: MeField, value: string): Promise<void> => {
    const n = (turns[field] = (turns[field] ?? 0) + 1)
    waits.add(field)
    const {[field]: _, ...lines} = now.lines
    put({[field]: value, lines, said: ''} as Partial<MeShown>)
    let why: string | null = null
    try {
      await save(field, value)
      tell()
    } catch (e) {
      why = whyOf(e)
    }
    if (turns[field] !== n) return // a later one speaks for it
    if (why !== null) return put({lines: {...now.lines, [field]: {text: meWords(field, value, why), again: true}}})
    waits.delete(field)
    put({said: `Your ${field} is ${value ? 'saved' : 'removed'}`})
    if (heard || now.unread !== undefined) {
      heard = false
      await reread()
    }
  }
  return {
    save: keep,
    /** A file chosen as the picture: `draw` makes the small picture of it, or says why not. Only the last choice counts, and
     *  Remove is one: a large file that is ready late takes no newer one's place. What is shown stays till the picture is ready. */
    async choose(draw: () => Promise<Drawn>): Promise<void> {
      const n = ++picks
      put({refused: undefined})
      const got = await draw()
      if (n !== picks) return
      if ('why' in got) return put({refused: got.why})
      return keep('picture', got.picture)
    },
    remove(): Promise<void> {
      picks++
      put({refused: undefined})
      return keep('picture', '')
    },
    /** Settings was left with the line of a refused file read: it is not there the next time. */
    forget: () => now.refused !== undefined && put({refused: undefined}),
    /** Try again on the line of `field`: what is shown, once more. */
    again: (field: MeField): Promise<void> => (now.lines[field]?.again ? keep(field, now[field]) : Promise.resolve()),
    reread,
    /** Another window kept something. */
    hear(): Promise<void> {
      if (waits.size) heard = true
      return reread()
    },
  }
}
