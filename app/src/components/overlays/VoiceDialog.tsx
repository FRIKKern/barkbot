// The Voice picker on Grok Bot 1.3.0 (decision 0011): a dialog, 300 wide, its foot 4 pt above the
// Voice row's button and right edges aligned (fixtures/states/oracle-voice-picker.json). The Speed
// slider runs along its top; under it a grid of voices, two to a row, scrolls inside 322 pt and
// opens with the picked voice's row 96 under the grid's top, clamped at both ends (OPEN_AT below).
// Every other number is read from that capture, -start and -end.
//
// The voice-picker trace (fixtures/oracle-1.2.3/traces/2026-11-19-voice-picker.json): focus opens on
// the chosen voice; a pick changes the row at once ("Helios 1.0x") and leaves the dialog open; the
// slider is a range 0..15 in steps of 0.1x (data.ts SPEED). The voices answer a radio group's keys:
// Right and Left the next and previous voice (round the ends), Down and Up a row (two to a row,
// stopping at the ends), Home and End the first and last, letters the voice they begin (typeahead),
// each picking as a click does; only the checked voice is a Tab stop. Not
// traced, so not built: the look of the slider's focus ring (the browser's own stands in), and the value's rolling digits (the old digit stays
// at opacity 0, which no Gate A case can see).
import {useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent} from 'react'
import {Icon} from '../Composer'
import {fit} from '../parts'
import {systemVoice, voicesReady} from '../../chat/speak'
import {useRowFoot} from './Pickers'
import {SPEED, languageTags, markedVoices, speedText, voices} from './data'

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
  pl: (n) => `Cześć, jestem ${n}.`,
  pt: (n) => `Olá, eu sou ${n}.`,
  ru: (n) => `Привет, я ${n}.`,
  es: (n) => `Hola, soy ${n}.`,
  sv: (n) => `Hej, jag är ${n}.`,
  th: (n) => `สวัสดี ฉันชื่อ ${n}`,
  tr: (n) => `Merhaba, ben ${n}.`,
  vi: (n) => `Xin chào, tôi là ${n}.`,
}

type Props = {
  picked?: string
  speed?: number
  /** The open bot's Voice chat language (data.ts languages): Play greets in it. */
  language?: string
  /** A voice picked: the row takes it. */
  onPick?: (voice: string) => void
  /** The slider moved: the row takes the new speed. */
  onSpeed?: (speed: number) => void
}

export function VoiceDialog({picked = 'Helix', speed: startSpeed = 1, language, onPick, onSpeed}: Props) {
  const [voice, setVoice] = useState(picked)
  const [speed, setSpeed] = useState(startSpeed)
  // A pick whose save failed puts the card back while the dialog is open (chat/voice-again.ts): the
  // picked voice and the slider follow the card, so the dialog never shows a pick that was not kept.
  useEffect(() => setVoice(picked), [picked])
  useEffect(() => setSpeed(startSpeed), [startSpeed])
  const grid = useRef<HTMLDivElement>(null)
  // Its foot 4 above the Voice row's button wherever that row is now (after Hide on Suggested too).
  const root = useRowFoot<HTMLDivElement>('[data-picker=voice-picker]', true)
  // The preview speaking now: its name (the button shows pressed) and its utterance.
  const [playing, setPlaying] = useState<string | null>(null)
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
    const s = speech()
    if (!s || typeof SpeechSynthesisUtterance === 'undefined') return
    if (playing === name && !again) return stop()
    s.cancel()
    const tag = language ? languageTags[language] : undefined
    const u = new SpeechSynthesisUtterance((greetings[tag?.split('-')[0] ?? ''] ?? greetings.en)(name))
    u.rate = speed
    if (tag) u.lang = tag
    u.onend = u.onerror = () => {
      if (said.current !== u) return
      said.current = null
      setPlaying(null)
    }
    said.current = u
    setPlaying(name)
    const say = () => {
      if (said.current !== u) return
      const v = systemVoice(s, name, tag)
      if (v) u.voice = v
      s.speak(u)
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
  // Under each card's line, the system voice its name is spoken with here (systemVoice, the rule
  // Play and voice chat use), read once the voices are listed and again on each voiceschanged. A name
  // on the same system voice as an earlier one reads 'sounds like <that name>' and is dimmed. No
  // speechSynthesis, or no voices yet: no line, the cards as captured.
  const [system, setSystem] = useState<Record<string, {voice: string; like?: string}>>({})
  useEffect(() => {
    const s = speech()
    if (!s) return
    const tag = language ? languageTags[language] : undefined
    const read = () => {
      const next: Record<string, {voice: string; like?: string}> = {}
      // Keyed by voiceURI: Chrome may hand out new voice objects on each getVoices.
      const first = new Map<string, string>()
      try {
        for (const [name] of voices) {
          const v = systemVoice(s, name, tag)
          if (!v) continue
          const key = v.voiceURI || `${v.name} ${v.lang}`
          next[name] = {voice: v.lang ? `${v.name} · ${v.lang}` : v.name, like: first.get(key)}
          if (!first.has(key)) first.set(key, name)
        }
      } catch {}
      setSystem(next)
    }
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
  return (
    <div ref={root} role="presentation" className="pop voice-picker">
      <div role="dialog" aria-label="Voice" className="voice-dialog">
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
        <div ref={grid} role="radiogroup" aria-label="Voice" className="voice-grid" onKeyDown={onArrow}>
          {voices.map(([name, line]) => (
            <div key={name} className="voice">
              <button
                role="radio"
                aria-checked={name === voice}
                tabIndex={name === voice ? 0 : -1}
                className="voice-card"
                onClick={() => pick(name)}
              >
                <span className="voice-name">{name}</span>
                <span className="voice-line">{line}</span>
                {system[name] && (
                  <span className="voice-system" data-alike={system[name].like ? true : undefined} title={system[name].voice}>
                    {system[name].like ? `sounds like ${system[name].like}` : system[name].voice}
                  </span>
                )}
              </button>
              <div className="voice-top">
                {markedVoices.has(name) && <span className="voice-mark" role="img" aria-hidden="true" />}
                <button
                  aria-label={`Play the ${name} preview`}
                  aria-pressed={playing === name || undefined}
                  aria-disabled={mute || undefined}
                  aria-description={mute ? 'Reading aloud is not available here: this browser has no speech' : undefined}
                  className="play"
                  onClick={() => play(name)}
                >
                  <span>
                    <Icon d={playing === name ? 'M4.5 4.5h7v7h-7z' : 'M5.5 3.5v9l7-4.5z'} />
                  </span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// The slider: a track (4% wash) filled in blue up to the thumb's right edge, and a 20 pt thumb with
// a 2 pt ring holding the range input itself (input 16 x 16, labelled Speed). Keys go to the input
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
