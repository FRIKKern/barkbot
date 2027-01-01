// Settings > General's Microphone Test, apart from React: MicTest.tsx draws what this holds, and
// scripts/mic-test-said.test.mjs drives it with a stand-in microphone and clock.
//
//   Test ─► asking ─► listening (10 s) ─► idle + one line
//            │           └─ Stop ───────► idle + one line
//            └─ Stop ───► idle, nothing said (the browser may still be asking)
//
// Each step that has words says them once, as its own message (`said`, numbered, so the same answer
// twice is heard twice). A press acts on what the button read when it was pressed: Stop never starts
// a test the timer already ended, and the second click of a double click does nothing. An answer the
// browser gives after Stop, after a newer Test or after Settings closed is dropped (`n` moved on).
// Nothing here moves the focus: Test and Stop are one button, so the focus stays on it throughout.

export const LISTEN_MS = 10_000
// The loudest moment's RMS (0..1) must reach this to count as heard: a muted or unplugged input
// sits near 0, a word at arm's length is well above.
const HEARD = 0.02

export const HEARS = 'BarkBot hears you'
export const SILENT = 'No sound came in: check the input in System Settings > Sound'
export const REFUSED = 'The browser was refused the microphone: allow it for this site (the icon beside the address), then press Test again'
export const LISTENING = 'Listening for ten seconds: say something'

export type MicPhase = 'idle' | 'asking' | 'listening'
export type MicView = {phase: MicPhase; level: number; line: string | null; name: string | null}
// One message for the status region; null empties it (a new Test, so an old answer is not read as this one's).
export type MicSaid = {n: number; text: string} | null
export const MIC_IDLE: MicView = {phase: 'idle', level: 0, line: null, name: null}

type Media = {getUserMedia?: (c: MediaStreamConstraints) => Promise<MediaStream>; enumerateDevices?: () => Promise<MediaDeviceInfo[]>}
export type MicDeps = {
  media: () => Media | undefined
  audio: () => AudioContext
  every: (fn: () => void, ms: number) => number
  after: (fn: () => void, ms: number) => number
  stopEvery: (id: number | undefined) => void
  stopAfter: (id: number | undefined) => void
}
const browser: MicDeps = {
  media: () => (typeof navigator === 'undefined' ? undefined : navigator.mediaDevices),
  audio: () => new AudioContext(),
  every: (fn, ms) => window.setInterval(fn, ms),
  after: (fn, ms) => window.setTimeout(fn, ms),
  stopEvery: (id) => clearInterval(id),
  stopAfter: (id) => clearTimeout(id),
}

// Enter held down on Test repeats the press; only the first one counts (Space presses on release).
export const heldKey = (e: {repeat: boolean; key: string}) => e.repeat && (e.key === 'Enter' || e.key === ' ')

// The default input's name from enumerateDevices ('Default - <name>'), for a track with no label.
async function defaultInput(media: Media): Promise<string | null> {
  try {
    const devices = (await media.enumerateDevices?.()) ?? []
    const def = devices.find((d) => d.kind === 'audioinput' && d.deviceId === 'default') ?? devices.find((d) => d.kind === 'audioinput')
    return def?.label.replace(/^Default\s*-\s*/, '').trim() || null
  } catch {
    return null
  }
}

// Why getUserMedia failed, by the error's name, in one line.
export function whyNot(e: unknown): string {
  const name = e instanceof Error || e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return REFUSED
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No microphone was found: connect one, or pick it in System Settings > Sound'
  if (name === 'NotSupportedError') return 'This browser gives the page no microphone'
  return 'The microphone could not be opened: another app may hold it, or macOS has not allowed the browser in System Settings > Privacy & Security > Microphone'
}

export type MicRun = {press: (as: 'test' | 'stop', detail?: number) => void; dispose: () => void}

