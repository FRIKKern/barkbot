import {useFleetDown} from '../chat/useFleet'

/** One line above the composer while the fleet stream is down (useFleet.ts): the tiles' Working and
 *  other bots' replies may come late. Gone with the next snapshot; nothing at all while it is up. */
export function FleetNote() {
  if (!useFleetDown()) return null
  return (
    <p className="fleet-note" role="status" aria-live="polite">
      Live status is reconnecting, so Working and replies on other bots may show late
    </p>
  )
}
