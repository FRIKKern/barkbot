// BarkBot's tab icon: the face's tilted rounded square (the O2 stand-in, components/parts.tsx), as
// an SVG data URL. While other bots have a reply not yet read (the tab title's count) the icon
// carries a dot in its corner; reading them puts the plain icon back.
const face = '<rect x="2.48" y="4.1" width="27.04" height="23.8" rx="5.95" ry="5.24" transform="rotate(-14 16 16)" fill="rgb(108 108 108)"/>'
const dot = '<circle cx="25" cy="7" r="6.5" fill="rgb(255 59 48)" stroke="white" stroke-width="2"/>'
const svg = (inner: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${inner}</svg>`)}`

export const TAB_ICON = svg(face)
export const TAB_ICON_DOT = svg(face + dot)

/** Points the page's icon link at the plain icon, or the dotted one when `unread`. */
export function setTabIcon(unread: boolean) {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  const href = unread ? TAB_ICON_DOT : TAB_ICON
  if (link && link.getAttribute('href') !== href) link.setAttribute('href', href)
}
