// Keyboard shortcuts (ours; the oracle has none): Command+/ (or ? with the focus outside a text field)
// opens this sheet over the scrim, listing the keys BarkBot answers, grouped by where they work.
// Send follows Settings > General's Send with ⌘↵ switch, so the sheet names the one that is on.
// Escape, Close dialog or a press on the scrim closes it; focus goes back (index.tsx holds the key).
// scripts/lib/shortcut-sheet.mjs holds it.
import {Icon} from '../Composer'

// A row: its keys (two are read as either, or with `to` as a run), what they do.
type Row = [keys: string[], what: string, to?: true]

function groups(sendWithCmd: boolean): [string, Row[]][] {
  return [
    ['Anywhere', [
      [['⌘/'], 'Keyboard shortcuts'],
      [['⌘,'], 'Settings'],
      [['⌘1', '⌘9'], 'Open the bot in that place in the rail', true],
      [['⌘K'], 'Go to bot'],
      [['⌘F'], 'Find in the conversation'],
      [['⌘\\'], 'Show or hide the details panel'],
      [['⌘S'], 'Save the conversation'],
      [['⌘P'], 'Print the conversation'],
    ]],
    ['In Prompt', [
      [[sendWithCmd ? '⌘↵' : '↵'], sendWithCmd ? 'Send (Send with ⌘↵ is on)' : 'Send (Send with ⌘↵ is off)'],
      [sendWithCmd ? ['↵', '⇧↵'] : ['⇧↵'], 'New line'],
      [['↑'], 'In an empty Prompt, bring back the last message'],
      [['⌘D'], 'Voice input; hold to talk'],
      [['⌘⇧.'], 'Quote the words selected in a reply'],
    ]],
    ['Rail, menus, Settings and the Voice dialog', [
      [['↑', '↓'], 'Move to the previous or next row'],
      [['Home', 'End'], 'Go to the first or last row'],
      [['Esc'], 'Close'],
    ]],
    ['Picture viewer', [
      [['←', '→'], 'Previous or next picture'],
      [['Home', 'End'], 'First or last picture'],
      [['+', '−'], 'Zoom in or out'],
      [['0'], 'Fit the picture'],
      [['Esc'], 'Close'],
    ]],
  ]
}

export function Shortcuts({onClose, sendWithCmd = false}: {onClose?: () => void; sendWithCmd?: boolean}) {
  return (
    <>
      <div className="scrim" />
      <div role="dialog" tabIndex={-1} aria-modal="true" aria-label="Keyboard shortcuts" className="keys-sheet">
        <button aria-label="Close dialog" className="mobile-close" onClick={onClose}>
          <span>
            <Icon d="M4 4l8 8M12 4l-8 8" />
          </span>
        </button>
        <h2>Keyboard shortcuts</h2>
        <div className="keys-body">
          {groups(sendWithCmd).map(([where, rows]) => (
            <section key={where} className="keys-group">
              <h3>{where}</h3>
              <ul>
                {rows.map(([keys, what, to]) => (
                  <li key={keys.join() + what} className="keys-row">
                    <span className="keys-keys">
                      {keys.map((k, i) => (
                        <span key={k}>
                          {i > 0 && <span className="keys-or">{to ? ' to ' : ' or '}</span>}
                          <kbd>{k}</kbd>
                        </span>
                      ))}
                    </span>
                    <span className="keys-what">{what}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </>
  )
}
