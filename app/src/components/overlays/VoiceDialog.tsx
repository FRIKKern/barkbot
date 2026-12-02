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
// stopping at the ends), each picking as a click does; only the checked voice is a Tab stop. Not
// traced, so not built: the look of the slider's focus ring (the browser's own stands in), and the value's rolling digits (the old digit stays
// at opacity 0, which no Gate A case can see).
import {useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent} from 'react'
import {Icon} from '../Composer'
import {fit} from '../parts'
import {systemVoice, voicesReady} from '../../chat/speak'
import {SPEED, markedVoices, speedText, voices} from './data'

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

type Props = {
  picked?: string
  speed?: number
  /** A voice picked: the row takes it. */
  onPick?: (voice: string) => void
  /** The slider moved: the row takes the new speed. */
  onSpeed?: (speed: number) => void
}

export function VoiceDialog({picked = 'Helix', speed: startSpeed = 1, onPick, onSpeed}: Props) {
  const [voice, setVoice] = useState(picked)
  const [speed, setSpeed] = useState(startSpeed)
  const grid = useRef<HTMLDivElement>(null)
  // The preview speaking now: its name (the button shows pressed) and its utterance.
  const [playing, setPlaying] = useState<string | null>(null)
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
  // Under each card's line, the system voice its name is spoken with here (systemVoice); a name that
  // lands on the same system voice as an earlier one says so instead, dimmed. No speech synthesis or
  // no voices: no line, the cards as captured.
  const [heard, setHeard] = useState<Record<string, {voice: string; like?: string}> | null>(null)
  useEffect(() => {
    const s = speech()
    if (!s) return
    let gone = false
    const read = () => {
      if (gone || !s.getVoices().length) return
      const first = new Map<string, string>()
      const next: Record<string, {voice: string; like?: string}> = {}
      for (const [name] of voices) {
        const v = systemVoice(s, name)
        if (!v) continue
        const key = v.voiceURI || v.name
        next[name] = {voice: `${v.name} · ${v.lang}`, like: first.get(key)}
        if (!first.has(key)) first.set(key, name)
      }
      setHeard(Object.keys(next).length ? next : null)
    }
    if (s.getVoices().length) read()
    else void voicesReady(s).then(read)
    return () => {
      gone = true
    }
  }, [])
  // `again` says the same preview once more (a speed change) where a press on it would stop it.
  const play = (name: string, again = false) => {
    const s = speech()
    if (!s || typeof SpeechSynthesisUtterance === 'undefined') return
    if (playing === name && !again) return stop()
    s.cancel()
    const u = new SpeechSynthesisUtterance(`Hi, I'm ${name}.`)
    u.rate = speed
    u.onend = u.onerror = () => {
      if (said.current !== u) return
      said.current = null
      setPlaying(null)
    }
    said.current = u
    setPlaying(name)
    const say = () => {
      if (said.current !== u) return
      const v = systemVoice(s, name)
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
  // Arrows on a voice move to and pick the next one, as a radio group's do.
  const moves: Record<string, number> = {ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2}
  const onArrow = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = moves[e.key]
    const at = voices.findIndex(([n]) => n === (e.target as Element).closest('[role=radio]')?.querySelector('.voice-name')?.textContent)
    if (!d || at < 0 || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    const to = Math.abs(d) === 1 ? (at + d + voices.length) % voices.length : at + d
    if (to < 0 || to >= voices.length) return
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
    <div role="presentation" className="pop voice-picker">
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
                {heard?.[name] && (
                  <span className="voice-system" data-alike={heard[name].like ? true : undefined} title={heard[name].voice}>
                    {heard[name].like ? `sounds like ${heard[name].like}` : heard[name].voice}
                  </span>
                )}
              </button>
              <div className="voice-top">
                {markedVoices.has(name) && <span className="voice-mark" role="img" aria-hidden="true" />}
                <button aria-label={`Play the ${name} preview`} aria-pressed={playing === name || undefined} className="play" onClick={() => play(name)}>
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
