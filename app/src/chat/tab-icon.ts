// The browser tab's icon: BarkBot's own mark, the still Linjetegning Labrador (components/mark.ts, the same
// picture as favicon.svg), never the oracle's mascot art (O2). While another bot has a reply not yet read (the
// tab title's count), the icon carries the rail's unread dot in its corner.
import {MARK_ICON} from '../components/mark'

const dot = '<circle cx="25" cy="7" r="6" fill="rgb(246 148 18)" stroke="#fff" stroke-width="1.5"/>'
const icon = (inner: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${inner}</svg>`)}`

export const TAB_ICON = icon(MARK_ICON)
export const TAB_ICON_UNREAD = icon(MARK_ICON + dot)

/** Points the page's link[rel=icon] at the plain icon, or the dotted one when `unread`. */
export function setTabIcon(unread: boolean) {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (link) link.href = unread ? TAB_ICON_UNREAD : TAB_ICON
}
