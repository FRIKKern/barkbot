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

// Each format is made once: a toLocale*String call makes a new one every time, and the Turns card
// reads a day and a clock for every message on each change (2,000 rows; its rule comes back with task-181819113d8ac05f).
// The same words as toLocale*String with these options; a time that cannot be read is "Invalid Date" as there.
const said = (f: Intl.DateTimeFormat) => (d: Date) => (Number.isFinite(d.getTime()) ? f.format(d) : 'Invalid Date')
const weekday = said(new Intl.DateTimeFormat('en-US', {weekday: 'long'}))
const monthDay = said(new Intl.DateTimeFormat('en-US', {month: 'short', day: 'numeric'}))
const monthDayYear = said(new Intl.DateTimeFormat('en-US', {month: 'short', day: 'numeric', year: 'numeric'}))
/** The clock of a time, "9:05 AM" (toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'})). */
export const clockOf = said(new Intl.DateTimeFormat('en-US', {hour: 'numeric', minute: '2-digit'}))

export const dayWord = (d: Date, now: Date): string => {
  const back = daysBack(d, now)
  if (back === 0) return 'Today'
  if (back === 1) return 'Yesterday'
  if (back > 1 && back <= 6) return weekday(d)
  return d.getFullYear() !== now.getFullYear() ? monthDayYear(d) : monthDay(d)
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
