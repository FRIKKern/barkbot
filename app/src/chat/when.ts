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
