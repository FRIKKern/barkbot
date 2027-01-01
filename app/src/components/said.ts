// The page's polite live regions, made here and never by React: one on the body, outside every panel and
// dialog, so an answer that lands after a panel closed (Settings, a menu) is still said; and one inside
// each open modal dialog, because on macOS an aria-modal dialog takes everything outside it out of the
// accessibility tree (Core-AAM, aria-modal="true"; Safari and Chrome both do it), so VoiceOver would
// never hear the body's region while Settings is open. A message goes to exactly one of them: the open
// modal's when there is one, else the body's, so no screen reader hears it twice. Each is made before
// its first message (sayReady, when a part that speaks mounts) so a screen reader knows it already.
//
// say(text): one message per event. Each is a new child in the emptied region a frame after the last,
// so the same words twice ("You're up to date", then again) are said twice; events that come together
// wait their turn rather than drop. data-said counts them, for the behaviour rule.
export const SAID_ID = 'barkbot-said'
/** Every region said.ts made carries data-said (its count); the body's also has the id SAID_ID. */
export const SAID_SELECTOR = '[data-said]'
const MODAL = '[aria-modal="true"]'

let queue: Promise<void> = Promise.resolve()

function make(host: Element, id?: string): HTMLElement {
  const region = document.createElement('div')
  if (id) region.id = id
  region.className = 'sr-only'
  region.setAttribute('role', 'status')
  region.setAttribute('aria-live', 'polite')
  region.setAttribute('aria-atomic', 'true')
  region.dataset.said = '0'
  host.append(region)
  return region
}

/** The open modal dialog a screen reader is held in: the one with the focus, else the last one open. */
function openModal(): Element | null {
  const all = document.querySelectorAll(MODAL)
  if (!all.length) return null
  return document.activeElement?.closest(MODAL) ?? all[all.length - 1]
}

/** The region a message goes to now, made if it is not there yet: the open modal dialog's, else the
 *  body's (which is always made too). Null on the server. */
export function sayReady(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  const body = document.getElementById(SAID_ID) ?? make(document.body, SAID_ID)
  const modal = openModal()
  if (!modal) return body
  return ([...modal.children].find((c) => (c as HTMLElement).dataset?.said !== undefined) as HTMLElement | undefined) ?? make(modal)
}

const frame = () => new Promise<void>((ok) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => ok()) : setTimeout(ok, 16)))

/** Say `text` once, in the region a screen reader can hear now. */
export function say(text: string): Promise<void> {
  queue = queue
    .then(async () => {
      if (!sayReady()) return
      // A queued message can start in the same frame that wrote the last one.
      // Let that line reach the screen reader before clearing it for the next.
      await frame()
      sayReady()?.replaceChildren()
      await frame()
      // Where it is heard may have changed in the frame (Settings closed): say it where it is heard now.
      const now = sayReady()
      if (!now) return
      const line = document.createElement('span')
      line.textContent = text
      now.replaceChildren(line)
      now.dataset.said = String(Number(now.dataset.said ?? 0) + 1)
    })
    .catch(() => {})
  return queue
}
