// Find in the conversation (FindBar.tsx) and the focus: while it is open the page itself never puts the focus in the message box,
// for the Enter after that would send what stands there. Only the person's own step does: a press in the box, Tab, Jump to latest
// from it. scripts/find-open.test.mjs goes through the sources and holds that every other way asks here first.

/** Opens Find with no key (a phone has none): the panel's button sends it, FindBar.tsx hears it. */
export const FIND_EVENT = 'barkbot:find'

const fieldOf = (page: Document) => {
  const field = page.querySelector<HTMLInputElement>('.find-bar .find-field')
  return field && !field.closest('[inert]') ? field : null
}
/** Whether Find is open, with nothing over it. */
export const finding = () => !!fieldOf(document)

/** Back in Find, if it is open: its field has the focus and its words are selected, as after Command+F, so Enter finds the
 *  next match and typing replaces the word. False: Find is not open, or something lies over it. */
export function toFind(page: Document = document): boolean {
  const field = fieldOf(page)
  field?.focus()
  field?.select()
  return !!field
}

/** What had the focus goes, and the page gives it to the message box (`box`), or to Find while that is open. */
export function toBox(box: HTMLElement | null | undefined) {
  if (box && !(box.ownerDocument && toFind(box.ownerDocument))) box.focus()
}
