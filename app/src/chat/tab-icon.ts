// BarkBot's tab icon: the app's own stand-in face (a tilted rounded square, as FacePicture draws it,
// in --face grey), as an SVG data URL. The dotted one adds the rail's unread dot (--unread blue) in
// the corner, shown while another bot has a reply not yet read (routes/index.tsx).
const svg = (dot: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="5" y="6.5" width="22" height="19.4" rx="4.8" fill="rgb(108,108,108)" transform="rotate(-14 16 16)"/>${dot}</svg>`)}`

export const TAB_ICON = svg('')
export const TAB_ICON_DOT = svg('<circle cx="25" cy="7" r="6" fill="rgb(77,155,255)" stroke="white" stroke-width="2"/>')

// Point the page's link[rel=icon] at the plain or the dotted icon.
export function setTabIcon(dot: boolean) {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (link) link.href = dot ? TAB_ICON_DOT : TAB_ICON
}
