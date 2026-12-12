import {useEffect, useId, useRef, useState} from 'react'
import type {ChatLoadFailure as Failure} from '../chat/api'

const details: Record<Failure, string> = {
  unavailable: 'Barkpark could not be read just now. Check again to load your bots.',
  unauthorized: 'Barkpark could not authorize BarkBot. Ask your administrator to check the server credentials.',
  forbidden: 'BarkBot does not have permission to read your bots. Ask your administrator to check its Barkpark access.',
  'not-found': 'Barkpark could not find the requested chat resources. Ask your administrator to check the server and workspace settings.',
  rejected: 'Barkpark rejected the request for your bots. Ask your administrator to check the BarkBot connection.',
}

export function ChatLoadFailure({failure, onRetry}: {failure: Failure; onRetry: () => Promise<void>}) {
  const title = useRef<HTMLHeadingElement>(null)
  const detailId = useId()
  const inFlight = useRef(false)
  const [checking, setChecking] = useState(false)
  const [attempts, setAttempts] = useState(0)
  const retryable = failure === 'unavailable'

  useEffect(() => {
    // Arrival here, or a check that replaces the button with an access or configuration message.
    if (document.activeElement === document.body) title.current?.focus()
  }, [failure])

  async function retry() {
    if (inFlight.current) return
    inFlight.current = true
    setChecking(true)
    await onRetry().catch(() => {}).finally(() => {
      inFlight.current = false
      setChecking(false)
      setAttempts((n) => n + 1)
    })
  }

  return (
    <main className="load-failed">
      <h1 ref={title} tabIndex={-1} aria-describedby={detailId}>Could not load your bots</h1>
      <p id={detailId}>{details[failure]}</p>
      {retryable && (
        <>
          <button type="button" aria-label="Check again" aria-disabled={checking} onClick={() => void retry()}>
            {checking ? 'Checking…' : 'Check again'}
          </button>
          <p className="load-status" role="status" aria-atomic="true">
            {!checking && attempts > 0 && <span key={attempts}>Barkpark is still unavailable.</span>}
          </p>
        </>
      )}
    </main>
  )
}
