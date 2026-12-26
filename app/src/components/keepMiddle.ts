// A picture zoomed in the viewer, as an iPhone's keyboard comes and goes: the stage round it is made lower (styles/phone.css), and what stood
// in its middle still does, so what a person looks at is not behind the message box. With the keyboard gone it stands where it stood,
// unless the person moved it meanwhile. A window made another size with no keyboard moves nothing here.
import {keyboardUp} from '../chat/above-keyboard'

type Place = {left: number; top: number; w: number; h: number; pw: number; ph: number}

/** Where a side scrolls to for the same point of the picture in the middle: `was` and `now` are the stage's sizes. A picture smaller than the
 *  stage stands in its middle, one larger begins at its edge (styles/viewer.css). */
export const middle = (scroll: number, was: number, now: number, picture: number): number =>
  scroll + was / 2 - Math.max(0, (was - picture) / 2) - now / 2 + Math.max(0, (now - picture) / 2)

/** For one stage: `sized` is called as it has got another size, with the picture and whether that is zoomed. */
export function keepMiddle(stage: HTMLElement): {sized: (img: HTMLElement, zoomed: boolean) => void; end: () => void} {
  // Where it was last scrolled to: a stage made higher may have been moved already by the browser when its size is told.
  let last = {left: stage.scrollLeft, top: stage.scrollTop, w: stage.clientWidth, h: stage.clientHeight}
  let before: Place | null = null // as it stood when the keyboard came
  let put = {left: 0, top: 0} // where this moved it to
  let up = false
  const at = () => ({left: stage.scrollLeft, top: stage.scrollTop})
  const scrolled = () => { last = {...last, ...at()} }
  stage.addEventListener('scroll', scrolled, {passive: true})
  return {
    sized(img, zoomed) {
      const on = keyboardUp(), w = stage.clientWidth, h = stage.clientHeight, pw = img.offsetWidth, ph = img.offsetHeight
      if (zoomed && (on || up)) {
        const untouched = before && before.pw === pw && before.ph === ph && last.left === put.left && last.top === put.top
        const from: Place = untouched && before ? before : {...last, ...(up ? {} : at()), pw, ph}
        stage.scrollLeft = middle(from.left, from.w, w, pw)
        stage.scrollTop = middle(from.top, from.h, h, ph)
        put = at()
        before = on ? from : null
      } else before = null
      up = on
      last = {...at(), w, h}
    },
    end: () => stage.removeEventListener('scroll', scrolled),
  }
}
