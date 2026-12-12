// One polite live region for the whole page, on the body, outside every panel and dialog: a panel
// that closes (Settings, a menu) while its work runs would take its own region with it, and the
// answer would go unsaid. It is made once (sayReady, when a part that speaks mounts, so a screen
// reader knows it before its first message) and never removed.
//
// say(text): one message per event. Each is a new child in the emptied region a frame after the last,
// so the same words twice ("You're up to date", then again) are said twice; events that come together
// wait their turn rather than drop. data-said counts them, for the behaviour rule.
export const SAID_ID = 'barkbot-said'

let queue: Promise<void> = Promise.resolve()

/** The page's one live region, made on the body if it is not there yet. Null on the server. */
export function sayReady(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  const had = document.getElementById(SAID_ID)
  if (had) return had
  const region = document.createElement('div')
  region.id = SAID_ID
  region.className = 'sr-only'
  region.setAttribute('role', 'status')
  region.setAttribute('aria-live', 'polite')
  region.setAttribute('aria-atomic', 'true')
  region.dataset.said = '0'
  document.body.append(region)
  return region
}

const frame = () => new Promise<void>((ok) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => requestAnimationFrame(() => ok())) : setTimeout(ok, 32)))

/** Say `text` once in the page's live region. */
export function say(text: string): Promise<void> {
  queue = queue.then(async () => {
    const region = sayReady()
    if (!region) return
    region.replaceChildren()
    await frame()
    const line = document.createElement('span')
    line.textContent = text
    region.replaceChildren(line)
    region.dataset.said = String(Number(region.dataset.said ?? 0) + 1)
  })
  return queue
}
