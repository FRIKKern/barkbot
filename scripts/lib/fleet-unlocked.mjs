// The bots' states in a browser that refuses Web Locks (chat/fleet-share.ts): each tab opens the stream itself there, so a
// bot that starts working shows it on its tile. Before, no tab got the lock, none opened it, and the tiles stood still.
// In a Chrome of its own with site data blocked, as a person can set it: that refuses the locks and the browser's storage.
// Control: the locks are refused there, and the run's own Chrome beside it, where they work, keeps its one stream.
import { mkdirSync, writeFileSync } from 'node:fs';
import { connect } from '../oracle/cdp.mjs';
import { CHROME, chromeReady, dropProfile, startChrome, stopChrome } from './chrome-launch.mjs';
import { path } from './data.mjs';
import { assertBrowserAllowed } from './no-browser.mjs';

const TILES = () => [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].map((t) => t.getAttribute('aria-label'));

/** A Chrome with site data blocked, from its first page on. `own`: told of its process and its folder, so both go with the run. */
export async function blockedChrome({ freePort, own }) {
  assertBrowserAllowed();   // never on a machine marked no-browser; before anything starts
  const port = await freePort(), profile = path('.cache', `behaviour-blocked-${port}`);
  mkdirSync(`${profile}/Default`, { recursive: true });
  writeFileSync(`${profile}/Default/Preferences`, JSON.stringify({ profile: { default_content_setting_values: { cookies: 2 } } }));
  const child = startChrome(CHROME, { port, profile }, ['--window-size=1040,760', 'about:blank']), open = [];
  own(child, profile);
  const stop = async () => { for (const c of open) c.close(); await stopChrome(child); dropProfile(profile); };
  try {
    await chromeReady(child, port, 'a Chrome with site data blocked');
    const json = async (what) => (await fetch(`http://127.0.0.1:${port}/json/${what}`, { signal: AbortSignal.timeout(5000) })).json();
    const to = async (target) => { const c = await connect(target, port); open.push(c); return c; };
    const browser = await to(await json('version'));
    /** A new tab on `url`. */
    const tab = async (url) => { const { targetId } = await browser.send('Target.createTarget', { url }); const c = await to((await json('list')).find((t) => t.id === targetId)); return { ev: c.evaluate, close: () => browser.send('Target.closeTarget', { targetId }) }; };
    return { tab, stop };
  } catch (e) { await stop(); throw e; }
}

export async function fleetUnlocked({ check, precondition, stub, open, base, until, wait, flip, freePort, own, bot: { name, id }, other: { name: otherName, sid: otherSid } }) {
  await open(`${base}/?bot=${id}`);
  flip(otherSid, 'idle');
  await until(() => stub.fleets.length === 1, 5000, "the run's own Chrome with its one stream").catch(() => {});
  const before = stub.fleets.length, chrome = await blockedChrome({ freePort, own });
  try {
    const tabs = [await chrome.tab(`${base}/?bot=${id}`), await chrome.tab(`${base}/?bot=${id}`)];
    const tiles = () => Promise.all(tabs.map((t) => t.ev(TILES).catch(() => [])));
    await until(async () => (await tiles()).every((l) => l.includes(name) && l.some((x) => x.startsWith(otherName))), 30000, `${name}'s page in both tabs`).catch(() => {});
    const refused = await tabs[0].ev(async () => { try { await navigator.locks.request('any', async () => {}); return null; } catch (e) { return e.name; } });
    const shown = await tiles();
    precondition(`the run's own Chrome has one stream, site data is blocked and the locks refused in the other, and both its tabs show ${name}'s rail with ${otherName}`, before === 1 && refused === 'SecurityError' && shown.every((l) => l.includes(name) && l.some((x) => x.startsWith(otherName) && !/Working/.test(x))), { before, refused, shown });
    await until(() => stub.fleets.length === before + 2, 5000, 'a stream in each tab').catch(() => {});
    const streams = stub.fleets.length - before;
    flip(otherSid, 'working');
    const works = async () => (await tiles()).map((l) => l.includes(`${otherName}, Working`));
    await until(async () => (await works()).every(Boolean), 5000, `${otherName}'s Working in both tabs`).catch(() => {});
    const working = await works();
    check(`a browser with site data blocked, which refuses the locks: each of its two tabs has a stream of the bots' states, and ${otherName} starting to work shows on her tile in both (control: she was not Working before)`, streams === 2 && working.every(Boolean), { streams, working, tiles: await tiles() });
    await tabs[0].close();
    await until(() => stub.fleets.length === before + 1, 5000, 'its stream to go').catch(() => {});
    flip(otherSid, 'idle');
    const idle = async () => { const l = await tabs[1].ev(TILES).catch(() => []); return l.some((x) => x.startsWith(otherName)) && !l.includes(`${otherName}, Working`); };
    await until(idle, 5000, `${otherName}'s Working to go`).catch(() => {});
    await wait(200);
    const left = { streams: stub.fleets.length - before, idle: await idle() };
    check(`one of them closed: its stream goes with it, and the other still hears ${otherName} finish`, left.streams === 1 && left.idle, left);
  } finally {
    flip(otherSid, 'idle');
    await chrome.stop();
    await until(() => stub.fleets.length === before, 5000, 'its streams to go').catch(() => {});
  }
}
