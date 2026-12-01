// BarkBot's tab icon: the app's stand-in face (a rounded square tilted 14°, parts.tsx), drawn as an
// inline SVG. While another bot has a reply not yet read (the count the tab title shows), the same
// face with the rail's unread dot in its corner. Constants, so the server render and the page agree.
const face = '<rect x="5" y="6.3" width="22" height="19.4" rx="4.8" fill="rgb(108,108,108)" transform="rotate(-14 16 16)"/>'
const dot = '<circle cx="25" cy="7" r="6" fill="rgb(77,155,255)" stroke="white" stroke-width="2"/>'
const svg = (inner: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${inner}</svg>`)}`

export const TAB_ICON = svg(face)
export const TAB_ICON_UNREAD = svg(face + dot)

/** Points the page's icon link at the plain or the dotted icon. */
export function setTabIcon(unread: boolean) {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  const href = unread ? TAB_ICON_UNREAD : TAB_ICON
  if (link && link.getAttribute('href') !== href) link.setAttribute('href', href)
}
