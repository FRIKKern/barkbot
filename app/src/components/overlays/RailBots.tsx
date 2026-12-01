// Settings > General > Bots in the rail: one row per bot (its face and name) with a Show in rail
// switch. Off, the bot's tile leaves the rail and its ⌘ digit goes to the next tile (chat/hidden.ts);
// it still opens by ?bot= and a Command-click link. The Main Bot is always shown: it has no switch.
// Ours (no oracle capture): Grok Bot has no way to hide or remove a bot.
import type {SceneBot} from '../Shell'
import {Face} from '../parts'
import {showInRail, useHidden} from '../../chat/hidden'
import {GroupHead} from './SettingsParts'

export function RailBots({bots = []}: {bots?: SceneBot[]}) {
  const hidden = useHidden()
  const others = bots.filter((b) => !b.main)
  if (!others.length) return null
  return (
    <section>
      <GroupHead title="Bots in the rail" />
      <div className="set-card">
        {others.map((b) => {
          const on = !hidden.has(b.id)
          return (
            <div className="set-row" key={b.id}>
              <div>
                <div className="set-label" style={{display: 'flex', alignItems: 'center', gap: 8}}>
                  <Face size={20} shape={b.shape} colour={b.colour} />
                  <span>{b.name}</span>
                </div>
              </div>
              <div>
                <button role="switch" aria-checked={on} aria-label={`Show ${b.name} in rail`} className="set-switch" onClick={() => showInRail(b.id, !on)}>
                  <span />
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
