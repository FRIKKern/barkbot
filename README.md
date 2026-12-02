# BarkBot

![The oracle's screen, recreated: the rail, the conversation, and the bot's Activity panel with Suggested, Computer and Voice chat](docs/images/hero.svg)

An AI agent with its own computer. You talk to it here; it works on a machine of its own, keeps going while you are away, and shows its work. Built on [Barkpark](https://github.com/FRIKKern/barkpark): Barkpark keeps the bots, the conversations and the evidence, and a stock `claude -p` on the bot's machine does the work, on the owner's own login.

[![Roadmap: eight slices, each with the reward it ships](docs/images/roadmap.svg)](docs/ROADMAP.md)

## How we build it

```
Grok Bot (the oracle)            BarkBot                          Barkpark
read · one gesture · read ─────► fixtures/ and traces/
                                 build one slice ── /v1/chat ───► chat host ─► claude -p
                                 gates: ours vs oracle, as numbers
                                 someone else signs the journey
```

**Recreate first** ([0005](docs/decisions/0005-recreate-first.md)): every screen, label, size and timing matches Grok Bot before we change anything. We learn it by watching ([0001](docs/decisions/0001-black-box-oracle.md)), never by copying its code, art or font files; those get plain stand-ins of the same size. "1:1" is a number three gates print ([0002](docs/decisions/0002-gates.md)). Each slice is one journey built all the way down, real Barkpark and real `claude` included; the first computer is the owner's Mac. The method in full: [BarkBot Oracle Method](https://guerrilla.barkpark.cloud/papers/barkbot-oracle-method). What gets built: [BarkBot Build Spec](https://guerrilla.barkpark.cloud/papers/barkbot-build-spec).

[![Journeys: one tile per journey, one dot per parity item](docs/images/journeys.svg)](JOURNEYS.md)

## News

<!-- news:start -->
**Sunday 29 November.** 5 pull requests merged, one of them the News for Saturday. BarkBot went on following Grok Bot 1.3.0: Connect apps has its new categories and recommended apps, picture tiles and Create new Bot match it, and the Voice picker opens with the picked voice 96 under the grid's top, so its open state passes 158 of 158 cases. Gate A went from 2,877 of 3,049 cases to 2,993 of 3,046. [The full day](docs/news/2026-11-29.md)
- **Connect apps:** Design &amp; media and Developer tools; Google Drive, Google Calendar, Notion, Slack, Granola and Firecrawl recommended ([#349](https://github.com/FRIKKern/barkbot/pull/349))
- **Small offsets:** picture tiles sized as Grok's at each measured width, Create new Bot opens on the captured pick, Weekly usage laid out by its text's length ([#352](https://github.com/FRIKKern/barkbot/pull/352), [#353](https://github.com/FRIKKern/barkbot/pull/353))
- **Voice picker:** opens with the picked voice 96 under the grid's top, clamped at both ends; 158 of 158 cases pass ([#354](https://github.com/FRIKKern/barkbot/pull/354))

**Saturday 28 November.** One pull request merged: the News for Friday. Nothing in BarkBot itself changed on Saturday, and Gate A stays where Friday left it, at 2,877 of 3,049 cases. [The full day](docs/news/2026-11-28.md)
- **News:** the page and README block for Friday 27 November ([#350](https://github.com/FRIKKern/barkbot/pull/350))
<!-- news:end -->

## Where things live (one fact, one home)

| What | Where |
|---|---|
| Slices and who does what | Barkpark goal `task-e7970acf9582cad2` and its children; snapshot in `parity/board.json` |
| Every item and its status, with evidence | [`parity/items/`](parity/items/), one file per item, listed in [`docs/PARITY.md`](docs/PARITY.md) |
| The spec of "works" | [`JOURNEYS.md`](JOURNEYS.md) |
| The gates, the oracle rules, the pace rules | [`QUALITY.md`](QUALITY.md) |
| Why | [`docs/decisions/`](docs/decisions/), one page each, superseded never edited |
| Captured oracle states (numbers only) | `fixtures/states/` |
| Recorded oracle turns (order and timing only) | `traces/` |
| The app | `app/` (TanStack Start + React); Gate A and the inventory, one file per captured state, in `parity/gate-a/` |
| How we work | [`AGENTS.md`](AGENTS.md), [`CONTRIBUTING.md`](CONTRIBUTING.md) |

## Run it

Node 22.18 or newer: Gate B (and so `npm run land`) imports the app's TypeScript directly, which older Node 22 refuses without a flag.

```sh
npm run check    # doc caps, links, items, fresh pictures, no secrets, inventory, one oracle version, gate records, host guard, transcript scenes, host enroll
npm run board    # snapshot the Barkpark board (needs bp)
npm run docs     # redraw the pictures and PARITY.md
npm run gate     # Gate A and the inventory: the app against every captured oracle state
npm run gate:b   # Gate B: each recorded oracle turn replayed through our chat UI, ±150 ms
npm run behaviour    # every behaviour rule, driven with real mouse, key and focus events
npm run build-check  # a production build carries no test hook (BARKBOT_TEST_*)
npm run land     # from a lane worktree: rebase on main, re-measure the gates, check, push
npm run host:enroll  # once: make this Mac the bot's computer (token from Studio > Chat hosts; -- --again enrolls anew over a working enrollment)
npm run host         # keep running while the bot works, or instead:
npm run host:install-agent  # a LaunchAgent: starts at login, restarts on failure, no terminal (-- --replace stops one in a terminal)
npm run host:agent-status   # installed, loaded, pid, last exit code, logs (~/Library/Logs/BarkBot); host:uninstall-agent removes it
npm run test:host-agent     # the LaunchAgent commands against a scratch HOME and a stand-in launchctl (macOS)
npm run turn:live    # owner-run: one real turn through the app, Barkpark and the bot's computer; needs the owner's Barkpark login and the computer online, not part of land or CI
node scripts/cancel-live.mjs --session <id> --ssh <user@ip>   # owner-run: interrupt a long reply, check the turn ends and no child is left; same needs, not part of land or CI
cd app && pnpm install && pnpm dev   # the app on http://localhost:3170
```
