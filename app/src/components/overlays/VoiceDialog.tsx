// The Voice window on Grok Bot 1.11.1 (decision 0014): the one place for the speed, the voices and the
// language, 300 x 425.5, its foot 4 pt above the Voice row's button and right edges aligned. From the top:
//   Speed      a slider with seven stops, filled up to its thumb, and its value ("1.0x")
//   voices     a grid, two to a row, scrolling inside 322 pt; it opens with the picked voice's row 96
//              under its top, clamped at both ends (OPEN_AT below); each bot's picture is on the voice it uses
//   Language   a row whose value opens the list (Pickers.tsx) over the window
// A line closes Speed off from the voices and the voices from Language. It opens and closes at once.
// The places are 1.3.0's captures (fixtures/states/oracle-voice-picker.json, -start and -end) with the
// list's voice-row laid over them (scripts/lib/grok-1.11.1.mjs); lines, stops and icons are read from pictures.
//
// The voice-picker trace (fixtures/oracle-1.2.3/traces/2026-11-19-voice-picker.json): focus opens on
// the chosen voice; a pick changes the row at once ("Helios 1.0x") and leaves the dialog open; the
// slider is a range 0..15 in steps of 0.1x (data.ts SPEED). The voices answer a radio group's keys:
// Right and Left the next and previous voice (round the ends), Down and Up a row (two to a row,
// stopping at the ends), Home and End the first and last, letters the voice they begin (typeahead),
// each picking as a click does; only the checked voice is a Tab stop. Not
// traced, so not built: the value's rolling digits (the old digit stays at opacity 0, which no Gate A case can see).
import {useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent} from 'react'
import {Icon} from '../Composer'
import {FacePicture, PICK_CHEVRON, fit, type Pictured} from '../parts'
import {systemVoice, voiceLines, voicesReady, type VoiceLine} from '../../chat/speak'
import {needStream} from '../../chat/stream-room'
import {useHidden} from '../../chat/hidden'
import {arrange, useRailOrder} from '../../chat/railOrder'
import {homes} from '../../chat/voice'
import {LanguagePicker, useRowFoot} from './Pickers'
import {SPEED, SPEED_STOPS, languageTags, speedText, voices} from './data'

// The thumb is 20 wide; its left runs 0 .. track - 20 as the step runs 0 .. 15.
const THUMB = 20
const clamp = (step: number) => Math.min(SPEED.max, Math.max(SPEED.min, Math.round(step)))
// On open the grid scrolls the picked card's row to 96 under its top, clamped to 0 .. its most:
// scrollTop = clamp(row x 92 - 96, 0, 964). Measured on Grok 1.3.0 with five picks
// (task-5ead377f77510a2d, 2026-11-29): Altair row 0 -> 0; Aurora row 1 -> 0 (clamped, card at 92);
// Helix row 5 -> 364 and Liora row 7 -> 548 (card at 96 both); Zenith row 13 -> 964 (the most, card
// at 232). Not a centring, which would put the card at 119 (1.2.3's open, task-2fc2ce2fe6b03d54).
const OPEN_AT = 96

// A preview is spoken by the computer's own speech voice (N4), by the rule voice chat uses
// (chat/speak.ts systemVoice), waiting for Chrome's first voiceschanged (voicesReady).
const speech = () => (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) || null

