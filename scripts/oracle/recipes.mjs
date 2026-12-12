// Fixed gestures for the oracle (O3). Nothing else is ever typed or clicked.
// Every recipe that sends a message refuses unless the open bot is the
// throwaway oracle bot (O1): never Grookie, never another real bot.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

export const ORACLE_BOT = process.env.ORACLE_BOT || 'Oracle';

export const RECIPES = {
  // Creates the throwaway bot and records its first-run greeting (J12).
  'new-bot': { kind: 'click', label: 'New Bot', sends: false },
  // In the Create new Bot dialog (1.3.0's sentence case): name the throwaway bot and create it (J12 starts here).
  'create-oracle': { kind: 'create', sends: false },
  'say-hi': { kind: 'send', text: 'Say hi in one short sentence.', sends: true },
  // The oracle hero's turn (docs/images/oracle-hero.svg): the bot checks its own computer before answering.
  storage: { kind: 'send', text: 'How much storage do you have, and where?', sends: true },
  // A reply long enough to scroll the transcript while it streams (owner-approved 2026-11-09).
  'long-answer': { kind: 'send', text: 'Explain in five short paragraphs how ocean tides work.', sends: true },
  // The six looks the owner approved a send each for on 2026-11-14 ("Yes, full send it").
  // Work that changes the bot's computer: the bot may ask leave first (Q1).
  'ask-leave': { kind: 'send', text: 'Create a file called oracle-note.txt in your home folder with the word hi in it.', sends: true },
  // A second try at Q1 if the first did not ask: removing asks leave more readily, and tidies the first.
  'ask-leave-2': { kind: 'send', text: 'Delete the file oracle-note.txt from your home folder.', sends: true },
  // The bot asks back with choices (Q2).
  'ask-choice': { kind: 'send', text: 'Before you answer, ask me one multiple-choice question: which tree do I prefer, maple, cedar or birch? Wait for my choice.', sends: true },
  // Opens the details panel again (Escape closes it).
  'open-details': { kind: 'click', label: 'View conversation details', sends: false },
  // Empties the Prompt box after a held recipe that is not sent.
  clear: { kind: 'clear', sends: false },
  // Sends what a held recipe (ORACLE_HOLD=1) left typed and attached in the composer.
  enter: { kind: 'enter', sends: true },
  // Answers the question card from ask-choice by pressing its second choice (part of that look).
  'choose-b': { kind: 'choose', letter: 'B', sends: true },
  // A file with the message (A1): a small text file made here, nothing from anywhere else.
  file: { kind: 'send', text: 'What does this file say?', sends: true, files: [{ name: 'oracle-note.txt', text: 'hi from the oracle check\n' }] },
  // Five pictures with the message (A2): squares of one colour each, made here. Five, to see a +N tile if there is one.
  pictures: { kind: 'send', text: 'Name the colour of each square in one line.', sends: true, files: ['red', 'green', 'blue', 'yellow', 'purple'].map((c) => ({ name: `${c}.png`, square: c })) },
  // Look only (A1): two text files made here wait in the composer, nothing typed, nothing sent, so the card's size
  // past bytes can be read. 2,600 bytes is 2.6 KB counted in thousands and 2.54 in 1,024s; 1,300,000 bytes is 1.3 MB
  // and 1.24: the wording read tells both the unit and the rounding. Remove each file after the capture.
  'file-sizes': { kind: 'hold', sends: false, files: [{ name: 'oracle-kb.txt', bytes: 2_600 }, { name: 'oracle-mb.txt', bytes: 1_300_000 }] },
  // Look only (F5): the pointer rests, one fixed point at a time, on the empty top strip of the rail (above the bot
  // list) and along the top bar, never on a control, a bot tile or a message, and stops on the first point where a
  // control appears that was not there before (a sidebar toggle shown on hover). No press, no key, nothing typed.
  'top-bar-hover': { kind: 'hover-scan', sends: false, look: true, maxMs: 30_000 },
  // Look only (A2): in Oracle's conversation with the five pictures, the first tile's opener opens the picture
  // viewer (opens only, as the sweep's oracle-picture-viewer), then only the arrow keys, in this fixed order, and
  // Escape to close it. Left first at picture 1 and Right once past picture 5 show whether it wraps or stops.
  'viewer-arrows': { kind: 'keys', sends: false, look: true, maxMs: 20_000, opener: 'Open image full screen', keys: ['ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft'] },
  // Look only (F4): reads the Bot's computer card in the details panel and does nothing else; record.mjs then
  // watches it for --max seconds. The recipe never stops, starts or wakes the computer and never sends.
  'computer-card': { kind: 'watch', sends: false, look: true, maxMs: 5_000 },
};
// The only keys a look-only recipe may press. Enter is not one of them, so a look can never send.
export const LOOK_KEYS = Object.freeze({ ArrowLeft: 37, ArrowRight: 39, Escape: 27 });
// A look's pauses; ORACLE_PAUSE_MS only for the recipe test (0: no waiting).
const pause = (ms) => new Promise((ok) => setTimeout(ok, process.env.ORACLE_PAUSE_MS === undefined ? ms : Number(process.env.ORACLE_PAUSE_MS)));
// Every look stops after its fixed time, whatever the page does.
const deadline = (name, ms) => { const end = Date.now() + ms; return () => { if (Date.now() > end) throw new Error(`${name}: stopped after its fixed ${ms / 1000} s`); }; };
async function lookKey(page, key) {
  if (!Object.hasOwn(LOOK_KEYS, key)) throw new Error(`refusing to press "${key}": a look presses only ${Object.keys(LOOK_KEYS).join(', ')}`);
  for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: LOOK_KEYS[key], nativeVirtualKeyCode: LOOK_KEYS[key] });
}

