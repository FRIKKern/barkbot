// A message's actions, beside its bubble while the pointer is on its row or the keyboard is in it, as the real
// app shows them on 1.11.1 (styles/transcript.css .msg-actions): Reply and More, right of the bot's and left of
// your own, and a picture's own two on a pill inside it. On a touch screen a tap focuses
// the row, which shows them. The live page only: Transcript.tsx never draws them in a gate scene.
//
// Every row holds only these bare buttons, their icons drawn by the stylesheet: no state, effect or handler of
// its own, so a long conversation opens and scrolls as fast as without them. One MessageMenu a transcript takes
// their presses, and holds the menu and the short note.
import {useEffect, useRef, useState, type RefObject} from 'react'
import {answerLines} from '../chat/answer-lines'
import {copyText} from '../chat/copy-text'
import {keyOf} from '../chat/scroll-kept'
import {replyHtml} from '../chat/share'
import type {Bubble} from '../chat/useConversation'
import {copyIcon, downloadIcon} from './menu-icons'
import {QUOTE_EVENT} from './QuoteSelection'
import {say, sayReady} from './said'
import {saveName, savePicture} from './savePicture'
import {Menu} from './TileMenu'
import {Tooltip} from './tips'

/** `of`: the bubble's key. `picture`: which of its pictures, for a picture's own two. */
export function MessageActions({of, role, bot, picture}: {of: string; role: Bubble['role']; bot: string; picture?: number}) {
  const pic = picture !== undefined
  return (
    <div className={pic ? 'msg-actions pic-actions' : 'msg-actions'} role="group" aria-label={pic ? 'Picture actions' : role === 'assistant' ? 'Reply actions' : 'Message actions'} data-of={of} data-picture={picture}>
      <button type="button" className="msg-action" data-act="reply" aria-label={pic ? 'Reply to this picture' : role === 'assistant' ? `Reply to ${bot} message` : 'Reply to your message'} />
      <button type="button" className="msg-action" data-act="more" aria-label={pic ? 'More picture actions' : 'More message actions'} aria-haspopup="menu" />
    </div>
  )
}

/** What Reply quotes and Copy copies: the words as written; a card's question and answer; else what it carries, by name. */
function wordsOf(b: Bubble, picture?: number): string {
  if (picture !== undefined) return b.imageNames?.[picture] || `Picture ${picture + 1}`
  if (b.answered) {
    const {question, decision, detail} = b.answered
    return decision ? [`You ${decision === 'allow' ? 'allowed' : 'denied'}: ${question}`, detail].filter(Boolean).join('\n') : `${question}\n${answerLines(b.answered)}`
  }
  if (b.text.trim()) return b.text
  return [...(b.files ?? []).map((f) => f.name), ...(b.images ?? []).map((_, i) => wordsOf(b, i))].join('\n')
}

/** The same words of a bot's answer as Share draws them, for Copy to put beside the plain text. Your own words, a card and a name have none. */
const drawnOf = (b: Bubble) => (b.role === 'assistant' && !b.answered && b.text.trim() ? replyHtml(b.text) : undefined)

/** A picture's own bytes on the clipboard, as a PNG (the one kind a clipboard takes), as the viewer's Copy does. */
async function copyPicture(img: HTMLImageElement | null | undefined): Promise<boolean> {
  try {
    if (!img?.naturalWidth) return false
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    canvas.getContext('2d')?.drawImage(img, 0, 0)
    // Handed over as a promise, so the write starts within the press (Safari asks that).
    const png = new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('no png'))), 'image/png'))
    png.catch(() => {})
    await navigator.clipboard.write([new ClipboardItem({'image/png': png})])
    return true
  } catch {
    return false
  }
}

type Act = 'copy' | 'id' | 'save'
const ITEMS: [Act, string][] = [
  ['copy', 'Copy'],
  ['id', 'Copy request ID'],
]
// A picture's own (1.11.1 has Download alone): Copy is ours, and copies the picture. Copy request ID is the message's.
const PICTURE_ITEMS: [Act, string][] = [
  ['save', 'Download'],
  ['copy', 'Copy'],
]
const WIDTH = 200
const HEIGHT = 78
const GAP = 4
const EDGE = 12

