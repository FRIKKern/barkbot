# 0013 The time row under the stand-in font is an accepted miss

Date: 2026-12-05 · Status: accepted (lead, on the owner's delegation) · Follows: [0005](0005-recreate-first.md) (font files are never copied)

```
Gate A "time" case (T2)     oracle     ours      off
"Today 8:21 PM"             82.4 pt    84.7 pt   +2.3
"Today 11:31 PM"            84.4 pt    88.5 pt   +4.1
in oracle-pictures-waiting, -file-sent and -pictures-sent (1.2.3)
```

## Context

The day and time row above a conversation's messages misses Gate A in the three states that capture it. Its type, words, x, height and gap match; its width does not. The oracle's font files are never copied (0005), and the stand-in face (F6) sets these strings 2 to 4 pt wider. A word-spacing fitted to one captured time passes that one and misses the other: the time changes with every message, so a spacing fitted to the captures fits the captures, not the face.

## Decision

Keep the stand-in font for now. The time case's three misses are an accepted, documented stand-in difference, not a failure, and they do not hold back S1's sign-off. They stay in Gate A's counts, where they are seen (O4), and T2 names this decision in `outOfScope`. The identity work picks the interface font; when it lands, the time row is measured again and this decision is superseded.

## Considered

- **Fit a spacing to the captured times.** Rejected for the reason above.
- **Hold S1 until the font is picked.** Rejected: the gap is the face, not the transcript.
