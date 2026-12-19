// Only the opt-in host can supply a relevant reading. It sends a filtered
// runtime minmacs_advisory after turn_started, never a prompt or a tool result.
// ts (Unix seconds), quota and the bytes already reserved for system_pulse
// and inspect are control data. Only pulse contributes words to the line.
type Host = 'Air' | 'Mini' | 'Studio'
type Phase = 'normal' | 'idle' | 'sprint' | 'pressure'
type Reason = 'pressure' | 'quota'
type Pulse = {
  host: Host
  phase: Phase
  freeGiB: number
  // The host must send null for an absent, dirty or incomplete estimate.
  reclaimGiB: number | null
  reclaimAgeSec: number | null
}
type Reading = {pulse: Pulse; ts: number; quota: 'ok' | 'warn' | 'critical' | 'unknown'; usedBytes: number}
export type MinMacsAdvisory = {line: string; dismiss?: () => void}

const exact = (value: unknown, keys: string[]): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every((k) => Object.hasOwn(value, k))
const count = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
const gib = (n: unknown): n is number => typeof n === 'number' && n >= 0 && n <= Number.MAX_SAFE_INTEGER

function valid(value: unknown, now: number): value is Reading {
  if (!exact(value, ['ts', 'quota', 'usedBytes', 'pulse']) || !count(value.ts) || value.ts > now || now - value.ts > 15 ||
      !count(value.usedBytes) || value.usedBytes > 256 || !['ok', 'warn', 'critical', 'unknown'].includes(value.quota as string)) return false
  const p = value.pulse
  return exact(p, ['host', 'phase', 'freeGiB', 'reclaimGiB', 'reclaimAgeSec']) &&
    ['Air', 'Mini', 'Studio'].includes(p.host as string) && ['normal', 'idle', 'sprint', 'pressure'].includes(p.phase as string) &&
    gib(p.freeGiB) && (p.reclaimGiB === null ? p.reclaimAgeSec === null : gib(p.reclaimGiB) && count(p.reclaimAgeSec))
}

// Printable ASCII makes string length the exact byte count. Never truncate.
export function fitsPulseLine(line: string, usedBytes: number): boolean {
  return count(usedBytes) && line.length > 0 && line.length <= 120 && usedBytes + line.length <= 256 && !/[^ -~]/.test(line)
}

const DAY = 86_400
type Store = Pick<Storage, 'getItem' | 'setItem'>
type Cooldown = {until: number; blocked: boolean}

// Only suppression state survives a conversation. No text, readings, session
// identifiers or message history. Storage failure suppresses cleanup advice.
function cooldown(store: () => Store, host: Host, reason: Reason) {
  const key = `barkbot.minmacs.${host}.${reason}`
  let normals = 0
  function read(): Cooldown | null {
    try {
      const raw = store().getItem(key)
      if (raw === null) return {until: 0, blocked: false}
      const saved = JSON.parse(raw)
      if (exact(saved, ['until', 'blocked']) && count(saved.until) && typeof saved.blocked === 'boolean') return {until: saved.until, blocked: saved.blocked}
    } catch { /* storage unavailable */ }
    return null
  }
  function save(value: Cooldown) {
    try {
      store().setItem(key, JSON.stringify(value))
      return true
    } catch {
      return false
    }
  }
  // Read once on the first relevant turn, then only at an alert or
  // recovery edge. An unchanged turn never consults storage.
  let blocked = read()?.blocked
  let declinedUntil = 0
  return {
    observe(normal: boolean, gap: boolean) {
      if (!blocked) return
      if (gap) normals = 0
      normals = normal ? normals + 1 : 0
      if (normals !== 2) return
      const saved = read()
      if (saved?.blocked && save({...saved, blocked: false})) blocked = false
    },
    allow(now: number) {
      const saved = read()
      if (!saved || now < declinedUntil) return false
      blocked = saved.blocked
      if (blocked || now < saved.until || !save({until: now + DAY, blocked: true})) return false
      blocked = true
      return true
    },
    dismiss(now: number) {
      blocked = true
      normals = 0
      // Keep the refusal for this session even if storage became unavailable.
      declinedUntil = now + 7 * DAY
      save({until: declinedUntil, blocked: true})
    },
  }
}

function trackHost(host: Host, store: () => Store, clock: () => number) {
  const pressure = cooldown(store, host, 'pressure')
  const quota = cooldown(store, host, 'quota')
  let last = -1
  let since = 0
  let candidate = ''
  let shown = ''

  return (reading: Reading, now: number): MinMacsAdvisory | null => {
    const {pulse: p, ts, usedBytes} = reading
    if (ts <= last) return null // a replay cannot confirm, recover or re-arm
    const gap = ts - last > 15
    last = ts
    const fleet = reading.quota === 'warn' || reading.quota === 'critical'
    pressure.observe(p.phase === 'normal', gap)
    quota.observe(reading.quota === 'ok', gap)
    const signal = p.phase + '/' + reading.quota
    if (gap || signal !== candidate) {
      candidate = signal
      since = now // a burst of delayed events cannot confirm a transition
    }
    // Age, free space and estimate drift alone never cause another line.
    if (signal === shown || (shown && ts - since < 10)) return null

    const age = now - ts
    const status = `MinMacs ${host}: ${p.phase}, ${Math.floor(p.freeGiB)} GiB free, ${age}s old`
    const limit = p.phase === 'pressure' ? pressure : fleet ? quota : null
    // Match the host's five-minute limit, including the age of the pulse.
    if (limit && ts - since >= 10 && p.reclaimGiB !== null && p.reclaimGiB >= 5 &&
        p.reclaimAgeSec !== null && p.reclaimAgeSec + age <= 300) {
      const line = `${status}. Review ${Math.floor(p.reclaimGiB)} GiB locally. Open MinMacs on ${host}.`
      if (!fitsPulseLine(line, usedBytes)) return null
      if (limit.allow(now)) {
        shown = signal
        return {line, dismiss: () => limit.dismiss(clock())}
      }
    }
    if (!fitsPulseLine(status, usedBytes)) return null
    shown = signal
    return {line: status}
  }
}

/** One tracker per live conversation. No polling, model calls or transport. */
export function minmacsAdvisories(store: () => Store, clock: () => number) {
  const hosts = new Map<Host, ReturnType<typeof trackHost>>()
  return (value: unknown): MinMacsAdvisory | null => {
    const now = clock()
    if (!count(now) || !valid(value, now)) return null
    const {host} = value.pulse
    let track = hosts.get(host)
    if (!track) {
      track = trackHost(host, store, clock)
      hosts.set(host, track)
    }
    return track(value, now)
  }
}
