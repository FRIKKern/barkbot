// Saves of one field go one after another: each waits for the one before it to answer (kept or
// not), so the newest value is the last written and a reload reads it back. Two quick flips of a
// switch, sent at once, could reach Barkpark in either order and leave the older value kept.
// Beside the save in flight a key keeps one waiting slot: a newer save takes the slot over, and the
// saves it replaced answer with its answer. Five quick flips are two writes, the first and the last.
type Waiting = {save: () => Promise<unknown>; answer: Promise<unknown>; take: (run: Promise<unknown>) => void}
const keys = new Map<string, {waiting: Waiting | null}>()

/** Runs `save` once the save in flight under `key` has answered; a newer save sent before then runs
 * in its place, and both are answered with the newer one's answer. */
export function inOrder<T>(key: string, save: () => Promise<T>): Promise<T> {
  const held = keys.get(key)
  if (held) {
    if (held.waiting) {
      held.waiting.save = save
      return held.waiting.answer as Promise<T>
    }
    let take!: (run: Promise<unknown>) => void
    const answer = new Promise<unknown>((resolve) => (take = resolve))
    held.waiting = {save, answer, take}
    return answer as Promise<T>
  }
  const slot = {waiting: null as Waiting | null}
  keys.set(key, slot)
  const run = (s: () => Promise<unknown>): Promise<unknown> => {
    const p = Promise.resolve().then(s)
    const next = () => {
      const w = slot.waiting
      if (!w) return void keys.delete(key)
      slot.waiting = null
      w.take(run(w.save))
    }
    p.then(next, next)
    return p
  }
  return run(save) as Promise<T>
}
