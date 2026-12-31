// What waits in the composer to go with the next message, in a row above the words: pictures as
// square thumbnails (a remove button on hover), a file as a card with its name and size; a press on
// the name opens the file in a new tab.
// Read on the oracle 1.0.3 (fixtures/states/oracle-pictures-waiting, -file-waiting); numbers in
// styles/composer.css.
import {useContext, useEffect, useLayoutEffect, useRef, useState, type MouseEvent} from 'react'
import {FileName, PageMark} from './Cards'
import {OpenViewer} from './Viewer'
import {numberSame} from './fileNumbers'

/** A picture waiting: its own id from when it was put there (every pasted one is called image.png), its name, its bytes as
 *  base64 for the send, and what draws its thumbnail. `ref`: one the conversation already holds, by Barkpark's id (the
 *  picture viewer's): it goes by that, and has no bytes here. `of`: that conversation; in another there is no such picture. */
export type Picture = {id?: string; name: string; data: string; src?: string; ref?: string; of?: string}
/** A text file or PDF waiting, by name and size, and its bytes as base64 for the send (a gate scene's has none). */
export type WaitingFile = {id?: string; name: string; size: string; data?: string}
/** One being read: it has its name, and a file its size, but no bytes yet. */
export type Arriving = Picture | WaitingFile
const isFile = (x: Arriving): x is WaitingFile => 'size' in x

function Cross() {
  return (
    <span className="attach-x-mark" aria-hidden="true">
      <svg className="icon" viewBox="0 0 16 16" width="12" height="12">
        <path d="M4 4l8 8M12 4l-8 8" />
      </svg>
    </span>
  )
}

const opened = new Map<string | WaitingFile, string>() // the address each waiting file opened at, by its id: kept while it waits, so that its tab can be loaded again
// A press on a waiting file's name opens its own bytes in a new tab before it is sent: a PDF in the
// browser's PDF view (told by its ending, or by how its bytes begin), anything else as plain text, never drawn as HTML. The bytes are the
// person's own pick from their disk, not a file someone else sent (those download: the attachments route).
function openWaiting(name: string, data: string, key: string | WaitingFile) {
  const raw = atob(data)
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0))
  const type = /\.pdf$/i.test(name) || raw.startsWith('%PDF-') ? 'application/pdf' : 'text/plain;charset=utf-8'
  const url = opened.get(key) ?? URL.createObjectURL(new Blob([bytes], {type}))
  opened.set(key, url)
  const tab = window.open(url, '_blank')
  if (tab) tab.opener = null
}

/** One waiting picture. One that comes while it is read (`reading`: no picture of it yet) shimmers till it is there to be seen and
 *  then fades in; one that was read before it came (a kept draft, an Undo, a message that came back) stands there as it is. */
function Waiting({picture: p, reading, onOpen, onRemove}: {picture: Picture; reading?: boolean; onOpen?: (e: MouseEvent<HTMLButtonElement>) => void; onRemove: (e: MouseEvent<HTMLButtonElement>) => void}) {
  const [read, setRead] = useState<'reading' | 'read' | undefined>(reading ? 'reading' : undefined)
  const shown = read && (() => setRead('read'))
  const name = p.name || 'image'
  return (
    <div className="attach-pic" role="listitem" aria-label={name} data-read={read}>
      <button className="attach-pic-open" aria-label="Open image full screen" aria-description={name} aria-busy={read === 'reading' || undefined} onMouseDown={(e) => e.preventDefault()} onClick={onOpen}>
        {p.src && <img src={p.src} alt="" onLoad={shown} onError={shown} />}
      </button>
      <button className="attach-pic-remove" aria-label={`Remove ${name}`} onMouseDown={(e) => e.preventDefault()}
        onKeyDown={(e) => e.key === 'Enter' && e.repeat && e.preventDefault()} onClick={onRemove}>
        <Cross />
      </button>
    </div>
  )
}

/** A waiting item just taken out, and where it was, so an Undo can put it back there. */
export type Removed = {picture: Picture; at: number} | {file: WaitingFile; at: number}

/** `arriving`: pictures and files being read now. Each stands where it will when it is read: before the one at `place` of those of its
 *  kind that wait (`among`; left out: the files). The buttons answer by place in the lists they were drawn from. */
