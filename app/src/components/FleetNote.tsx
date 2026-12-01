import {useFleetDown} from '../chat/useFleet'

/** One line above the composer while the fleet stream is down (useFleet): the rail's Working and other
 *  bots' replies may show late. It goes when a snapshot comes; a polite live region says it. */
export function FleetNote() {
  const down = useFleetDown()
  if (!down) return null
  return (
    <div className="fleet-note" role="status" aria-live="polite">
      Live status is reconnecting, so Working and replies on other bots may show late
    </div>
  )
}
