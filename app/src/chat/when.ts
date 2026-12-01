// The day word over a time row, by the local calendar day (midnight edges are days, not 24 h):
// "Today" now, "Yesterday" the day before, the weekday ("Tuesday") for the six days before that,
// and the month and day for anything older ("Nov 20"), with its year when not this year
// ("Dec 30, 2025"). Pure: the caller passes now.
export const dayWord = (d: Date, now: Date): string => {
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days > 1 && days < 7) return d.toLocaleDateString('en-US', {weekday: 'long'})
  const year = d.getFullYear() !== now.getFullYear() ? {year: 'numeric' as const} : {}
  return d.toLocaleDateString('en-US', {month: 'short', day: 'numeric', ...year})
}
