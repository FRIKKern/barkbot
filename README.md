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
**Friday 11 December.** 15 pull requests merged in BarkBot. The README now opens with a moving picture of BarkBot’s own window, a bot answering a question with a spreadsheet, and a row of the five new line-drawn bots in their four states. Four screens now match the reference app more closely, including a settings page and the Library’s Search button. A test that failed 6 of main’s last 20 check runs was fixed, and browser tests no longer start on the owner’s work machine. [The full day](docs/news/2026-12-11.md)
- **README and brand:** Watch BarkBot’s own window answer a question in the README, see the five line-drawn bots asleep, working, waiting and away, and browse the record of the mark work. ([#970](https://github.com/FRIKKern/barkbot/pull/970), [#969](https://github.com/FRIKKern/barkbot/pull/969), [#967](https://github.com/FRIKKern/barkbot/pull/967), [#968](https://github.com/FRIKKern/barkbot/pull/968), [#973](https://github.com/FRIKKern/barkbot/pull/973))
- **Closer to the reference app:** A long answer scrolled out of sight, the Library’s Search button, a bot’s chat preview and four settings descriptions now line up with the measured reference screens. ([#976](https://github.com/FRIKKern/barkbot/pull/976), [#977](https://github.com/FRIKKern/barkbot/pull/977), [#978](https://github.com/FRIKKern/barkbot/pull/978), [#979](https://github.com/FRIKKern/barkbot/pull/979))
- **Checks and machines:** The art check runs on every PR, browser tests refuse a machine marked no-browser, a macOS run is no longer repeated, and a flaky enrolment test is fixed. ([#966](https://github.com/FRIKKern/barkbot/pull/966), [#971](https://github.com/FRIKKern/barkbot/pull/971), [#974](https://github.com/FRIKKern/barkbot/pull/974), [#972](https://github.com/FRIKKern/barkbot/pull/972), [#975](https://github.com/FRIKKern/barkbot/pull/975), [#980](https://github.com/FRIKKern/barkbot/pull/980))

**Thursday 10 December.** Two pull requests merged in BarkBot, both text. The agent guide now lists all five buttons an agent must never press on the reference app, where it used to list three. The README gained Wednesday’s recap. [The full day](docs/news/2026-12-10.md)
- **Agent guide:** Read the full list of five forbidden buttons on the reference app, with the reason, in AGENTS.md. ([#965](https://github.com/FRIKKern/barkbot/pull/965))
- **Documentation:** Read Wednesday’s chat recovery recap from the README. ([#964](https://github.com/FRIKKern/barkbot/pull/964))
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
