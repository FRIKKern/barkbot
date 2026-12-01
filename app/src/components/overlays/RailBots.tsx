// Settings > General's last group: every bot but the Main Bot, its face and name, with a Show in
// rail switch. Off, its tile leaves the rail and ⌘ and a digit skip it; its page still opens by
// ?bot= or a Command-click (chat/hidden.ts). Kept per browser.
import type {SceneBot} from '../Shell'
import {Face} from '../parts'
import {setHidden, useHidden} from '../../chat/hidden'
import {GroupHead} from './SettingsParts'

export function RailBots({bots = []}: {bots?: SceneBot[]}) {
  const hidden = useHidden()
  const others = bots.filter((b) => !b.main)
  if (!others.length) return null
  return (
    <section aria-label="Bots in the rail">
      <GroupHead title="Bots in the rail" />
      <div className="set-card">
        {others.map((b) => {
          const on = !hidden.includes(b.id)
          return (
            <div key={b.id} className="set-row">
              <div style={{gap: 10}}>
                <Face size={22} shape={b.shape} colour={b.colour} />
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
      </div>
    </section>
  )
}
