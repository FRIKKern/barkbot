// Each Barkpark account has its own place in this browser for what is unsent and what was sent. An account is known by its random mark
// (server/account.ts): the first one met here has the names used before there were marks (barkbot.draft.<bot>), and any other its own
// (barkbot@<mark>.draft.<bot>). Nothing is moved, and an account that comes back finds its things. `place` stays the same while the page
// is open, so what it writes late is for the account it was opened with. A load that brings no mark changes nothing here.
const KEY = 'barkbot.account'
/** The meta tag the document brings the mark in (routes/index.tsx), read before anything that is kept. */
export const ACCOUNT_META = 'barkbot-account'

function known(): {first?: string; now?: string} {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? 'null') ?? {}
  } catch {
    return {}
  }
}
/** Where the account's things stand (`now`, if the load brought no mark). PLACE_SCRIPT says the same. */
function placeOf(mark?: string): string {
  const {first, now} = known(), its = mark ?? now
  return first && its && its !== first ? `@${its}` : ''
}
function meet(mark: string) {
  const {first = mark, now} = known()
  if (now !== mark) try {
    window.localStorage.setItem(KEY, JSON.stringify({first, now: mark}))
  } catch {}
}
/** The mark this document came with. Back can bring an older document from the browser's own copy: that one is loaded anew. */
function drawnWith(): string | undefined {
  try {
    const mark = document.querySelector<HTMLMetaElement>(`meta[name=${ACCOUNT_META}]`)?.content || undefined, {now} = known()
    const [nav] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
    if (!mark || !now || mark === now || nav?.type !== 'back_forward') return mark
    window.location.reload()
  } catch {}
}
const drawn = drawnWith()
if (drawn) meet(drawn)
export const place = placeOf(drawn)

/** The server answered this open page with this mark. If the account changed, the page is loaded anew, with that one's own things. Answers whether it did. */
export function otherAccount(mark?: string): boolean {
  const other = !!mark && (drawn ? mark !== drawn : placeOf(mark) !== place)
  if (mark && (other || !known().now)) meet(mark)
  if (other) window.location.reload()
  return other
}
// The account changed in another tab, also while the browser kept this page for Back: this page is loaded anew too.
const look = () => { if (placeOf() !== place) window.location.reload() }
try {
  window.addEventListener('storage', (e) => { if (e.key === KEY) look() })
  window.addEventListener('pageshow', (e) => { if (e.persisted) look() })
} catch {} // the server, which keeps nothing

/** The same place, for the script that runs before the page's code does (typing-on.ts). */
export const PLACE_SCRIPT = `(function(a,m){try{a=JSON.parse(localStorage.getItem('${KEY}'))||{}}catch(e){a={}}
m=document.querySelector('meta[name=${ACCOUNT_META}]');m=m&&m.content||a.now;return a.first&&m&&m!==a.first?'@'+m:''})()`