// Play greets in the open bot's language (its tag's first part), with that language's voice;
// Auto-detect, or a language not here, greets in English.
const greetings: Record<string, (name: string) => string> = {
  en: (n) => `Hi, I'm ${n}.`,
  ar: (n) => `مرحبا، أنا ${n}.`,
  bn: (n) => `নমস্কার, আমি ${n}।`,
  ca: (n) => `Hola, sóc ${n}.`,
  zh: (n) => `你好，我是${n}。`,
  da: (n) => `Hej, jeg er ${n}.`,
  nl: (n) => `Hallo, ik ben ${n}.`,
  fi: (n) => `Hei, olen ${n}.`,
  fr: (n) => `Bonjour, je suis ${n}.`,
  de: (n) => `Hallo, ich bin ${n}.`,
  hi: (n) => `नमस्ते, मैं ${n} हूँ।`,
  hu: (n) => `Szia, ${n} vagyok.`,
  id: (n) => `Halo, saya ${n}.`,
  it: (n) => `Ciao, sono ${n}.`,
  ja: (n) => `こんにちは、${n}です。`,
  ko: (n) => `안녕하세요, 저는 ${n}입니다.`,
  nb: (n) => `Hei, jeg er ${n}.`,
  pl: (n) => `Cześć, jestem ${n}.`,
  pt: (n) => `Olá, eu sou ${n}.`,
  ru: (n) => `Привет, я ${n}.`,
  es: (n) => `Hola, soy ${n}.`,
  sv: (n) => `Hej, jag är ${n}.`,
  th: (n) => `สวัสดี ฉันชื่อ ${n}`,
  tr: (n) => `Merhaba, ben ${n}.`,
  vi: (n) => `Xin chào, tôi là ${n}.`,
}

// The pictures on a card stand side by side, the open bot's first, then the rail's order: four beside Play,
// or three and the number of the rest. 1.11.1's picture shows one bot to a card (the main bot's on Liora,
// the open one's on Helix, both in the same place), so more than one to a card is ours.
const FACES = 4

type Named = Pictured & {id: string; name: string}

type Props = {
  picked?: string
  speed?: number
  /** The open bot's Voice chat language (data.ts languages): the Language row's value, and Play greets in it. */
  language?: string
  /** The open bot, whose picture is on the picked voice. */
  bot?: Pictured & {id?: string}
  /** Every bot: each one's picture is on the voice it uses. */
  bots?: Named[]
  /** The Language list is open. */
  list?: boolean
  /** A voice picked: the row takes it. */
  onPick?: (voice: string) => void
  /** The slider moved: the row takes the new speed. */
  onSpeed?: (speed: number) => void
  /** A language picked in the list. */
  onLanguage?: (language: string) => void
  /** Language pressed, or its list left: open it, or close it. */
  onList?: () => void
  /** Its row was scrolled out of sight. */
  onGone?: () => void
}

