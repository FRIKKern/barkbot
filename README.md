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
**Tuesday 29 December.** Drafts are safer in BarkBot: a closed tab’s draft comes back even if you have switched bots, and a new bot name is saved when you leave with the keys. The first message to a bot asks first if there is already a conversation. Pictures, files and the Library got many small fixes, and the conversation stays still while a bot answers. All of it is on main. [The full day](docs/news/2026-12-29.md)
- **Your words:** Drafts come back, sent words stay out of the box, bot names are saved, and a first message does not start a second conversation. ([#1395](https://github.com/FRIKKern/barkbot/pull/1395), [#1398](https://github.com/FRIKKern/barkbot/pull/1398), [#1396](https://github.com/FRIKKern/barkbot/pull/1396), [#1394](https://github.com/FRIKKern/barkbot/pull/1394), [#1393](https://github.com/FRIKKern/barkbot/pull/1393))
- **Pictures, files and Library:** You can copy text across hundreds of lines, keep a drawing in place, and see which files are new or missing. ([#1402](https://github.com/FRIKKern/barkbot/pull/1402))
- **Reading and tests:** The conversation keeps still, Find waits for all of it, long replies take less work to show, and the night’s tests have more time. ([#1391](https://github.com/FRIKKern/barkbot/pull/1391), [#1400](https://github.com/FRIKKern/barkbot/pull/1400), [#1404](https://github.com/FRIKKern/barkbot/pull/1404), [#1399](https://github.com/FRIKKern/barkbot/pull/1399))

**Monday 28 December.** Words you write while a page or a conversation is still opening are kept, and go to the bot you picked. Find sees words across bold text and line breaks, finds files by their full name, and brings you back to where you were reading. A question from a bot is harder to miss, and the conversation has a faint scroll bar, as in the real app. All of it is on main. [The full day](docs/news/2026-12-28.md)
- **Your words:** What you write during loading survives a reload, one sentence goes to one bot, and an edited message waits until you press Send again. ([#1386](https://github.com/FRIKKern/barkbot/pull/1386), [#1390](https://github.com/FRIKKern/barkbot/pull/1390))
- **Finding and answering:** Find, Go to bot and the Library find more, questions are marked and alerted, and an answer that got stuck can be tried again. ([#1390](https://github.com/FRIKKern/barkbot/pull/1390))
- **Scroll bar and tests:** A faint bar you can drag at the edge of the conversation, a longer limit for the browser checks, and an empty home folder for each test. ([#1375](https://github.com/FRIKKern/barkbot/pull/1375), [#1387](https://github.com/FRIKKern/barkbot/pull/1387), [#1388](https://github.com/FRIKKern/barkbot/pull/1388))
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
