# Parity: the next five

Ranked 2026-12-12 on main `0f69b324`, against the stored Gate A records (3017/3049 cases over 54 states) and the item files in [`parity/items/`](../parity/items/). Written by hand; [PARITY.md](PARITY.md) is the generated list of every item.

## How they are ranked

1. **The owner's daily journeys first:** J01–J04, J07, J08 and J11 ([JOURNEYS.md](../JOURNEYS.md)).
2. **Then a small, honest change:** copied from a capture or a trace, nothing guessed.
3. **Then the number of Gate A cases won.**

**Left out:**
- the accepted misses: 0013's time row, the six 1.2.3 send states waiting for a recapture, F10's main-720 file card, A2's picture-viewer offset, the F8 separators and F14's Bot's computer card;
- the work in open PRs #983 (F8 Get mobile art), #984 (F14 Online now) and #987 (F4 asleep zzz). #985 and #986 are merged.

**No Gate A case is left to win on a daily journey.** Every case still failing in the stored records is one of these:
- an accepted miss;
- a product difference H4 names (the pictures-waiting alert, the Updates page's version and "You're up to date");
- in an open PR;
- off the daily journeys: F8's Weekly usage width, 2 cases; N5's tablet shape svg, 1 case.

So ties on rule 3 are all 0. The table says what each item wins instead.

## The five

| # | Item | Journey | What is left | Blocker | Wins |
|---|---|---|---|---|---|
| 1 | F1 Left rail | J02 | Its only gap is a stale note: "on 1.2.3 oracle-hover-bot-tile-2 is 0/1". On the 1.3.0 baseline every state it names passes: turn-1040 81/81, main-1280 77/77, main-1600 77/77, panel-closed 50/50, library 64/64, hover-bot-tile-2 1/1 (run 2026-12-12), hover-new-bot 2/2, -connect-apps 2/2, -open-account-menu 1/1. Gate A on main is green on `ab9330c0` (run 48903291810). Rewrite the gate to the 1.3.0 counts and mark it done. | Ready. The done flip needs a review. | 1 item done; 0 cases (they already pass) |
| 2 | F3 Right panel | J03 | Same kind of gap. The note says that on 1.2.3, hover-bot-s-computer, -voice and -language were 0/1, turn-1040 34/51 and library 24/36. They now read 1/1, 1/1, 1/1, 81/81 and 64/64; close, bot-name, edit-bot-avatar and library hovers are 1/1. | Ready. The done flip needs a review. | 1 item done; 0 cases |
| 3 | F9 Library empty state | J03 | Same: "on 1.2.3 oracle-library is 24/36". It now reads 64/64 (run 2026-12-12). | Ready. The done flip needs a review. | 1 item done; 0 cases |
| 4 | A1 File size past bytes | J07 | Every file the owner attaches over 1 KB shows a size we guessed. Bytes read "25B" as on the oracle. KB and MB are written the same way but were never seen (`app/src/chat/useConversation.ts:195-196` fileSize; behaviour pins only "24B"). The composer's waiting card shows the size, so no send is needed. | A capture: look only. Put a file over 1 KB and one over 1 MB in the oracle's composer, without sending. | A new state's cases; then one function and one behaviour rule |
| 5 | F5 Sidebar toggle | J02 | The top bar's sidebar toggle shows on hover. It is not built, because no capture holds it. | A capture: a look-only hover of the oracle's top bar. | A new hover state's cases; then one button and its hover rule |

Items 1–3 fit in one PR: the item files and `npm run docs`. They add no new capability; they make the list tell the truth about what is already on main.

## Next in line

- **F4 waking and working, J04.** Ours stays Asleep while the bot works. It needs a Barkpark host state for *waking* and a capture of each look. One finding: the 0.79.3 turn traces never show the card saying Working. In `traces/2026-11-08-say-hi.json` the panel reads Unreachable at 3032 ms and Asleep at 4625 ms; `-storage.json` has no card text. So the capture should first settle whether the oracle's card has a working state at all. Wait for #987 too, since it changes F4.
- **A2 arrow keys between pictures, J08.** Needs a look-only key trace on the oracle's picture viewer.
- **Q2 several questions and pick-several, J11.** Needs sends on the oracle (the owner's).
- **Q3 a pull request's state, J13** (not a daily journey). Needs a GitHub read on the server (token code: a review) and a capture of Activity with open work (sends).