export function VoiceDialog({picked = 'Helix', speed: startSpeed = 1, language, bot, bots = [], list = false, onPick, onSpeed, onLanguage, onList, onGone}: Props) {
  const [voice, setVoice] = useState(picked)
  const [speed, setSpeed] = useState(startSpeed)
  // The other bots, in the rail's order, and the voice each is on (chat/voice.ts homes), read after the window is
  // up, which does not wait for it. A bot hidden from the rail is not shown. The open bot's own picture is with the
  // ring, on the pick, also when its save was refused (chat/voice-again.ts says so).
  const hidden = useHidden()
  const kept = useSyncExternalStore(homes.subscribe, homes.now, homes.now)
  const order = useRailOrder()
  const rest = [...bots.filter((b) => b.main), ...arrange(bots.filter((b) => !b.main), order)].filter((b) => b.id !== bot?.id && !hidden.includes(b.id))
  const ids = rest.map((b) => b.id).join()
  useEffect(() => homes.watch(ids.split(',')), [ids])
  const others = (name: string) => rest.filter((b) => kept[b.id] === name)
  const grid = useRef<HTMLDivElement>(null)
  // Its foot 4 above the Voice row's button wherever that row is now (after Hide on Suggested too).
  const root = useRowFoot<HTMLDivElement>('[data-picker=voice-picker]', onGone)
  // The Language list over the window. Opened by a person it takes the focus on its picked row; closed, the
  // focus goes back to Language, unless what closed it was a press on something else in the window.
  const box = useRef<HTMLButtonElement>(null)
  const turned = useRef(false)
  const listId = useId()
  const turn = () => {
    turned.current = true
    onList?.()
  }
  useEffect(() => {
    if (!turned.current) return
    turned.current = false
    if (list) root.current?.querySelector<HTMLElement>('[role=option][aria-selected=true]')?.focus()
    else if (!root.current?.contains(document.activeElement)) box.current?.focus()
  }, [list])
  // Escape leaves the list first and is taken, so the window stays (index.tsx skips a taken one).
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!list || e.key !== 'Escape' || e.nativeEvent.isComposing) return
    e.preventDefault()
    turn()
  }
  // The preview speaking now: its name (the button shows pressed) and its utterance.
  const [playing, setPlaying] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  useLayoutEffect(() => playing ? needStream() : undefined, [playing])
  // A browser that cannot speak: each Play is off and says so, read after mount (not on the server).
  const [mute, setMute] = useState(false)
  useEffect(() => setMute(!speech() || typeof SpeechSynthesisUtterance === 'undefined'), [])
  const said = useRef<SpeechSynthesisUtterance | null>(null)
  const stop = () => {
    said.current = null
    setPlaying(null)
    speech()?.cancel()
  }
  // Closing the dialog stops a preview.
  useEffect(
    () => () => {
      if (!said.current) return
      said.current = null
      speech()?.cancel()
    },
    [],
  )
  // `again` says the same preview once more (a speed change) where a press on it would stop it.
  const play = (name: string, again = false) => {
    setFailed(null)
    const s = speech()
    if (!s || typeof SpeechSynthesisUtterance === 'undefined') return
    if (playing === name && !again) return stop()
    said.current = null // cancel can call the previous utterance back synchronously
    s.cancel()
    const tag = language ? languageTags[language] : undefined
    const u = new SpeechSynthesisUtterance((greetings[tag?.split('-')[0] ?? ''] ?? greetings.en)(name))
    u.rate = speed
    if (tag) u.lang = tag
    const finish = (failure: boolean) => {
      if (said.current !== u) return
      said.current = null
      setPlaying(null)
      if (failure) setFailed(name)
    }
    u.onend = () => finish(false)
    u.onerror = (e) => finish(e.error !== 'canceled' && e.error !== 'interrupted')
    said.current = u
    setPlaying(name)
    const say = () => {
      if (said.current !== u) return
      const v = systemVoice(s, name, tag)
      if (v) u.voice = v
      try {
        s.speak(u)
      } catch {
        finish(true)
      }
    }
    if (s.getVoices().length) say()
    else void voicesReady(s).then(say)
  }
  // A speed change while a preview plays says it again at the new speed once the slider settles
  // (250 ms with no further move); the button stays pressed. With nothing playing the slider only moves.
  useEffect(() => {
    const u = said.current
    const name = playing
    if (!u || !name) return
    const t = setTimeout(() => {
      if (said.current === u) play(name, true)
    }, 250)
    return () => clearTimeout(t)
  }, [speed])
  // Each card's hint (its title): the system voice its name is spoken with here (systemVoice, the rule
  // Play and voice chat use), read once the voices are listed and again on each voiceschanged. A name
  // on the same system voice as an earlier one says 'sounds like <that name>'. No speechSynthesis, or no
  // voices yet: no hint. A hint, not a third line: the cards hold a name and two words, as the oracle's
  // do. The rule itself is chat/speak.ts voiceLines.
  const [system, setSystem] = useState<Record<string, VoiceLine>>({})
  useEffect(() => {
    const s = speech()
    if (!s) return
    const tag = language ? languageTags[language] : undefined
    const read = () => setSystem(voiceLines(s, tag))
    read()
    s.addEventListener?.('voiceschanged', read)
    return () => s.removeEventListener?.('voiceschanged', read)
  }, [language])
  // Open with the picked voice's row OPEN_AT under the grid's top, clamped at both ends.
  useLayoutEffect(() => {
    const g = grid.current
    const card = g?.querySelector<HTMLElement>('[role=radio][aria-checked=true]')?.parentElement
    if (g && card) g.scrollTop = Math.min(g.scrollHeight - g.clientHeight, Math.max(0, card.offsetTop - OPEN_AT))
  }, [])
  const pick = (name: string) => {
    setFailed(null)
    setVoice(name)
    if (name !== voice) onPick?.(name)
  }
  // Arrows on a voice move to and pick the next one, as a radio group's do; Home and End the first
  // and last voice. Letters typed within 500 ms make one prefix, as the menus' typeahead (index.tsx):
  // a first letter (or the same letter again) finds the next voice after the focused one, a run
  // from the focused one, round the end. Each picks as a click does.
  const moves: Record<string, number> = {ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2}
  const typed = useRef({text: '', at: 0})
  const onArrow = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = voices.findIndex(([n]) => n === (e.target as Element).closest('[role=radio]')?.querySelector('.voice-name')?.textContent)
    if (at < 0 || e.altKey || e.metaKey || e.ctrlKey || e.nativeEvent.isComposing) return
    let to: number | undefined
    const d = moves[e.key]
    if (e.key.length === 1 && e.key !== ' ') {
      const now = Date.now()
      const prev = typed.current
      const run = now - prev.at < 500 ? prev.text + e.key.toLowerCase() : e.key.toLowerCase()
      typed.current = {text: run, at: now}
      const find = (prefix: string, from: number) => {
        for (let i = 0; i < voices.length; i++) {
          const j = (from + i) % voices.length
          if (voices[j][0].toLowerCase().startsWith(prefix)) return j
        }
        return undefined
      }
      const same = [...run].every((c) => c === run[0])
      to = run.length > 1 ? (find(run, at) ?? (same ? find(run[0], at + 1) : undefined)) : find(run, at + 1)
    } else if (e.shiftKey) return
    else if (e.key === 'Home') to = 0
    else if (e.key === 'End') to = voices.length - 1
    else if (d) to = Math.abs(d) === 1 ? (at + d + voices.length) % voices.length : at + d
    else return
    e.preventDefault()
    if (to === undefined || to < 0 || to >= voices.length) return
    pick(voices[to][0])
    grid.current?.querySelectorAll<HTMLElement>('[role=radio]')[to]?.focus()
  }
  const setTo = (step: number) => {
    const next = SPEED.at(clamp(step))
    if (next === speed) return
    setSpeed(next)
    onSpeed?.(next)
  }
  const warning = !mute && failed
  // Give the notice room from the scrolling grid, keeping Speed and Language in place (voice.css).
  const room = warning ? {
    display: 'grid', height: 'min(425.5px, var(--foot) - 8px)', overflowY: 'auto' as const,
    gridTemplateRows: 'auto minmax(84px, 1fr) auto auto',
  } : undefined
  return (
    <div ref={root} role="presentation" className="pop voice-picker" onKeyDown={onKeyDown}>
      <div role="dialog" aria-label="Voice" className="voice-dialog" style={room} onClick={(e) => list && !box.current?.contains(e.target as Node) && turn()}>
        <div className="speed">
          <span className="speed-label" style={fit('Speed')}>
            Speed
          </span>
          <Slider speed={speed} onChange={setTo} />
          <span className="speed-value">
            <span>
              {[...speedText(speed)].map((c, i) => (
                <span key={i}>
                  <span>{c}</span>
                </span>
              ))}
            </span>
          </span>
        </div>
        <div ref={grid} role="radiogroup" aria-label="Voice" className="voice-grid" style={warning ? {height: 'auto'} : undefined} onKeyDown={onArrow}>
          {voices.map(([name, line]) => (
            <div key={name} className="voice">
              <button
                role="radio"
                aria-checked={name === voice}
                tabIndex={name === voice ? 0 : -1}
                className="voice-card"
                title={system[name] && (system[name].like ? `sounds like ${system[name].like}` : system[name].voice)}
                onClick={() => pick(name)}
              >
                <span className="voice-name">{name}</span>
                <span className="voice-line">{line}</span>
              </button>
              <div className="voice-top">
                {name === voice && (
                  <span className="voice-mark" aria-hidden="true">
                    <FacePicture size={16} {...bot} />
                  </span>
                )}
                <Others bots={others(name)} room={name === voice ? FACES - 1 : FACES} />
                <button
                  aria-label={`Play the ${name} preview`}
                  aria-pressed={playing === name || undefined}
                  aria-disabled={mute || undefined}
                  aria-description={mute ? 'Reading aloud is not available here: this browser has no speech' : undefined}
                  className="play"
                  onClick={() => play(name)}
                >
                  <span>
                    <Icon d={playing === name ? 'M4.5 4.5h7v7h-7z' : 'M3.4 1.9v12l11-6z'} />
                  </span>
                </button>
              </div>
            </div>
          ))}
        </div>
        <div role="status" style={{textAlign: 'center', lineHeight: 1.4}}>
          {warning && `Can't play ${failed}. Try again.`}
        </div>
        <div className="pick voice-language">
          <span className="pick-label">
            <span>Language</span>
          </span>
          <button
            ref={box}
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={list}
            aria-controls={list ? listId : undefined}
            aria-label="Language"
            className="pick-value"
            onClick={turn}
            onKeyDown={(e) => {
              // Down arrow (or Alt+Down) opens the list as a click does.
              if (list || e.key !== 'ArrowDown' || e.nativeEvent.isComposing || e.metaKey || e.ctrlKey || e.shiftKey) return
              e.preventDefault()
              turn()
            }}
          >
            <span className="pick-text">
              <span>{language ?? 'Auto-detect'}</span>
            </span>
            <Icon d={PICK_CHEVRON} />
          </button>
        </div>
      </div>
      {list && (
        <LanguagePicker
          id={listId}
          picked={language}
          onPick={(l) => {
            if (l !== language) onLanguage?.(l)
            turn()
          }}
        />
      )}
    </div>
  )
}

