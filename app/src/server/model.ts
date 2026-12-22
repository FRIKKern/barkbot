// Who answers in BarkBot: Claude Opus, chosen by name and never left to a default. Barkpark takes the choice as
// `model` when a conversation is made and as `model_choice` on one that exists; it does not say which model wrote
// an answer, so the app cannot check that itself. The bot's computer does (scripts/locked/claude).
import '@tanstack/react-start/server-only'
import {bp, READ_MS} from './barkpark'

export const MODEL = 'opus'

/** Chooses MODEL for a conversation. Throws, in words for the person, unless Barkpark answers that it holds. */
export async function chooseModel(id: string): Promise<void> {
  let why = 'it answered with another choice'
  try {
    const s = await bp<{id?: unknown; model_choice?: unknown} | null>(`/v1/chat/sessions/${encodeURIComponent(id)}`, {method: 'PATCH', json: {model_choice: MODEL}, signal: AbortSignal.timeout(READ_MS)})
    if (s?.id === id && s.model_choice === MODEL) return
  } catch (e) {
    why = (e as Error)?.name === 'TimeoutError' ? `no answer within ${READ_MS / 1000} s` : (e as Error)?.message || String(e)
  }
  throw new Error(`This message was not sent: Barkpark did not confirm that Claude Opus answers here (${why}). Send it again.`)
}
