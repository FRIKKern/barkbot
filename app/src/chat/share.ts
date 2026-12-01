// Share's text: the open conversation as plain text, one block per message. Each block opens with
// '<who>, <time>:' (only '<who>:' when the row has no readable time), then each sent picture or file
// as its name in brackets, then its words. An empty conversation gives '' (Share copies nothing).
import type {Bubble} from './useConversation'

const when = (iso?: string): string | null => {
  if (!iso) return null
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return null
  return d.toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'})
}

export function shareText(bubbles: Bubble[], bot: string): string {
  return bubbles
    .map((b) => {
      const who = b.role === 'user' ? 'You' : bot || 'Bot'
      const t = when(b.at)
      const names = [...(b.imageNames ?? b.images?.map(() => 'picture') ?? []), ...(b.files ?? []).map((f) => f.name)]
      const lines = [...names.map((n) => `[${n}]`), ...(b.text.trim() ? [b.text.trim()] : [])]
      return lines.length ? `${who}${t ? `, ${t}` : ''}:\n${lines.join('\n')}` : ''
    })
    .filter(Boolean)
    .join('\n\n')
}
