// Behaviour: what the frame DOES, rule by rule, as the oracle traces show it. Gate A measures a
// still screen; this drives ours with real CDP mouse, key and focus events and checks each rule.
// Every rule is checked next to a control, which shows the check can fail: the rule's effect is
// absent before the gesture, or a near-miss gesture does not cause it.
//
//   node scripts/behaviour.mjs          start the app and a headless Chrome, run every rule, stop both
//   node scripts/behaviour.mjs --url http://localhost:3170   use an app that is already running
//   --page-ms <ms>   deadline for each browser operation (30000 by default)
//   --workers <n>    run the rules in n workers side by side on this machine (lib/behaviour-workers.mjs); also
//                    BEHAVIOUR_WORKERS=<n>. 3 under the gate-fast workflow, else 1; BEHAVIOUR_WORKERS=1 runs them in order
//
// Exits 1 if any rule fails, or if a precondition does not hold (then nothing was measured).
// The app it starts talks to a stand-in Barkpark (below), never a real one.
// Sources: traces/2026-11-09-rename.json, traces/2026-11-09-unread.json,
// traces/2026-11-09-long-answer.json (all Grok 0.79.3).
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { createServer as httpServer } from 'node:http';
import { mkdirSync, rmSync, writeFileSync, existsSync, readFileSync, writeSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { connect as connectCDP } from './oracle/cdp.mjs';
import { path } from './lib/data.mjs';
import { CHROME, chromeArgs } from './lib/chrome-launch.mjs';
import { gateArgs } from './lib/gate-args.mjs';
import { queueProbe } from './lib/queue-probe.mjs';
import { overlayKeys } from './lib/overlay-keys.mjs';
import { dialogButtons } from './lib/dialog-buttons.mjs';
import { panelCurve } from './lib/panel-curve.mjs';
import { pageFocus } from './lib/page-focus.mjs';
import { windowFocusHolds } from './lib/window-focus.mjs';
