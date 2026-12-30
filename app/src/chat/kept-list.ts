// A list of bot ids kept in this browser (localStorage), behind a switch: Desktop alerts for this
// bot (chat/mute.ts, barkbot.mutedBots) and Settings > General > Bots in the rail (chat/hidden.ts,
// barkbot.hiddenBots). Before, a browser that refused to keep the list said nothing: the switch
// moved, and a reload quietly put it back. Now the switch keeps the pick (it holds for the page's
// life) and a line under it says it was not saved, why, and offers Try again.
// WCAG 3.3.1 and 3.3.3: the error names what was not kept, its cause and how to put it right. The
// oracle has no such line (it keeps these choices on its own disk), so this is ours, not a parity copy.
//
// Sure or not: a write the browser refused (load or setItem threw) wrote nothing, so its line says the pick
// was not saved and, when the page knows what this browser holds, what a reload shows. A write the
// browser took but that does not read back the same (or cannot be read back) may hold anything, so
// its line says the pick may not have been saved and to reload to see what was kept; so does a sure
// refusal after such a write, until a write of the list reads back whole. Such a write may also have
// kept a pick whose line said for sure it was not, so every line of the list turns hedged with it.
//
// One write holds the whole list, every switch of its kind at once: a write that reads back whole
// keeps every pick made before it, so it takes their lines away. Writes go one after another. Picks are numbered per bot: only a
// bot's newest pick's answer sets its line, and only while no later write has read back whole, so an
// older answer landing late never speaks for the switch now shown. A newer pick of a bot takes its
// line away at once. A Try again that fails again says so in other words ("still … after 2 tries"),
// so the line's alert is heard again (WCAG 4.1.3). While it runs it is marked busy and a second press
// does nothing.
//
// The store lives for the page, above any switch: a switch that unmounts only stops listening
// (`subscribe`'s cleanup), and its answers move no focus (`focusBack`, called only while mounted).
// No React and no window here, so Node can test it (scripts/kept-list.test.mjs).

/** A write this browser did not keep. `sure`: nothing was written. */
export class NotKept extends Error {
  sure: boolean
  constructor(sure: boolean, why: string) {
    super(why)
    this.sure = sure
  }
}

/** `inList`: the pick (muted, hidden). `sure`: nothing of it was written. `back`: what this bot's
 *  switch reads after a reload, when the page knows it (null: not known). */
export type KeptNote = {item: string; inList: boolean; sure: boolean; back: boolean | null; why: string; tries: number; trying: boolean}

/** A pick's answer: kept; for sure not kept (nothing was written, and no earlier write may have
 *  landed part way); or a write whose result the page cannot tell. */
export type Kept = 'saved' | 'refused' | 'unsure'

export type ListIO = {
  /** The list as this browser holds it; throws when it cannot be read. */
  load(): string[]
  /** Writes the list; rejects with NotKept when this browser did not keep it. */
  write(list: string[]): Promise<void>
}

const NO_WHY = 'this browser gave no reason'

/** Why a browser refused to keep site data, in words, with what to do about it. */
export function refusal(e: unknown): string {
  const name = (e as {name?: unknown})?.name
  if (name === 'QuotaExceededError') return "this browser's storage for this site is full. Clear some of its site data, then Try again"
  if (name === 'SecurityError') return "this browser does not let this site keep data. Allow it in the browser's site settings, then Try again"
  const said = e instanceof Error && e.message ? e.message : NO_WHY
  return `this browser refused it (${said}). Try again`
}

const parse = (raw: string | null): string[] => {
  let v: unknown
  try { v = JSON.parse(raw ?? '[]') } catch { return [] }
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
}

/** The list under `key` in `storage` (window.localStorage on the page; a test passes its own). */
export function storageIO(key: string, storage: () => Pick<Storage, 'getItem' | 'setItem'>): ListIO {
  return {
    load: () => parse(storage().getItem(key)),
    async write(list) {
      const value = JSON.stringify(list)
      let s: Pick<Storage, 'getItem' | 'setItem'>
      try {
        s = storage()
        s.setItem(key, value)
      } catch (e) {
        // setItem throws before it writes (a full or blocked storage): nothing was written.
        throw new NotKept(true, refusal(e))
      }
      let back: string | null
      try {
        back = s.getItem(key)
      } catch (e) {
        throw new NotKept(false, `it could not be read back (${refusal(e)})`)
      }
      if (back !== value) throw new NotKept(false, 'this browser now holds a different list, perhaps from another tab. Try again')
    },
  }
}

