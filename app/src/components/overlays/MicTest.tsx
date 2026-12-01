// Settings > General > Microphone's Test (ours, live page only): asks for the microphone, shows a
// level bar for ten seconds and ends on one line, heard, silent or refused, so a muted input can be
// told from a refusal. Stop, or Settings closing, stops the stream's tracks and the audio graph.
import {useEffect, useRef, useState, type ReactNode} from 'react'
import {SettingRow} from './SettingsParts'

const SECONDS = 10
// RMS of the time-domain samples above which the microphone counts as hearing something.
const HEARD = 0.01

type Run = {stream: MediaStream; ctx: AudioContext; frame: number; timer: ReturnType<typeof setTimeout>}

// Ends a run: no more frames or timer, every track of the stream stopped, the audio graph closed.
function release(r: Run | null) {
  if (!r) return
  cancelAnimationFrame(r.frame)
  clearTimeout(r.timer)
  for (const t of r.stream.getTracks()) t.stop()
  void r.ctx.close().catch(() => {})
}

const lines = {
  heard: 'BarkBot hears you',
  silent: 'No sound came in: check the input in System Settings > Sound',
  refused: 'The browser was refused the microphone: allow it for this site from the icon beside the address, then press Test again',
  missing: 'No microphone was found: check the input in System Settings > Sound',
}

// `children`: the row's own control (the captured System Default select), kept beside Test.
export function MicTest({children}: {children: ReactNode}) {
  const [testing, setTesting] = useState(false)
  const [level, setLevel] = useState(0)
  const [line, setLine] = useState<string | null>(null)
  const run = useRef<Run | null>(null)
  const heard = useRef(false)
  // A test asked for and not ended: false once Stop or a close comes before the browser answers.
  const asking = useRef(false)

  const end = () => {
    asking.current = false
    release(run.current)
    run.current = null
    setTesting(false)
    setLevel(0)
    setLine(heard.current ? lines.heard : lines.silent)
  }
  // Settings closing mid-test: every track stops, nothing is set on a gone component.
  useEffect(
    () => () => {
      asking.current = false
      release(run.current)
      run.current = null
    },
    [],
  )

  const start = async () => {
    setLine(null)
    heard.current = false
    asking.current = true
    setTesting(true)
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({audio: true})
    } catch (e) {
      if (!asking.current) return
      const name = (e as {name?: string})?.name
      setTesting(false)
      setLine(name === 'NotFoundError' || name === 'OverconstrainedError' ? lines.missing : lines.refused)
      return
    }
    if (!asking.current) {
      for (const t of stream.getTracks()) t.stop()
      return
    }
    const ctx = new AudioContext()
    void ctx.resume().catch(() => {})
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 1024
    ctx.createMediaStreamSource(stream).connect(analyser)
    const data = new Float32Array(analyser.fftSize)
    const r: Run = {stream, ctx, frame: 0, timer: setTimeout(() => end(), SECONDS * 1000)}
    run.current = r
    const tick = () => {
      if (run.current !== r) return
      analyser.getFloatTimeDomainData(data)
      let sum = 0
      for (const v of data) sum += v * v
      const rms = Math.sqrt(sum / data.length)
      if (rms > HEARD) heard.current = true
      setLevel(Math.min(1, rms * 4))
      r.frame = requestAnimationFrame(tick)
    }
    r.frame = requestAnimationFrame(tick)
  }

  return (
    <>
      <SettingRow label="Microphone">
        {children}
        <button className="pill set-pill mic-test" aria-label={testing ? 'Stop microphone test' : 'Test microphone'} onClick={testing ? () => end() : () => void start()}>
          <span>{testing ? 'Stop' : 'Test'}</span>
        </button>
      </SettingRow>
      {(testing || line) && (
        <div className="mic-out">
          {testing && (
            <span className="mic-meter" role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)}>
              <span style={{width: `${Math.round(level * 100)}%`}} />
            </span>
          )}
          {line && (
            <p className="mic-line" role="status">
              {line}
            </p>
          )}
        </div>
      )}
    </>
  )
}
