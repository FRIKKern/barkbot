# The board, read 2026-12-14

```
              BUILT HERE                     SIGNED ON THE BOARD
              code + Gate A/B in this repo   live run, owner, a reviewer naming the sha
              (no new oracle capture)        (bp goal task-e7970acf9582cad2)
S0 Harness    7/7 items                      4/4 criteria   done
S1 Talk       6/8  (T2, T4 partial)          0/3
S2 Frame      4/14                           0/3
S3 Control    1/2  (C1 out, 0012)            0/3
S4 Things     0/3  (A1-A3 partial)           0/3
S5 Ask        0/3  (Q1-Q3 partial)           0/3
S6 Own comp.  0/2                            0/2
S7 Hello      0/5                            0/2
```

Written by hand on main `254676c`. Items are [`parity/items/`](../parity/items/) ([PARITY.md](PARITY.md)); criteria are the Barkpark board, snapshot in [`parity/board.json`](../parity/board.json) (`npm run board`, now dated by `read`).

## What moved since 2026-11-08

- **The board did not.** `parity/board.json` was last written 2026-11-08 (`cd0950a`). Read again with `npm run board` on 2026-12-14: every slice's status and criteria count are the same. The only change to the file is the new `read` date.
- **The repo did.** 564 pull requests merged since 2026-11-08 (517 in the last 30 days, 85 in the last 7). Items went from 7 of 36 done, 19 not yet read on the oracle, to 18 of 44 done, 23 partial, 3 open, 0 unread.
- **Why the criteria stay at 0.** No criterion of S1–S7 is met by code or by a gate alone. Each needs a live run on the owner's computer, an owner-only check, or a sign-off by someone who did not build it. Reviews on the board (2026-12-05, -06, -13) say what is missing; none signed.

## What waits on the oracle, and what does not

| Waits on a new capture of Grok Bot.app | Slice | Recipe |
|---|---|---|
| A1 file size past bytes | S4 | `file-sizes`, look-only ([#990](https://github.com/FRIKKern/barkbot/pull/990)) |
| F5 sidebar toggle on hover, F4 waking and working | S2 | look-only recipes ([#991](https://github.com/FRIKKern/barkbot/pull/991)); F4 also needs a Barkpark host state |
| A2 arrow keys between pictures | S4 | look-only key trace ([#991](https://github.com/FRIKKern/barkbot/pull/991)) |
| Q2, Q3 | S5 | need sends on the oracle: the owner's |

**S1 waits on none of these.** Its Gate B replays turns already recorded (`traces/`, 0.79.3); Gate A for J01 holds (oracle-turn-1040 81/81). #990 unblocks S4's A1, not S1.

## S1: the owner's five minutes

On the owner's Mac, at a main sha, signed in to Barkpark. No Grok Bot.app; nothing is pressed on the oracle.

1. `npm run host:agent-status`: the chat host is online (else `npm run host`).
2. `npm run turn:live`: one real message through Barkpark to the host to claude and back, then a reload. Writes `parity/live/turn.json` (last: 2026-11-11, `ce2823d`). **Criterion 2.**
3. `npm run gate:b`: Gate B on the recorded turns, judged locally (hosted runs skip the working-line-gone budget). Writes `parity/gate-b/` (last: 2026-11-14). **Criterion 1.**
4. Put both records in one PR named with the sha.
5. Then a reviewer who did not build S1 signs on the board, naming that sha. **Criterion 3**: not the owner's step, and not the builder's.
