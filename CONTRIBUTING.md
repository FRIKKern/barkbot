# Contributing

```
claim slice task ─► capture unread items ─► build in a worktree ─► npm run check
       ─► parity/items/ + npm run docs ─► review (risky code) ─► land ─► someone else signs
```

- Read [`AGENTS.md`](AGENTS.md) first; it routes everything else.
- One slice at a time. Finish before widening.
- Commits name the item: `F3: right panel tabs`.
- A pull request carries `Task: task-…`, the oracle numbers it matched, and red-before, green-after.
- Main takes only merge trains from this repo (`train/<N>`). A PR needs green `check`, `gate-fast` and `tui-art-gate` to board. Forks need owner approval first. Main requires `check` and `merge-gate`. Only a train containing the latest main with green `gate-fast`, `gate-a` and `tui-art-gate` on its head can pass `merge-gate`.
- Preview with `node scripts/gate-fast.mjs --base origin/main`. See [gate-fast](.github/workflows/gate-fast.yml) for selection, the `macos` label and train checks, [Gate A](.github/workflows/gate.yml) for trains and main, and the [night run](.github/workflows/night.yml), since main leans on a green train with the same files. Both browser jobs run on GitHub-hosted macOS.
- Handoffs are one screen: Why, Fix, Evidence, Limits, Next. They go on the task.
- Evidence lives on the task and in Barkpark media, never in git.
- Generated files are never edited by hand: `docs/images/oracle-hero.svg`, `docs/images/hero.svg` and `docs/images/brand/hero-{light,dark}.svg`, `docs/images/roadmap.svg`, `docs/images/journeys.svg`, `docs/PARITY.md`, the README News block and `docs/news/` (the daily news run), `parity/gate-a/` (`npm run gate`), `parity/gate-b/` (`npm run gate:b`), `parity/board.json` (`npm run board`), `app/src/gate/transcripts.ts` (`node scripts/transcript-scenes.mjs`), `docs/images/brand/marks-light.svg`, `marks-dark.svg`, `favicon.svg`, `app/src/components/mark.ts` and `tui/mark.ts` (`npm run marks`, from the mark art in `scripts/marks/`).

## Commands

- `npm run check` checks docs, parity records, generated files, script syntax and offline host and transcript rules.
- `npm run board` snapshots the Barkpark board with `bp`. `npm run docs` redraws the pictures and rebuilds `docs/PARITY.md`. `npm run marks` redraws the README's five bots.
- `npm run gate` compares captured screens and checks the control inventory. `npm run gate:b` replays recorded turns through chat with a ±150 ms timing tolerance.
- `npm run behaviour` drives real mouse, keyboard and focus events. See [behaviour by name](scripts/check.mjs) for `want` and `retry`. Retry once only when the rule opens its own page.
- `npm run build-check` checks the production build for test hooks.
- `npm run land` rebases on main, remeasures gates, checks, pushes the branch and opens or reuses a PR. Get approval first. Gate B and land require Node 22.18 or newer to import TypeScript directly.
- `npm run host:enroll` registers this Mac as the bot's computer. Get the enrollment token in Studio under Chat hosts. Use `-- --again` to enroll over a working setup.
- `npm run host` runs the chat host in the terminal, on [the locked `claude`](scripts/locked/claude): Claude Opus 5.6 only, text answers, no tools and no files outside the bot's folder. The bot has no Barkpark tools on this host. `npm run host:install-agent` starts it at login and restarts it on failure. Use `-- --replace` to stop a host running in a terminal.
- `npm run host:agent-status` shows the background host's status and log paths. `npm run host:uninstall-agent` removes the LaunchAgent.
- `npm run test:host-agent` checks the macOS LaunchAgent commands with a scratch home and a stand-in `launchctl`.
- `npm run turn:live` exercises a real turn through the app, Barkpark and the bot's computer. `node scripts/cancel-live.mjs --session <id> --ssh <user@ip>` checks that an interrupted reply leaves no child process. The owner runs both with their Barkpark login and the computer online.
