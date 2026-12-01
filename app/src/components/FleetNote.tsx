import {useFleetDown} from '../chat/useFleet'

/** One line above the composer while the fleet stream is down (3 s or more), gone at its next
 *  snapshot: until then Working, and replies on other bots, may show late. */
export function FleetNote() {
  return useFleetDown() ? (
    <p className="fleet-note" role="status" aria-live="polite">
      Live status is reconnecting, so Working and replies on other bots may show late
    </p>
  ) : null
}