// Run IN THE PAGE (page.evaluate serialises them).
// The top-bar points: the rail's strip above its bot list, then the top bar's middle row, 16 and 24 apart.
function topBarPoints() {
  const rail = document.querySelector('aside[aria-label="Bots"]')?.getBoundingClientRect();
  const bar = document.querySelector('main header')?.getBoundingClientRect();
  if (!rail || !bar) return null;
  const list = document.querySelector('aside[aria-label="Bots"] [role=region]')?.getBoundingClientRect();
  const strip = Math.max(0, Math.min(list ? list.top : 44, 44));
  const pts = [];
  if (strip >= 16) for (let x = rail.left + 12; x <= rail.right - 12; x += 16) pts.push([Math.round(x), Math.round(strip / 2)]);
  for (let x = bar.left + 8; x <= bar.right - 8; x += 24) pts.push([Math.round(x), Math.round(bar.top + bar.height / 2)]);
  return pts;
}
// Whether the pointer may rest at (x, y): nothing there that a hover could act on or that is the owner's (O1).
function restIsSafe(x, y) {
  const el = document.elementFromPoint(x, y);
  if (!el) return false;
  return !el.closest('button, a, input, textarea, select, [role=button], [role=textbox], [role=link], [role=tab], [role=separator], [role=article], [role=region], [contenteditable=true], [data-rowkey]');
}
// The names of the controls on screen in the window's top 64 pt (the rail's top and the top bar). 'Hide' (Suggested)
// comes and goes with the pointer over the window, as in the sweep's signature, so it never counts as shown by a hover.
function topControls() {
  const shown = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && r.top < 64 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0; };
  return [...new Set([...document.querySelectorAll('button, [role=button]')].filter(shown).map((b) => (b.getAttribute('aria-label') || b.innerText || '').trim().slice(0, 60)).filter((n) => n && n !== 'Hide'))].sort();
}
// Presses the first picture opener wholly on screen; it opens the viewer and acts on nothing.
function openFirstPicture(label) {
  const b = [...document.querySelectorAll('main button')].find((x) => { if (x.getAttribute('aria-label') !== label) return false; const r = x.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && r.width > 0; });
  if (!b) return `no "${label}" wholly on screen: open Oracle's conversation with the five pictures`;
  b.click();
  return 'ok';
}
// The viewer's place ("Media 2 of 5"), or null when it is not open. Out of any text field and any picker first,
// so an arrow key reaches the viewer and never moves a caret or picks a radio. Answers what focus held, if anything.
function viewerReady() {
  if (!document.querySelector('button[aria-label="Back to chat"]')) return { open: false };
  const a = document.activeElement;
  let left = null;
  if (a && a !== document.body && a.closest('input, textarea, select, [contenteditable=true], [role=textbox], [role=radiogroup], [role=radio], [role=listbox], [role=option], [role=menu], [role=menuitem], [role=slider]')) { left = a.getAttribute('aria-label') || a.tagName.toLowerCase(); a.blur(); }
  const still = document.activeElement;
  if (still && still !== document.body && still.closest('input, textarea, select, [contenteditable=true], [role=textbox], [role=radiogroup], [role=listbox], [role=menu], [role=slider]')) return { open: true, stuck: true };
  const place = [...document.querySelectorAll('[role=group][aria-label]')].map((g) => g.getAttribute('aria-label')).find((l) => /^Media \d+ of \d+$/.test(l)) ?? null;
  return { open: true, place, left };
}
// The Bot's computer card's status word, read only. A word longer than a status is kept as a length (O2).
function computerStatus() {
  const panel = document.querySelector('aside[aria-label="Conversation details"]');
  if (!panel) return { card: false };
  const bdis = [...panel.querySelectorAll('bdi')];
  const at = bdis.findIndex((b) => b.innerText.trim() === "Bot's computer");
  if (at < 0) return { card: false };
  const word = bdis[at + 1]?.innerText.trim() ?? '';
  return word.length <= 24 ? { card: true, status: word } : { card: true, statusLength: word.length };
}

