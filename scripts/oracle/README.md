# The oracle

Grok Bot.app on the owner's Mac, watched through its own DevTools port ([0006](../../docs/decisions/0006-oracle-is-the-desktop-app.md)). While the port is open any program on this Mac can drive the logged-in app, so open it for a capture and close it after.

```sh
osascript -e 'tell application "Grok Bot" to quit'
open -a "Grok Bot" --args --remote-debugging-port=9333          # port open
node scripts/oracle/outline.mjs                                  # structure, text redacted
node scripts/oracle/capture.mjs <id> [--shot x.png]              # a state -> fixtures/states/<id>.json
node scripts/oracle/sweep.mjs [--list] [--only <id>]             # every state reached by looking -> fixtures/states/
ORACLE_BOT=Oracle node scripts/oracle/record.mjs say-hi          # a turn -> traces/
ORACLE_BOT=Oracle node scripts/oracle/feel.mjs [--only shift|send|panel]   # gate C budgets
node scripts/oracle/measure-text.mjs                             # our words in the oracle's font
ORACLE_BOT=Oracle node scripts/oracle/record.mjs file-sizes --id held --max 5    # look only: a 2.6 KB and a 1.3 MB file wait, nothing sent
node scripts/oracle/capture.mjs oracle-file-sizes                                 #   their waiting cards (A1's size wording); then Remove both, rm traces/held.json
ORACLE_BOT=Oracle node scripts/oracle/record.mjs top-bar-hover --id top-bar-hover --max 30   # look only (F5): rests on the top bar, stops where a control appears
ORACLE_BOT=Oracle node scripts/oracle/record.mjs viewer-arrows --id viewer-arrows --max 25   # look only (A2): opens the viewer, arrow keys, Escape
ORACLE_BOT=Oracle node scripts/oracle/record.mjs computer-card --id computer-card --max 120 --quiet 120   # look only (F4): watches the card for 2 min
ORACLE_BOT=Oracle node scripts/oracle/<cancel|rename|unread|voice-picker>.mjs   # owner-approved probes, one at a time
osascript -e 'tell application "Grok Bot" to quit' && open -a "Grok Bot"   # port closed
```

Bring the app to the front (`open -a "Grok Bot"`) before anything timed: a hidden window does not paint. Rules ([QUALITY.md](../../QUALITY.md)): recipes only (O3); anything that sends refuses unless the open bot is the throwaway `Oracle` (O1); numbers and UI labels are stored, conversation text never (O2); the app's own code is never opened.

## Look-only recipes for the owner card

Each runs only in the throwaway `Oracle` bot (it refuses elsewhere before touching the page), types nothing, never presses Enter (a look may press only the arrow keys and Escape), and stops after its fixed time (`maxMs` in `recipes.mjs`, and `--max` above). Tested on a stand-in page in `scripts/oracle-hold.test.mjs`.

| Recipe | Item | Before you run it | Time | What it gives |
|---|---|---|---|---|
| `top-bar-hover` | F5 sidebar toggle | Oracle open, details panel open, 1040 wide | about 15 s (up to 30) | The pointer rests on each empty point of the rail's top strip and the top bar, never on a control, a bot tile or a message, and stops on the first point where a new control appears; it prints that control's name. Then `node scripts/oracle/capture.mjs oracle-hover-sidebar-toggle --hover "<the name it printed>"` holds the state. If it prints "no control appeared", that is the finding (as on 1.2.3). |
| `viewer-arrows` | A2 arrow keys | Oracle's conversation with the five pictures, the tiles wholly on screen (as for the sweep's `oracle-picture-viewer`) | about 8 s (up to 20) | Opens the first picture, then Left, Right ×5, Left, and Escape; prints the place after each key ("Media 1 of 5 -> ..."). The trace shows whether the keys move it and whether it wraps or stops at the ends. |
| `computer-card` | F4 computer card | Oracle open, details panel on Activity | 2 min (`--max`) | Reads the card's word (Asleep, ...) and records every change to it while it watches. It never stops, starts or wakes the computer. |

**Not a recipe, and why.** A recipe may not send or change the owner's data (O1, O3), and these looks need one of the two:
- **F4 waking and unreachable:** the card changes only when the bot's computer stops and starts. Run `computer-card` and, while it watches, stop the bot's computer yourself and start it again. The recipe records what the card says; the stop and start are yours.
- **F4 working:** the card can only work while the bot answers, which needs a send. Run `computer-card` in one window and send Oracle one message yourself (for instance the `storage` question) while it watches.
- **Q2 several questions and pick-several:** the bot only asks back after a message asks it to. Send Oracle a message that asks for two questions, or one with pick-several, then `node scripts/oracle/capture.mjs oracle-ask-several` while the card waits, and do not answer before the capture.
- **Q3 a pull request in Activity:** the bot only has open work after it has been asked to open a pull request, which sends and writes to a GitHub repository. Ask Oracle to open a pull request in a throwaway repository, then `node scripts/oracle/capture.mjs oracle-activity-open-work` with Activity showing it.
