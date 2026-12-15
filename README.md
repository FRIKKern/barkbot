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
**Monday 14 December.** The chat roadmap now gives two counts. Six of eight items are built, and all three sign-off criteria are still open. A test that closes Settings during an update check now waits for the first announcement before pressing Escape. [The full day](docs/news/2026-12-14.md)
- **Chat:** The board lists the live conversation, local checks and independent review still needed. ([#1038](https://github.com/FRIKKern/barkbot/pull/1038))
- **Screen readers:** The test waits to hear the start in Settings and the result on the page. ([#1040](https://github.com/FRIKKern/barkbot/pull/1040))

**Sunday 13 December.** 30 pull requests merged in BarkBot: six merge trains carried 23 PRs, and one CI change merged on its own. A rename, a voice pick, a bot’s look or a Desktop alerts switch that was not saved now keeps the choice on screen, says what a reload will show, and offers Try again. In the Light theme all 28 colour pairs checked now read at WCAG AA, where 22 fell short on main, and in Dark an off switch’s track went from 1.11:1 to 3.04:1. A new merge rule lets main take a change only through a merge train, and npm run check now finds its tests by name instead of a list that 10 of 14 open PRs had been editing. [The full day](docs/news/2026-12-13.md)
- **Saves and words you can trust:** When a rename, a voice pick, a look or a browser-kept switch was not saved, BarkBot keeps the choice, says what a reload will show and offers Try again; a failed bot list says whether trying again can help, and the details panel turns Today into Yesterday at midnight. ([#1013](https://github.com/FRIKKern/barkbot/pull/1013), [#1014](https://github.com/FRIKKern/barkbot/pull/1014), [#1015](https://github.com/FRIKKern/barkbot/pull/1015), [#1016](https://github.com/FRIKKern/barkbot/pull/1016), [#997](https://github.com/FRIKKern/barkbot/pull/997), [#1002](https://github.com/FRIKKern/barkbot/pull/1002), [#1021](https://github.com/FRIKKern/barkbot/pull/1021))
- **Keyboard, screen readers and contrast:** Focus stays where you moved it after a slow Copy or Rename, the phone’s Bots drawer and every menu row show the keyboard’s focus, code blocks and Microphone Test are heard right, and muted words, placeholders and switches read at WCAG AA. ([#1018](https://github.com/FRIKKern/barkbot/pull/1018), [#1020](https://github.com/FRIKKern/barkbot/pull/1020), [#1017](https://github.com/FRIKKern/barkbot/pull/1017), [#1012](https://github.com/FRIKKern/barkbot/pull/1012), [#1022](https://github.com/FRIKKern/barkbot/pull/1022), [#1019](https://github.com/FRIKKern/barkbot/pull/1019), [#1010](https://github.com/FRIKKern/barkbot/pull/1010), [#1023](https://github.com/FRIKKern/barkbot/pull/1023), [#1025](https://github.com/FRIKKern/barkbot/pull/1025))
- **Trains, checks and the reference app:** Get mobile draws stand-ins where the reference app has pictures and three more parity items are done; main takes changes only on a train, tests are found by name, and three browser checks no longer depend on a busy runner or the machine’s voices. ([#983](https://github.com/FRIKKern/barkbot/pull/983), [#989](https://github.com/FRIKKern/barkbot/pull/989), [#1027](https://github.com/FRIKKern/barkbot/pull/1027), [#1011](https://github.com/FRIKKern/barkbot/pull/1011), [#1026](https://github.com/FRIKKern/barkbot/pull/1026), [#1009](https://github.com/FRIKKern/barkbot/pull/1009), [#1028](https://github.com/FRIKKern/barkbot/pull/1028), [#1029](https://github.com/FRIKKern/barkbot/pull/1029), [#1030](https://github.com/FRIKKern/barkbot/pull/1030), [#1031](https://github.com/FRIKKern/barkbot/pull/1031), [#1032](https://github.com/FRIKKern/barkbot/pull/1032), [#1034](https://github.com/FRIKKern/barkbot/pull/1034), [#1035](https://github.com/FRIKKern/barkbot/pull/1035), [#1033](https://github.com/FRIKKern/barkbot/pull/1033))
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
