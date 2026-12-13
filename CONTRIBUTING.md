# Contributing

```
claim slice task ─► capture unread items ─► build in a worktree ─► npm run check
       ─► parity/items/ + npm run docs ─► review (risky code) ─► land ─► someone else signs
```

- Read [`AGENTS.md`](AGENTS.md) first; it routes everything else.
- One slice at a time. Finish before widening.
- Commits name the item: `F3: right panel tabs`.
- A pull request carries `Task: task-…`, the oracle numbers it matched, and red-before, green-after.
- main takes a pull request only on a merge train: the fleet merges queued pull requests into one `train/<N>` branch of this repo and opens it as one pull request to main. The ruleset on main requires `check` and `merge-gate`, and only a train gets a `merge-gate` check (any other pull request, a fork's too, shows `not a train`). On a pull request, `check`, `gate-fast` and `tui-art-gate` must be green before it may ride a train. `gate-fast` plans the behaviour rules reached by changed files, plus core rules for printing, voice chat and layout, and runs them on macOS only on a train or with the `macos` label (otherwise it passes with a notice: the train runs them). Preview the plan with `node scripts/gate-fast.mjs --base origin/main`. Shared app and harness files run every rule. For docs alone, the plan selects zero behaviour rules. Gate A runs on GitHub's `macos-15` on pushes to main and on trains, never on another pull request. A train runs every behaviour rule in `gate-fast`, and `merge-gate` is green only when `gate-fast`, `gate-a` and `tui-art-gate` are green on the train's head and the train holds main's newest commit. The `gate-fast` behaviour job uses the owner's Mac Studio (`studio-bb`) for branches in this repo when `USE_STUDIO_RUNNER=true`. Other runs use GitHub's `macos-15` and fork PRs need owner approval first.
- Handoffs are one screen: Why, Fix, Evidence, Limits, Next. They go on the task.
- Evidence lives on the task and in Barkpark media, never in git.
- Generated files are never edited by hand: `docs/images/oracle-hero.svg`, `docs/images/hero.svg` and `docs/images/brand/hero-{light,dark}.svg`, `docs/images/roadmap.svg`, `docs/images/journeys.svg`, `docs/PARITY.md`, the README News block and `docs/news/` (the daily news run), `parity/gate-a/` (`npm run gate`), `parity/gate-b/` (`npm run gate:b`), `parity/board.json` (`npm run board`), `app/src/gate/transcripts.ts` (`node scripts/transcript-scenes.mjs`), `docs/images/brand/marks-light.svg` and `marks-dark.svg` (`npm run marks`, from the mark art in `scripts/marks/`).

## Commands

- `npm run check` checks docs, parity records, generated files, script syntax and offline host and transcript rules.
- `npm run board` snapshots the Barkpark board with `bp`. `npm run docs` redraws the pictures and rebuilds `docs/PARITY.md`. `npm run marks` redraws the README's five bots.
- `npm run gate` compares captured screens and checks the control inventory. `npm run gate:b` replays recorded turns through chat with a ±150 ms timing tolerance.
- `npm run behaviour` drives rules with real mouse, keyboard and focus events.
- `npm run build-check` checks the production build for test hooks.
- `npm run land` rebases the worktree on main, remeasures the gates, checks and pushes. Gate B and land require Node 22.18 or newer to import TypeScript directly.
- `npm run host:enroll` registers this Mac as the bot's computer. Get the enrollment token in Studio under Chat hosts. Use `-- --again` to enroll over a working setup.
- `npm run host` runs the chat host in the terminal. `npm run host:install-agent` starts it at login and restarts it on failure. Use `-- --replace` to stop a host running in a terminal.
- `npm run host:agent-status` shows the background host's status and log paths. `npm run host:uninstall-agent` removes the LaunchAgent.
- `npm run test:host-agent` checks the macOS LaunchAgent commands with a scratch home and a stand-in `launchctl`.
- `npm run turn:live` exercises a real turn through the app, Barkpark and the bot's computer. `node scripts/cancel-live.mjs --session <id> --ssh <user@ip>` checks that an interrupted reply leaves no child process. The owner runs both with their Barkpark login and the computer online.
