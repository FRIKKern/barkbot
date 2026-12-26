// Every Chrome the scripts start themselves (Gate A, Gate B, the behaviour run, turn-live, the hero's text widths)
// takes its arguments from here; the mark shooters go through Playwright, which passes its own.
//   --use-mock-keychain: with no usable login keychain (a moved HOME, a locked keychain, a session with no UI)
//   Chrome otherwise waits forever on a keychain prompt it cannot show (barkpark-supervision #302).
// Each start has its own --user-data-dir and its own process group. A start that does not answer within its wait
// (LAUNCH_MS, 60 s, unless the caller waits longer: a loaded CI runner can take more than 15 s) is stopped, group
// and all (SIGTERM, then SIGKILL), and the error names the step that timed out.
import { spawn } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';

export const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
// A rented Linux machine has no mouse, so its Chrome says (hover: none) and (pointer: none), and the app is drawn as on a touch
// screen: the avatar's pencil always lit, its picture never dark, the name with no arrow. The rules hold the app as it is beside a mouse, so there
// Chrome is told that it has one (hover 2 = hover, pointer 4 = fine; Playwright starts its own headless Chrome the same way). Its letters are
// smoothed in grey, as on macOS, and not in colour. On macOS nothing is added.
export const LINUX_ARGS = Object.freeze(['--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4', '--disable-lcd-text']);
export const CHROME_ARGS = Object.freeze(['--headless=new', '--use-mock-keychain', '--disable-gpu', '--hide-scrollbars', ...(process.platform === 'linux' ? LINUX_ARGS : [])]);
export const LAUNCH_MS = 60000;

// One start's arguments: the shared ones, DevTools on `port` (when given), the profile, then the caller's own.
export const chromeArgs = ({ port, profile }, ...more) => {
  if (!profile) throw new Error('a Chrome start needs a --user-data-dir of its own');
  return [...CHROME_ARGS, ...(port ? [`--remote-debugging-port=${port}`] : []), `--user-data-dir=${profile}`, ...more];
};

// Start Chrome in a process group of its own, so a stop takes its helpers with it.
export const startChrome = (bin, where, more = [], options = {}) =>
  spawn(bin, chromeArgs(where, ...more), { stdio: 'ignore', ...options, detached: true });

const exited = (child) => child.exitCode !== null || child.signalCode !== null;
const group = (pid, signal) => {
  try { process.kill(-pid, signal); return true; } catch (e) { return e.code === 'EPERM'; } // EPERM: zombies on macOS
};

// SIGTERM to the whole group, then SIGKILL to what is left after `ms`. Resolves when the group is gone.
export async function stopChrome(child, ms = 5000) {
  const pid = child?.pid;
  if (!pid) return;
  const gone = async (by) => { while (group(pid, 0)) { if (Date.now() > by) return false; await wait(50); } return true; };
  if (!group(pid, 'SIGTERM') || await gone(Date.now() + ms)) return;
  group(pid, 'SIGKILL');
  await gone(Date.now() + ms);
}

// A Chrome's profile, removed. What is left of it may still write there for a moment, so a folder that fills again is tried again.
export const dropProfile = (profile) => rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

// For a run that ends at once (an 'exit' handler can await nothing, so this holds the run up): the group gone and its profile with it.
// One stop and one removal are not enough: a helper started just as the stop comes is missed by it, and one that is stopped can still
// finish what it was writing, so the folder is there again. Both are done again until it has stayed away for QUIET looks, `ms` at most.
const QUIET = 5, LOOK_MS = 20;
export function dropChrome(child, profile, ms = 3000) {
  const ours = child?.pid && !exited(child), by = Date.now() + ms;
  for (let away = 0; away < QUIET && Date.now() < by; away = existsSync(profile) ? 0 : away + 1) {
    if (ours) group(child.pid, 'SIGKILL');
    try { dropProfile(profile); } catch {}
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, LOOK_MS);
  }
}

// Wait up to `ms` (LAUNCH_MS by default) for DevTools on `port`. Past it, or if Chrome exits first, the group is stopped and the
// error says so, named by `step`.
export async function chromeReady(child, port, step, ms = LAUNCH_MS) {
  const by = Date.now() + ms;
  const up = () => fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(1000) }).then((r) => r.ok, () => false);
  while (!exited(child) && Date.now() < by) {
    if (await up()) return;
    await wait(100);
  }
  const why = exited(child) ? `Chrome exited at launch (${child.exitCode ?? child.signalCode})` : `Chrome launch timed out after ${ms / 1000} s`;
  await stopChrome(child);
  throw new Error(`${step}: ${why}: DevTools never answered on port ${port}`);
}

// Run a one-shot Chrome (--dump-dom and the like) and return what it printed. The whole run has `ms` (LAUNCH_MS): past
// it the group is stopped and the error names `step`.
export async function runChrome(bin, where, more, step, ms = LAUNCH_MS) {
  const child = startChrome(bin, where, more, { stdio: ['ignore', 'pipe', 'ignore'] });
  let out = '';
  child.stdout.setEncoding('utf8').on('data', (d) => { out += d; });
  const done = new Promise((ok, no) => { child.once('error', no); child.once('close', (code, signal) => ok({ code, signal })); });
  const timer = new Promise((ok) => { const t = setTimeout(ok, ms, 'late'); done.then(() => clearTimeout(t), () => clearTimeout(t)); });
  const end = await Promise.race([done, timer]);
  if (end === 'late') {
    await stopChrome(child);
    throw new Error(`${step}: Chrome launch timed out after ${ms / 1000} s with no answer`);
  }
  if (end.code !== 0) throw new Error(`${step}: Chrome exited with ${end.code ?? end.signal}`);
  return out;
}