async function look(page, name, r) {
  const due = deadline(name, r.maxMs);
  await page.send('Page.bringToFront'); // a window behind others does not paint a hover
  if (r.kind === 'watch') {
    const got = await page.evaluate(computerStatus);
    if (!got?.card) throw new Error("the Bot's computer card is not on screen: open the details panel on Activity first");
    console.error(`computer-card: the card reads ${got.status !== undefined ? `"${got.status}"` : `${got.statusLength} characters`}; watching only`);
    return got;
  }
  if (r.kind === 'hover-scan') {
    const points = await page.evaluate(topBarPoints);
    if (!points?.length) throw new Error('no rail or top bar on screen');
    const before = await page.evaluate(topControls);
    let rested = 0;
    for (const [x, y] of points) {
      due();
      if (!(await page.evaluate(restIsSafe, x, y))) continue;
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      rested++;
      await pause(350);
      const now = await page.evaluate(topControls);
      const shown = now.filter((n) => !before.includes(n));
      if (shown.length) { console.error(`top-bar-hover: at (${x}, ${y}) a control appeared: ${shown.join(', ')}; the pointer stays there`); return { at: [x, y], shown, rested }; }
    }
    console.error(`top-bar-hover: ${rested} points rested on, no control appeared`);
    return { at: null, shown: [], rested };
  }
  if (r.kind === 'keys') {
    const opened = await page.evaluate(openFirstPicture, r.opener);
    if (opened !== 'ok') throw new Error(opened);
    let ready = { open: false };
    for (let t = 0; t < 30 && !ready.open; t++) { due(); await pause(100); ready = await page.evaluate(viewerReady); }
    if (!ready.open) throw new Error('the picture viewer did not open in 3 s; no key pressed');
    await pause(600);
    const places = [ready.place];
    for (const key of r.keys) {
      due();
      const now = await page.evaluate(viewerReady);
      if (!now.open) throw new Error(`the viewer closed before ${key}; stopping, no other key pressed`);
      if (now.stuck) throw new Error(`focus stays in a field or picker before ${key}; stopping, no key pressed there`);
      await lookKey(page, key);
      await pause(700);
      places.push((await page.evaluate(viewerReady)).place ?? null);
    }
    console.error(`viewer-arrows: ${places.join(' -> ')} (keys ${r.keys.join(', ')})`);
    if ((await page.evaluate(viewerReady)).open) await lookKey(page, 'Escape'); // only while the viewer is open: elsewhere Escape closes the panel
    return { places };
  }
  throw new Error(`${name}: no look of kind ${r.kind}`);
}
// A text file of exactly `bytes` bytes, one plain line made here over and over (ASCII: a byte a character).
export const sized = (bytes) => 'oracle size check\n'.repeat(Math.ceil(bytes / 18)).slice(0, bytes);
// How long attach waits for the composer to take the files; ORACLE_ATTACH_MS only for the recipe test.
const ATTACH_MS = () => Number(process.env.ORACLE_ATTACH_MS ?? 2500);
const COLOURS = { red: [220, 30, 30], green: [30, 160, 60], blue: [40, 70, 220], yellow: [235, 200, 40], purple: [140, 60, 190] };
// A square png of one colour, made here.
function squarePng(n, [r, g, b]) {
  const table = Array.from({ length: 256 }, (_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = table[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const body = Buffer.concat([Buffer.from(type), data]); const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body)); return Buffer.concat([len, body, sum]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(n, 0); head.writeUInt32BE(n, 4); head[8] = 8; head[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(n * 3).map((_, i) => [r, g, b][i % 3])]);
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(Array(n).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
}
// Puts a recipe's files into the composer's own file input, as a person picking them would.
async function attach(page, files) {
  const dir = mkdtempSync(join(tmpdir(), 'oracle-files-'));
  const paths = files.map((f) => { const at = join(dir, f.name); writeFileSync(at, f.square ? squarePng(256, COLOURS[f.square]) : f.bytes ? sized(f.bytes) : f.text); return at; });
  // The files go onto the composer's own file input from inside the page, as picking them does.
  // (Through the debug port, answering the Attach files chooser or dropping on the composer
  // leaves it empty in this app, 1.0.3.)
  const made = files.map((f, k) => ({ name: f.name, type: f.square ? 'image/png' : 'text/plain', b64: readFileSync(paths[k]).toString('base64') }));
  const got = await page.evaluate((made) => {
    const input = document.querySelector('main input[type=file]');
    if (!input) return 'the composer has no file input';
    const dt = new DataTransfer();
    for (const m of made) dt.items.add(new File([Uint8Array.from(atob(m.b64), (c) => c.charCodeAt(0))], m.name, { type: m.type }));
    input.files = dt.files;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return 'ok';
  }, made);
  if (got !== 'ok') throw new Error(got);
  await new Promise((ok) => setTimeout(ok, ATTACH_MS()));
}

export async function activeBot(page) {
  return page.evaluate(() => {
    const h = document.querySelector('main header [role=heading]');
    return h ? h.innerText.trim() : null;
  });
}

export async function run(page, name) {
  const r = RECIPES[name];
  if (!r) throw new Error(`unknown recipe ${name}; known: ${Object.keys(RECIPES).join(', ')}`);
  // A held recipe sends nothing, but it still puts files in a composer: only the throwaway bot's (O1). A look
  // sends nothing either, and it too runs only in the throwaway bot.
  if (r.sends || r.kind === 'hold' || r.look) {
    const bot = await activeBot(page);
    if (bot !== ORACLE_BOT) throw new Error(`refusing to ${r.sends ? 'send' : 'look'}: the open bot is "${bot}", not the throwaway "${ORACLE_BOT}" (O1)`);
  }
  if (r.look) return look(page, name, r);
  if (r.kind === 'create') {
    const ok = await page.evaluate(() => {
      const d = document.querySelector('[role=dialog]');
      const h = d?.querySelector('h2');
      if (!h || h.innerText.trim() !== 'Create new Bot') return 'no Create new Bot dialog';
      const input = d.querySelector('input[aria-label="Bot name"]');
      input.focus();
      return document.activeElement === input ? 'ok' : 'could not focus the name field';
    });
    if (ok !== 'ok') throw new Error(ok);
    await page.send('Input.insertText', { text: ORACLE_BOT });
    await new Promise((res) => setTimeout(res, 300));
    const clicked = await page.evaluate(() => {
      const b = [...document.querySelectorAll('[role=dialog] button')].find((x) => x.innerText.trim() === 'Create');
      if (!b || b.disabled) return false;
      b.click();
      return true;
    });
    if (!clicked) throw new Error('Create stayed disabled after naming');
    return;
  }
  const enter = async () => {
    for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) });
  };
  if (r.kind === 'clear') {
    await page.evaluate(() => { const box = document.querySelector('main [role=textbox][aria-label="Prompt"]'); box.focus(); const sel = getSelection(); sel.selectAllChildren(box); });
    for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8, nativeVirtualKeyCode: 8 });
    return;
  }
  if (r.kind === 'enter') {
    const ok = await page.evaluate(() => { const box = document.querySelector('main [role=textbox][aria-label="Prompt"]'); box?.focus(); return !!box && box.innerText.trim().length > 0; });
    if (!ok) throw new Error('nothing is typed in the Prompt box');
    return enter();
  }
  if (r.kind === 'choose') {
    const ok = await page.evaluate((letter) => {
      const b = [...document.querySelectorAll('main button')].find((x) => x.innerText.trim().split('\n')[0] === letter);
      if (!b) return false;
      b.click();
      return true;
    }, r.letter);
    if (!ok) throw new Error(`no choice lettered ${r.letter} on screen`);
    return;
  }
  if (r.kind === 'click') {
    const ok = await page.evaluate((label) => {
      const b = document.querySelector(`button[aria-label="${label}"]`);
      if (!b) return false;
      b.click();
      return true;
    }, r.label);
    if (!ok) throw new Error(`no button labelled "${r.label}"`);
    return;
  }
  const focused = await page.evaluate(() => {
    const box = document.querySelector('main [role=textbox][aria-label="Prompt"]');
    if (!box) return false;
    box.focus();
    return document.activeElement === box || box.contains(document.activeElement);
  });
  if (!focused) throw new Error('could not focus the Prompt box');
  if (r.files) await attach(page, r.files);
  if (r.kind === 'hold') return; // the files wait in the composer: nothing typed, no key pressed
  if (!(await page.evaluate((t) => document.querySelector('main [role=textbox][aria-label="Prompt"]').innerText.trim() === t, r.text))) await page.send('Input.insertText', { text: r.text });
  if (process.env.ORACLE_HOLD) return; // typed and attached, not sent: for a look at the waiting composer
  await new Promise((ok) => setTimeout(ok, 250));
  for (const type of ['keyDown', 'keyUp']) {
    await page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) });
  }
}
