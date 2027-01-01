// Cards in the conversation, each in a row of its own (no bubble): the bot's question, a file
// sent, the pictures sent. Read on the oracle 1.0.3 (fixtures/states/oracle-ask-choice,
// -choice-answered, -file-sent, -pictures-sent; Gate A card cases, scripts/lib/cards.mjs).
// Numbers in styles/cards.css.
import {useContext, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode} from 'react'
import {OpenViewer} from './Viewer'
import {TextFile} from './TextFile'
import {useCloseCut} from './closeCut'
import {whenBack} from './pictureFailure'
import {Inline} from './Transcript'
import {toBox} from './toFind'
import {moveFrom, PANEL} from './boxMoves'
import type {Answers, Bubble, Question} from '../chat/useConversation'
import {keepPicks, readPicks} from '../chat/askPicks'

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
// Older drafts have only the name. Every row with that name then looks picked and can clear it.
const marked = (marks: string[] | undefined, group: string | null, i: number) => {
  const mark = group && marks?.find((row) => row.startsWith(group))
  return !mark || mark === `${group}${i}`
}

/** The question in bold, over its choices (oracle-ask-choice: p 142, span 143); its **bold** and `code`
 *  show as in a reply (Transcript.tsx Inline), as do a choice's. With `tag`, the bot's
 *  short label for the question (AskUserQuestion's header, such as "Auth method") as a muted chip
 *  above it (not read on the oracle). */
function Head({question, answered, tag}: {question: string; answered?: boolean; tag?: string | null}) {
  return (
    <div className="qcard-head">
      {tag && <p className="qcard-tag">{tag}</p>}
      <p className={`ask-what qcard-q${answered ? ' answered' : ''}`}>
        <span>
          <Inline text={question} />
        </span>
      </p>
    </div>
  )
}

/** A choice's letter and label (button 146: span 147, span 148 > span 149). */
function Choice({letter, label, note, picked}: {letter: string; label: string; note?: string | null; picked?: boolean}) {
  return (
    <>
      <span className={`ask-letter${picked ? ' picked' : ''}`} aria-hidden="true">{letter}</span>
      <span className="ask-choice-text">
        <span className="ask-label">
          <Inline text={label} inLink />
        </span>
        {note && <span className="ask-note">{note}</span>}
      </span>
    </>
  )
}

/** An answered question: the question dimmed, only the chosen row, its square filled (oracle-choice-answered).
 *  With `picks`, a question where several could be picked: a row for each, in its order (not read on the oracle: the
 *  same card); a row with no letter is words, shown as written.
 *  With `decision`, an Allow or Deny answered: one row, "You allowed: run a command", the first line of
 *  its detail muted under it (not read on the oracle: its ask card leaves once answered). */
