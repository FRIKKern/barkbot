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
**Thursday 24 December.** Eighteen merge trains landed on Thursday, most of them about not losing what you write. Each browser tab keeps its own draft, words you type while the page loads stay in the box, and a file you take out stays out. When a message was not sent, the page says so and what to do, and it no longer asks you to send again what may already have gone. A question the bot asked stays until it is answered, and every bot’s own page has a drawn landscape in its colour. [The full day](docs/news/2026-12-24.md)
- **Drafts, tabs and files:** Each tab has its own draft after a reload, a closed tab’s words come back, you can type on through a load, and a file the browser could not keep is asked for once. ([#1308](https://github.com/FRIKKern/barkbot/pull/1308), [#1342](https://github.com/FRIKKern/barkbot/pull/1342), [#1340](https://github.com/FRIKKern/barkbot/pull/1340), [#1312](https://github.com/FRIKKern/barkbot/pull/1312), [#1329](https://github.com/FRIKKern/barkbot/pull/1329), [#1338](https://github.com/FRIKKern/barkbot/pull/1338), [#1343](https://github.com/FRIKKern/barkbot/pull/1343), [#1339](https://github.com/FRIKKern/barkbot/pull/1339), [#1344](https://github.com/FRIKKern/barkbot/pull/1344))
- **Messages and answers:** A message that was not sent says so, a waiting question stays, and after a dropped connection pictures, cards and answers stand in their right places. ([#1336](https://github.com/FRIKKern/barkbot/pull/1336), [#1323](https://github.com/FRIKKern/barkbot/pull/1323), [#1327](https://github.com/FRIKKern/barkbot/pull/1327), [#1328](https://github.com/FRIKKern/barkbot/pull/1328), [#1314](https://github.com/FRIKKern/barkbot/pull/1314), [#1317](https://github.com/FRIKKern/barkbot/pull/1317), [#1319](https://github.com/FRIKKern/barkbot/pull/1319))
- **Looks and updates:** Landscapes on the bots’ own pages, details closer to Grok Bot 1.11.1, What’s new in plain words, and a page that comes back by itself on the development server. ([#1311](https://github.com/FRIKKern/barkbot/pull/1311), [#1332](https://github.com/FRIKKern/barkbot/pull/1332), [#1330](https://github.com/FRIKKern/barkbot/pull/1330), [#1325](https://github.com/FRIKKern/barkbot/pull/1325), [#1341](https://github.com/FRIKKern/barkbot/pull/1341))

**Wednesday 23 December.** Ten merge trains landed on Wednesday. Your message now stands in the conversation the moment you press Enter, and while the bot is still answering, Enter keeps your words in the box and says why. After a dropped connection an answer stands there once, and the page tells you when the bot may have stopped. The picture viewer, the message box and the width of the conversation follow version 1.11.1 of Grok Bot, the app BarkBot is measured against, and everything in the side panel can be reached in a low window. [The full day](docs/news/2026-12-23.md)
- **Sending and answers:** Your message shows at once, words that can’t go yet wait in the box with the reason, an answer stands once after a dropped connection, and a screen reader hears that the bot replied. ([#1249](https://github.com/FRIKKern/barkbot/pull/1249), [#1289](https://github.com/FRIKKern/barkbot/pull/1289), [#1252](https://github.com/FRIKKern/barkbot/pull/1252), [#1267](https://github.com/FRIKKern/barkbot/pull/1267), [#1301](https://github.com/FRIKKern/barkbot/pull/1301), [#1283](https://github.com/FRIKKern/barkbot/pull/1283), [#1293](https://github.com/FRIKKern/barkbot/pull/1293), [#1297](https://github.com/FRIKKern/barkbot/pull/1297), [#1304](https://github.com/FRIKKern/barkbot/pull/1304))
- **Closer to Grok Bot 1.11.1:** A new picture viewer, a conversation at most 768 wide, and the message box, the preview card and the bots’ faces as measured in the real app. ([#1296](https://github.com/FRIKKern/barkbot/pull/1296), [#1294](https://github.com/FRIKKern/barkbot/pull/1294), [#1260](https://github.com/FRIKKern/barkbot/pull/1260), [#1259](https://github.com/FRIKKern/barkbot/pull/1259))
- **Low windows, phones and Find:** The whole side panel can be reached, long lines stay inside a narrow window, Jump to latest goes all the way, and Enter in Find never sends a half-written message. ([#1258](https://github.com/FRIKKern/barkbot/pull/1258), [#1265](https://github.com/FRIKKern/barkbot/pull/1265), [#1266](https://github.com/FRIKKern/barkbot/pull/1266), [#1280](https://github.com/FRIKKern/barkbot/pull/1280), [#1290](https://github.com/FRIKKern/barkbot/pull/1290), [#1230](https://github.com/FRIKKern/barkbot/pull/1230), [#1292](https://github.com/FRIKKern/barkbot/pull/1292), [#1300](https://github.com/FRIKKern/barkbot/pull/1300), [#1305](https://github.com/FRIKKern/barkbot/pull/1305), [#1270](https://github.com/FRIKKern/barkbot/pull/1270))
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
