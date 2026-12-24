// Whether a person was writing in the message box as this tab's page went (BarkBot loads itself again when its code changes,
// vite.config.ts), so they can write on in the page that comes, without a click. Kept for this tab alone and for the bot that was open.
// Only this: the draft itself is kept elsewhere (draft-kept.ts), and here is a mark of its words, not the words.
import {hashOf} from './sent-notes.ts'

const KEY = 'barkbot.typing'
/** `just`: which words the box held, '' for none. `tail`: the spaces and line breaks after the last of them, which a kept draft is without. */
export type Left = {bot: string; just: string; tail: string}

export const justOf = (text: string) => (text.trim() ? hashOf(text.replace(/\s+/g, '')) : '')

/** The page goes. `text`: what the box with the focus holds, as innerText says it; null when the focus is elsewhere. */
export function leaves(bot: string, text: string | null) {
  try {
    if (text === null) return window.sessionStorage.removeItem(KEY)
    // The last line break there is the browser's own, it opens no line.
    const left: Left = {bot, just: justOf(text), tail: text.trim() ? text.slice(text.trimEnd().length).replace(/\n$/, '') : ''}
    window.sessionStorage.setItem(KEY, JSON.stringify(left))
  } catch {}
}

let left: Left | null | undefined // read once: it is of the page before this one
/** What the page before this one left, if it was this bot's. Another bot opened since: it is over, also when this one is opened again. */
export function leftIn(bot: string): Left | null {
  if (typeof window === 'undefined' || !bot) return null
  if (left === undefined) {
    try {
      const l = JSON.parse(window.sessionStorage.getItem(KEY) ?? 'null') as Left | null
      left = l && typeof l.bot === 'string' && typeof l.just === 'string' && typeof l.tail === 'string' && !l.tail.trim() ? l : null
    } catch {
      left = null
    }
  }
  if (left && left.bot !== bot) left = null
  return left
}
/** It is used: a copy of this tab must not start with it. */
export function used() {
  try {
    window.sessionStorage.removeItem(KEY)
  } catch {}
}

/** Runs in the document right after the box (__root.tsx), long before the page is live, so what is typed meanwhile is typed in the box.
 *  Never in a window that is not in front, on a touch screen, or from anything that has the focus or a selection. The box is marked: who
 *  leaves it after that is not brought back (`given`). */
export const TYPING_SCRIPT = `try{var l=JSON.parse(sessionStorage.getItem('${KEY}')),b=document.querySelector('.convo > .composer-wrap .prompt');if(l&&b&&b.dataset.bot===l.bot&&document.hasFocus()&&document.activeElement===document.body&&getSelection().isCollapsed&&!matchMedia('(pointer: coarse)').matches){b.barkbotGiven=true;b.focus()}}catch(e){}`
export const given = (box: HTMLElement) => 'barkbotGiven' in box