export function AnsweredCard({question, header, letter, label, picks, decision, detail}: NonNullable<Bubble['answered']>) {
  if (decision) {
    const said = `You ${decision === 'allow' ? 'allowed' : 'denied'}: ${question}`
    return (
      <div className="qcard decided" role="group" aria-label={said}>
        <section className="qcard-box decided-box">
          <p className="decided-what">{said}</p>
          {detail && <p className="decided-detail">{detail}</p>}
        </section>
      </div>
    )
  }
  return (
    <div className="qcard" role="group" aria-label={question}>
      <section className="qcard-box">
        <Head question={question} tag={header} answered />
        <div className={`qcard-rows${picks ? ' several' : ''}`} role="group" aria-label="Your answer">
          {(picks ?? [{letter, label}]).map((p) => (
            <div className="qcard-row" key={p.label}>
              {p.letter === null ? (
                <span className="ask-choice-text">
                  <span className="ask-label as-written">{p.label}</span>
                </span>
              ) : (
                <Choice letter={p.letter} label={p.label} picked />
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

// The bot's question, its choices lettered. One single-choice question answers on a press, and
// shows the answered form while the answer is on its way; more than one question, or a
// pick-several, is sent with Send once every question has a choice (not read on the oracle:
// the same card, a filled square for each pick). Beside a grey Send, a line counts the questions
// still without a choice (not read on the oracle). Picks not yet sent are kept by session and ask id
// (chat/askPicks.ts) until the conversation confirms the question is closed, even if Send outlives this card.
export function QuestionCard({id, sessionId, bot, questions, locked, onChoose}: {id: string; sessionId: string | undefined; bot: string; questions: Question[]; locked: boolean; onChoose?: (answers: Answers) => void}) {
  const direct = questions.length === 1 && !questions[0].multi
  const hintId = useId()
  const showHint = !direct && !locked
  const group = (q: Question) => questions.filter((x) => x.question === q.question)
  const slots = new Map(questions.filter((q) => group(q).length > 1 || Object.hasOwn(Object.prototype, q.question)).map((q) => {
    let key = JSON.stringify([q.question, q.header, group(q).filter((x) => x.header === q.header).indexOf(q)])
    while (questions.some((x) => x.question === key)) key += '.'
    return [q, key] as const
  }))
  const slot = (q: Question) => slots.get(q) ?? q.question
  const shared = (q: Question, label: string) => q.options.filter((o) => o.label === label).length > 1 ? JSON.stringify([slot(q), label]) : null
  const [picked, setPicked] = useState<Record<string, string[]>>(() => {
    if (direct || typeof window === 'undefined') return {}
    const kept = readPicks(id, sessionId)
    const back: Record<string, string[]> = {}
    for (const q of questions) {
      // An old shared pick belongs here only if no other question could have supplied it.
      const old = (Object.hasOwn(kept, q.question) ? kept[q.question] : []).filter((l) => !group(q).some((x) => x !== q && x.options.some((o) => o.label === l)))
      const ls = (kept[slot(q)] ?? old).filter((l) => q.options.some((o) => o.label === l))
      if (ls.length) back[slot(q)] = q.multi ? ls : ls.slice(0, 1)
      // The empty key holds only marks for restored picks. It is never a question or an answer.
      if (kept['']) q.options.forEach(({label}, i) => {
        const group = shared(q, label)
        if (group && back[slot(q)]?.includes(label) && kept[''].includes(group + i)) (back[''] ??= []).push(group + i)
      })
    }
    return back
  })
  useEffect(() => {
    if (!direct && !locked) keepPicks(id, picked, sessionId)
  }, [direct, id, picked, sessionId, locked])
  const picks = (q: Question, p = picked) => p[slot(q)] ?? []
  const answers = (p: typeof picked): Answers => Object.fromEntries(questions.map((q) => [q.question, group(q).every((x) => x.multi) ? picks(q, p) : picks(q, p)[0]]))
  const missing = questions.filter((q) => !picks(q).length).length
  const conflict = questions.some((q) => group(q).some((x) => x !== q && picks(x).length && picks(q).some((l) => !picks(x).includes(l))))
  const complete = missing === 0
  // Answering removes or disables the button. From the keyboard, return focus to Prompt
  // (or Find when open) first. A tap or mouse click leaves the text fields alone.
  const box = useRef<HTMLDivElement>(null)
  const toPrompt = () => toBox(box.current?.closest('.convo')?.querySelector<HTMLElement>(':scope > .composer-wrap .prompt'))
  // The card as it stood when a choice was pressed: the answered one is drawn in its place and closes from that height.
  const open = useRef<{turn: Element | null; height: number} | null>(null)
  // A close and another ask can land in one render, with the same card key.
  const [shown, setShown] = useState(questions)
  if (questions[0]?.reasked && shown !== questions) {
    setShown(questions)
    setPicked({})
  }
  const send = (returnFocus: boolean) => {
    if (onChoose && returnFocus) toPrompt()
    onChoose?.(answers(picked))
  }
  const press = (q: Question, i: number, returnFocus: boolean) => {
    const {label} = q.options[i]
    if (direct) {
      const card = box.current?.querySelector('.qcard-box')
      if (card) open.current = {turn: card.closest('.turn-ask'), height: card.getBoundingClientRect().height}
      setPicked({[q.question]: [label]})
      if (onChoose && returnFocus) toPrompt()
      return onChoose?.({[q.question]: label})
    }
    setPicked((p) => {
      const had = picks(q, p)
      const group = shared(q, label)
      const next = {...p}
      if (!q.multi) next[slot(q)] = [label]
      else if (!had.includes(label)) next[slot(q)] = [...had, label]
      else if (marked(p[''], group, i)) next[slot(q)] = had.filter((x) => x !== label)
      // Otherwise only the mark moves. Keep the name in its place in the answer.
      const replace = q.multi ? group : had.length ? shared(q, had[0]) : null
      if (replace) next[''] = (p[''] ?? []).filter((row) => !row.startsWith(replace))
      if (group && next[slot(q)].includes(label)) next[''] = [...(next[''] ?? []), group + i]
      return next
    })
  }
  // A choice's letter pressed with the focus in a question presses that choice, as a click does
  // (no modifier, not composing, not held). Prompt is outside the card, so its keys never reach here.
  // Up and Down move the focus to the previous and next choice (no wrap), Home and End to the first
  // and last, when the focus is on one of the question's choices.
  const letterKey = (q: Question) => (e: KeyboardEvent<HTMLFieldSetElement>) => {
    if (locked || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.nativeEvent.isComposing || e.defaultPrevented) return
    const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('.ask-choice')]
    const at = all.indexOf(e.target as HTMLButtonElement)
    const to = at < 0 ? undefined : ({ArrowDown: Math.min(all.length - 1, at + 1), ArrowUp: Math.max(0, at - 1), Home: 0, End: all.length - 1} as Record<string, number>)[e.key]
    if (to !== undefined) {
      e.preventDefault()
      return all[to]?.focus()
    }
    if (q.multi && e.repeat && (e.key === 'Enter' || e.key === ' ')) return e.preventDefault()
    const i = e.key.length === 1 ? LETTERS.indexOf(e.key.toUpperCase()) : -1
    const o = q.options[i]
    if (!o) return
    e.preventDefault()
    if (e.repeat) return
    // A direct answer moves focus to Prompt or Find. The held letter still belongs to this question.
    if (direct && onChoose) {
      const key = e.key
      const still = (k: globalThis.KeyboardEvent) => {
        if (!k.repeat) return window.removeEventListener('keydown', still, true)
        if (k.key !== key) return
        k.preventDefault()
        k.stopPropagation()
      }
      window.addEventListener('keydown', still, true)
    }
    press(q, i, true)
  }
  const chosen = direct && locked ? picked[questions[0].question]?.[0] : undefined
  useLayoutEffect(() => {
    if (chosen && open.current) moveFrom(open.current.turn?.querySelector<HTMLElement>('.qcard-box'), open.current, PANEL)
    open.current = null
  }, [chosen])
  if (chosen) {
    const {question, header} = questions[0]
    if (shared(questions[0], chosen)) return <AnsweredCard question={question} header={header} letter="·" label={chosen} picks={[{letter: null, label: chosen}]} />
    const i = questions[0].options.findIndex((o) => o.label === chosen)
    return <AnsweredCard question={question} header={header} letter={LETTERS[i] ?? '·'} label={chosen} />
  }
  return (
    <div ref={box} className="ask qcard" role="group" aria-label={`${bot} asks you something`}>
      <section className="qcard-box">
        {questions.map((q, index) => (
          <fieldset className="ask-question" key={slot(q)} disabled={locked} aria-label={q.question}
            aria-describedby={showHint ? `${hintId}-${index}` : undefined} onKeyDown={letterKey(q)}>
            <Head question={q.question} tag={q.header} />
            {showHint && <p className="ask-how-many" id={`${hintId}-${index}`}>{q.multi ? 'Choose one or more' : 'Choose one'}</p>}
            <form className="qcard-rows" aria-label={q.question} onSubmit={(e) => e.preventDefault()}>
              {q.options.map((o, i) => {
                const group = shared(q, o.label)
                const on = picks(q).includes(o.label) && marked(picked[''], group, i)
                const note = group ? [o.description, `The bot only gets “${o.label}”. Say which one in your next message.`].filter(Boolean).join(' — ') : o.description
                return (
                  <button type="button" className="ask-choice" key={i} aria-keyshortcuts={LETTERS[i]} aria-pressed={direct ? undefined : on} onClick={(e) => press(q, i, e.detail === 0)}>
                    <Choice letter={LETTERS[i] ?? '·'} label={o.label} note={note} picked={!direct && on} />
                  </button>
                )
              })}
            </form>
          </fieldset>
        ))}
        {!direct && (
          <div className="ask-buttons">
            {!complete && (
              <p className="ask-missing" aria-live="polite">
                {missing === 1 ? '1 question still needs a choice' : `${missing} questions still need a choice`}
              </p>
            )}
            {conflict && <p className="ask-missing" aria-live="polite">Questions with the same wording need the same answer here.</p>}
            <button className="ask-allow" disabled={locked || !complete || conflict} onClick={(e) => send(e.detail === 0)}>
              Send
            </button>
          </div>
        )}
      </section>
    </div>
  )
}

/** A page mark: a sheet with four lines of text on it (oracle-file-sent, span 139 and its four lines). */
export function PageMark() {
  return (
    <span className="page-mark" aria-hidden="true">
      <span className="page-sheet">
        <span className="page-line short" />
        <span className="page-line" />
        <span className="page-line" />
        <span className="page-line short" />
      </span>
    </span>
  )
}

// A number where the stand-in face runs off the oracle's: " (1)" is 1.8 wide over its 4 characters
// (oracle-main-720: 19.9 after the name; " (2)" meets its 23.1 as it is).
const NUMBER_FIT: Record<string, string> = {'(1)': '-0.31px'}

// A kind where the stand-in face runs off the oracle's: ".txt" is 1.5 wide at the name's 0.14px
// (22.4 over oracle-file-waiting's 20.9; -0.2px meets it). It holds for ".txt" alone: any other kind
// a user sends is drawn at the name's tracking, unfitted.
const KIND_FIT: Record<string, string> = {'.txt': '-0.2px'}

/** The name, its kind kept apart so a long name loses its middle, not its ending (span 148 and 149);
 *  the number that tells two files of the same name apart ("(2)", fileNumbers.ts) follows it.
 *  `close`: a name cut short has no hole between its dots and its kind (closeCut.ts). */
export function FileName({name, close = false}: {name: string; close?: boolean}) {
  const [, stem, number] = /^(.*?)(?: (\(\d+\)))?$/.exec(name) ?? [name, name]
  const dot = stem.lastIndexOf('.')
  const [base, ext] = dot > 0 ? [stem.slice(0, dot), stem.slice(dot)] : [stem, '']
  const cut = useCloseCut(close, name)
  return (
    <p className="file-name">
      <span className="file-label" style={number && NUMBER_FIT[number] ? {letterSpacing: NUMBER_FIT[number]} : undefined}>
        <bdi>
          <span ref={cut} className="file-base">{base}</span>
          {ext && <span className="file-ext" style={KIND_FIT[ext] ? {letterSpacing: KIND_FIT[ext]} : undefined}>{ext}</span>}
        </bdi>
        {number && `\u00a0${number}`}
      </span>
    </p>
  )
}

/** Whether a file is a PDF, by its name, numbered ("(2)") or not: that one opens in a new tab, any other in the text reader.
 *  Asked by its card here and by its row in the Library (Details.tsx), so the two open a file the same way. */
export const isPdf = (name: string) => /\.pdf$/i.test(/^(.*?)(?: \(\d+\))?$/.exec(name)?.[1] ?? name)

/** A text file or PDF sent with a message: a card with a page mark, the name and the size, above its
 *  bubble (oracle-file-sent, article 131: 300 x 72, radius 22, on rgb 37). `href`: the file at our route.
 *  A PDF opens there in a new tab with no opener, where the route's headers make it a download; any
 *  other file opens in the text reader over the conversation (TextFile.tsx), and the focus comes back
 *  here when it closes. A held key opens it once, as a button does. A gate scene's card has none and stays disabled. */
export function FileCard({name, size, href = null}: {name: string; size: string; href?: string | null}) {
  const [reading, setReading] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const open = href ? () => (isPdf(name) ? window.open(href, '_blank', 'noopener,noreferrer') : setReading(true)) : undefined
  return (
    <>
      <div
        ref={card}
        className="file-card"
        role="button"
        aria-label={`Open ${name}`}
        aria-disabled={open ? undefined : 'true'}
        tabIndex={open ? 0 : undefined}
        onClick={open}
        onKeyDown={open ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), e.repeat || open()) : undefined}
      >
        <section className="file-box">
          <div className="file-body">
            <PageMark />
            <div className="file-text">
              <FileName name={name} close={!!href} />
              <p className="file-size">{size}</p>
            </div>
            <div className="file-actions" />
          </div>
        </section>
      </div>
      {reading && href && <TextFile name={name} size={size} href={href} from={card.current} onClose={() => setReading(false)} />}
    </>
  )
}

const MAX_TILES = 3

/** A tile's picture. One that could not be loaded has a picture's mark over its empty square; a press on the tile says why (Viewer.tsx).
 *  Once the viewer has it, by Try again or as it opens, the tile shows it by the address it came by; a tile that is well waits for nothing. */
function TilePicture({src, own}: {src: string; own: boolean}) {
  const [lost, setLost] = useState<string | null>(null)
  const [back, setBack] = useState<{of: string; as: string; n: number} | null>(null)
  const gone = lost === src, its = back?.of === src ? back : null
  useEffect(() => {
    if (!gone) return
    return whenBack(src, (as) => {
      setBack((was) => ({of: src, as, n: (was?.n ?? 0) + 1}))
      setLost(null)
    })
  }, [gone, src])
  return (
    <>
      {/* A new <img> for each time it is back: the one that failed would not ask for the same address again. */}
      <img key={its?.n ?? 0} src={its?.as ?? src} alt="" loading={own ? 'eager' : 'lazy'} decoding={own ? 'sync' : undefined} onError={() => setLost(src)} />
      {gone && (
        <span className="tile-broken" aria-hidden="true">
          <svg className="icon" viewBox="0 0 16 16">
            <path d="M1.6 3.2h12.8v9.6H1.6zM2 11.4l3.4-3.3 2.9 2.8 2.2-2.1 3.5 3.2M2 1l12 14" />
          </svg>
        </span>
      )}
    </>
  )
}

/** A message's pictures: square tiles in a row above its bubble, three at most; past three the third
 *  is dimmed and says how many more (oracle-pictures-sent, article 128: 156 squares 6 apart, "+3" for five).
 *  A press opens the picture viewer (Viewer.tsx) at the tile's picture; the +N tile opens the first
 *  picture it stands for, the third (oracle-picture-viewer-rest: "3 / 5"). Each tile keeps the oracle's
 *  label and tells a screen reader its picture's name and place, "red.png, 1 of 5". `names`: each picture's
 *  name as sent, in the order of `ids`; `kinds`: each one's media type, where known. */
// `srcs`: the page's own copies, drawn in place of the stored ones. `still`: they are not stored yet, so none can be opened.
// `actions`: the message's own actions, beside the row; `own`: a tile's, inside it (MessageActions.tsx, the live page only).
export function PictureTiles({ids, names = [], kinds, picture, srcs, still, actions, own}: {ids: string[]; names?: string[]; kinds?: string[]; srcs?: (string | undefined)[]; still?: boolean; picture?: (id: string) => string | null; actions?: ReactNode; own?: (n: number) => ReactNode}) {
  const view = useContext(OpenViewer)
  const shown = ids.slice(0, MAX_TILES)
  const more = ids.length - MAX_TILES + 1
  return (
    <div className="picture-tiles">
      {shown.map((id, i) => {
        const rest = i === MAX_TILES - 1 && ids.length > MAX_TILES
        const src = srcs?.[i] ?? picture?.(id)
        return (
          <div className="tile" key={i}>
            <button className="tile-open" aria-label={rest ? `Open the remaining ${more} images full screen` : 'Open image full screen'} aria-description={[names[i], `${i + 1} of ${ids.length}`].filter(Boolean).join(', ')} aria-disabled={still || undefined} onClick={src && view && picture && !still ? (e) => view({ids, names, kinds, at: i, picture, from: e.currentTarget}) : undefined}>
              {src && <TilePicture src={src} own={!!srcs?.[i]} />}
            </button>
            {rest && <span className="tile-more" aria-hidden="true">+{more}</span>}
            {own?.(i)}
          </div>
        )
      })}
      {actions}
    </div>
  )
}

// A gate scene's pictures: plain squares of colour (O2: no picture from the capture is kept), 256
// square as the captured ones draw in the viewer (oracle-picture-viewer 317). Named by their colour:
// the viewer captures show the second as green.png and the third as blue.png.
const COLOURS = [['#b33', 'red'], ['#3a3', 'green'], ['#33b', 'blue'], ['#bb3', 'yellow'], ['#838', 'purple']]
export const scenePicture = (id: string) => {
  const n = Number(id.split(':')[1] ?? 0)
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 8 8"><rect width="8" height="8" fill="${COLOURS[n % COLOURS.length][0]}"/></svg>`)}`
}
export const scenePictureName = (n: number) => `${COLOURS[n % COLOURS.length][1]}.png`

/** A change to a file, as the Allow/Deny ask shows it: each edit in turn, its old text's lines
 *  marked - on a red wash, then its new text's lines marked + on a green wash (transcript.css),
 *  in the ask's own 220-high scrolling box. Empty text has no lines. */
export function AskDiff({diff}: {diff: {old: string; new: string}[]}) {
  const lines = (v: string) => (v === '' ? [] : v.split('\n'))
  const row = (kind: 'del' | 'add', line: string, j: number) => (
    <div key={`${kind}-${j}`} className={`diff-line diff-${kind}`}>
      <span className="diff-mark">{kind === 'del' ? '-' : '+'}</span>
      {line}
    </div>
  )
  return (
    <div className="ask-detail ask-diff">
      {diff.map((d, i) => (
        <div key={i} className="diff-edit">
          {lines(d.old).map((l, j) => row('del', l, j))}
          {lines(d.new).map((l, j) => row('add', l, j))}
        </div>
      ))}
    </div>
  )
}
