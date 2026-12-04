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
**Thursday 3 December.** Eleven pull requests merged, all between 00:00 and 00:35 Oslo time, and all in the scripts that check BarkBot rather than in the app. Gate A and Gate B now stop with one plain line for a wrong --shape, a missing Chrome or pnpm, or an --only that matches nothing, and take a --url with a trailing slash instead of scoring every state 0. The check names a broken item file, npm run docs writes its 4 pictures from a path with a space, and 4 PRs brought script headers in line with what the code does. [The full day](docs/news/2026-12-03.md)
- **Gates:** one-line stops for a wrong --shape, a missing Chrome or pnpm and an --only that matches nothing; a --url with a trailing slash works ([#704](https://github.com/FRIKKern/barkbot/pull/704), [#705](https://github.com/FRIKKern/barkbot/pull/705), [#706](https://github.com/FRIKKern/barkbot/pull/706), [#707](https://github.com/FRIKKern/barkbot/pull/707))
- **Check and pictures:** a broken item file names itself, npm run docs works from a path with a space, the hero uses the shared SVG escape ([#708](https://github.com/FRIKKern/barkbot/pull/708), [#709](https://github.com/FRIKKern/barkbot/pull/709), [#710](https://github.com/FRIKKern/barkbot/pull/710))
- **Headers:** Gate A's flags, the generators and two behaviour-rule files now describe what they do (comments only) ([#711](https://github.com/FRIKKern/barkbot/pull/711), [#712](https://github.com/FRIKKern/barkbot/pull/712), [#713](https://github.com/FRIKKern/barkbot/pull/713), [#714](https://github.com/FRIKKern/barkbot/pull/714))

**Wednesday 2 December.** 106 pull requests merged. Six in the night made main's behaviour gate (the browser rules that check what BarkBot does) run through again; on the last of them all 798 rules held. Through the day 75 more each added one thing a person can do or see, from Command+K to a Light theme to drawing on a picture, and 11 mended what the day had just added. In the evening 13 tightened the checks and CI; the 106th was Tuesday's News, in the morning. [The full day](docs/news/2026-12-02.md)
- **New to try:** Command+K Go to bot, Command+F find, Command+/ shortcuts, a Light theme, a First message box in Create new Bot, zoom and Mark up in the picture viewer, Library's Download all, waiting pictures kept after a reload ([#607](https://github.com/FRIKKern/barkbot/pull/607), [#631](https://github.com/FRIKKern/barkbot/pull/631), [#673](https://github.com/FRIKKern/barkbot/pull/673), [#617](https://github.com/FRIKKern/barkbot/pull/617), [#675](https://github.com/FRIKKern/barkbot/pull/675), [#645](https://github.com/FRIKKern/barkbot/pull/645), [#663](https://github.com/FRIKKern/barkbot/pull/663), [#664](https://github.com/FRIKKern/barkbot/pull/664), [#677](https://github.com/FRIKKern/barkbot/pull/677))
- **Main's gate:** six fixes for the red behaviour rows, in the checks and, for three, in the app: the picture viewer, Escape in Connect apps' search, and the rail's scroll ([#571](https://github.com/FRIKKern/barkbot/pull/571), [#572](https://github.com/FRIKKern/barkbot/pull/572), [#573](https://github.com/FRIKKern/barkbot/pull/573), [#574](https://github.com/FRIKKern/barkbot/pull/574), [#575](https://github.com/FRIKKern/barkbot/pull/575), [#576](https://github.com/FRIKKern/barkbot/pull/576))
- **Checks and CI:** every script must parse, gate scripts refuse unknown flags and stop on SIGTERM, the check token is read only, and Gate A runs on a pull request only with the gate-a label ([#694](https://github.com/FRIKKern/barkbot/pull/694), [#703](https://github.com/FRIKKern/barkbot/pull/703), [#701](https://github.com/FRIKKern/barkbot/pull/701), [#699](https://github.com/FRIKKern/barkbot/pull/699), [#698](https://github.com/FRIKKern/barkbot/pull/698))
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
