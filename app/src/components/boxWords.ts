// Where the words of the message box stand: beside its buttons while they fit there on one line, else over them, across the
// whole box, as recorded on Grok Bot 1.0.3 (76 high with one long line, fixtures/oracle-1.0.3/traces/2026-11-14-ask-leave.json)
// and 1.2.3 (96 with two, fixtures/oracle-1.2.3/traces/2026-11-19-ask-choice.json). Over the buttons the words have more room, so
// words that fit there on one line may still not fit beside: the room BESIDE decides, both ways, or the box would go to and fro.
// The place is an attribute React knows nothing of: a new line at the end draws nothing anew.
import {caretInSight} from './caretInSight.ts'

const SPARE = 1 // back beside the buttons only with this much to spare, so a rounded width never sends them to and fro

/** How wide the letters are, on one line. */
function widthOf(words: HTMLElement): number {
  const walk = document.createTreeWalker(words, NodeFilter.SHOW_TEXT), range = document.createRange()
  let left = Infinity, right = -Infinity
  while (walk.nextNode()) {
    range.selectNodeContents(walk.currentNode)
    const at = range.getBoundingClientRect()
    if (at.width) (left = Math.min(left, at.left)), (right = Math.max(right, at.right))
  }
  return Math.max(0, right - left)
}
/** The room for words between the + and the microphone, which stand as far apart in both places. */
function beside(box: HTMLElement): number {
  const plus = box.querySelector('.round-act')!.getBoundingClientRect(), mic = box.querySelector('.round-mic')!.getBoundingClientRect()
  return mic.left - plus.right - 2 * parseFloat(getComputedStyle(box).columnGap)
}

function goOver(box: HTMLElement, words: HTMLElement): boolean {
  // With something waiting they stand over the buttons already (composer.css .waiting); an empty box says whom you write to, on its one line.
  if (box.classList.contains('waiting') || !words.firstChild) return false
  if (words.scrollHeight > 1.5 * parseFloat(getComputedStyle(words).lineHeight)) return !!words.textContent?.trim()
  return 'over' in box.dataset && widthOf(words) > beside(box) - SPARE
}

/** Puts the words where they belong now, before the browser shows them; the caret stays in sight. */
export function placeWords(box: HTMLElement | null, words: HTMLElement | null) {
  if (!box || !words) return
  const over = goOver(box, words)
  if (over === 'over' in box.dataset) return
  if (over) box.dataset.over = ''
  else delete box.dataset.over
  if (document.activeElement === words) caretInSight(words)
}
