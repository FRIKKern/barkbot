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
**Sunday 6 December.** 15 pull requests merged, between 00:48 and 11:49 Oslo time. Five change the app so long 1,500-message conversations open 200 rows per frame with no task over 200 ms, sent bubbles match the oracle's timing without losing reply-first ordering or dropped answers, and picking a bot on a long rail keeps it scrolled into view. Five build out the terminal demo in tui/ — including Create your own Barkie with 71 breed choices, two breed-art passes and an exhaustive 306,720-combination art check now wired into CI — while three gate PRs turn main green and make gate-a run automatically on any PR touching gate or behaviour rules. [The full day](docs/news/2026-12-06.md)
- **App timing, replay and rail:** 1,500-message replay batches by frame and draws 200 memoized rows per frame under 200 ms; sent bubbles wait for Barkpark's 202 or a reply-first message and stay shown when the send answer drops; picking a bot keeps its rail tile in view after router scroll restoration ([#934](https://github.com/FRIKKern/barkbot/pull/934), [#940](https://github.com/FRIKKern/barkbot/pull/940), [#941](https://github.com/FRIKKern/barkbot/pull/941), [#943](https://github.com/FRIKKern/barkbot/pull/943), [#946](https://github.com/FRIKKern/barkbot/pull/946))
- **Main's gate and CI guards:** gate-a now runs on any PR changing gate or behaviour rules with or without the label; two timing rules that went red on hosted runners came out pending their fixes; tui-art.yml checks all 71 breed choices on art PRs and all 306,720 option combinations on main and nightly ([#937](https://github.com/FRIKKern/barkbot/pull/937), [#944](https://github.com/FRIKKern/barkbot/pull/944), [#945](https://github.com/FRIKKern/barkbot/pull/945), [#952](https://github.com/FRIKKern/barkbot/pull/952))
- **Terminal demo and Barkie creator:** tui/ terminal demo checked in with a 34-feature map, 45 user checks, Create your own Barkie with 71 breed choices (69 FCI breeds plus two Mixed), breed-standard art passes and zero faults across 306,720 drawn combinations ([#939](https://github.com/FRIKKern/barkbot/pull/939), [#948](https://github.com/FRIKKern/barkbot/pull/948), [#949](https://github.com/FRIKKern/barkbot/pull/949), [#950](https://github.com/FRIKKern/barkbot/pull/950), [#951](https://github.com/FRIKKern/barkbot/pull/951))

**Saturday 5 December.** 76 pull requests merged, between 00:03 and 19:16 Oslo time, and 69 of them change the app. Unread dots and the While you were away card now survive a reload, a setting flipped in one tab takes effect in the others, and after answering a question card, Send again, Jump to latest or Mark up's Done the keyboard focus lands in Prompt instead of on the page. Long conversations got lighter: rules now hold a send in a 2,000-message conversation to no task over 50 ms, and ten letters typed in Library's search to at most 10 link reads, where they made about 3,000. Main's gate-a once ran over 5 hours and left 31 commits without a verdict, so it now stops red at 80 minutes; 70 of the 76 say their tests were not run before CI. [The full day](docs/news/2026-12-05.md)
- **Kept and in step:** unread dots and the away card survive a reload; Send with Command+Enter, spell check and alerts follow across tabs; a new bot starts with your last voice; Today rows turn to Yesterday past midnight; Check for updates answers ([#856](https://github.com/FRIKKern/barkbot/pull/856), [#923](https://github.com/FRIKKern/barkbot/pull/923), [#880](https://github.com/FRIKKern/barkbot/pull/880), [#532](https://github.com/FRIKKern/barkbot/pull/532), [#846](https://github.com/FRIKKern/barkbot/pull/846), [#504](https://github.com/FRIKKern/barkbot/pull/504))
- **Keyboard and screen reader:** the focus goes to Prompt after a question card, Send again, Jump to latest and Mark up's Done; Command+G steps finds; a zoomed picture pans by arrows; the rail tile, viewer zoom, away card and new replies are spoken ([#893](https://github.com/FRIKKern/barkbot/pull/893), [#884](https://github.com/FRIKKern/barkbot/pull/884), [#890](https://github.com/FRIKKern/barkbot/pull/890), [#912](https://github.com/FRIKKern/barkbot/pull/912), [#854](https://github.com/FRIKKern/barkbot/pull/854), [#812](https://github.com/FRIKKern/barkbot/pull/812), [#816](https://github.com/FRIKKern/barkbot/pull/816), [#876](https://github.com/FRIKKern/barkbot/pull/876), [#916](https://github.com/FRIKKern/barkbot/pull/916), [#897](https://github.com/FRIKKern/barkbot/pull/897))
- **Long conversations and main's gate:** a send in 2,000 messages, a scroll in 1,000, Library search and repeated fleet frames do a fraction of the work; gate-a stops red at 80 minutes instead of 6 hours ([#932](https://github.com/FRIKKern/barkbot/pull/932), [#885](https://github.com/FRIKKern/barkbot/pull/885), [#896](https://github.com/FRIKKern/barkbot/pull/896), [#925](https://github.com/FRIKKern/barkbot/pull/925), [#914](https://github.com/FRIKKern/barkbot/pull/914), [#878](https://github.com/FRIKKern/barkbot/pull/878))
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
node scripts/gate-fast.mjs --base origin/main   # the behaviour rules this branch reaches (gate-fast runs them before a merge)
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
