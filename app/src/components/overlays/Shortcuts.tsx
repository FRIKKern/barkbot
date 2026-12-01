// Keyboard shortcuts (Command+/, or ? outside a text field; overlays/index.tsx holds the key): a modal
// sheet listing the keys the app answers, grouped by where they work. Ours, not the oracle's (it has
// none); laid out as the Get mobile dialog is. Send's row follows Settings > General's Send with ⌘↵.
import {Icon} from '../Composer'

type Row = [keys: string, what: string]

export function Shortcuts({sendWithCmdEnter, onClose}: {sendWithCmdEnter?: boolean; onClose?: () => void}) {
  const groups: [string, Row[]][] = [
    ['Anywhere', [['⌘,', 'Settings'], ['⌘1 – ⌘9', 'Open a bot'], ['⌘P', 'Print the conversation'], ['⌘/', 'Keyboard shortcuts'], ['Esc', 'Close']]],
    [
      'Prompt',
      [
        sendWithCmdEnter ? ['⌘↵', 'Send (Send with ⌘↵ is on)'] : ['↵', 'Send (Send with ⌘↵ is off)'],
        sendWithCmdEnter ? ['↵ or ⇧↵', 'New line'] : ['⇧↵', 'New line'],
        ['↑', 'Bring back the last message, when Prompt is empty'],
      ],
    ],
    ['Rail, menus, Settings, Voice and pictures', [['↑ ↓ ← →', 'Move'], ['Home / End', 'First / last']]],
  ]
  return (
    <>
      <div className="scrim" />
      <div role="dialog" tabIndex={-1} aria-modal="true" aria-label="Keyboard shortcuts" className="keys">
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
                  <dt>
                    <kbd>{k}</kbd>
                  </dt>
                  <dd>{what}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </>
  )
}
