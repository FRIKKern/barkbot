import type {Prefs} from './settings'

export type Switches = {prefs: Prefs; readAt: number | null; readFailed?: string; savedAt: Partial<Record<keyof Prefs, number>>}
type Change =
  | {field: keyof Prefs; on: boolean}
  | {field: keyof Prefs; savedAt: number}
  | {readAt: number | null; settings: Prefs & {readFailed?: string}}

// A flip holds from the moment it is made, through a queue, failure and Try again.
// Other tabs tell us of a flip before saving but never of success. For that switch
// we give up changes from other devices until the next flip or a reload.
export function mergeSettings(had: Switches, change: Change): Switches {
  if ('on' in change) {
    const {field, on} = change
    return {...had, prefs: {...had.prefs, [field]: on}, savedAt: {...had.savedAt, [field]: Infinity}}
  }
  if ('savedAt' in change) {
    // One saved switch says nothing of the others, which may still show defaults: readFailed stays until a good read.
    return {...had, savedAt: {...had.savedAt, [change.field]: change.savedAt}}
  }
  const {settings, readAt} = change
  if (settings.readFailed !== undefined || readAt === null || (had.readAt !== null && readAt <= had.readAt)) return had
  const prefs = {...had.prefs}
  for (const field of Object.keys(prefs) as (keyof Prefs)[]) {
    if (readAt > (had.savedAt[field] ?? -1)) prefs[field] = settings[field]
  }
  return {prefs, readAt, savedAt: had.savedAt}
}
