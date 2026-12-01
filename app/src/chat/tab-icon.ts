// BarkBot's tab icon: a tilted rounded square, drawn in code (no file). The dotted one says another
// bot has a reply not yet read (the count the tab title shows; routes/index.tsx sets it).
const square = "<rect x='7' y='7' width='18' height='18' rx='5' transform='rotate(-12 16 16)' fill='%23161616'/>"
const svg = (extra: string) => `data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'>${square}${extra}</svg>`
export const TAB_ICON = svg('')
export const TAB_ICON_UNREAD = svg("<circle cx='25' cy='7' r='6' fill='%23ff3b30' stroke='%23fff' stroke-width='2'/>")
