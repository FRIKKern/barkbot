// Share's text: the open conversation as plain text, one block per message. Each block opens with
// '<who>, <time>:' (the time names its year only when that is not this year; only '<who>:' when the
// row has no readable time), then each sent picture or file as its name in brackets ('[picture]' for
// a picture with no name), then its words. An answered question's card gives its question and the
// chosen letter and label. An empty conversation gives '' (Share copies nothing).
import type {Bubble} from './useConversation'

const when = (iso?: string): string | null => {
  if (!iso) return null
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return null
  const year = d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
  return d.toLocaleString('en-US', {year, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'})
}

export function shareText(bubbles: Bubble[], bot: string): string {
  return bubbles
    .map((b) => {
      const who = b.role === 'user' ? 'You' : bot || 'Bot'
      const t = when(b.at)
      const names = [...(b.images ?? []).map((_, i) => b.imageNames?.[i] || 'picture'), ...(b.files ?? []).map((f) => f.name)]
      const a = b.answered
      const lines = [...names.map((n) => `[${n}]`), ...(a ? [a.question, `${a.letter}. ${a.label}`] : []), ...(b.text.trim() ? [b.text.trim()] : [])]
      return lines.length ? `${who}${t ? `, ${t}` : ''}:\n${lines.join('\n')}` : ''
    })
    .filter(Boolean)
    .join('\n\n')
}
