// The words of a run that failed on the bot's computer, for the conversation's error line. Barkpark passes the
// computer's own error on in one of three shapes: plain text, claude's result ({result}) or the host's ({message}).
export const RUN_FAILED = "The run failed on the bot's computer"

const words = (error: unknown): string | null => {
  const {result, message} = (error !== null && typeof error === 'object' ? error : {}) as {result?: unknown; message?: unknown}
  for (const w of [error, result, message]) if (typeof w === 'string' && w.trim()) return w.trim()
  return null
}

/** Said of a message that got no turn of its own: its person is told, and the turn that runs goes on. */
export const NO_TURN = 'already has an active turn'
export const gotNoTurn = (ev: Parameters<typeof runFailure>[0]) => runFailure(ev).includes(NO_TURN)
export const runFailure = (ev: {error?: unknown; native?: {error?: unknown} | null}): string => words(ev.error) ?? words(ev.native?.error) ?? RUN_FAILED
