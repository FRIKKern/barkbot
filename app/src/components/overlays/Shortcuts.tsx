// Keyboard shortcuts (Command+/, or ? outside a text field): every key BarkBot answers, grouped by
// where it works. Ours, not the oracle's: Grok Bot lists none. Laid out as Get Grok Bot for mobile
// is (a dialog over the scrim, Close dialog at its corner); Send names the key Send with ⌘↵ picks.
import {Icon} from '../Composer'

type Row = [keys: string, what: string]

export function Shortcuts({cmdSends, onClose}: {cmdSends?: boolean; onClose?: () => void}) {
  const groups: [string, Row[]][] = [
    ['Anywhere', [['⌘,', 'Settings'], ['⌘1 – ⌘9', 'Open a bot'], ['⌘/', 'Keyboard shortcuts'], ['⌘P', 'Print the conversation'], ['Esc', 'Close']]],
    ['In Prompt', [[cmdSends ? '⌘↵' : '↵', cmdSends ? 'Send (Send with ⌘↵ is on)' : 'Send'], [cmdSends ? '↵ or ⇧↵' : '⇧↵', 'New line'], ['↑', 'Last message, in an empty Prompt']]],
    ["In the rail, menus, Settings' sidebar, the Voice dialog and the picture viewer", [['Arrows', 'Move'], ['Home, End', 'First, last']]],
  ]
  return (
    <>
      <div className="scrim" />
      <div role="dialog" tabIndex={-1} aria-modal="true" aria-label="Keyboard shortcuts" className="mobile keys">
        <button aria-label="Close dialog" className="mobile-close" onClick={onClose}>
          <span>
            <Icon d="M4 4l8 8M12 4l-8 8" />
          </span>
        </button>
        <h2>Keyboard shortcuts</h2>
        {groups.map(([where, rows]) => (
          <section key={where} aria-label={where}>
            <h3>{where}</h3>
            <dl>
              {rows.map(([k, what]) => (
                <div key={k} className="keys-row">
                  <dt>{what}</dt>
                  <dd>
                    <kbd>{k}</kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </>
  )
}
