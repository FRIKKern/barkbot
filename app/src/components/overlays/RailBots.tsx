// Settings > General > Bots in the rail (live page only, after General's last group): one row per
// made bot, its face and name, with a Show in rail switch. Off, the bot's tile leaves the rail and
// ⌘ and a digit skip it (chat/hidden.ts); a link to it still opens it. The Main Bot has no row.
// The rows follow the rail's kept order (chat/railOrder.ts), as the tiles do.
import type {SceneBot} from '../Shell'
import {Face} from '../parts'
import {Group} from './SettingsParts'
import {setHidden, useHidden} from '../../chat/hidden'
import {arrange, useRailOrder} from '../../chat/railOrder'

export function RailBots({bots}: {bots: SceneBot[]}) {
  const hidden = useHidden()
  const made = arrange(bots.filter((b) => !b.main), useRailOrder())
  if (!made.length) return null
  return (
    <Group title="Bots in the rail">
      {made.map((b) => {
        const on = !hidden.includes(b.id)
        return (
          <div className="set-row" key={b.id}>
            <div className="set-label">
              <Face size={20} shape={b.shape} colour={b.colour} />
              <span>{b.name}</span>
            </div>
            <div>
              <button role="switch" aria-checked={on} aria-label={`Show ${b.name} in rail`} className="set-switch" onClick={() => setHidden(b.id, on)}>
                <span />
              </button>
            </div>
          </div>
        )
      })}
    </Group>
  )
}