export function keptList(io: ListIO) {
  let now: string[] | null = null
  // What this browser is known to hold (null: not known), and whether a write may have landed part way.
  let stored: string[] | null = null
  let unsure = false
  const told = new Set<() => void>()
  const notes = new Map<string, KeptNote & {at: number}>()
  let shown: KeptNote[] = []
  const turns = new Map<string, number>()
  let seq = 0
  let wholeAt = 0
  // Writes go one after another, each with the list as it reads when it starts, so their answers
  // come in order and what this browser holds only moves forward.
  let queue: Promise<unknown> = Promise.resolve()
  const tell = () => {
    shown = [...notes.values()].map(({at: _, ...n}) => n)
    told.forEach((f) => f())
  }
  const read = (): string[] => {
    if (now) return now
    try {
      now = io.load()
      stored = [...now]
    } catch {
      now = []
      stored = null
    }
    return now
  }
  const picked = (was: string[], item: string, inList: boolean) =>
    was.includes(item) === inList ? was : inList ? [...was, item] : was.filter((x) => x !== item)
  // Shows the pick on screen; false when the switch already reads it.
  const put = (item: string, inList: boolean): boolean => {
    const was = read()
    now = picked(was, item, inList)
    return now !== was
  }
  // Answers whether this bot's pick is kept.
  const run = async (item: string, inList: boolean, tries: number): Promise<Kept> => {
    const mine = (turns.get(item) ?? 0) + 1
    turns.set(item, mine)
    const at = ++seq
    let list: string[] = []
    const written = queue.then(() => {
      // Another tab may have written before its storage event arrives. Carry only unsaved picks forward.
      try {
        stored = io.load()
      } catch (e) {
        stored = null
        throw new NotKept(true, refusal(e))
      }
      list = stored
      for (const n of notes.values()) list = picked(list, n.item, n.inList)
      list = picked(list, item, inList)
      if (at === seq) now = list // Leave newer switches alone while their writes wait.
      return io.write(list)
    })
    queue = written.catch(() => undefined)
    try {
      await written
      if (at > wholeAt) {
        wholeAt = at
        stored = list
        unsure = false
      }
      // The whole list was written: every pick made before this write is kept.
      for (const [k, n] of notes) if (n.at < at || (k === item && turns.get(item) === mine)) notes.delete(k)
      tell()
      return 'saved'
    } catch (e) {
      const nk = e instanceof NotKept ? e : new NotKept(false, refusal(e))
      let moved = false
      if (!nk.sure) {
        unsure = true
        stored = null
        // This write may hold any list, so it may have kept a pick another line says for sure was
        // not saved: every open line of the list now says it may not have been.
        for (const [k, n] of notes) {
          if (!n.sure) continue
          notes.set(k, {...n, sure: false, back: null})
          moved = true
        }
      }
      const newest = turns.get(item) === mine && at > wholeAt
      const sure = nk.sure && !unsure
      const back = sure && stored ? stored.includes(item) : null
      // Nothing was written, and this browser already holds this bot's pick from an earlier write.
      if (back === inList) {
        if ((newest && notes.delete(item)) || moved) tell()
        return 'saved'
      }
      if (newest) {
        notes.set(item, {item, inList, sure, back, why: nk.message || NO_WHY, tries, trying: false, at})
        moved = true
      }
      if (moved) tell()
      return sure ? 'refused' : 'unsure'
    }
  }
  return {
    read,
    has: (item: string) => read().includes(item),
    /** A flip of bot `item`'s switch: shown at once, then written; an older line of it goes. */
    set(item: string, inList: boolean): Promise<Kept> {
      if (!put(item, inList)) return Promise.resolve('saved')
      notes.delete(item)
      tell()
      return run(item, inList, 1)
    },
    /** Try again: the line's own pick, written once more (the switch still shows it: a newer flip
     *  would have taken the line away). Nothing while no line shows or a try runs. */
    again(item: string): Promise<boolean> {
      const n = notes.get(item)
      if (!n || n.trying) return Promise.resolve(false)
      notes.set(item, {...n, trying: true})
      put(item, n.inList)
      tell()
      return run(item, n.inList, n.tries + 1).then((k) => k === 'saved')
    },
    /** Another tab wrote the list: read it again. A pick this tab could not keep stays on screen,
     *  and its line goes once the list read holds it. */
    reload() {
      now = null
      const fresh = read()
      for (const n of [...notes.values()]) {
        if (stored && fresh.includes(n.item) === n.inList) notes.delete(n.item)
        else put(n.item, n.inList)
      }
      tell()
    },
    notes: (): KeptNote[] => shown,
    subscribe(f: () => void): () => void {
      told.add(f)
      return () => void told.delete(f)
    },
  }
}

export type KeptList = ReturnType<typeof keptList>

/** A switch's line. `pick` names the pick ("Desktop alerts off for this bot"); `back(inList)` what
 *  a reload shows for the other position ("them on"). */
export function keptWords(n: KeptNote, pick: string, back: (inList: boolean) => string): string {
  const again = n.tries > 1
  if (n.sure) {
    const was = again ? `was still not saved in this browser after ${n.tries} tries` : 'was not saved in this browser'
    const reload = n.back !== null && n.back !== n.inList ? `, so a reload will show ${back(n.back)}` : ''
    return `${pick} ${was}${reload}: ${n.why}.`
  }
  const may = again ? `may still not be saved in this browser after ${n.tries} tries` : 'may not have been saved in this browser'
  return `${pick} ${may}; reload to see what was kept: ${n.why}.`
}

/** When a kept Try again takes its line away, button and all, the focus goes back to the switch,
 *  but only while the button still had it (or the focus fell to the page as the button went):
 *  focus the person moved elsewhere stays. The caller asks only while its switch is mounted. */
export function focusBack(doc: Pick<Document, 'activeElement' | 'body'>, pressed: Element | null, to: {focus(): void; isConnected?: boolean} | null): void {
  const at = doc.activeElement
  if (!to || to.isConnected === false) return
  if (at === pressed || at === doc.body || at === null) to.focus()
}
