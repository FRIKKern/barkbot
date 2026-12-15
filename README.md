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
**Sunday 13 December.** 30 pull requests merged in BarkBot: six merge trains carried 23 PRs, and one CI change merged on its own. A rename, a voice pick, a bot’s look or a Desktop alerts switch that was not saved now keeps the choice on screen, says what a reload will show, and offers Try again. In the Light theme all 28 colour pairs checked now read at WCAG AA, where 22 fell short on main, and in Dark an off switch’s track went from 1.11:1 to 3.04:1. A new merge rule lets main take a change only through a merge train, and npm run check now finds its tests by name instead of a list that 10 of 14 open PRs had been editing. [The full day](docs/news/2026-12-13.md)
- **Saves and words you can trust:** When a rename, a voice pick, a look or a browser-kept switch was not saved, BarkBot keeps the choice, says what a reload will show and offers Try again; a failed bot list says whether trying again can help, and the details panel turns Today into Yesterday at midnight. ([#1013](https://github.com/FRIKKern/barkbot/pull/1013), [#1014](https://github.com/FRIKKern/barkbot/pull/1014), [#1015](https://github.com/FRIKKern/barkbot/pull/1015), [#1016](https://github.com/FRIKKern/barkbot/pull/1016), [#997](https://github.com/FRIKKern/barkbot/pull/997), [#1002](https://github.com/FRIKKern/barkbot/pull/1002), [#1021](https://github.com/FRIKKern/barkbot/pull/1021))
- **Keyboard, screen readers and contrast:** Focus stays where you moved it after a slow Copy or Rename, the phone’s Bots drawer and every menu row show the keyboard’s focus, code blocks and Microphone Test are heard right, and muted words, placeholders and switches read at WCAG AA. ([#1018](https://github.com/FRIKKern/barkbot/pull/1018), [#1020](https://github.com/FRIKKern/barkbot/pull/1020), [#1017](https://github.com/FRIKKern/barkbot/pull/1017), [#1012](https://github.com/FRIKKern/barkbot/pull/1012), [#1022](https://github.com/FRIKKern/barkbot/pull/1022), [#1019](https://github.com/FRIKKern/barkbot/pull/1019), [#1010](https://github.com/FRIKKern/barkbot/pull/1010), [#1023](https://github.com/FRIKKern/barkbot/pull/1023), [#1025](https://github.com/FRIKKern/barkbot/pull/1025))
- **Trains, checks and the reference app:** Get mobile draws stand-ins where the reference app has pictures and three more parity items are done; main takes changes only on a train, tests are found by name, and three browser checks no longer depend on a busy runner or the machine’s voices. ([#983](https://github.com/FRIKKern/barkbot/pull/983), [#989](https://github.com/FRIKKern/barkbot/pull/989), [#1027](https://github.com/FRIKKern/barkbot/pull/1027), [#1011](https://github.com/FRIKKern/barkbot/pull/1011), [#1026](https://github.com/FRIKKern/barkbot/pull/1026), [#1009](https://github.com/FRIKKern/barkbot/pull/1009), [#1028](https://github.com/FRIKKern/barkbot/pull/1028), [#1029](https://github.com/FRIKKern/barkbot/pull/1029), [#1030](https://github.com/FRIKKern/barkbot/pull/1030), [#1031](https://github.com/FRIKKern/barkbot/pull/1031), [#1032](https://github.com/FRIKKern/barkbot/pull/1032), [#1034](https://github.com/FRIKKern/barkbot/pull/1034), [#1035](https://github.com/FRIKKern/barkbot/pull/1035), [#1033](https://github.com/FRIKKern/barkbot/pull/1033))

**Saturday 12 December.** 24 pull requests merged in BarkBot, six of them on the first merge train. When a picture, a text file, a Library download, an update check or the reply stream fails, BarkBot now says why, offers Try again only where it can help, and tells a screen reader once. Two screens now match the reference app in full: Settings’ General page went from 123 to 130 of 130 cases and Connect apps from 168 of 179 to 177 of 178. Ordinary PRs no longer use hosted macOS: the browser rules now run there only for trains, main and a macos label, after the account’s 5 macOS slots were busy 97% of the evening. [The full day](docs/news/2026-12-12.md)
- **Failures you can act on:** Pictures, text files, Library downloads, Check for updates and a stopped reply stream say what went wrong and offer Try again, Sign in again or Listen again where that can help; the status line, Copy code and Go to bot speak and fit better. ([#1001](https://github.com/FRIKKern/barkbot/pull/1001), [#993](https://github.com/FRIKKern/barkbot/pull/993), [#998](https://github.com/FRIKKern/barkbot/pull/998), [#999](https://github.com/FRIKKern/barkbot/pull/999), [#1000](https://github.com/FRIKKern/barkbot/pull/1000), [#1004](https://github.com/FRIKKern/barkbot/pull/1004), [#995](https://github.com/FRIKKern/barkbot/pull/995), [#994](https://github.com/FRIKKern/barkbot/pull/994), [#1007](https://github.com/FRIKKern/barkbot/pull/1007))
- **Closer to the reference app:** Connect apps and Settings’ General and Computer pages draw stand-ins where the reference shows pictures, the asleep computer card breathes, and look-only recordings are ready for what is still unknown. ([#981](https://github.com/FRIKKern/barkbot/pull/981), [#982](https://github.com/FRIKKern/barkbot/pull/982), [#984](https://github.com/FRIKKern/barkbot/pull/984), [#987](https://github.com/FRIKKern/barkbot/pull/987), [#986](https://github.com/FRIKKern/barkbot/pull/986), [#990](https://github.com/FRIKKern/barkbot/pull/990), [#991](https://github.com/FRIKKern/barkbot/pull/991), [#988](https://github.com/FRIKKern/barkbot/pull/988))
- **CI, trains and test harness:** macOS runs only for trains, main and a macos label, the browser rules split over three workers, a newer push cancels an older check, and every Chrome the scripts start skips the keychain. ([#1024](https://github.com/FRIKKern/barkbot/pull/1024), [#1008](https://github.com/FRIKKern/barkbot/pull/1008), [#1006](https://github.com/FRIKKern/barkbot/pull/1006), [#1005](https://github.com/FRIKKern/barkbot/pull/1005), [#985](https://github.com/FRIKKern/barkbot/pull/985), [#996](https://github.com/FRIKKern/barkbot/pull/996), [#992](https://github.com/FRIKKern/barkbot/pull/992))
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
