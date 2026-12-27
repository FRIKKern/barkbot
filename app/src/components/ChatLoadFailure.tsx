import {useCallback, useId, useLayoutEffect, useRef, useState, type Ref} from 'react'
import type {ChatLoadFailure as Failure} from '../chat/api'

const details: Record<Failure, string> = {
  'not-set-up': 'BarkBot needs a Barkpark connection. Sign in with bp on the computer running the BarkBot server, then check again. If you use .env, check its settings and restart the server first.',
  unavailable: 'Barkpark could not be read just now. Check again to load your bots.',
  unauthorized: 'Barkpark could not authorize BarkBot. Sign in to Barkpark again or renew the server token. Then restart the BarkBot server and reload this page.',
  forbidden: 'BarkBot does not have permission to read your bots. Ask your administrator to check its Barkpark access.',
  'not-found': 'Barkpark could not find the requested chat resources. Ask your administrator to check the server and workspace settings.',
  rejected: 'Barkpark rejected the request for your bots. Ask your administrator to check the BarkBot connection.',
}

export function ChatLoadFailure({failure, onRetry, panelRef}: {failure: Failure; onRetry: () => Promise<void>; panelRef?: Ref<HTMLElement>}) {
  const title = useRef<HTMLHeadingElement>(null)
  const detailId = useId()
  const inFlight = useRef(false)
  const [checking, setChecking] = useState(false)
  const [attempts, setAttempts] = useState(0)
  const setup = failure === 'not-set-up'
  const retryable = setup || failure === 'unavailable'
  const progress = setup ? 'Checking setup…' : 'Checking…'

  // React cleans up the ref before removing the focused button.
  const retryFocusRemoved = useRef(false)
  const buttonRef = useCallback((button: HTMLButtonElement | null) => {
    if (!button) return
    retryFocusRemoved.current = false
    return () => {
      retryFocusRemoved.current = document.activeElement === button
    }
  }, [])

  useLayoutEffect(() => {
    if (document.activeElement === document.body) title.current?.focus()
  }, [])
  useLayoutEffect(() => {
    if (!retryable && retryFocusRemoved.current && document.activeElement === document.body) title.current?.focus()
  }, [retryable])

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
    <main className="load-failed" ref={panelRef}>
      <h1 ref={title} tabIndex={-1} aria-describedby={detailId}>Could not load your bots</h1>
      <p id={detailId}>{details[failure]}</p>
      {retryable && (
        <button ref={buttonRef} type="button" aria-label="Check again" aria-disabled={checking} onClick={() => void retry()}>
          {checking ? progress : 'Check again'}
        </button>
      )}
      <p className="load-status" role="status" aria-live="polite" aria-atomic="true">
        {retryable && checking && <span className="sr-only">{setup ? progress : 'Checking Barkpark…'}</span>}
        {retryable && !checking && attempts > 0 && <span key={attempts}>{setup ? 'BarkBot still needs a Barkpark connection.' : 'Barkpark is still unavailable.'}</span>}
        {!retryable && (checking || attempts > 0) && <span className="sr-only">{details[failure]}</span>}
      </p>
    </main>
  )
}
