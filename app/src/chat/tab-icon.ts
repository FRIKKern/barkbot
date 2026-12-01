// The browser tab's icon: the app's stand-in face (a tilted rounded square, as FacePicture draws it)
// in its own grey, and the same face with the unread blue dot in its corner while another bot has a
// reply not yet read (index.tsx sets it beside the tab title). Inline SVG, so no file is served.
const face = '<rect x="2.5" y="4.1" width="27" height="23.8" rx="6" transform="rotate(-14 16 16)" fill="rgb(108 108 108)"/>'
const svg = (inner: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${inner}</svg>`)}`
export const TAB_ICON = svg(face)
export const TAB_ICON_UNREAD = svg(`${face}<circle cx="25" cy="7" r="6.5" fill="rgb(77 155 255)" stroke="white" stroke-width="2"/>`)
export function setTabIcon(href: string) {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (link && link.getAttribute('href') !== href) link.setAttribute('href', href)
}
