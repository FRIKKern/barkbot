# 0012 J05, cancel a reply, is not in phase 1

Date: 2026-12-05 · Status: accepted (lead, on the owner's delegation) · Follows: [0005](0005-recreate-first.md)

```
oracle   Send message ─► the reply streams ─► it lands whole     no Stop, no cancel label
BarkBot  the same; no Stop is built                              J05 waits for phase 2
```

## Context

J05 asks for a cancel that stops a running reply. The oracle has none (item C1). In the four 0.79.3 turn traces the composer's round button never becomes a Stop. On 1.0.3 (2026-11-14, `parity/oracle/cancel.json`) a 53 s reply showed no stop or cancel label and landed whole; Escape closes the details panel. Phase 1 recreates the oracle 1:1 ([0005](0005-recreate-first.md)), so a Stop would be an idea of our own.

The plumbing exists: on 2026-11-13 the chat API's interrupt stopped a streaming reply in under 1 s, kept the partial text and left no child process on the host.

## Decision

J05 is dropped from phase 1, and no Stop is built. In phase 1, S3 Control is J06 alone; the J05 criterion on its slice task is amended to say so. J05 keeps its id (ids are never removed). It comes back in phase 2 as a decision of its own, or sooner if the oracle gains a cancel (O4). S6, the move to the bot's own VM, is left as it is.

## Considered

- **A Stop of our own design now.** Rejected: it breaks 1:1 before every journey reads 1:1.
- **Keep J05 open in phase 1.** Rejected: there is nothing on the oracle to copy, so it could never pass.