export function Attachments({pictures, arriving = [], files, place, onRemoveArriving, onRemovePicture, onRemoveFile, onUndoable}: {pictures: Picture[]; arriving?: Arriving[]; files: WaitingFile[]; place?: (id?: string, among?: Arriving[]) => number; onRemoveArriving?: (i: number) => void; onRemovePicture: (i: number) => void; onRemoveFile: (i: number) => void; onUndoable?: (r: Removed) => void}) {
  // A press on a waiting picture opens the viewer on the waiting pictures at that one, from their
  // data URLs, by place; nothing is sent or removed, and closing gives focus back to the thumbnail.
  const view = useContext(OpenViewer)
  const open = (i: number, from: HTMLElement) =>
    view?.({ids: pictures.map((_, j) => String(j)), names: pictures.map((p) => p.name), at: i, picture: (id) => pictures[Number(id)]?.src ?? null, from, waiting: true})
  // Every card in its order: what is read stands as it stood while it was (the same place, name and size), and only then opens.
  const inOrder = <T extends Arriving>(waiting: T[], reading: T[]) => {
    const spot = reading.map((x) => place?.(x.id, waiting) ?? waiting.length)
    return [...waiting, null].flatMap((x, i) => [...reading.filter((_, j) => spot[j] === i).map((r) => ({item: r, at: arriving.indexOf(r), read: false})), ...(x ? [{item: x, at: i, read: true}] : [])])
  }
  const cards = inOrder(files, arriving.filter(isFile)), tiles = inOrder(pictures, arriving.filter((x): x is Picture => !isFile(x)))
  // Two waiting files of one name read numbered, as their cards will once sent (fileNumbers.ts);
  // the remove button and the open keep the name as picked.
  const shown = numberSame(cards.map((c) => c.item))
  // A remove pressed from the keyboard (its button had focus) leaves the focus on the next waiting
  // item's remove button, the one before when it was the last, or in Prompt when none is left; a
  // pointer press never takes focus (mousedown is prevented), so Prompt keeps it.
  const row = useRef<HTMLDivElement>(null)
  const next = useRef<number | null>(null)
  const keys = files.map((f) => f.id ?? f), still = useRef(keys)
  still.current = keys
  useEffect(() => { // an address goes as its file leaves the box, taken out or sent; on a visit to another bot the whole box goes, and the file waits on
    const el = row.current, box = el?.closest('.composer')
    return () => { if (box?.isConnected) for (const k of keys) if (opened.has(k) && !(el?.isConnected && still.current.includes(k))) URL.revokeObjectURL(opened.get(k)!), opened.delete(k) }
  }, [files])
  useLayoutEffect(() => {
    if (next.current === null) return
    const at = next.current
    next.current = null
    row.current?.querySelectorAll<HTMLElement>('.attach-file-remove, .attach-pic-remove')[at]?.focus()
  })
  const remove = (e: MouseEvent<HTMLButtonElement>, drop: () => void, gone?: Removed) => {
    const b = e.currentTarget
    if (document.activeElement === b) {
      const all = [...(row.current?.querySelectorAll('.attach-file-remove, .attach-pic-remove') ?? [])]
      const left = all.length - 1
      if (left > 0) next.current = Math.min(all.indexOf(b), left - 1)
      else b.closest('.composer')?.querySelector<HTMLElement>('.prompt')?.focus()
    }
    drop()
    if (gone) onUndoable?.(gone)
  }
  return (
    <div className="composer-attachments" role="list" aria-label="Attachments" ref={row}>
      {cards.map(({item: f, at, read}, i) => (
        <div className="attach-file" role="listitem" aria-label={shown[i].name} data-read={read ? undefined : 'reading'} key={`f-${f.name}-${i}`}>
          <section className="attach-file-box">
            <button className="attach-file-open" aria-label={`Open ${shown[i].name}`} aria-busy={!read || undefined} onMouseDown={(e) => e.preventDefault()} onClick={() => f.data && openWaiting(f.name, f.data, f.id ?? f)}>
              <PageMark />
              <span className="file-text">
                {/* A gate scene's file has no bytes and is never being read: its name stands as captured. */}
                <FileName name={shown[i].name} close={!read || f.data !== undefined} />
                <p className="file-size">{f.size}</p>
              </span>
            </button>
            <div className="attach-file-actions">
              <button className="attach-file-remove" aria-label={`Remove ${f.name}`} onMouseDown={(e) => e.preventDefault()}
                onKeyDown={(e) => e.key === 'Enter' && e.repeat && e.preventDefault()}
                onClick={(e) => (read ? remove(e, () => onRemoveFile(at), {file: f, at}) : remove(e, () => onRemoveArriving?.(at)))}>
                <span className="attach-file-x">
                  <svg className="icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                    <path d="M4 4l8 8M12 4l-8 8" />
                  </svg>
                </span>
              </button>
            </div>
          </section>
        </div>
      ))}
      {/* One row of both, so that a picture keeps its place, and its shimmer, as it is read. */}
      {tiles.map(({item: p, at, read}, i) => !read ? (
        <Waiting key={`p-${p.id ?? p.name}-${i}`} picture={p} reading onRemove={(e) => remove(e, () => onRemoveArriving?.(at))} />
      ) : (
        <Waiting key={`p-${p.id ?? p.name}-${i}`} picture={p} onOpen={view && p.src ? (e) => open(at, e.currentTarget) : undefined} onRemove={(e) => remove(e, () => onRemovePicture(at), {picture: p, at})} />
      ))}
    </div>
  )
}