// The other bots on a voice. Read aloud as one short line: their names while each has a picture here, else how many.
function Others({bots, room}: {bots: Named[]; room: number}) {
  if (!bots.length) return null
  const drawn = bots.length > room ? bots.slice(0, room - 1) : bots
  const rest = bots.length - drawn.length
  return (
    <span className="voice-others" role="img" aria-label={`Used by ${rest ? `${bots.length} other bots` : bots.map((b) => b.name).join(', ')}`}>
      {drawn.map((b) => (
        <FacePicture key={b.id} size={16} shape={b.shape} colour={b.colour} main={b.main} />
      ))}
      {rest > 0 && <span className="voice-more">+{rest}</span>}
    </span>
  )
}

// The slider: a track (4% wash) with seven stops, filled in blue up to the thumb's right edge, and a 20 pt
// thumb, a 16 pt disc with 2 pt of the fill showing round it, holding the range input itself (input 16 x 16, labelled Speed). Keys go to the input
// (arrows step it); a press or drag on the track moves the thumb under the pointer. A double-click on
// the track or thumb, or 0 on the input, puts the speed back to 1.0x.
// `onChange` hears a step (0..15).
function Slider({speed, onChange}: {speed: number; onChange: (step: number) => void}) {
  const track = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const value = SPEED.step(speed)
  const frac = (value - SPEED.min) / (SPEED.max - SPEED.min)
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const r = track.current?.getBoundingClientRect()
    if (!r) return
    const f = Math.min(1, Math.max(0, (e.clientX - r.left - THUMB / 2) / (r.width - THUMB)))
    onChange(SPEED.min + f * (SPEED.max - SPEED.min))
  }
  return (
    <div role="group" className="slider">
      <div
        ref={track}
        className="slider-track"
        onPointerDown={(e) => {
          e.preventDefault()
          e.currentTarget.setPointerCapture(e.pointerId)
          input.current?.focus()
          at(e)
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && at(e)}
        onDoubleClick={() => onChange(SPEED.step(1))}
      >
        <div className="slider-wash">
          <span className="slider-fill" style={{width: `calc((100% - ${THUMB}px) * ${frac} + ${THUMB}px)`}} />
          {Array.from({length: SPEED_STOPS}, (_, i) => i / (SPEED_STOPS - 1)).map((at) => (
            <span key={at} className="slider-stop" data-past={at <= frac || undefined} style={{left: `calc((100% - ${THUMB}px) * ${at} + ${THUMB / 2}px)`}} />
          ))}
        </div>
        <div className="slider-thumb" style={{left: `calc((100% - ${THUMB}px) * ${frac})`}}>
          <input
            ref={input}
            type="range"
            aria-label="Speed"
            aria-valuetext={speedText(speed)}
            min={SPEED.min}
            max={SPEED.max}
            step={1}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            onKeyDown={(e) => {
              if (e.key !== '0' || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
              e.preventDefault()
              onChange(SPEED.step(1))
            }}
          />
        </div>
      </div>
    </div>
  )
}
