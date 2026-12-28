// Six HTTP/1.1 connections: one fleet, four conversations and room for a send.
// One lock per mounted conversation (including those at rest). With N open,
// only the holders of locks 5..N may rest. No bot or message goes between tabs.
const TAB = 'barkbot.conversation '
const REST = 'barkbot.rest '
const listeners = new Set<() => void>()
let needed = 0

// The page and both message boxes can need the stream at the same time.
export function needStream() {
  if (++needed === 1) listeners.forEach((check) => check())
  return () => { if (!--needed) listeners.forEach((check) => check()) }
}

export function streamRoom(idle: () => boolean, rest: (away: boolean) => void) {
  try {
    const locks = navigator.locks
    if (!locks?.query || !locks.request) return
    const channel = new BroadcastChannel(TAB)
    const own = TAB + Math.random()
    const stop = new AbortController(), {signal} = stop
    const watching = new Set<string>()
    let latest = 0, number = 0
    let leave = () => {}, release = () => {}
    const resume = () => {
      if (!number) return
      number = 0
      release()
      rest(false)
    }
    const close = () => {
      listeners.delete(check)
      document.removeEventListener('visibilitychange', check)
      stop.abort()
      release()
      leave()
      channel.close()
    }
    const refused = () => { if (!signal.aborted) { close(); resume() } }
    const quiet = () => document.hidden && !needed && idle()
    const check = () => { if (!signal.aborted) void count(++latest).catch(refused) }
    const count = async (n: number) => {
      if (!quiet()) return resume()
      const {held} = await locks.query()
      if (signal.aborted || n !== latest) return
      const tabs = held?.flatMap((l) => l.mode === 'exclusive' && l.name?.startsWith(TAB) ? [l.name] : [])
      if (!quiet() || !tabs?.includes(own) || tabs.length < 5) return resume()
      // Wait behind each other tab. Even a crash releases its lock. The shared
      // watchers that then get it are never counted as conversations.
      for (const tab of tabs) if (tab !== own && !watching.has(tab)) {
        watching.add(tab)
        void locks.request(tab, {mode: 'shared', signal}, () => { watching.delete(tab); check() }).catch(refused)
      }
      if (number > tabs.length) resume()
      for (let i = 5; !number && i <= tabs.length; i++) {
        if (signal.aborted || n !== latest || !quiet()) return
        const got = await locks.request(REST + i, {ifAvailable: true}, async (lock) => {
          if (!lock) return false
          if (!signal.aborted && n === latest && quiet()) {
            number = i
            await new Promise<void>((ok) => { release = ok; rest(true) })
          }
          return true
        })
        if (got && !signal.aborted) return announce()
      }
    }
    const announce = () => { channel.postMessage(null); check() }
    channel.onmessage = check
    listeners.add(check)
    document.addEventListener('visibilitychange', check)
    const join = async () => locks.request(own, {signal}, () => {
      if (!signal.aborted) return new Promise<void>((ok) => { leave = ok; announce() })
    })
    void join().catch(refused)
    return {check, close}
  } catch {} // No Web Locks, channel or access to them: keep listening.
}
