/** Whether a control in the panel is scrolled out of sight: a card's under the tabs, what stands over the tabs under the
 *  panel's head, or below the window. One that is not in the panel never is. */
export function outOfPanel(el: Element): boolean {
  const panel = el.closest('.details-body')
  if (!panel) return false
  const at = el.getBoundingClientRect()
  const over = el.closest('.tabpanel') ? panel.querySelector('.tabs-row') : null
  return at.bottom <= (over ? over.getBoundingClientRect().bottom : panel.getBoundingClientRect().top) || at.top >= innerHeight
}
