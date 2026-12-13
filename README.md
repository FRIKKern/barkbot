<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/brand/wordmark-dark.svg"><img src="docs/images/brand/wordmark-light.svg" alt="BarkBot, a Barkpark project" width="480"></picture></p>

**BarkBot is a chat app for an AI agent with its own computer.** Give it a task and come back to see what it did. The conversation and the record of its work live in [Barkpark](https://github.com/FRIKKern/barkpark).

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/brand/marks-dark.svg"><img src="docs/images/brand/marks-light.svg" alt="Five BarkBot bots drawn in stitched lines: a Labrador, a corgi, a pug, a frog and a snail. Each in turn sleeps with rising z's, works with small hops, waits for you with big eyes and an amber dot inside a ring, and goes away as a dotted outline."></picture></p>

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/brand/milestones-dark.svg"><img src="docs/images/brand/milestones-light.svg" alt="BarkBot milestones. One of eight slices is complete, with Talk next."></picture></p>

Three things matter most.

1. [Run the agent on a computer you choose.](#run-it)
2. [See the bot's replies and Activity side by side.](docs/images/hero.svg)
3. [Measure each workflow against Grok Bot.](#how-we-build-it)

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/brand/hero-dark.svg"><img src="docs/images/brand/hero-light.svg" alt="BarkBot's window. A rail of five bots drawn in stitched lines: a Labrador, a corgi waiting for you with an amber dot in a ring, a pug and a frog asleep, and a dotted snail away. Someone asks Ada, the Labrador, to put last month's receipts into one spreadsheet. Ada works on its own computer, and the Activity panel shows its screen filling the sheet and lists each step. Ada answers with the total, $2,384.50, and the file november.xlsx, then goes back to sleep."></picture></p>

## Run it

Use Node 22.18 or newer and pnpm. Sign in to Barkpark with `bp` before opening the app.

```sh
cd app
pnpm install
pnpm dev
```

Open `http://localhost:3170`. For live replies, use a registered Barkpark chat host. See the host setup and contributor commands in [CONTRIBUTING.md](CONTRIBUTING.md#commands).

## Where we are

One of eight slices is complete. The first put the comparison checks in place. Talk is the next slice to sign off.

[![Roadmap: eight slices, each with the reward it ships](docs/images/roadmap.svg)](docs/ROADMAP.md)

## How we build it

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/brand/architecture-dark.svg"><img src="docs/images/brand/architecture-light.svg" alt="Grok Bot observations guide each BarkBot slice. Messages go through /v1/chat to the Barkpark chat host and claude -p. Gates measure the match and someone else signs off on the journey."></picture>

**Recreate first.** We match Grok Bot before changing how the app works. We use it as our reference, or oracle, and record what appears and when. BarkBot uses its own code and stand-ins for the oracle's art and fonts. [0005](docs/decisions/0005-recreate-first.md) · [0001](docs/decisions/0001-black-box-oracle.md)

Each slice runs through Barkpark to `claude -p` on the bot's computer. Three gates measure layout, reply order and timing. Someone other than the builder signs off on the journey and names the commit. [0002](docs/decisions/0002-gates.md) · [BarkBot Oracle Method](https://guerrilla.barkpark.cloud/papers/barkbot-oracle-method) · [BarkBot Build Spec](https://guerrilla.barkpark.cloud/papers/barkbot-build-spec)

[![Journeys: one tile per journey, one dot per parity item](docs/images/journeys.svg)](JOURNEYS.md)

## News

<!-- news:start -->
**Saturday 12 December.** 24 pull requests merged in BarkBot, six of them on the first merge train. When a picture, a text file, a Library download, an update check or the reply stream fails, BarkBot now says why, offers Try again only where it can help, and tells a screen reader once. Two screens now match the reference app in full: Settings’ General page went from 123 to 130 of 130 cases and Connect apps from 168 of 179 to 177 of 178. Ordinary PRs no longer use hosted macOS: the browser rules now run there only for trains, main and a macos label, after the account’s 5 macOS slots were busy 97% of the evening. [The full day](docs/news/2026-12-12.md)
- **Failures you can act on:** Pictures, text files, Library downloads, Check for updates and a stopped reply stream say what went wrong and offer Try again, Sign in again or Listen again where that can help; the status line, Copy code and Go to bot speak and fit better. ([#1001](https://github.com/FRIKKern/barkbot/pull/1001), [#993](https://github.com/FRIKKern/barkbot/pull/993), [#998](https://github.com/FRIKKern/barkbot/pull/998), [#999](https://github.com/FRIKKern/barkbot/pull/999), [#1000](https://github.com/FRIKKern/barkbot/pull/1000), [#1004](https://github.com/FRIKKern/barkbot/pull/1004), [#995](https://github.com/FRIKKern/barkbot/pull/995), [#994](https://github.com/FRIKKern/barkbot/pull/994), [#1007](https://github.com/FRIKKern/barkbot/pull/1007))
- **Closer to the reference app:** Connect apps and Settings’ General and Computer pages draw stand-ins where the reference shows pictures, the asleep computer card breathes, and look-only recordings are ready for what is still unknown. ([#981](https://github.com/FRIKKern/barkbot/pull/981), [#982](https://github.com/FRIKKern/barkbot/pull/982), [#984](https://github.com/FRIKKern/barkbot/pull/984), [#987](https://github.com/FRIKKern/barkbot/pull/987), [#986](https://github.com/FRIKKern/barkbot/pull/986), [#990](https://github.com/FRIKKern/barkbot/pull/990), [#991](https://github.com/FRIKKern/barkbot/pull/991), [#988](https://github.com/FRIKKern/barkbot/pull/988))
- **CI, trains and test harness:** macOS runs only for trains, main and a macos label, the browser rules split over three workers, a newer push cancels an older check, and every Chrome the scripts start skips the keychain. ([#1024](https://github.com/FRIKKern/barkbot/pull/1024), [#1008](https://github.com/FRIKKern/barkbot/pull/1008), [#1006](https://github.com/FRIKKern/barkbot/pull/1006), [#1005](https://github.com/FRIKKern/barkbot/pull/1005), [#985](https://github.com/FRIKKern/barkbot/pull/985), [#996](https://github.com/FRIKKern/barkbot/pull/996), [#992](https://github.com/FRIKKern/barkbot/pull/992))

**Friday 11 December.** 15 pull requests merged in BarkBot. The README now opens with a moving picture of BarkBot’s own window, a bot answering a question with a spreadsheet, and a row of the five new line-drawn bots in their four states. Four screens now match the reference app more closely, including a settings page and the Library’s Search button. A test that failed 6 of main’s last 20 check runs was fixed, and browser tests no longer start on the owner’s work machine. [The full day](docs/news/2026-12-11.md)
- **README and brand:** Watch BarkBot’s own window answer a question in the README, see the five line-drawn bots asleep, working, waiting and away, and browse the record of the mark work. ([#970](https://github.com/FRIKKern/barkbot/pull/970), [#969](https://github.com/FRIKKern/barkbot/pull/969), [#967](https://github.com/FRIKKern/barkbot/pull/967), [#968](https://github.com/FRIKKern/barkbot/pull/968), [#973](https://github.com/FRIKKern/barkbot/pull/973))
- **Closer to the reference app:** A long answer scrolled out of sight, the Library’s Search button, a bot’s chat preview and four settings descriptions now line up with the measured reference screens. ([#976](https://github.com/FRIKKern/barkbot/pull/976), [#977](https://github.com/FRIKKern/barkbot/pull/977), [#978](https://github.com/FRIKKern/barkbot/pull/978), [#979](https://github.com/FRIKKern/barkbot/pull/979))
- **Checks and machines:** The art check runs on every PR, browser tests refuse a machine marked no-browser, a macOS run is no longer repeated, and a flaky enrolment test is fixed. ([#966](https://github.com/FRIKKern/barkbot/pull/966), [#971](https://github.com/FRIKKern/barkbot/pull/971), [#974](https://github.com/FRIKKern/barkbot/pull/974), [#972](https://github.com/FRIKKern/barkbot/pull/972), [#975](https://github.com/FRIKKern/barkbot/pull/975), [#980](https://github.com/FRIKKern/barkbot/pull/980))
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

The knitted wordmark and milestone art come from the Barkpark brand kit.

**Barkpark ecosystem** · [barkpark](https://github.com/FRIKKern/barkpark) · [agility-editor](https://github.com/FRIKKern/agility-editor) · [portable-doc](https://github.com/FRIKKern/portable-doc) · [barkpark-studio](https://github.com/FRIKKern/barkpark-studio) · [fluid-editor](https://github.com/FRIKKern/fluid-editor) · [barkever](https://github.com/FRIKKern/barkever) · [barkbot](https://github.com/FRIKKern/barkbot) · [barkdown](https://github.com/FRIKKern/barkdown) · [minmacs](https://github.com/FRIKKern/minmacs) · [barkpark-supervision](https://github.com/FRIKKern/barkpark-supervision)
