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
**Saturday 19 December.** Fifty-two merges on Saturday: 21 merge trains carried 31 changes, 29 of them fixes for edge cases, most in how the app reads a reply and names a link. Quoted code fences, tabs after a mark, icon glyphs and addresses with a sign-in or brackets now read the same in the transcript, the hover preview and voice chat, and Library names a link by its host and path as the reply wrote them. Each fix came with a test that failed before it, and the repo check grew from 550 tests in the first change to 666 by the last train. The last train carried milestone M5b: a live turn can show one read-only MinMacs line, once the host sends it. [The full day](docs/news/2026-12-19.md)
- **Transcript and your own message:** Spaced and underscore rules draw a line, a tab after a heading’s #, a list mark or a task box counts as a space, hex and binary BigInts get code colours, and your own message reads a ```code``` line as words and any line end as a line end. ([#1112](https://github.com/FRIKKern/barkbot/pull/1112), [#1116](https://github.com/FRIKKern/barkbot/pull/1116), [#1134](https://github.com/FRIKKern/barkbot/pull/1134), [#1137](https://github.com/FRIKKern/barkbot/pull/1137), [#1149](https://github.com/FRIKKern/barkbot/pull/1149), [#1155](https://github.com/FRIKKern/barkbot/pull/1155))
- **Preview and voice chat:** The hover preview, the desktop notification and voice chat now read quoted code fences, quoted lists and headings, fence lines inside other fences, a heading’s link #, a reply’s own icon glyphs, and an address’s site and closing bracket the way the transcript does. ([#1110](https://github.com/FRIKKern/barkbot/pull/1110), [#1120](https://github.com/FRIKKern/barkbot/pull/1120), [#1124](https://github.com/FRIKKern/barkbot/pull/1124), [#1128](https://github.com/FRIKKern/barkbot/pull/1128), [#1132](https://github.com/FRIKKern/barkbot/pull/1132), [#1146](https://github.com/FRIKKern/barkbot/pull/1146), [#1147](https://github.com/FRIKKern/barkbot/pull/1147), [#1151](https://github.com/FRIKKern/barkbot/pull/1151), [#1152](https://github.com/FRIKKern/barkbot/pull/1152), [#1153](https://github.com/FRIKKern/barkbot/pull/1153))
- **Library, bots and MinMacs:** Library names links with letters outside ASCII as written and finds them in search, Download all reads 410 and 425 rightly and cleans ZIP names, Open work and Greek search hold at their edges, bot names, drafts and dictation got fixes, live turns can show one MinMacs line, and Friday’s recap went in. ([#1114](https://github.com/FRIKKern/barkbot/pull/1114), [#1118](https://github.com/FRIKKern/barkbot/pull/1118), [#1126](https://github.com/FRIKKern/barkbot/pull/1126), [#1130](https://github.com/FRIKKern/barkbot/pull/1130), [#1141](https://github.com/FRIKKern/barkbot/pull/1141), [#1143](https://github.com/FRIKKern/barkbot/pull/1143), [#1159](https://github.com/FRIKKern/barkbot/pull/1159), [#1122](https://github.com/FRIKKern/barkbot/pull/1122), [#1156](https://github.com/FRIKKern/barkbot/pull/1156), [#1158](https://github.com/FRIKKern/barkbot/pull/1158), [#1136](https://github.com/FRIKKern/barkbot/pull/1136), [#1145](https://github.com/FRIKKern/barkbot/pull/1145), [#1138](https://github.com/FRIKKern/barkbot/pull/1138), [#1161](https://github.com/FRIKKern/barkbot/pull/1161), [#1139](https://github.com/FRIKKern/barkbot/pull/1139))

**Friday 18 December.** Forty-four merges on Friday: 16 merge trains carried 28 changes, 27 of them fixes for edge cases, most in how the app reads a reply. Code fences, Windows line ends, headings, emphasis and table line breaks now read the same in the transcript, Share’s formatted copy, the hover preview and voice chat. Each fix came with a new test that failed before it, and the repo check grew from 445 tests in the first change to 547 by the last train. Thursday’s recap went in with train 25. [The full day](docs/news/2026-12-18.md)
- **Transcript and Share:** A code fence closes only on a line of at least as many of the same mark, ~~~ fences are code, Windows line ends, lines of spaces and a heading’s closing # run read right, and Share’s formatted copy keeps inner marks and table line breaks. ([#1088](https://github.com/FRIKKern/barkbot/pull/1088), [#1092](https://github.com/FRIKKern/barkbot/pull/1092), [#1097](https://github.com/FRIKKern/barkbot/pull/1097), [#1100](https://github.com/FRIKKern/barkbot/pull/1100), [#1103](https://github.com/FRIKKern/barkbot/pull/1103), [#1106](https://github.com/FRIKKern/barkbot/pull/1106), [#1096](https://github.com/FRIKKern/barkbot/pull/1096), [#1102](https://github.com/FRIKKern/barkbot/pull/1102))
- **Preview and voice chat:** The hover preview, the desktop notification and voice chat now read fences, tables, nested and escaped marks, stars inside words, comparisons and links the way the transcript draws them. ([#1070](https://github.com/FRIKKern/barkbot/pull/1070), [#1073](https://github.com/FRIKKern/barkbot/pull/1073), [#1075](https://github.com/FRIKKern/barkbot/pull/1075), [#1079](https://github.com/FRIKKern/barkbot/pull/1079), [#1084](https://github.com/FRIKKern/barkbot/pull/1084), [#1085](https://github.com/FRIKKern/barkbot/pull/1085), [#1094](https://github.com/FRIKKern/barkbot/pull/1094), [#1105](https://github.com/FRIKKern/barkbot/pull/1105), [#1108](https://github.com/FRIKKern/barkbot/pull/1108))
- **Names, lists and files:** A word like constructor no longer crashes dictation or code colours, cuts keep an emoji whole, Library and Open work keep addresses and numbers as written, and Download all, sent history, bot names and docs tables hold at their edges; Thursday’s recap went in too. ([#1064](https://github.com/FRIKKern/barkbot/pull/1064), [#1066](https://github.com/FRIKKern/barkbot/pull/1066), [#1071](https://github.com/FRIKKern/barkbot/pull/1071), [#1077](https://github.com/FRIKKern/barkbot/pull/1077), [#1081](https://github.com/FRIKKern/barkbot/pull/1081), [#1083](https://github.com/FRIKKern/barkbot/pull/1083), [#1087](https://github.com/FRIKKern/barkbot/pull/1087), [#1090](https://github.com/FRIKKern/barkbot/pull/1090), [#1093](https://github.com/FRIKKern/barkbot/pull/1093), [#1099](https://github.com/FRIKKern/barkbot/pull/1099), [#1068](https://github.com/FRIKKern/barkbot/pull/1068))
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
