/** The page's own call was lost (fetch rejects with a TypeError, whose words are the browser's: "Failed to fetch", "Load failed"). */
const callLost = (error: unknown): boolean => error instanceof TypeError

/** Why a message did not go, as its conversation was to be made for it: what makes one never sends a message, so it surely did not go. */
export function refusalReason(error: unknown): string {
  if (callLost(error)) return 'This message was not sent: the connection was lost before its conversation was ready. Send it again.'
  return error instanceof Error ? error.message : String(error)
}

export function uploadFailure(name: string, error: unknown): string {
  return `${name} could not be stored, so nothing was sent: ${callLost(error) ? 'the connection was lost' : refusalReason(error)}`
}
