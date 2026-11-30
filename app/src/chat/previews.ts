// Each bot's last message, for its tile's preview card on hover (oracle-hover-bot-tile-2: the
// bot's name over its conversation's last message, on one line). Its body runs on the server only.
import {createServerFn} from '@tanstack/react-start'
import {bp} from '../server/barkpark'
import {requireOwnSessionFn} from '../server/own-session'

/** A message's words on one line: runs of white space are one space. */
export const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

type Row = {role?: unknown; source_markdown?: unknown}

/** The last message with words in one of BarkBot's own conversations (yours or the bot's), on one
 *  line; '' when it has none. A stranger's conversation, or a read that fails or does not answer
 *  within READ_MS, throws: the page then leaves the line empty. */
export const lastMessage = createServerFn({method: 'GET'})
  .validator((d: {id: string}) => ({id: typeof d?.id === 'string' ? d.id : ''}))
  .handler(async ({data}): Promise<string> => {
    await requireOwnSessionFn(data.id)
    const s = await bp<{messages?: Row[]}>(`/v1/chat/sessions/${encodeURIComponent(data.id)}?since=0`)
    const rows = Array.isArray(s?.messages) ? s.messages : []
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i]
      if ((r.role === 'user' || r.role === 'assistant') && typeof r.source_markdown === 'string' && oneLine(r.source_markdown)) return oneLine(r.source_markdown)
    }
    return ''
  })
