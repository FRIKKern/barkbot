// An iPhone's keyboard lies over the page: the page keeps its height (dvh too), and Safari pushes it up till the field is in sight, so the bot's
// name goes out at the top. What is still seen is the visual viewport. While a person writes there, the app is laid out in just that
// part (styles/phone.css [data-keyboard]): the name at its top, the message box at its foot, and the conversation follows its end as in any
// window made lower (Transcript.tsx). A window over it with a field of its own (New Bot, Connect apps, Settings, Go to bot) and a phone's panel, with
// its Bot name, stand in that part too, and so does the picture viewer, with its own message box. On Android the browser makes the page lower itself (interactive-widget, routes/__root.tsx).
import {appleTouch} from './apple-touch'

const FIELD = 'input, textarea, [contenteditable]:not([contenteditable=false])'
/** What is made lower by it and scrolls inside. */
const INSIDE = '.dialog *, .view *, .details *, .bot-page *, .text-reader *'

/** Whether the app is laid out over an iPhone's keyboard now. */
export const keyboardUp = (): boolean => document.documentElement.hasAttribute('data-keyboard')

/** Follows the keyboard until the answer is called. */
export function aboveKeyboard(): () => void {
  const view = window.visualViewport
  if (!view) return () => {}
  const root = document.documentElement
  const tell = (over: boolean) => {
    root.toggleAttribute('data-keyboard', over)
    // Two tops: from the page's, for the app, and from the window's, for what is fixed in it.
    for (const [name, px] of [['--seen', view.height], ['--seen-top', view.pageTop], ['--seen-from', view.offsetTop]] as const) {
      if (over) root.style.setProperty(name, `${px}px`)
      else root.style.removeProperty(name)
    }
  }
  const look = () => {
    // Enlarged with two fingers, what is seen is a small part of the page: then the page is left as it is.
    const over = appleTouch() && view.scale < 1.01 && view.height < root.clientHeight - 1 && !!document.activeElement?.matches(FIELD)
    tell(over)
    return over
  }
  // A window made lower scrolls inside: the field a person writes in is kept in sight there. Not as Safari pushes the page, which is no change of its height.
  const sized = () => {
    if (look()) document.activeElement?.closest(INSIDE)?.scrollIntoView({block: 'nearest', behavior: 'instant'})
  }
  view.addEventListener('resize', sized)
  view.addEventListener('scroll', look) // pushed up, or back
  return () => {
    view.removeEventListener('resize', sized)
    view.removeEventListener('scroll', look)
    tell(false)
  }
}
