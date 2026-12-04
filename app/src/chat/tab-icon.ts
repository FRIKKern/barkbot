// The browser tab's icon: a tilted rounded square, the rail's own stand-in face (rail.css .face:
// 22% corners, -14 degrees), never the oracle's mascot art (O2). While another bot has a reply not
// yet read (the tab title's count), the icon carries the rail's unread dot in its corner.
const face = '<rect x="6" y="6" width="20" height="20" rx="4.4" fill="rgb(108 108 108)" transform="rotate(-14 16 16)"/>'
const dot = '<circle cx="25" cy="7" r="6" fill="rgb(246 148 18)" stroke="#fff" stroke-width="1.5"/>'
const icon = (inner: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${inner}</svg>`)}`

export const TAB_ICON = icon(face)
export const TAB_ICON_UNREAD = icon(face + dot)

/** Points the page's link[rel=icon] at the plain icon, or the dotted one when `unread`. */
export function setTabIcon(unread: boolean) {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (link) link.href = unread ? TAB_ICON_UNREAD : TAB_ICON
}
