// The day word of a time row: "Today" for now's day, "Yesterday" for the day before, the weekday
// ("Tuesday") for the rest of the week back (2 to 6 days: 7 back would share today's name), else
// the month and day, with the year when it is not now's year ("Nov 30", "Dec 30, 2025").
// Days are local calendar days, not 24 h spans: 11:59 PM yesterday is Yesterday at 12:01 AM today.
// A time after now's day takes the month and day.
const DAY_MS = 86400000

/** Whole local calendar days from `d` back to `now` (0 the same day, 1 the day before; below 0 after). */
export const daysBack = (d: Date, now: Date): number => {
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  return Math.round((b - a) / DAY_MS) // round: a day across a clock change is 23 or 25 h
}

// Each format is made once per zone: a toLocale*String call makes a new one every time, and the Turns card
// reads a day and a clock for every message on each change (2,000 rows; its rule comes back with task-181819113d8ac05f).
// The same words as toLocale*String with these options; a time that cannot be read is "Invalid Date" as there.
const said = (f: Intl.DateTimeFormat) => (d: Date) => (Number.isFinite(d.getTime()) ? f.format(d) : 'Invalid Date')
const currentZone = () => new Intl.DateTimeFormat().resolvedOptions().timeZone
const formats = (zone: string) => ({
  zone,
  weekday: said(new Intl.DateTimeFormat('en-US', {weekday: 'long'})),
  monthDay: said(new Intl.DateTimeFormat('en-US', {month: 'short', day: 'numeric'})),
  monthDayYear: said(new Intl.DateTimeFormat('en-US', {month: 'short', day: 'numeric', year: 'numeric'})),
  clock: said(new Intl.DateTimeFormat('en-US', {hour: 'numeric', minute: '2-digit'})),
})
let local = formats(currentZone())
export const localZone = () => local.zone
/** The clock of a time, "9:05 AM" (toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'})). */
export const clockOf = (d: Date) => local.clock(d)

export const dayWord = (d: Date, now: Date): string => {
  const back = daysBack(d, now)
  if (back === 0) return 'Today'
  if (back === 1) return 'Yesterday'
  if (back > 1 && back <= 6) return local.weekday(d)
  return d.getFullYear() !== now.getFullYear() ? local.monthDayYear(d) : local.monthDay(d)
}

// How long ago a bot's last message was written, for its hover preview: "now" under a minute,
// "5 min ago" under an hour, "3 h ago" earlier the same day, "Yesterday" the day before, else the
// month and day ("Nov 12", with the year when it is not now's year). A time after now is "now";
// one that cannot be read is null (no word, never "Invalid Date").
export const agoWord = (iso: string, now: Date): string | null => {
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return null
  const mins = Math.floor((now.getTime() - d.getTime()) / 60000)
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins} min ago`
  const back = daysBack(d, now)
  if (back <= 0) return `${Math.floor(mins / 60)} h ago`
  if (back === 1) return 'Yesterday'
  const year = d.getFullYear() !== now.getFullYear() ? {year: 'numeric' as const} : {}
  return d.toLocaleDateString('en-US', {month: 'short', day: 'numeric', ...year})
}

// The day words above read the clock when they are drawn, so a view that shows them draws them again
// when the local day turns: at the next local midnight (a second past it), and when the tab comes back,
// since a sleeping computer's timer fires late. The transcript's time rows did this alone; the details
// panel's Turns card and Library rows said "Today" all the next morning (Details.tsx, useLocalDay).
/** What watchDay reads and waits with: the page's own in a browser, stand-ins in scripts/day-turn.test.mjs. */
export type DayClock = {
  now: () => Date
  later: (fn: () => void, ms: number) => unknown
  cancel: (timer: unknown) => void
  /** Calls `fn` each time the tab is shown again; returns how to stop that. */
  onShown: (fn: () => void) => () => void
}
const pageClock = (): DayClock => ({
  now: () => new Date(),
  later: (fn, ms) => setTimeout(fn, ms),
  cancel: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
  onShown: (fn) => {
    const back = () => document.visibilityState === 'visible' && fn()
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  },
})

/** Calls `onDay` when the local date or zone changes. A move on the same day adds the zone to the
 *  date so the view redraws even when both places still call it Monday. The day is read from the
 *  clock when a timer or a return comes, never worked out from when it was set, so a timer that comes a
 *  day late says the day it is. Returns a stop: after it nothing is called, not even by a timer or a
 *  return already on its way, so an unmounted view writes no state. */
export function watchDay(onDay: (day: string) => void, since: string, clock: DayClock = pageClock()): () => void {
  let day = since
  let zone = local.zone
  let timer: unknown
  let stopped = false
  const look = () => {
    if (stopped) return
    const now = clock.now()
    const today = now.toDateString()
    // Intl keeps the zone it was made in. Refresh it once, but tell each open view of the move.
    const here = currentZone()
    if (here !== local.zone) local = formats(here)
    if (today !== day || here !== zone) {
      const key = today === day ? `${today} ${here}` : today
      day = today
      zone = here
      onDay(key)
    }
    clock.cancel(timer)
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    timer = clock.later(look, next.getTime() - now.getTime() + 1000)
  }
  const unlisten = clock.onShown(look)
  look()
  return () => {
    stopped = true
    clock.cancel(timer)
    unlisten()
  }
}
