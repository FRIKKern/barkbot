// Escape for something that closes on it wherever the focus is (the away card, the find bar), taken
// before Shell's own Escape (the panel's), unless a menu, picker, dialog or the phone's list of bots is up.
// One that is inert, under the bot's page, is out of sight and takes none.
// With the focus in a field outside `box` the field's own Escape comes first (Library search closes,
// Bot name puts its old name back), so the key is acted on only if the field left it untaken (Prompt,
// outside dictation): a document listener runs after React's, which sits on this same document (the
// app hydrates the whole document), and before Shell's on the window. Returns the remover.
const FIELD = 'input, textarea, select, [contenteditable]:not([contenteditable=false])'

export function takeEscape(box: () => Element | null | undefined, act: () => void): () => void {
  const free = (e: KeyboardEvent) =>
    !box()?.closest('[inert]') && e.key === 'Escape' && !e.defaultPrevented && !e.isComposing && !document.querySelector('[role=dialog]:not(.preview), [role=menu], [role=listbox], [data-rail-open]')
  const inField = (e: KeyboardEvent) => e.target instanceof Element && !!e.target.closest(FIELD) && !box()?.contains(e.target)
  const take = (field: boolean) => (e: KeyboardEvent) => {
    if (!free(e) || inField(e) !== field) return
    e.preventDefault()
    act()
  }
  const first = take(false)
  const after = take(true)
  window.addEventListener('keydown', first, true)
  document.addEventListener('keydown', after)
  return () => {
    window.removeEventListener('keydown', first, true)
    document.removeEventListener('keydown', after)
  }
}
