// Choices picked on a card of several questions, not yet sent, kept in this tab by ask id
// (sessionStorage barkbot.picks.<ask id>), so switching bots or a reload brings the card back
// half answered (Cards.tsx QuestionCard). Sending the answers drops them. Blocked storage changes
// nothing: the picks are then kept for the card's life only.
const picksKey = (askId: string) => `barkbot.picks.${askId}`

export function readPicks(askId: string): Record<string, string[]> {
  try {
    const v: unknown = JSON.parse(window.sessionStorage.getItem(picksKey(askId)) ?? '{}')
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    return Object.fromEntries(Object.entries(v).filter((e): e is [string, string[]] => Array.isArray(e[1]) && e[1].every((x) => typeof x === 'string')))
  } catch {
    return {}
  }
}

export function keepPicks(askId: string, picks: Record<string, string[]> | null) {
  try {
    if (picks && Object.values(picks).some((x) => x.length)) window.sessionStorage.setItem(picksKey(askId), JSON.stringify(picks))
    else window.sessionStorage.removeItem(picksKey(askId))
  } catch {
    return
  }
}
