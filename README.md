<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/brand/wordmark-dark.svg"><img src="docs/images/brand/wordmark-light.svg" alt="BarkBot, a Barkpark project" width="480"></picture></p>

**BarkBot lets you chat with an AI agent that works on its own computer.** Give it a task, then come back to see the conversation and each step of its work in [Barkpark](https://github.com/FRIKKern/barkpark).

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/brand/marks-dark.svg"><img src="docs/images/brand/marks-light.svg" alt="Five BarkBot bots drawn in stitched lines: a Labrador, a corgi, a pug, a frog and a snail. Each in turn sleeps with rising z's, works with small hops, waits for you with big eyes and an amber dot inside a ring, and goes away as a dotted outline."></picture></p>

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/brand/milestones-dark.svg"><img src="docs/images/brand/milestones-light.svg" alt="BarkBot milestones. 1 of 8 slices complete. Talk is next."></picture></p>

Three things matter most.

1. [Run the agent on a computer you choose.](#run-it)
2. [See the bot's replies and Activity side by side.](docs/images/hero.svg)
3. [Measure each workflow against Grok Bot.](#how-we-build-it)

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/brand/hero-dark.svg"><img src="docs/images/brand/hero-light.svg" alt="BarkBot's window. A rail of five bots drawn in stitched lines: a Labrador, a corgi waiting for you with an amber dot in a ring, a pug and a frog asleep, and a dotted snail away. Someone asks Ada, the Labrador, to put last month's receipts into one spreadsheet. Ada works on its own computer, and the Activity panel shows its screen filling the sheet and lists each step. Ada answers with the total, $2,384.50, and the file november.xlsx, then goes back to sleep."></picture></p>

## Run it

Use Node 22.18 or newer and pnpm 9. Sign in to Barkpark with `bp` before opening the app.

```sh
cd app
pnpm install
pnpm dev
```

Open `http://localhost:3170`. For live replies, use a registered Barkpark chat host. See the host setup and contributor commands in [CONTRIBUTING.md](CONTRIBUTING.md#commands).

Everyone who can open this BarkBot sees the same conversations.

## Where we are

**1 of 8 slices complete.** Talk is next. We can compare screens and replay recorded replies. [Signing off on Talk](docs/BOARD.md) still takes a live conversation and an independent review.

[![Roadmap: eight slices, each with the reward it ships](docs/images/roadmap.svg)](docs/ROADMAP.md)

## How we build it

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/brand/architecture-dark.svg"><img src="docs/images/brand/architecture-light.svg" alt="Grok Bot observations guide each BarkBot slice. The Barkpark chat host delivers each message to the agent on the bot’s computer. Gates measure the match and someone else signs off on the journey."></picture>

**Recreate first.** We match Grok Bot before changing how the app works. We use it as our reference, or oracle, and record what appears and when. BarkBot uses its own code and stand-ins for the oracle's art and fonts. [0005](docs/decisions/0005-recreate-first.md) · [0001](docs/decisions/0001-black-box-oracle.md)

Barkpark routes each message to the agent on the bot’s computer. Three gates measure layout, reply order and timing. Someone other than the builder signs off on the journey and names the commit. [0002](docs/decisions/0002-gates.md) · [BarkBot Oracle Method](https://guerrilla.barkpark.cloud/papers/barkbot-oracle-method) · [BarkBot Build Spec](https://guerrilla.barkpark.cloud/papers/barkbot-build-spec)

[![Journeys: one tile per journey, one dot per parity item](docs/images/journeys.svg)](JOURNEYS.md)

## News

<!-- news:start -->
**Wednesday 23 December.** Ten merge trains landed on Wednesday. Your message now stands in the conversation the moment you press Enter, and while the bot is still answering, Enter keeps your words in the box and says why. After a dropped connection an answer stands there once, and the page tells you when the bot may have stopped. The picture viewer, the message box and the width of the conversation follow version 1.11.1 of Grok Bot, the app BarkBot is measured against, and everything in the side panel can be reached in a low window. [The full day](docs/news/2026-12-23.md)
- **Sending and answers:** Your message shows at once, words that can’t go yet wait in the box with the reason, an answer stands once after a dropped connection, and a screen reader hears that the bot replied. ([#1249](https://github.com/FRIKKern/barkbot/pull/1249), [#1289](https://github.com/FRIKKern/barkbot/pull/1289), [#1252](https://github.com/FRIKKern/barkbot/pull/1252), [#1267](https://github.com/FRIKKern/barkbot/pull/1267), [#1301](https://github.com/FRIKKern/barkbot/pull/1301), [#1283](https://github.com/FRIKKern/barkbot/pull/1283), [#1293](https://github.com/FRIKKern/barkbot/pull/1293), [#1297](https://github.com/FRIKKern/barkbot/pull/1297), [#1304](https://github.com/FRIKKern/barkbot/pull/1304))
- **Closer to Grok Bot 1.11.1:** A new picture viewer, a conversation at most 768 wide, and the message box, the preview card and the bots’ faces as measured in the real app. ([#1296](https://github.com/FRIKKern/barkbot/pull/1296), [#1294](https://github.com/FRIKKern/barkbot/pull/1294), [#1260](https://github.com/FRIKKern/barkbot/pull/1260), [#1259](https://github.com/FRIKKern/barkbot/pull/1259))
- **Low windows, phones and Find:** The whole side panel can be reached, long lines stay inside a narrow window, Jump to latest goes all the way, and Enter in Find never sends a half-written message. ([#1258](https://github.com/FRIKKern/barkbot/pull/1258), [#1265](https://github.com/FRIKKern/barkbot/pull/1265), [#1266](https://github.com/FRIKKern/barkbot/pull/1266), [#1280](https://github.com/FRIKKern/barkbot/pull/1280), [#1290](https://github.com/FRIKKern/barkbot/pull/1290), [#1230](https://github.com/FRIKKern/barkbot/pull/1230), [#1292](https://github.com/FRIKKern/barkbot/pull/1292), [#1300](https://github.com/FRIKKern/barkbot/pull/1300), [#1305](https://github.com/FRIKKern/barkbot/pull/1305), [#1270](https://github.com/FRIKKern/barkbot/pull/1270))

**Tuesday 22 December.** Eleven merge trains landed on Tuesday. What you write now stays with its bot when you switch bot or reload in the middle of a send, and after a dropped connection each part of an answer shows once. BarkBot also looks and works much more like version 1.11.1 of Grok Bot, the app it is measured against: every bot has its own picture, a message shows its actions beside it, voice is chosen in one window and a gear opens the bot’s own page. The keyboard’s place is a clear blue ring. [The full day](docs/news/2026-12-22.md)
- **Your words and the answers:** Unsent words, pictures and files wait in their bot’s box, a dropped connection no longer ends an answer early, and when BarkBot cannot answer, it says why. ([#1221](https://github.com/FRIKKern/barkbot/pull/1221), [#1234](https://github.com/FRIKKern/barkbot/pull/1234), [#1248](https://github.com/FRIKKern/barkbot/pull/1248), [#1224](https://github.com/FRIKKern/barkbot/pull/1224), [#1229](https://github.com/FRIKKern/barkbot/pull/1229), [#1180](https://github.com/FRIKKern/barkbot/pull/1180))
- **Closer to Grok Bot 1.11.1:** Bot pictures with eyes, Reply and more beside a message, one Voice window, the bot’s own page with a line about it, and New Bot with a twelfth colour. ([#1185](https://github.com/FRIKKern/barkbot/pull/1185), [#1199](https://github.com/FRIKKern/barkbot/pull/1199), [#1204](https://github.com/FRIKKern/barkbot/pull/1204), [#1186](https://github.com/FRIKKern/barkbot/pull/1186), [#1189](https://github.com/FRIKKern/barkbot/pull/1189), [#1195](https://github.com/FRIKKern/barkbot/pull/1195), [#1205](https://github.com/FRIKKern/barkbot/pull/1205), [#1211](https://github.com/FRIKKern/barkbot/pull/1211))
- **Keyboard, hints and checks:** A blue ring shows where the keyboard is, hints wait for a pointer that stays, and one command compares every control with the recordings. ([#1187](https://github.com/FRIKKern/barkbot/pull/1187), [#1188](https://github.com/FRIKKern/barkbot/pull/1188), [#1201](https://github.com/FRIKKern/barkbot/pull/1201), [#1225](https://github.com/FRIKKern/barkbot/pull/1225), [#1182](https://github.com/FRIKKern/barkbot/pull/1182))
<!-- news:end -->

## Where things live

| What | Where |
|---|---|
| Slice status | Barkpark goal `task-e7970acf9582cad2` and its children. See `parity/board.json` for the snapshot. |
| Every item and its status, with evidence | [`parity/items/`](parity/items/), one file per item, listed in [`docs/PARITY.md`](docs/PARITY.md) |
| What each journey should do | [`JOURNEYS.md`](JOURNEYS.md) |
| Gates and oracle rules | [`QUALITY.md`](QUALITY.md) |
| Decisions and why we made them | [`docs/decisions/`](docs/decisions/) |
| Captured oracle states (numbers only) | `fixtures/states/` |
| Recorded oracle turns (order and timing only) | `traces/` |
| App and screen comparison results | `app/` (TanStack Start and React) and `parity/gate-a/` |
| How we work | [`AGENTS.md`](AGENTS.md), [`CONTRIBUTING.md`](CONTRIBUTING.md) |

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/brand/park-dark.svg"><img src="docs/images/brand/park-light.svg" alt="BarkBot's Cultural World Park in Seoul, South Korea. On Namsan, N Seoul Tower rises behind a pavilion with Dancheong lattice."></picture></p>

The knitted wordmark, rose stitch and milestone art come from the Barkpark brand kit. [Geist and Geist Mono](scripts/hero/Geist-OFL.txt) use the SIL Open Font License. BarkBot has no published software license.

**Barkpark ecosystem** · [barkpark](https://github.com/FRIKKern/barkpark) · [agility-editor](https://github.com/FRIKKern/agility-editor) · [portable-doc](https://github.com/FRIKKern/portable-doc) · [barkpark-studio](https://github.com/FRIKKern/barkpark-studio) · [fluid-editor](https://github.com/FRIKKern/fluid-editor) · [barkever](https://github.com/FRIKKern/barkever) · [barkbot](https://github.com/FRIKKern/barkbot) · [barkdown](https://github.com/FRIKKern/barkdown) · [minmacs](https://github.com/FRIKKern/minmacs) · [barkpark-supervision](https://github.com/FRIKKern/barkpark-supervision)
