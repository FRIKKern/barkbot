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
**Saturday 26 December.** Nine merge trains and Friday’s recap landed on Saturday. With two tabs open, words you sent from one are no longer gone from the next when the browser is nearly full, and a line tells you when words may already have been sent. On a phone the last message can be read above the red line over the message box, and Find stops where you can see the match. The light theme and narrow windows are easier to read, and the Library shows the names alone, as Grok Bot does. [The full day](docs/news/2026-12-26.md)
- **Words and files you sent:** They stay right from tab to tab, a line says when the browser can’t keep what you write, and a new file stays in the box when a message comes back unsent. ([#1356](https://github.com/FRIKKern/barkbot/pull/1356), [#1360](https://github.com/FRIKKern/barkbot/pull/1360), [#1364](https://github.com/FRIKKern/barkbot/pull/1364), [#1366](https://github.com/FRIKKern/barkbot/pull/1366))
- **Easier to read:** The last message and what Find finds stay clear of the lines over the message box, code and search words are clear in the light theme, and Settings fits a window 320 wide. ([#1361](https://github.com/FRIKKern/barkbot/pull/1361), [#1362](https://github.com/FRIKKern/barkbot/pull/1362), [#1363](https://github.com/FRIKKern/barkbot/pull/1363), [#1365](https://github.com/FRIKKern/barkbot/pull/1365), [#1367](https://github.com/FRIKKern/barkbot/pull/1367), [#1369](https://github.com/FRIKKern/barkbot/pull/1369))
- **Closer to the real app:** Calmer rows in the Library, soft shades under questions and files, finer edges on windows, and a mend for Enter in Safari. ([#1374](https://github.com/FRIKKern/barkbot/pull/1374), [#1376](https://github.com/FRIKKern/barkbot/pull/1376), [#1377](https://github.com/FRIKKern/barkbot/pull/1377))

**Friday 25 December.** Ten merges and Thursday’s recap landed on Friday. Words you type under an open picture are still there after a reload, a file you just sent does not come back to the box, and a file you add goes with the message even if you press Enter at once. Norwegian can be picked for listening and reading aloud. On a phone more of the app can be read and reached, and the message box puts long words over its buttons, as the real app does. [The full day](docs/news/2026-12-25.md)
- **Drafts, tabs and files:** Words under a picture and in another open tab are kept, a sent file stays away, and the line over the box is about what stands in it. ([#1345](https://github.com/FRIKKern/barkbot/pull/1345), [#1346](https://github.com/FRIKKern/barkbot/pull/1346), [#1347](https://github.com/FRIKKern/barkbot/pull/1347), [#1348](https://github.com/FRIKKern/barkbot/pull/1348), [#1353](https://github.com/FRIKKern/barkbot/pull/1353), [#1354](https://github.com/FRIKKern/barkbot/pull/1354))
- **Closer to the real app:** BarkBot is ready to be installed as a window of its own, the side panel is calmer, Norwegian is a language to pick, a phone can open Find, and a file you add stands in the box at once. ([#1355](https://github.com/FRIKKern/barkbot/pull/1355), [#1357](https://github.com/FRIKKern/barkbot/pull/1357), [#1358](https://github.com/FRIKKern/barkbot/pull/1358))
- **Tests and news:** A fault in one of the night’s tests is mended, and Thursday’s recap reached the README. ([#1350](https://github.com/FRIKKern/barkbot/pull/1350), [#1351](https://github.com/FRIKKern/barkbot/pull/1351))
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
