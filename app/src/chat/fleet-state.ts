import type {BotState} from './useConversation'

type Row = {session_id: string; agent_state: BotState}
type Snapshot = {sessions: Row[]; phase?: 'partial' | 'complete'}
export type FleetStates = {rows: Map<string, BotState>; previous?: Map<string, BotState>}
export type FleetLookup = (sessionId: string | null, absent?: BotState) => BotState

const read = (data: string): unknown => {
  try { return JSON.parse(data) } catch { return null }
}
const ok = (x: unknown): x is Row =>
  typeof x === 'object' && x !== null && typeof (x as Row).session_id === 'string' && typeof (x as Row).agent_state === 'string'

export function readSnapshot(data: string): (Snapshot & {invalidRows: boolean}) | null {
  const f = read(data) as {sessions?: unknown; phase?: unknown} | null
  if (typeof f !== 'object' || f === null || (f.sessions !== undefined && !Array.isArray(f.sessions))) return null
  if (f.phase !== undefined && f.phase !== 'partial' && f.phase !== 'complete') return null
  const all = (f.sessions ?? []) as unknown[]
  const sessions = all.filter(ok)
  return {sessions, phase: f.phase, invalidRows: sessions.length < all.length}
}

export function readState(data: string): Row | null {
  const row = read(data)
  return ok(row) ? row : null
}

export function applySnapshot(states: FleetStates | null, {sessions, phase}: Snapshot): FleetStates | null {
  // Completion confirms the rows seen since the partial snapshot, including newer state flips.
  if (phase === 'complete') return states?.previous ? {rows: states.rows} : states
  const rows = new Map(sessions.map((row) => [row.session_id, row.agent_state]))
  const previous = phase === 'partial' ? new Map([...(states?.previous ?? []), ...(states?.rows ?? [])]) : undefined
  return {rows, previous}
}

export function applyState(states: FleetStates | null, row: Row): FleetStates {
  const {session_id: id, agent_state: state} = row
  if (states && states.rows.get(id) === state) return states
  return {rows: new Map(states?.rows).set(id, state), previous: states?.previous}
}

export function fleetStatus(states: FleetStates | null, id: string | null, absent: BotState = 'idle'): BotState {
  if (id === null || states === null) return null
  return states.rows.get(id) ?? states.previous?.get(id) ?? (states.previous ? null : absent)
}

export function replaySnapshot(states: FleetStates): Snapshot {
  const sessions = [...states.rows].map(([session_id, agent_state]) => ({session_id, agent_state}))
  return {sessions, phase: states.previous ? 'partial' : undefined}
}

export function endedFleetTurns(working: ReadonlyMap<string, string>, sessions: Record<string, string>, status: FleetLookup) {
  return [...working].filter(([id, session]) => sessions[id] === session && status(session, null) === 'idle')
}

// A turn can outlive an explicit unknown (e.g. another device got NO_TURN).
// Keep that evidence separate from the visible Working list. An absent row
// does not count as either unknown or idle, and a new session starts fresh.
export function fleetTurns(previous: ReadonlyMap<string, string>, sessions: Record<string, string>, status: FleetLookup) {
  const working = new Map<string, string>()
  for (const [id, session] of Object.entries(sessions)) {
    const now = status(session, null)
    if (now === 'working' || (now === 'unknown' && previous.get(id) === session)) working.set(id, session)
  }
  return {working, ended: new Map(endedFleetTurns(previous, sessions, status))}
}
