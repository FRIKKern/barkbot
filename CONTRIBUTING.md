# Contributing

```
claim slice task ─► capture unread items ─► build in a worktree ─► npm run check
       ─► parity/items/ + npm run docs ─► review (risky code) ─► land ─► someone else signs
```

- Read [`AGENTS.md`](AGENTS.md) first; it routes everything else.
- One slice at a time. Finish before widening.
- Commits name the item: `F3: right panel tabs`.
- A pull request carries `Task: task-…`, the oracle numbers it matched, and red-before, green-after.
- `check` and `gate-fast` hold a merge. `gate-fast` (`gate-fast.yml`, macOS) runs the behaviour rules a pull request's changed files reach, plus a core set (printing, voice chat, layout); its plan step says which and why (`node scripts/gate-fast.mjs --base origin/main`). Shared files (the app's shell, global styles, the build, the behaviour harness) run every rule; docs alone run none. Gate A (`gate.yml`, every rule, about 33 minutes) runs on every push to main, and on a pull request only with the `gate-a` label. gate-fast's `behaviour` job runs on the owner's Mac Studio (self-hosted, label `studio-bb`) when the repo variable `USE_STUDIO_RUNNER` is `true` and the branch is this repository's own; a fork's pull request runs on GitHub's `macos-15` and needs the owner's approval first. `USE_STUDIO_RUNNER=false` sends it back to `macos-15`. Gate A stays on `macos-15`: it holds no merge, and on the Studio's one runner its 33 minutes would hold up `behaviour`, which does.
- Handoffs are one screen: Why, Fix, Evidence, Limits, Next. They go on the task.
- Evidence lives on the task and in Barkpark media, never in git.
- Generated files are never edited by hand: `docs/images/hero.svg`, `docs/images/roadmap.svg`, `docs/images/journeys.svg`, `docs/PARITY.md`, the README News block and `docs/news/` (the daily news run), `parity/gate-a/` (`npm run gate`), `parity/gate-b/` (`npm run gate:b`), `parity/board.json` (`npm run board`), `app/src/gate/transcripts.ts` (`node scripts/transcript-scenes.mjs`).
