/** Back in Find in the conversation (FindBar.tsx), if it is open: its field has the focus and its words are selected, as after
 *  Command+F, so Enter finds the next match and typing replaces the word. False: Find is not open, or something lies over it. */
export function toFind(): boolean {
  const field = document.querySelector<HTMLInputElement>('.find-bar .find-field')
  if (!field || field.closest('[inert]')) return false
  field.focus()
  field.select()
  return true
}
