// Settings > General's switches that act: Send with ⌘↵ (Enter adds a line, Command+Enter
// sends), Check spelling while typing (off: Prompt is not spell checked) and Desktop notifications
// (off: no reply or ask notification, and no permission asked on a send); Settings > Updates'
// Automatic updates (on: the page checks for a newer build when its tab is shown again); and whether Hide was
// pressed on Activity's Suggested card. All are kept for the account in one per-account pref, read
// with the page and written one field at a time on a change:
//
//   barkbot.settings    {sendWithCmdEnter: boolean, spellCheck: boolean, suggestedHidden: boolean, notify: boolean, autoUpdates: boolean}   PATCH set, one field
//
// A read that fails or holds anything else shows the defaults (Grok's: off, on, the card shown; notifications and automatic updates on);
// the page goes on. A failed read also names why (readFailed), so the page can say so in one line.
import {createServerFn} from '@tanstack/react-start'
import {bp} from '../server/barkpark'
import {prefs, write} from '../server/bots'

export type Prefs = {sendWithCmdEnter: boolean; spellCheck: boolean; suggestedHidden: boolean; notify: boolean; autoUpdates: boolean}
export const SETTINGS_KEY = 'barkbot.settings'
export const DEFAULT_PREFS: Prefs = {sendWithCmdEnter: false, spellCheck: true, suggestedHidden: false, notify: true, autoUpdates: true}
const FIELDS = Object.keys(DEFAULT_PREFS) as (keyof Prefs)[]

/** The kept switches, each the saved boolean or its default. */
export function readPrefs(v: unknown): Prefs {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  const out = {...DEFAULT_PREFS}
  for (const f of FIELDS) if (typeof o[f] === 'boolean') out[f] = o[f] as boolean
  return out
}

/** The account's switches; the defaults, with why, when the read fails. Never throws. */
export const loadSettings = createServerFn({method: 'GET'}).handler(async (): Promise<Prefs & {readFailed?: string}> => {
  try {
    const {value} = await bp<{value: unknown}>(prefs(SETTINGS_KEY))
    return readPrefs(value)
  } catch (e) {
    console.warn(`barkbot: could not read the settings (${(e as Error).message})`)
    return {...DEFAULT_PREFS, readFailed: (e as Error).message}
  }
})

// Each tab has its own save queue. On this server a slow write must finish before
// another tab writes the same switch, even if the first write fails.
const saving = new Map<keyof Prefs, Promise<unknown>>()

/** One switch saved for the account. Throws if the write fails. */
export const saveSetting = createServerFn({method: 'POST'})
  .validator((d: {field: unknown; on: unknown}) => {
    if (!FIELDS.includes(d?.field as keyof Prefs) || typeof d.on !== 'boolean') throw new Error('not a setting')
    return {field: d.field as keyof Prefs, on: d.on}
  })
  .handler(async ({data}): Promise<void> => {
    const {field, on} = data
    const save = () => write((signal) => bp(prefs(SETTINGS_KEY), {method: 'PATCH', json: {op: 'set', field, item: on}, signal}))
    const run = (saving.get(field) ?? Promise.resolve()).then(save, save)
    saving.set(field, run)
    try {
      await run
    } finally {
      if (saving.get(field) === run) saving.delete(field)
    }
  })
