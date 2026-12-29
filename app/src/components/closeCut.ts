// A file's name too long for its card ends in three dots, and its kind stands after them ("garden….txt"). The browser cuts at a
// whole letter, and what is left of the room for the next one stood as a hole between the dots and the kind. Here the name's
// box is made just as wide as the letters that fit and the dots, so the kind follows at once. The words themselves are not
// touched: a copy, a search and a screen reader have the whole name.
import {useLayoutEffect, useRef} from 'react'

/** For the box that ends in three dots, whose parent's room is what it is measured by. `on`: a live card's; a gate scene's stands as captured. */
export function useCloseCut(on: boolean, name: string) {
  const box = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = box.current, line = el?.closest('.file-label')
    if (!on || !el || !line) return
    const fit = () => {
      el.style.maxWidth = ''
      if (el.scrollWidth <= el.clientWidth) return // whole
      const style = getComputedStyle(el), room = parseFloat(style.width), drawn = el.getBoundingClientRect().width
      const words = el.firstChild, pen = document.createElement('canvas').getContext('2d')
      if (!(words instanceof Text) || !pen || !(room > 0) || !(drawn > 0)) return
      pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      const dots = pen.measureText('…').width + 1 // 1: the line's tracking and what is rounded; the next letter takes more
      const range = document.createRange()
      const wide = (letters: number) => {
        range.setStart(words, 0)
        range.setEnd(words, letters)
        return (range.getBoundingClientRect().width * room) / drawn // as laid out, also while the card is drawn larger or smaller
      }
      el.style.textOverflow = 'clip' // the letters are measured where they stand uncut
      let fits = 0, past = words.data.length
      while (past - fits > 1) {
        const mid = (fits + past) >> 1
        if (wide(mid) + dots <= room) fits = mid
        else past = mid
      }
      while (fits > 0 && /\s/.test(words.data[fits - 1])) fits-- // no space before the dots either
      const width = wide(fits) + dots
      el.style.textOverflow = ''
      el.style.maxWidth = `${width}px`
    }
    // Find can lay the name out whole or split its text with marks. If a resize or a font
    // change comes then, measure once the original text and the two boxes are back.
    let pending: MutationObserver | undefined
    const refit = () => {
      if (!line.isConnected) return // off the page it has no width: what was measured stays
      if (line.hasAttribute('data-find') || el.childNodes.length > 1) {
        if (!pending) {
          pending = new MutationObserver(refit)
          pending.observe(line, {childList: true, subtree: true, attributeFilter: ['data-find']})
        }
        return
      }
      pending?.disconnect()
      pending = undefined
      fit()
    }
    refit()
    let gone = false
    void document.fonts?.ready.then(() => gone || refit())
    const watch = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(refit) // the line's room, which the name's box does not change
    watch?.observe(line)
    return () => {
      gone = true
      pending?.disconnect()
      watch?.disconnect()
      el.style.maxWidth = ''
    }
  }, [on, name])
  return box
}