export function MessageMenu({within, bubbles}: {within: RefObject<HTMLElement | null>; bubbles: Map<string, Bubble>}) {
  const all = useRef(bubbles)
  all.current = bubbles
  const button = useRef<HTMLButtonElement | null>(null)
  const [at, setAt] = useState<{left: number; top: number; picture: boolean} | null>(null)
  const [note, setNote] = useState<{box: DOMRect; text: string} | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // The More whose own press just closed its menu: the click that follows does not open it again.
  const shutBy = useRef<HTMLButtonElement | null>(null)
  // One line over the button for 2 s, said to a screen reader too.
  const tell = (from: HTMLElement, text: string) => {
    clearTimeout(timer.current)
    void say(text)
    if (from.isConnected) setNote({box: from.getBoundingClientRect(), text})
    timer.current = setTimeout(() => setNote(null), 2000)
  }
  const target = (b: HTMLElement) => {
    const group = b.closest<HTMLElement>('.msg-actions')
    const bubble = all.current.get(group?.dataset.of ?? '')
    return bubble && {bubble, picture: group?.dataset.picture === undefined ? undefined : Number(group.dataset.picture)}
  }
  const press = (b: HTMLButtonElement) => {
    const t = target(b)
    if (!t) return
    if (b.dataset.act === 'reply') window.dispatchEvent(new CustomEvent(QUOTE_EVENT, {detail: wordsOf(t.bubble, t.picture)}))
    else if (shutBy.current !== b) {
      const r = b.getBoundingClientRect()
      const own = !!b.closest('.turn-user')
      const room = window.innerWidth - EDGE - WIDTH
      button.current = b
      setNote(null)
      setAt({
        picture: t.picture !== undefined,
        left: Math.max(EDGE, Math.min(own ? r.right - WIDTH : r.left, room)),
        top: r.bottom + GAP + HEIGHT > window.innerHeight - 8 ? r.top - GAP - HEIGHT : r.bottom + GAP,
      })
    }
    shutBy.current = null
  }
  const pressed = useRef(press)
  pressed.current = press
  useEffect(() => {
    sayReady()
    const box = within.current
    const click = (e: MouseEvent) => {
      const b = e.target instanceof Element && e.target.closest<HTMLButtonElement>('.msg-action')
      if (b) pressed.current(b)
    }
    // Enter moves focus from More to the first item and back. A repeat must neither
    // choose that item (Download for a picture) nor reopen More after the choice.
    // The menu lives on document.body, outside the transcript.
    const held = (e: KeyboardEvent) => {
      const b = button.current
      if (!b || !e.repeat || e.key !== 'Enter') return
      const inMenu = b.hasAttribute('aria-expanded') && e.target instanceof Element && e.target.closest('.msg-menu')
      if (!inMenu && e.target !== b) return
      e.preventDefault()
      e.stopPropagation()
    }
    box?.addEventListener('click', click)
    document.addEventListener('keydown', held, true)
    return () => {
      document.removeEventListener('keydown', held, true)
      box?.removeEventListener('click', click)
      clearTimeout(timer.current)
    }
  }, [within])
  // While the menu is open its message keeps its actions, wherever the pointer is.
  useEffect(() => {
    const b = button.current
    if (!at || !b) return
    const holds = [b.closest<HTMLElement>('.turn'), b.closest<HTMLElement>('.tile')]
    holds.forEach((h) => h && (h.dataset.menu = ''))
    b.setAttribute('aria-expanded', 'true')
    return () => {
      holds.forEach((h) => h && delete h.dataset.menu)
      b.removeAttribute('aria-expanded')
    }
  }, [at])
  const close = (back: boolean) => {
    // Shut by a scroll with the focus in it (a reply landed, or the wheel): the focus goes back to More, not to the page.
    const lost = window.event?.type === 'scroll' && !!document.activeElement?.closest('.msg-menu')
    setAt(null)
    const b = button.current
    if (back || lost) return b?.focus({preventScroll: true})
    const on = window.event?.target
    if (!b || !(on instanceof Node) || !b.contains(on)) return
    shutBy.current = b
    document.addEventListener('pointerup', () => setTimeout(() => (shutBy.current = null), 50), {once: true})
  }
  const act = (a: Act) => {
    const b = button.current
    const t = b && target(b)
    close(true)
    if (!b || !t) return
    // Live messages and answered cards keep their page keys. Only the stored number gives an ID to copy.
    if (a === 'id' && t.bubble.seq === undefined) return tell(b, 'No ID available yet')
    if (a === 'save') {
      // The tile's own picture, by the address it shows; saved as the viewer's Download saves it.
      const src = b.closest('.tile')?.querySelector('img')?.getAttribute('src')
      if (src && t.picture !== undefined) savePicture(src, saveName(t.bubble.imageNames?.[t.picture] || 'image', t.bubble.imageKinds?.[t.picture]))
      return
    }
    const done = a === 'id' ? copyText(keyOf(t.bubble)) : t.picture === undefined ? copyText(wordsOf(t.bubble), drawnOf(t.bubble)) : copyPicture(b.closest('.tile')?.querySelector('img'))
    void done.then((ok) => tell(b, ok ? 'Copied' : 'Could not copy'))
  }
  return (
    <>
      {at && <Menu at={at} tile={button} name="Message" items={at.picture ? PICTURE_ITEMS : ITEMS} icon={(a) => (a === 'save' ? downloadIcon : copyIcon)} className="msg-menu" onAct={act} onClose={close} />}
      <Tooltip box={note?.box ?? null}>{note?.text}</Tooltip>
    </>
  )
}
