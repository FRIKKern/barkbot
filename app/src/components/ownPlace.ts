// The router (scrollRestoration, router.tsx) knows what is scrolled by its spot in the page, and gives a page it goes to the scroll
// places of the page it left. Two bots' pages have the same spots, so a code block opened as far aside as the other bot's had stood.
// With a name of its own (data-scroll-restoration-id) a thing gets only the place it had itself: none at a new pick, its own at Back.
//
//   the bots' list      no name: it is the same list for every bot, and keeps its place
//   panel, message box  named by the bot, where they are drawn (Details.tsx, Composer.tsx)
//   code, wide table    named here: the bot, its message, which one it is in that, and a sum of its words
import {createContext} from 'react'

/** The message a block stands in, by a name that is the same when its bot has been left and is picked again (Transcript.tsx Row). Two
 *  messages may hold the same block, so its words are not enough. Not by where it stands: the rows above it may not be built yet (rowsFirst.ts). */
export const OwnPlace = createContext('')

/** Names a code block or a table's box in a bot's conversation. `of`: its message (OwnPlace). */
export function ownPlace(el: HTMLElement, words: string, of: string) {
  const bot = el.closest<HTMLElement>('[data-bot-id]')?.dataset.botId
  const message = el.closest('.bubble-text')
  if (!bot || !message) return
  let sum = 0
  for (let i = 0; i < words.length; i++) sum = (Math.imul(sum, 31) + words.charCodeAt(i)) | 0
  const nth = [...message.querySelectorAll('pre, .table-box')].indexOf(el)
  el.dataset.scrollRestorationId = `${bot} ${of} ${nth} ${sum}`
}
