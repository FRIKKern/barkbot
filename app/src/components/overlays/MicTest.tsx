// Settings > General's Microphone Test (ours: the oracle's row only picks a device). Test asks for the
// microphone, shows a level bar for ten seconds, then says in one line whether anything came in, or
// that the browser was refused the microphone. Stop, or closing Settings, stops every track at once.
import {useEffect, useRef, useState} from 'react'
import {Select, SettingRow} from './SettingsParts'

const SECONDS = 10
// An RMS level above this (on a -1..1 signal) counts as heard: room hiss sits well under it.
const HEARD = 0.01

type State = {at: 'idle'} | {at: 'asking'} | {at: 'listening'; level: number; left: number} | {at: 'done'; line: string; bad: boolean}

const refusal = (e: unknown) => {
  const name = e instanceof Error || e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'The browser was refused the microphone: allow it from the microphone mark in the address bar (or the site settings), then press Test again'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No microphone was found: connect one or pick it in System Settings > Sound'
  return `The microphone could not be opened${name ? ` (${name})` : ''}`
}

// The live page's Microphone row: the captured row with Test beside its picker, the bar or line under it.
export function MicTest() {
  const [state, setState] = useState<State>({at: 'idle'})
  // What a run holds open, so Stop and unmount (Settings closing) can let all of it go.
  const held = useRef<{stream?: MediaStream; ctx?: AudioContext; timer?: ReturnType<typeof setInterval>; run: number}>({run: 0})

  const release = () => {
    const h = held.current
    h.run++
    if (h.timer) clearInterval(h.timer)
    h.stream?.getTracks().forEach((t) => t.stop())
    h.ctx?.close().catch(() => {})
    held.current = {run: h.run}
  }
  useEffect(() => release, [])

  const start = async () => {
    release()
    const run = held.current.run
    setState({at: 'asking'})
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({audio: true})
    } catch (e) {
      if (held.current.run === run) setState({at: 'done', line: refusal(e), bad: true})
      return
    }
    // Stopped, or Settings closed, while the browser was asking: the stream is not wanted.
    if (held.current.run !== run) return stream.getTracks().forEach((t) => t.stop())
    const ctx = new AudioContext()
    ctx.resume().catch(() => {})
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 1024
    ctx.createMediaStreamSource(stream).connect(analyser)
    const buf = new Float32Array(analyser.fftSize)
    const began = Date.now()
    let peak = 0
    held.current = {...held.current, stream, ctx}
    held.current.timer = setInterval(() => {
      analyser.getFloatTimeDomainData(buf)
      let sum = 0
      for (const v of buf) sum += v * v
      const rms = Math.sqrt(sum / buf.length)
      peak = Math.max(peak, rms)
      const left = SECONDS - Math.floor((Date.now() - began) / 1000)
      if (left > 0) return setState({at: 'listening', level: Math.min(100, Math.round(rms * 400)), left})
      release()
      setState(peak > HEARD ? {at: 'done', line: 'BarkBot hears you', bad: false} : {at: 'done', line: 'No sound came in: check the input in System Settings > Sound', bad: true})
    }, 50)
  }

  const stop = () => {
    release()
    setState({at: 'idle'})
  }

  const busy = state.at === 'asking' || state.at === 'listening'
  return (
    <>
      <SettingRow label="Microphone">
        <Select label="Microphone" value="System Default" />
        <button className="pill set-mic-button" aria-label={busy ? 'Stop microphone test' : 'Test microphone'} onClick={busy ? stop : start}>
          <span>{busy ? 'Stop' : 'Test'}</span>
        </button>
      </SettingRow>
      {state.at === 'listening' && (
        <div className="set-mic-test">
          <span className="set-mic-meter" role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.level}>
            <span style={{width: `${state.level}%`}} />
          </span>
          <span>{state.left} s</span>
        </div>
      )}
      {state.at === 'done' && (
        <div role="status" className={`set-mic-test set-mic-line${state.bad ? ' bad' : ''}`}>
          {state.line}
        </div>
      )}
    </>
  )
}
