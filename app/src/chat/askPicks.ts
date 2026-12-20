// A request id is unique only within its conversation. Use a separate namespace from
// barkbot.picks.<ask id>: a legacy draft has no known owner. Without a session or
// when storage is blocked, picks live only as long as the card.
export const picksKey = (askId: string, sessionId: string | undefined) => `barkbot.askPicks.${JSON.stringify([sessionId, askId])}`

export function readPicks(askId: string, sessionId: string | undefined): Record<string, string[]> {
  if (!sessionId) return {}
  try {
    const v: unknown = JSON.parse(window.sessionStorage.getItem(picksKey(askId, sessionId)) ?? '{}')
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    return Object.fromEntries(Object.entries(v).filter((e): e is [string, string[]] => Array.isArray(e[1]) && e[1].every((x) => typeof x === 'string')))
  } catch {
    return {}
  }
}

export function keepPicks(askId: string, picks: Record<string, string[]> | null, sessionId: string | undefined) {
  if (!sessionId) return
  const key = picksKey(askId, sessionId)
  try {
    if (picks && Object.values(picks).some((x) => x.length)) window.sessionStorage.setItem(key, JSON.stringify(picks))
    else window.sessionStorage.removeItem(key)
  } catch {
    return
  }
}
