// Whether a person was writing in the message box as this tab's page went (BarkBot loads itself again when its code changes,
// vite.config.ts), so they can write on in the page that comes, without a click. Kept for this tab alone and for the bot that was open.
// Only this: the draft itself is kept elsewhere (draft-kept.ts), and here is a mark of its words, not the words. Those are here only till the page is live (`EARLY`).
import {place, PLACE_SCRIPT} from './account.ts'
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

// What is written in the box before the page is live has no other place yet: the words themselves, for this tab alone and by bot, till the box is the
// live page's. `went`: the page that had them said that it goes, or its address turned to another bot (Back). Without it a tab made from an open one would have them as well.
const EARLY = `barkbot${place}.early.`
/** This bot's box is the live page's, which keeps its words itself (draft-kept.ts). Answers what was written there before and is in no box: the script below
 *  puts it in one that the server drew only. */
export function earlyOf(bot: string): string {
  try {
    const its = window.sessionStorage.getItem(EARLY + bot)
    window.sessionStorage.removeItem(EARLY + bot)
    const {text, went} = JSON.parse(its ?? '{}') as {text?: unknown; went?: true}
    return went && typeof text === 'string' ? text : ''
  } catch {
    return ''
  }
}

// A live Range would collapse as its nodes leave the document. Keep its two ends, including
// direction, and map the box itself to the paragraph that takes its children when appending.
type Caret = ((into: HTMLElement) => boolean) | null
export function caretOf(el: HTMLElement): Caret {
  const sel = window.getSelection()
  if (!sel?.anchorNode || !sel.focusNode || !el.contains(sel.anchorNode) || !el.contains(sel.focusNode)) return null
  const {anchorNode, anchorOffset, focusNode, focusOffset} = sel
  return (into) => {
    const a = anchorNode === el ? into : anchorNode, b = focusNode === el ? into : focusNode
    const fits = (n: Node, at: number) => into.contains(n) && at <= (n instanceof Text ? n.length : n.childNodes.length)
    if (!fits(a, anchorOffset) || !fits(b, focusOffset)) return false
    sel.setBaseAndExtent(a, anchorOffset, b, focusOffset)
    return true
  }
}

const BOX = `document.querySelector('.convo > .composer-wrap .prompt')`
// At each change, not only as the page goes: a browser may say no pagehide of a page that has not loaded, and an iPhone knows no beforeunload. If
// nothing was said, a reload is this tab still: one made from another does not begin with that.
// An Enter on words there is noted on the box, and does what it did: which Enter sends is a setting, and the live page knows it (Composer.tsx). With
// something selected it is noted and no more, also held down.
const EARLY_SCRIPT = `try{(function(){
var b=${BOX},k='barkbot'+${PLACE_SCRIPT}+'.early.'+b.dataset.bot,went,w,d;
function keep(e){try{
if(e&&e.type!=='input')went=true;
if(!b.isConnected||b.barkbotTaken)return;
if(b.innerText.trim())sessionStorage.setItem(k,JSON.stringify({text:b.innerText,went:went}));else{delete b.barkbotEnter;sessionStorage.removeItem(k)}
}catch(e){}}
b.addEventListener('keydown',function(e){if(e.key!=='Enter'||e.shiftKey||e.isComposing||b.barkbotTaken)return;if(!getSelection().isCollapsed)e.preventDefault();if(!e.repeat&&b.innerText.trim())b.barkbotEnter=e.metaKey||b.barkbotEnter==='command'?'command':'plain'});
if(!b.dataset.bot)return;
b.addEventListener('input',keep);['beforeunload','pagehide','popstate'].forEach(function(x){addEventListener(x,keep)});
w=JSON.parse(sessionStorage.getItem(k));
if(w&&typeof w.text==='string'&&(w.went||performance.getEntriesByType('navigation')[0].type==='reload')){d=document.createElement('div');d.innerText=w.text;b.prepend(...d.childNodes)}
keep()
})()}catch(e){}`

/** Runs in the document right after the box (__root.tsx), long before the page is live, so what is typed meanwhile is typed in the box.
 *  Never in a window that is not in front, on a touch screen, or from anything that has the focus or a selection. The box is marked: who
 *  leaves it after that is not brought back (`given`). */
export const TYPING_SCRIPT = `${EARLY_SCRIPT}
try{var l=JSON.parse(sessionStorage.getItem('${KEY}')),b=${BOX};if(l&&b&&b.dataset.bot===l.bot&&document.hasFocus()&&document.activeElement===document.body&&getSelection().isCollapsed&&!matchMedia('(pointer: coarse)').matches){b.barkbotGiven=true;b.focus();getSelection().selectAllChildren(b);getSelection().collapseToEnd()}}catch(e){}`
export const given = (box: HTMLElement) => 'barkbotGiven' in box
