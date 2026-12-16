# Parity: the next five

Ranked 2026-12-16 on main `9af96e70`, against the stored Gate A records in [`parity/gate-a/`](../parity/gate-a/) (3017/3049 cases over 54 states) and the item files in [`parity/items/`](../parity/items/). Written by hand; [PARITY.md](PARITY.md) is the generated list of every item: 18 of 44 done, 23 partial, 3 open (C1, N2, V2).

## Since the last ranking (2026-12-12, `0f69b324`)

- **F1, F3 and F9 are done** (#989). Their only gap was a 1.2.3 note; every state they name passes on the 1.3.0 records.
- **#983, #984 and #987 are merged**, so no parity work is waiting in an open PR. F8, F14 and F4 stay partial; what each still lacks is below.
- **The stored records moved under the same total.** `7da418f6` re-recorded oracle-settings-computer (112 → 113, with #984's "Computer · Online now" passing) and oracle-settings (130 → 129). Three cases now fail on purpose: the off switches' track (Read texts, Send texts, Send with ⌘↵) reads 3:1 for WCAG 1.4.11 (#1025).
- **oracle-get-mobile's record is older than #983.** It was recorded on 2026-12-12 (#986). #983 merged on 2026-12-13 and draws a stand-in at both missing boxes, the app's mark and the QR code. The record still reads 90/92, because no Gate A run has re-recorded it since.

## How they are ranked

1. **The owner's daily journeys first:** J01–J04, J07, J08 and J11 ([JOURNEYS.md](../JOURNEYS.md)).
2. **Then a small, honest change:** copied from a capture or a trace, nothing guessed. A look-only capture ranks above one that needs the owner's sends or a stopped computer.
3. **Then the number of Gate A cases won.**

**No Gate A case is left to win on a daily journey.** Each of the 32 cases that fail in the stored records falls under one of these:

| Kind | States | Cases |
|---|---|---|
| The six 1.2.3 send states waiting for a recapture: the `header@88` extra in each, choice-answered's card#1 parts | ask-choice, choice-answered, file-sent, file-waiting, pictures-sent, pictures-waiting | 7 |
| 0013's time row (the stand-in face) | file-sent, pictures-sent, pictures-waiting | 3 |
| H4, a product difference: the pictures-waiting alert; Updates' version, 1.3.0 and "You're up to date" | pictures-waiting, settings-updates | 4 |
| Accepted: F10's main-720 file card, A2's picture-viewer offset, F8's separators, F14's Bot's computer card | main-720, picture-viewer, picture-viewer-rest, account-menu, settings-computer | 9 |
| WCAG 1.4.11, on purpose: the off switches' track | settings-computer, settings | 3 |
| Off the daily journeys: F8's Weekly usage width (2), F11's Calendar "27" (1), N5's tablet shape svg (1) | account-menu, connect-apps, new-bot-dialog | 4 |
| F8's mark and QR code: the record is older than #983 | get-mobile | 2 |

So ties on rule 3 are all 0. The table below says what each item wins instead.

## The five

| # | Item | Journey | What is left | Blocker | Wins |
|---|---|---|---|---|---|
| 1 | A1 File size past bytes | J07 | Every file the owner attaches that is over 1 KB shows a size we guessed. Bytes read "25B", as on the oracle. KB and MB are written the same way, but nobody has seen them (`app/src/chat/useConversation.ts` fileSize; behaviour pins only "24B"). The composer's waiting card shows the size, so this needs no send. | A capture, look only. Put a file over 1 KB and one over 1 MB in the oracle's composer without sending. | A new state's cases, then one function and one behaviour rule |
| 2 | F5 Sidebar toggle | J02 | The top bar's sidebar toggle shows on hover. No capture holds it, so it is not built. | A capture: a look-only hover of the oracle's top bar. | A new hover state's cases, then one button and its hover rule |
| 3 | A2 Arrow keys between pictures | J08 | The picture viewer has no arrow keys, because none were traced. | A look-only key trace on the oracle's picture viewer. | Behaviour rules from the trace; 0 Gate A cases |
| 4 | F4 Waking and working | J04 | Asleep breathes and its z's rise (#987). Unreachable's look is ours. Working is read from the fleet stream in our look. Waking up is not built. The 0.79.3 traces show the panel saying "Waking up…" once, at 6332.8 ms in `traces/2026-11-08-create-oracle.json`, after a new bot's first reply. In `-say-hi.json` the panel reads only Unreachable (3032 ms) and Asleep (4625 ms). "Working" appears only in the rail's label ("Oracle, Working") and, in `-storage.json`, in the "Oracle is working" status, never on the card. | A Barkpark host state for *waking*, plus 1.3.0 captures of the card waking, unreachable and working. Those need the computer stopped and started, and a send for working (the owner's). | New states' cases; then the waking look |
| 5 | Q2 Several questions and pick-several | J11 | Several questions, pick-several and a choice's hover are not captured, so their look is ours. A pick-several question has no answered card, live or after a reload (`useConversation.ts` answeredCards). | Sends on the oracle (the owner's). | New states' cases |

Items 1–3 each need only a look-only capture or trace on the oracle (rule O1). Items 4 and 5 need the owner.

## Partial on a daily journey, with nothing left to build

These three are partial, but none of their item files names a gap that a capture or a change here would close:

- **T2 Transcript (J01).** The misses left are 0013's time row (an `outOfScope` of the item) and #295's ruling on the width spacers.
- **T4 Composer (J01).** Its evidence names nothing missing.
- **F10 Every captured width (J02).** Its gate still quotes the 1.2.3 counts. On the 1.3.0 records every width state passes except oracle-main-720 at 53/55, which is the accepted file card. The 12 states are main-720 to main-2000, turn-1040 and panel-closed.

Moving any of them to done, or rewriting the notes, needs a review, as F1, F3 and F9 did in #989.

## Next in line (off the daily journeys)

- **Q3 A pull request's state, J13.** It needs a GitHub read on the server (token code, so a review) and a capture of Activity with open work (sends).
- **Q1 Approval card, J10.** It works, and its look is ours. The oracle did not ask (1.0.3). This needs the owner's decision: set the oracle to Always Ask and allow a send to capture its card, or accept our look.
- **A3 Library list, J09.** The oracle's Library was only captured empty. It needs a capture after its bot has saved something (a send).
- **N1 First-run greeting and "Renamed to …", J12.** Neither was ever captured. It needs a new bot's first run on the oracle as a Gate B trace (the owner's sends).