export function micRun(onView: (v: MicView) => void, onSay: (s: MicSaid) => void, deps: MicDeps = browser): MicRun {
  let view = MIC_IDLE
  let said = 0
  // Moves on whenever a run is let go: an answer for an older `n` is dropped.
  let n = 0
  let peak = 0
  let stream: MediaStream | undefined
  let unwatch: (() => void) | undefined
  let ctx: AudioContext | undefined
  let tick: number | undefined
  let end: number | undefined
  const show = (next: Partial<MicView>) => onView((view = {...view, ...next}))
  const say = (text: string | null) => onSay(text === null ? null : {n: ++said, text})

  // Lets go of everything the test holds; a pending ask is dropped by moving `n` on.
  const letGo = () => {
    n++
    unwatch?.()
    unwatch = undefined
    deps.stopEvery(tick)
    deps.stopAfter(end)
    stream?.getTracks().forEach((t) => t.stop())
    ctx?.close().catch(() => {})
    stream = ctx = tick = end = undefined
  }

  const finish = () => {
    // A muted track is still live. An earlier peak cannot tell us it is supplying audio now.
    const muted = stream?.getAudioTracks()[0]?.muted
    const heard = peak >= HEARD
    letGo()
    const on = view.name
    let line: string
    if (muted) line = `${on ?? 'The microphone'} is muted. Check the input and press Test again.`
    else if (heard) line = on ? `${HEARS} on ${on}` : HEARS
    else line = on ? SILENT.replace('came in', `came in from ${on}`) : SILENT
    show({phase: 'idle', level: 0, line})
    say(line)
  }

  const failed = (e: unknown) => {
    const line = whyNot(e)
    show({phase: 'idle', level: 0, line})
    say(line)
  }

  const start = async () => {
    letGo()
    const mine = n
    peak = 0
    show({phase: 'asking', level: 0, line: null})
    say(null)
    const media = deps.media()
    let got: MediaStream
    try {
      if (!media?.getUserMedia) throw new DOMException('no mediaDevices', 'NotSupportedError')
      got = await media.getUserMedia({audio: true})
    } catch (e) {
      // Stopped, tested again or closed while the browser asked: its answer is no longer this run's.
      if (n !== mine) return
      show({name: null})
      return failed(e)
    }
    // Stopped or closed while the browser asked: the stream is let go at once.
    if (n !== mine) return got.getTracks().forEach((t) => t.stop())
    stream = got
    // A peak from before the input was lost cannot tell us the microphone still works.
    const track = got.getAudioTracks()[0]
    const lost = () => {
      if (n !== mine) return
      letGo()
      const line = 'The microphone is no longer available. Check the input in System Settings > Sound.'
      show({phase: 'idle', level: 0, line, name: null})
      say(line)
    }
    if (!track || track.readyState === 'ended') return lost()
    track.addEventListener('ended', lost)
    unwatch = () => track.removeEventListener('ended', lost)
    // The input's name: the track's label at once, else the default entry once the browser lists it.
    const label = track.label.trim() || null
    show({name: label})
    if (!label)
      void defaultInput(media).then((name) => {
        if (n === mine) show({name})
      })
    try {
      const c = deps.audio()
      ctx = c
      c.resume().catch(() => {})
      const meter = c.createAnalyser()
      meter.fftSize = 1024
      c.createMediaStreamSource(got).connect(meter)
      const buf = new Float32Array(meter.fftSize)
      tick = deps.every(() => {
        if (n !== mine) return
        meter.getFloatTimeDomainData(buf)
        let sum = 0
        for (const v of buf) sum += v * v
        const rms = Math.sqrt(sum / buf.length)
        peak = Math.max(peak, rms)
        show({level: Math.min(1, rms * 5)})
      }, 50)
    } catch (e) {
      letGo()
      return failed(e)
    }
    end = deps.after(() => {
      if (n === mine) finish()
    }, LISTEN_MS)
    show({phase: 'listening'})
    say(LISTENING)
  }

  // `as` is what the button read when it was pressed; `detail` is the click's count (0 from a key).
  const press = (as: 'test' | 'stop', detail = 1) => {
    // The second click of a double click: the first one already started or stopped the test.
    if (detail > 1) return
    // A Stop that lands after the ten seconds ended the test has nothing to stop: it starts none.
    if (as !== (view.phase === 'idle' ? 'test' : 'stop')) return
    if (view.phase === 'idle') return void start()
    if (view.phase === 'listening') return finish()
    letGo()
    show({phase: 'idle'})
  }

  return {press, dispose: letGo}
}
