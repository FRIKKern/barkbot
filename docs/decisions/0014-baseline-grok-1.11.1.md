# 0014 BarkBot follows Grok 1.11.1

Date: 2026-12-22 · Status: accepted (lead, on the owner's order of 22 December 2026 to make BarkBot 1:1) · Amends: [0011](0011-baseline-grok-1.3.0.md) (the baseline was 1.3.0)

```
fixtures/states/*.json          GrokBot 1.3.0    still what every case starts from
scripts/lib/grok-1.11.1.mjs     GrokBot 1.11.1   what is drawn otherwise now: named, dated, counted
                                built: false     judged on 1.3.0's look, and reported as waiting
                                built: true      judged on 1.11.1's look; 1.3.0's no longer passes
```

## Context

The real app is at 1.11.1 and has changed where people look: the right panel, the Voice row, the foot of the rail. Under 0011, Gate A and the inventory would go red on exactly the right result. Rest, hover, focus and motion were recorded on 22 December 2026 from pictures of the real app: its content could not be read as elements without restarting it, and a restart may update it.

## Decision

BarkBot follows 1.11.1. The 1.3.0 captures still stand for everything 1.11.1 shows unchanged, and for Settings, the account menu and Connect apps, which were not recorded on 1.11.1 because they show account details.

Each difference is an entry in the list: case, states, what 1.3.0 says, what 1.11.1 shows, picture, date. Whoever builds one sets its `built` in the same pull request. The gate fails on an entry that is untrue of its capture, leaves out a state, makes no difference, or is already built but not marked; and on any difference that is not listed, as before. What Gate A cannot judge is listed too, with the reason.

## Limits

- Pictures at 1x: places are good to about ±1 px, times to ±80 ms. Colours are as drawn, not the app's own values.
- Recorded in one window size with one bot. Other widths take the same step from their own 1.3.0 capture.
- Not recorded: the Library tab, open (1.3.0 has Search where the gear is now); the language list, open, so its rows are judged by name, size and look but not by place; the Voice picker scrolled to either end; the bot at work.

## Considered

- **Wait for captures of 1.11.1.** They need a restart, which may move the version again.
- **Take the changed cases out of the gate.** A skip lets the wrong look through as easily as the right one.
