// What waits in the composer to go with the next message, in a row above the words: pictures as
// square thumbnails (a remove button on hover), a file as a card with its name and size; a press on
// the name opens the file in a new tab.
// Read on the oracle 1.0.3 (fixtures/states/oracle-pictures-waiting, -file-waiting); numbers in
// styles/composer.css.
import {useContext, useLayoutEffect, useRef, type MouseEvent} from 'react'
import {FileName, PageMark} from './Cards'
import {OpenViewer} from './Viewer'
import {numberSame} from './fileNumbers'

/** A picture waiting: its own id from when it was put there (every pasted one is called image.png), its name, its bytes as
 *  base64 for the send, and what draws its thumbnail. `ref`: one the conversation already holds, by Barkpark's id (the
 *  picture viewer's): it goes by that, and has no bytes here. `of`: that conversation; in another there is no such picture. */
export type Picture = {id?: string; name: string; data: string; src?: string; ref?: string; of?: string}
/** A text file or PDF waiting, by name and size, and its bytes as base64 for the send (a gate scene's has none). */
export type WaitingFile = {id?: string; name: string; size: string; data?: string}

function Cross() {
  return (
    <span className="attach-x-mark" aria-hidden="true">
      <svg className="icon" viewBox="0 0 16 16" width="12" height="12">
        <path d="M4 4l8 8M12 4l-8 8" />
      </svg>
    </span>
  )
}

// A press on a waiting file's name opens its own bytes in a new tab before it is sent: a PDF in the
// browser's PDF view, anything else as plain text, never sniffed or drawn as HTML. The bytes are the
// person's own pick from their disk, not a file someone else sent (those download: the attachments route).
function openWaiting(name: string, data: string) {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
  const type = /\.pdf$/i.test(name) ? 'application/pdf' : 'text/plain;charset=utf-8'
  const url = URL.createObjectURL(new Blob([bytes], {type}))
  const tab = window.open(url, '_blank')
  if (tab) tab.opener = null
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** A waiting item just taken out, and where it was, so an Undo can put it back there. */
export type Removed = {picture: Picture; at: number} | {file: WaitingFile; at: number}

export function Attachments({pictures, files, onRemovePicture, onRemoveFile, onUndoable}: {pictures: Picture[]; files: WaitingFile[]; onRemovePicture: (i: number) => void; onRemoveFile: (i: number) => void; onUndoable?: (r: Removed) => void}) {
  // A press on a waiting picture opens the viewer on the waiting pictures at that one, from their
  // data URLs, by place; nothing is sent or removed, and closing gives focus back to the thumbnail.
  const view = useContext(OpenViewer)
  const open = (i: number, from: HTMLElement) =>
    view?.({ids: pictures.map((_, j) => String(j)), names: pictures.map((p) => p.name), at: i, picture: (id) => pictures[Number(id)]?.src ?? null, from, waiting: true})
  // Two waiting files of one name read numbered, as their cards will once sent (fileNumbers.ts);
  // the remove button and the open keep the name as picked.
  const shown = numberSame(files)
  // A remove pressed from the keyboard (its button had focus) leaves the focus on the next waiting
  // item's remove button, the one before when it was the last, or in Prompt when none is left; a
  // pointer press never takes focus (mousedown is prevented), so Prompt keeps it.
  const row = useRef<HTMLDivElement>(null)
  const next = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (next.current === null) return
    const at = next.current
    next.current = null
    row.current?.querySelectorAll<HTMLElement>('.attach-file-remove, .attach-pic-remove')[at]?.focus()
  })
  const remove = (e: MouseEvent<HTMLButtonElement>, drop: () => void, gone: Removed) => {
    const b = e.currentTarget
    if (document.activeElement === b) {
      const all = [...(row.current?.querySelectorAll('.attach-file-remove, .attach-pic-remove') ?? [])]
      const left = all.length - 1
      if (left > 0) next.current = Math.min(all.indexOf(b), left - 1)
      else b.closest('.composer')?.querySelector<HTMLElement>('.prompt')?.focus()
    }
    drop()
    onUndoable?.(gone)
  }
  return (
    <div className="composer-attachments" role="list" aria-label="Attachments" ref={row}>
      {files.map((f, i) => (
        <div className="attach-file" role="listitem" aria-label={shown[i].name} key={`f-${f.name}-${i}`}>
          <section className="attach-file-box">
            <button className="attach-file-open" aria-label={`Open ${shown[i].name}`} onMouseDown={(e) => e.preventDefault()} onClick={() => f.data && openWaiting(f.name, f.data)}>
              <PageMark />
              <span className="file-text">
                <FileName name={shown[i].name} />
                <p className="file-size">{f.size}</p>
              </span>
            </button>
            <div className="attach-file-actions">
              <button className="attach-file-remove" aria-label={`Remove ${f.name}`} onMouseDown={(e) => e.preventDefault()} onClick={(e) => remove(e, () => onRemoveFile(i), {file: f, at: i})}>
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
      {pictures.map((p, i) => (
        <div className="attach-pic" role="listitem" aria-label={p.name} key={`p-${p.name}-${i}`}>
          <button className="attach-pic-open" aria-label="Open image full screen" aria-description={p.name} onMouseDown={(e) => e.preventDefault()} onClick={view && p.src ? (e) => open(i, e.currentTarget) : undefined}>
            {p.src && <img src={p.src} alt="" />}
          </button>
          <button className="attach-pic-remove" aria-label={`Remove ${p.name}`} onMouseDown={(e) => e.preventDefault()} onClick={(e) => remove(e, () => onRemovePicture(i), {picture: p, at: i})}>
            <Cross />
          </button>
        </div>
      ))}
    </div>
  )
}
