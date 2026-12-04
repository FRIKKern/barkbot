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

export const dayWord = (d: Date, now: Date): string => {
  const back = daysBack(d, now)
  if (back === 0) return 'Today'
  if (back === 1) return 'Yesterday'
  if (back > 1 && back <= 6) return d.toLocaleDateString('en-US', {weekday: 'long'})
  const year = d.getFullYear() !== now.getFullYear() ? {year: 'numeric' as const} : {}
  return d.toLocaleDateString('en-US', {month: 'short', day: 'numeric', ...year})
}

// A message's time as its time row and Library item say it: "Today 9:05 AM", "Yesterday 4:30 PM",
// "Tuesday 8:00 AM", "Nov 30 9:05 AM". Null for none or one that cannot be read (never "Invalid Date").
export const stampOf = (iso: string | undefined, now: Date): string | null => {
  const d = new Date(iso ?? '')
  if (!iso || !Number.isFinite(d.getTime())) return null
  return `${dayWord(d, now)} ${d.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'})}`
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
