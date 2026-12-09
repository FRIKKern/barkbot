export function refusalReason(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function uploadFailure(name: string, error: unknown): string {
  return `${name} could not be stored, so nothing was sent: ${refusalReason(error)}`
}
