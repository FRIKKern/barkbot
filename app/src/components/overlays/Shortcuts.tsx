// Keyboard shortcuts (ours; the oracle has none): Command+/ (or Shift+/ outside a text field), or its row under
// Support in the account menu, opens this sheet listing the keys BarkBot answers, grouped by where they work. Send follows Settings >
// General's Send with ⌘↵, so the sheet says which key sends now. Escape or Close dialog closes it and
// gives focus back (overlays/index.tsx holds the key). scripts/lib/shortcut-sheet.mjs holds it.
// In a window too low for the whole list it is a Tab stop, so its last keys can be scrolled to without a mouse (scrolls.ts).
// Safari keeps two of these presses for its tab overview: ⌘\ on a Norwegian keyboard, ⌘/ on a German one. Which keyboard it is a page
// can not ask there, so both rows say it in words that are true on every one.
import {Icon} from '../Composer'
import {useScrolls} from './scrolls'

type Row = {keys: string[]; what: string}

function groups(sendWithCmd: boolean): {name: string; rows: Row[]}[] {
  return [
    {
      name: 'General',
      rows: [
        {keys: ['⌘,'], what: 'Settings'},
        {keys: ['⌘1', '⌘9'], what: 'Open a bot by its place in the rail'},
        {keys: ['⌘K'], what: 'Go to a bot by name'},
        {keys: ['⌘\\'], what: 'Show or hide the details panel (on some keyboards Safari keeps this key)'},
        {keys: ['⌘F'], what: 'Find in the conversation'},
        {keys: ['⌘S'], what: 'Save the conversation as Markdown'},
        {keys: ['⌘P'], what: 'Print the conversation'},
        {keys: ['⌘⇧.'], what: 'Quote the selected words of a reply'},
        {keys: ['⌘/'], what: 'Keyboard shortcuts (on some keyboards Safari keeps this key)'},
        {keys: ['Esc'], what: 'Close a dialog, menu or panel'},
      ],
    },
    {
      name: 'In the conversation',
      rows: [
        {keys: ['⇥'], what: 'To one message, then its buttons and links'},
        {keys: ['⌥↑', '⌥↓'], what: 'Move between messages; Tab then goes to that one'},
        {keys: ['⌥Home', '⌥End'], what: 'First and last message'},
      ],
    },
    {
      name: 'In the Prompt',
      rows: [
        sendWithCmd ? {keys: ['⌘↵'], what: 'Send (Send with ⌘↵ is on)'} : {keys: ['↵'], what: 'Send (Send with ⌘↵ is off)'},
        sendWithCmd ? {keys: ['↵'], what: 'New line'} : {keys: ['⇧↵'], what: 'New line'},
        {keys: ['↑'], what: 'In an empty Prompt, bring back the last message'},
        {keys: ['⌘D'], what: 'Voice input; hold to talk'},
      ],
    },
    {
      name: 'In the rail, menus, Settings, the Voice dialog and the picture viewer',
      rows: [
        {keys: ['↑', '↓'], what: 'Move between rows'},
        {keys: ['←', '→'], what: 'Move between tabs, shapes and pictures'},
        {keys: ['Home', 'End'], what: 'First and last row'},
      ],
    },
  ]
}

export function Shortcuts({onClose, sendWithCmd}: {onClose?: () => void; sendWithCmd?: boolean}) {
  const {box, scrolls} = useScrolls()
  return (
    <>
      <div className="scrim" />
      <div role="dialog" tabIndex={-1} aria-modal="true" aria-label="Keyboard shortcuts" aria-describedby="shortcuts-help" className="shortcuts">
        <button aria-label="Close dialog" className="mobile-close" onClick={onClose}>
          <span>
            <Icon d="M4 4l8 8M12 4l-8 8" />
          </span>
        </button>
        <h2>Keyboard shortcuts</h2>
        <div ref={box} className="shortcuts-body" role="region" aria-label="List of shortcuts" tabIndex={scrolls ? 0 : undefined}>
          <div id="shortcuts-help">Press Esc to close this list, then try a shortcut.</div>
          {groups(!!sendWithCmd).map((g) => (
            <section key={g.name} aria-label={g.name}>
              <h3>{g.name}</h3>
              <dl>
                {g.rows.map((r) => (
                  <div className="shortcuts-row" key={r.keys.join() + r.what}>
                    <dt>
                      {r.keys.map((k, i) => (
                        <span key={k}>
                          {i > 0 && <span className="shortcuts-or">{r.keys[0] === '⌘1' ? '–' : ' '}</span>}
                          <kbd>{k}</kbd>
                        </span>
                      ))}
                    </dt>
                    <dd>{r.what}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </>
  )
}
