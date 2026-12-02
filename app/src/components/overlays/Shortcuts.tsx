// Keyboard shortcuts (ours; the oracle has none): Command+/ (or Shift+/ with the focus off a text
// field) opens this sheet over a scrim, as Get Grok Bot for mobile opens (overlays/index.tsx holds the
// key). It lists the keys BarkBot answers, grouped by where they work; each row names a key a file
// here really handles (Rail.tsx ⌘ and a digit, Switcher.tsx ⌘K, FindBar.tsx ⌘F, Shell.tsx ⌘\ and ⌘S,
// Composer.tsx Enter, Up and ⌘D, QuoteSelection.tsx ⌘⇧., the print styles for ⌘P). Send follows
// Settings > General's Send with ⌘↵, so the sheet says which key sends. Escape, Close dialog or Done
// closes it and the focus goes back. scripts/lib/shortcut-sheet.mjs holds it.
import {Icon} from '../Composer'

type Row = [keys: string, what: string]

function groups(cmdSend: boolean): [string, Row[]][] {
  return [
    [
      'Anywhere',
      [
        ['⌘,', 'Settings'],
        ['⌘1–⌘9', 'Open the bot at that place in the rail'],
        ['⌘K', 'Go to a bot by name'],
        ['⌘F', 'Find in the conversation'],
        ['⌘\\', 'Show or hide the details panel'],
        ['⌘S', 'Save the conversation as Markdown'],
        ['⌘P', 'Print the conversation'],
        ['⌘/', 'Keyboard shortcuts'],
      ],
    ],
    [
      'In Prompt',
      [
        [cmdSend ? '⌘↵' : '↵', cmdSend ? 'Send (Send with ⌘↵ is on)' : 'Send (Send with ⌘↵ is off)'],
        [cmdSend ? '↵ or ⇧↵' : '⇧↵', 'New line'],
        ['↑', 'Bring back your last message, in an empty Prompt'],
        ['⌘D', 'Voice input; hold it to talk'],
        ['⌘⇧.', 'Quote the words selected in a reply'],
      ],
    ],
    [
      'In lists and dialogs',
      [
        ['↑ ↓', "Move in the rail, menus, Settings' sections and the Voice dialog"],
        ['Home End', 'First and last row'],
        ['← →', 'Step through the pictures in the picture viewer'],
        ['Esc', 'Close'],
      ],
    ],
  ]
}

export function Shortcuts({onClose, cmdSend = false}: {onClose?: () => void; cmdSend?: boolean}) {
  return (
    <>
      <div className="scrim" />
      <div role="dialog" tabIndex={-1} aria-modal="true" aria-labelledby="keys-title" className="keys">
        <button aria-label="Close dialog" className="mobile-close" onClick={onClose}>
          <span>
            <Icon d="M4 4l8 8M12 4l-8 8" />
          </span>
        </button>
        <h2 id="keys-title">Keyboard shortcuts</h2>
        <div className="keys-body">
          {groups(cmdSend).map(([title, rows]) => (
            <section key={title} aria-label={title}>
              <h3>{title}</h3>
              <dl>
                {rows.map(([keys, what]) => (
                  <div key={keys} className="keys-row">
                    <dt>
                      <kbd>{keys}</kbd>
                    </dt>
                    <dd>{what}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <div className="keys-foot">
          <button className="mobile-pill primary" onClick={onClose}>
            <span>Done</span>
          </button>
        </div>
      </div>
    </>
  )
}
