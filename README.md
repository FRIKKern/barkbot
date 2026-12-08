<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/brand/wordmark-dark.svg"><img src="docs/images/brand/wordmark-light.svg" alt="BarkBot, a Barkpark project" width="480"></picture></p>

**BarkBot is a chat app for an AI agent with its own computer.** Give it a task and come back to see what it did. The conversation and the record of its work live in [Barkpark](https://github.com/FRIKKern/barkpark).

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/brand/milestones-dark.svg"><img src="docs/images/brand/milestones-light.svg" alt="BarkBot milestones. One of eight slices is complete, with Talk next."></picture></p>

Three things matter most.

1. [Run the agent on a computer you choose.](#run-it)
2. [See the bot's replies and Activity side by side.](docs/images/hero.svg)
3. [Measure each workflow against Grok Bot.](#how-we-build-it)

![The oracle's screen, recreated with a bot rail, a conversation, and an Activity panel](docs/images/hero.svg)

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
**Monday 7 December.** Four pull requests merged in BarkBot. Sending in a 2,000-row conversation now leaves distant rows out of layout until they near the view and reuses work in the Activity panel. The browser test runner reports a stalled operation after 30 seconds by default and cleans up its processes. [The full day](docs/news/2026-12-07.md)
- **Long conversations:** Lay out distant rows near the view and cache the time and text used by Activity’s Turns card. ([#936](https://github.com/FRIKKern/barkbot/pull/936))
- **Browser checks:** Give browser operations a deadline and identify the stalled step. ([#954](https://github.com/FRIKKern/barkbot/pull/954))
- **Repository:** Add the project favicon and refresh Sunday’s news. ([#955](https://github.com/FRIKKern/barkbot/pull/955), [#953](https://github.com/FRIKKern/barkbot/pull/953))

**Sunday 6 December.** 15 pull requests merged, between 00:48 and 11:49 Oslo time. Five change the app so long 1,500-message conversations open 200 rows per frame with no task over 200 ms, sent bubbles match the oracle's timing without losing reply-first ordering or dropped answers, and picking a bot on a long rail keeps it scrolled into view. Five build out the terminal demo in tui/ — including Create your own Barkie with 71 breed choices, two breed-art passes and an exhaustive 306,720-combination art check now wired into CI — while three gate PRs turn main green and make gate-a run automatically on any PR touching gate or behaviour rules. [The full day](docs/news/2026-12-06.md)
- **App timing, replay and rail:** 1,500-message replay batches by frame and draws 200 memoized rows per frame under 200 ms; sent bubbles wait for Barkpark's 202 or a reply-first message and stay shown when the send answer drops; picking a bot keeps its rail tile in view after router scroll restoration ([#934](https://github.com/FRIKKern/barkbot/pull/934), [#940](https://github.com/FRIKKern/barkbot/pull/940), [#941](https://github.com/FRIKKern/barkbot/pull/941), [#943](https://github.com/FRIKKern/barkbot/pull/943), [#946](https://github.com/FRIKKern/barkbot/pull/946))
- **Main's gate and CI guards:** gate-a now runs on any PR changing gate or behaviour rules with or without the label; two timing rules that went red on hosted runners came out pending their fixes; tui-art.yml checks all 71 breed choices on art PRs and all 306,720 option combinations on main and nightly ([#937](https://github.com/FRIKKern/barkbot/pull/937), [#944](https://github.com/FRIKKern/barkbot/pull/944), [#945](https://github.com/FRIKKern/barkbot/pull/945), [#952](https://github.com/FRIKKern/barkbot/pull/952))
- **Terminal demo and Barkie creator:** tui/ terminal demo checked in with a 34-feature map, 45 user checks, Create your own Barkie with 71 breed choices (69 FCI breeds plus two Mixed), breed-standard art passes and zero faults across 306,720 drawn combinations ([#939](https://github.com/FRIKKern/barkbot/pull/939), [#948](https://github.com/FRIKKern/barkbot/pull/948), [#949](https://github.com/FRIKKern/barkbot/pull/949), [#950](https://github.com/FRIKKern/barkbot/pull/950), [#951](https://github.com/FRIKKern/barkbot/pull/951))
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
