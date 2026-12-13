// The local day as state (chat/when.ts watchDay): a view whose words say "Today" or "Yesterday" holds
// it, so it is drawn again when the day turns while the page stays open (the transcript's time rows,
// the details panel's Turns card and Library rows). The day it was first drawn for is the one watchDay
// starts from, so a midnight between the first draw and the effect still turns it.
import {useEffect, useState} from 'react'
import {watchDay} from '../chat/when'

export function useLocalDay(): string {
  const [day, setDay] = useState(() => new Date().toDateString())
  // Started once, from the first draw's day.
  useEffect(() => watchDay(setDay, day), [])
  return day
}
