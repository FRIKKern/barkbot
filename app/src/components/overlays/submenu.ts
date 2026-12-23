// Where a submenu stands when there is no room for it where the stylesheet puts it, to the right of its menu: to the
// left of the menu, else under the row that opened it, else over that row; always whole in the window where it can be, and
// clear of the row, which a finger presses again to close it.

export type Box = {left: number; top: number; right: number; bottom: number; width: number; height: number}

const EDGE = 8 // the least room to the window's edge
const GAP = 2 // to the row it opens from
const IN = 22 // from the menu's right edge to its own, so that it covers the icons of the rows it lies on

/** `at`: where the stylesheet puts it. Null: it stands there, whole. `over`: it lies on the menu's own rows. */
export function submenuPlace(at: Box, menu: Box, row: Box, width: number, height: number): {left: number; top: number; over: boolean} | null {
  if (at.left >= 0 && at.right <= width && at.top >= 0 && at.bottom <= height) return null
  const top = (y: number) => Math.max(EDGE, Math.min(y, height - EDGE - at.height))
  const beside = at.left - menu.right // the stylesheet's own gap
  if (at.right <= width) return {left: at.left, top: top(at.top), over: false}
  if (menu.left - beside - at.width >= EDGE) return {left: menu.left - beside - at.width, top: top(at.top), over: false}
  const under = row.bottom + GAP
  const above = row.top - GAP - at.height
  return {
    left: Math.max(EDGE, Math.min(menu.right - IN - at.width, width - EDGE - at.width)),
    top: under + at.height + EDGE <= height || above < EDGE ? top(under) : above,
    over: true,
  }
}
