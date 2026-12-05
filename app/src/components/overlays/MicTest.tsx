// Settings > General's Microphone row on the live page, with Test: it asks for the microphone,
// shows a level bar for ten seconds and ends on one line that says whether BarkBot heard anything,
// or why it could not listen, naming the input it got. The row reads System Default until Test is
// given the microphone, then System Default (<the input's name>); refused, it stays System Default.
// Stop ends it at once. Every track is stopped and the audio graph closed when it ends, on Stop and
// when Settings closes. A gate scene keeps the captured row.
import {useEffect, useRef, useState} from 'react'
import {Select, SettingRow} from './SettingsParts'

const LISTEN_MS = 10_000
// The loudest moment's RMS (0..1) must reach this to count as heard: a muted or unplugged input
// sits near 0, a word at arm's length is well above.
const HEARD = 0.02

export const HEARS = 'BarkBot hears you'
export const SILENT = 'No sound came in: check the input in System Settings > Sound'
export const REFUSED = 'The browser was refused the microphone: allow it for this site (the icon beside the address), then press Test again'

// The default input's name from enumerateDevices ('Default - <name>'), for a track with no label.
async function defaultInput(): Promise<string | null> {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices()
    const def = devices.find((d) => d.kind === 'audioinput' && d.deviceId === 'default') ?? devices.find((d) => d.kind === 'audioinput')
    return def?.label.replace(/^Default\s*-\s*/, '').trim() || null
  } catch {
    return null
  }
}

// Why getUserMedia failed, by the error's name, in one line.
function whyNot(e: unknown): string {
  const name = e instanceof Error || e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return REFUSED
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No microphone was found: connect one, or pick it in System Settings > Sound'
  if (name === 'NotSupportedError') return 'This browser gives the page no microphone'
  return 'The microphone could not be opened: another app may hold it, or macOS has not allowed the browser in System Settings > Privacy & Security > Microphone'
}

type Run = {n: number; peak: number; stream?: MediaStream; ctx?: AudioContext; tick?: number; end?: number}

export function MicTest() {
  const [phase, setPhase] = useState<'idle' | 'asking' | 'listening'>('idle')
  const [level, setLevel] = useState(0)
  const [line, setLine] = useState<string | null>(null)
  const [name, setName] = useState<string | null>(null)
  const named = useRef<string | null>(null)
  const run = useRef<Run>({n: 0, peak: 0})

  // Lets go of everything the test holds; a pending ask is dropped by moving `n` on.
  const release = () => {
    const r = run.current
    r.n++
    clearInterval(r.tick)
    clearTimeout(r.end)
    r.stream?.getTracks().forEach((t) => t.stop())
    r.ctx?.close().catch(() => {})
    r.stream = undefined
    r.ctx = undefined
    r.tick = undefined
    r.end = undefined
  }
  useEffect(() => release, [])

  const finish = () => {
    const heard = run.current.peak >= HEARD
    release()
    setPhase('idle')
    setLevel(0)
    const on = named.current
    setLine(heard ? (on ? `${HEARS} on ${on}` : HEARS) : on ? SILENT.replace('came in', `came in from ${on}`) : SILENT)
  }

  const start = async () => {
    release()
    const r = run.current
    const n = r.n
    r.peak = 0
    setLine(null)
    setLevel(0)
    setPhase('asking')
    let stream: MediaStream
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('no mediaDevices', 'NotSupportedError')
      stream = await navigator.mediaDevices.getUserMedia({audio: true})
    } catch (e) {
      if (r.n !== n) return
      named.current = null
      setName(null)
      setPhase('idle')
      setLine(whyNot(e))
      return
    }
    // Stopped or closed while the browser asked: the stream is let go at once.
    if (r.n !== n) return stream.getTracks().forEach((t) => t.stop())
    r.stream = stream
    // The input's name: the track's label at once, else the default entry once the browser lists it.
    const label = stream.getAudioTracks()[0]?.label.trim() || null
    named.current = label
    setName(label)
    if (!label) defaultInput().then((got) => {
      if (r.n !== n) return
      named.current = got
      setName(got)
    })
    try {
      const ctx = new AudioContext()
      r.ctx = ctx
      ctx.resume().catch(() => {})
      const meter = ctx.createAnalyser()
      meter.fftSize = 1024
      ctx.createMediaStreamSource(stream).connect(meter)
      const buf = new Float32Array(meter.fftSize)
      r.tick = window.setInterval(() => {
        meter.getFloatTimeDomainData(buf)
        let sum = 0
        for (const v of buf) sum += v * v
        const rms = Math.sqrt(sum / buf.length)
        r.peak = Math.max(r.peak, rms)
        setLevel(Math.min(1, rms * 5))
      }, 50)
    } catch (e) {
      release()
      setPhase('idle')
      setLine(whyNot(e))
      return
    }
    r.end = window.setTimeout(finish, LISTEN_MS)
    setPhase('listening')
  }

  const stop = () => {
    if (phase === 'listening') return finish()
    release()
    setPhase('idle')
  }

  return (
    <>
      <SettingRow label="Microphone">
        <span className="set-mic-controls">
          <Select label="Microphone" value={name ? `System Default (${name})` : 'System Default'} />
          <button className="pill set-pill" onClick={phase === 'idle' ? start : stop}>
            <span>{phase === 'idle' ? 'Test' : 'Stop'}</span>
          </button>
        </span>
      </SettingRow>
      {(phase === 'listening' || line) && (
        <div className="set-mic">
          {phase === 'listening' && (
            <div role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)} className="set-mic-meter">
              <span style={{width: `${level * 100}%`}} />
            </div>
          )}
          <p role="status" className="set-mic-line">
            {phase === 'listening' ? 'Listening for ten seconds: say something' : line}
          </p>
        </div>
      )}
    </>
  )
}
