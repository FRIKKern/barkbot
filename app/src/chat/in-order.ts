// Saves of one field go one after another: each waits for the one before it to answer (kept or
// not), so the newest value is the last written and a reload reads it back. Two quick flips of a
// switch, sent at once, could reach Barkpark in either order and leave the older value kept.
const last = new Map<string, Promise<unknown>>()

/** Runs `save` once every earlier save under `key` has answered; its own answer is returned. */
export function inOrder<T>(key: string, save: () => Promise<T>): Promise<T> {
  const run = (last.get(key) ?? Promise.resolve()).catch(() => {}).then(save)
  last.set(key, run)
  const done = () => {
    if (last.get(key) === run) last.delete(key)
  }
  run.then(done, done)
  return run
}
