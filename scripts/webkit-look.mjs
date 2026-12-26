// A look at BarkBot drawn by WebKit, the engine in Safari, as a Mac window and as an iPhone with touch. Not a gate and in no gate: a "false"
// here is something to look at, not a red. It walks the app, takes a picture at each stop and says what it measured there.
//
// What its lines say:
//   true, false             something a person in Safari would see, right or wrong. Never that this script or Linux is odd
//   can not be known here   this machine can not tell, and why
//   a fact                  how this browser or this window is; nothing is right or wrong about it. Said once
//
// Started by scripts/webkit-steps.sh and only by it: that prepares the machine, and closes the network before this file starts.
//   --empty    only an empty page: says whether WebKit's web process has a sandbox, and ends there, whatever the answer
//   --without-sandbox    go on though WebKit's web process has no sandbox. Only after a yes in words from the one who holds the machine. Nothing
//            but this word on the command line does it: no setting in the surroundings, no default
//
// Playwright is not a dependency of the repo: the first step fetches it, and this file finds it on the PATH. 1.63.0 on purpose: the last one looked
// up with a WebKit of the 26 line (26.6). Unlike Safari 26 that WebKit holds a reader's place by itself, by the top of the paragraph. So the panel
// is walked twice: as this browser is, and with its hold switched off, as Safari 18 to 26 are. Safari 27 also mends the Japanese Enter: played.
// How it ends:
//   0  the walk is walked, whatever it measured
//   1  nothing could be measured
//   2  no Playwright
//   7  libraries WebKit needs are missing; their names are printed
//   8  no sandbox round WebKit's web process, or none could be seen; BarkBot's page was not opened
//   9  the network is not closed; no browser was started
//
// The app is started as scripts/behaviour.mjs starts it, before the same stand-in Barkpark: its own lines are read out of that file and run here,
// so there is one stand-in and not two. The bots, words and pictures are made up below.
//
// What this is not: Safari. It is WebKit on Linux. No keyboard comes up, there is no notch, no speech, and none of the CSS that only iPhones know.
// What our code asks of an iPhone (GestureEvent, a touch screen, the platform's name) is played, and so are a finger that rests and the keyboard.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { appendFileSync, existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { createServer as httpServer } from 'node:http';
import { createRequire } from 'node:module';
import { connect, createServer } from 'node:net';
import { networkInterfaces } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { deflateSync, crc32 } from 'node:zlib';
import { NO_TURN } from '../app/src/chat/run-failure.ts';
import { path } from './lib/data.mjs';
import { assertBrowserAllowed } from './lib/no-browser.mjs';
import { PINNED_VERSION } from './lib/pinned-version.mjs';

const SHOTS = process.env.BARKBOT_SHOTS;
const MOST = 40; // pictures in all
const OFF = 2; // px a line may stand from where it stood

assertBrowserAllowed();

// ── The network is closed, proven before any browser starts ─────────────────────────────────────
{
  const answers = (host) => new Promise((ok) => {
    const s = connect({ host, port: 443 }), end = (v) => { s.destroy(); ok(v); };
    s.setTimeout(4000, () => end(false)).once('connect', () => end(true)).once('error', () => end(false));
  });
  const known = process.env.BARKBOT_OUT; // it answered a moment ago, with the network open (webkit-steps.sh)
  const open = [];
  if (!known) open.push('no address was given to try: start this through scripts/webkit-steps.sh');
  for (const [name, at] of Object.entries(networkInterfaces())) if (at.some((a) => !a.internal)) open.push(`there is a network card, ${name}`);
  for (const host of [known, '1.1.1.1', '2606:4700:4700::1111'].filter(Boolean)) if (await answers(host)) open.push(`${host} answers`);
  if (await Promise.race([lookup('registry.npmjs.org').then(() => true, () => false), new Promise((ok) => setTimeout(ok, 8000, false))])) open.push('names are still looked up');
  if (spawnSync('sudo', ['-n', 'true'], { stdio: 'ignore', timeout: 8000 }).status === 0) open.push('sudo works, so it could be opened again');
  if (open.length) {
    console.error(`NETWORK NOT CLOSED: ${open.join('; ')}. No browser was started.`);
    process.exit(9);
  }
  console.log(`NETWORK CLOSED: ${known}, 1.1.1.1 and an IPv6 address do not answer, no name is looked up, sudo is dead, and there is only 127.0.0.1`);
}

// ── WebKit ──────────────────────────────────────────────────────────────────────────────────────
const bin = (process.env.PATH ?? '').split(delimiter).map((d) => join(d, 'playwright')).find((f) => existsSync(f));
if (!bin) {
  console.error('WebKit look: no playwright on the PATH: run scripts/webkit-steps.sh prepare first.');
  process.exit(2);
}
const root = dirname(realpathSync(bin));
const need = createRequire(join(root, 'index.js'));
const { webkit } = need('./index.js');

let browser;
try {
  browser = await webkit.launch({ timeout: 40000 });
} catch (e) {
  const words = String(e?.message ?? e);
  console.error(words);
  if (/missing dependenc|missing librar|install-deps|shared librar/i.test(words)) {
    console.error('WebKit look: this machine lacks libraries WebKit needs, named above. They belong to scripts/webkit-steps.sh prepare.');
    process.exit(7);
  }
  process.exit(1);
}
console.log(`WebKit ${browser.version()}, fetched by Playwright ${need('./package.json').version}, on ${process.platform}`);

// ── Its sandbox, before anything of BarkBot's ───────────────────────────────────────────────────
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** One process as /proc has it: its name, its parent, and the name it was started by. null: gone, or not ours to read. */
function processOf(pid) {
  try {
    const status = readFileSync(`/proc/${pid}/status`, 'utf8'), field = (k) => status.match(new RegExp(`^${k}:\\s*(\\S+)`, 'm'))?.[1];
    const by = readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0')[0].split('/').at(-1);
    return { pid, name: field('Name'), parent: Number(field('PPid')), by };
  } catch { return null; }
}
/** This browser's web processes, each with those over it, up to this script. One whose parents do not lead here is another browser's. */
function webChains() {
  const chains = [];
  for (const pid of readdirSync('/proc').filter((n) => /^\d+$/.test(n)).map(Number)) {
    let at = processOf(pid);
    if (!at || !/WebProces/.test(`${at.name} ${at.by}`)) continue;
    const chain = [];
    while (at && at.pid !== process.pid && chain.length < 50) { chain.push(at); at = at.parent > 0 ? processOf(at.parent) : null; }
    if (at?.pid === process.pid) chains.push(chain);
  }
  return chains;
}
/** An empty page is opened, and a bwrap must stand over each web process, under this script. What can not be found or read is a NO. */
async function sandbox() {
  let page;
  try {
    // A sandbox that can not be made may leave the page waiting for ever.
    const late = new Promise((_, no) => setTimeout(() => no(new Error('no empty page after 30 s')), 30000).unref());
    late.catch(() => {});
    page = await Promise.race([browser.newPage(), late]);
    await Promise.race([page.goto('about:blank'), late]);
    const end = Date.now() + 10000;
    while (!webChains().length && Date.now() < end) await wait(200);
    await wait(1000); // one more may be on its way
    const chains = webChains();
    if (!chains.length) return { yes: false, why: "this browser's web process was not found in /proc, or its parents could not be read" };
    const names = chains.map((c) => [...c.map((p) => p.name), 'this script'].join(' < ')).join(' ; ');
    const bare = chains.filter((c) => !c.slice(1).some((p) => p.name === 'bwrap')).length;
    return { yes: bare === 0, why: `${names}${bare ? ` (no bwrap over ${bare} of ${chains.length})` : ''}` };
  } catch (e) {
    return { yes: false, why: `could not be looked at: ${String(e?.message ?? e).split('\n')[0]}` };
  } finally {
    await Promise.race([page?.close().catch(() => {}), wait(5000)]);
  }
}
const boxed = await sandbox();
const SANDBOX = `SANDBOX ${boxed.yes ? 'YES' : 'NO'}: ${boxed.why}`;
console.log(SANDBOX);
try { console.log(`Ubuntu's own bar to such sandboxes (apparmor_restrict_unprivileged_userns): ${readFileSync('/proc/sys/kernel/apparmor_restrict_unprivileged_userns', 'utf8').trim()}`); } catch {}
if (process.argv.includes('--empty')) process.exit(boxed.yes ? 0 : 8); // the room it runs in is stopped with it, the browser too
const without = process.argv.slice(2).includes('--without-sandbox');
if (without) console.log('CHOSEN on the command line: --without-sandbox. A missing sandbox does not stop this run.');
if (!boxed.yes && !without) {
  console.error("WebKit look: it ends here, and BarkBot's page was not opened.");
  await Promise.race([browser.close().catch(() => {}), wait(5000)]);
  process.exit(8);
}

// ── The app, before the stand-in of scripts/behaviour.mjs ───────────────────────────────────────
async function until(fn, ms, what) {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { if (await fn()) return; } catch {} await wait(150); }
  throw new Error(`timed out waiting for ${what}`);
}
const freePort = () => new Promise((ok, no) => { const s = createServer().once('error', no).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

async function standIn() {
  const from = '\nconst stub = {', to = "\n}).listen(STUB_PORT, '127.0.0.1', ok));\n";
  const text = readFileSync(path('scripts', 'behaviour.mjs'), 'utf8');
  const a = text.indexOf(from), b = text.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error('the stand-in Barkpark is no longer found in scripts/behaviour.mjs: look for its first and last line there, and mend standIn() here');
  const Run = (async () => {}).constructor;
  return new Run('httpServer', 'createHash', 'freePort', 'NO_TURN', `${text.slice(a, b + to.length)}\nreturn { stub, port: STUB_PORT };`)(httpServer, createHash, freePort, NO_TURN);
}

const kids = [];
process.on('exit', () => { for (const child of kids) if (child.exitCode === null && child.pid) { try { process.kill(-child.pid, 'SIGTERM'); } catch {} } });
process.on('SIGINT', () => process.exit(130));
process.on('SIGTERM', () => process.exit(143));

// ── What it shows: all made up ──────────────────────────────────────────────────────────────────
const HOST = '00000000-0000-4000-8000-000000000001';
const BOTS = [
  { name: 'Ada', id: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d', session: '00000000-0000-4000-8000-0000000000a1' },
  { name: 'Bea', id: 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e', session: '00000000-0000-4000-8000-0000000000b1' },
  { name: 'Cleo', id: 'c3d4e5f6-a7b8-4c9d-8e0f-2a3b4c5d6e7f', session: '00000000-0000-4000-8000-0000000000c1' },
];
const [ADA, BEA, CLEO] = BOTS;
const FINDS = 'lighthouse';
const WORDS = 'the boats lie still in the harbour and the garden by the old library is green all the way down to the water where three children count the gulls'.split(' ');
const some = (n, from) => Array.from({ length: n }, (_, i) => WORDS[(i + from) % WORDS.length]).join(' ');
const ROWS = 150; // over 100: the rows far up are those with a guessed height in Chrome (transcript.css .far)
const READ = 'seq-76'; // the reply that is read further up: its first paragraph is 82 words, and its height is not guessed
const LONG = Array.from({ length: ROWS }, (_, i) => {
  const n = i + 1;
  if (n % 2) return { seq: n, role: 'user', source_markdown: `Question ${n}: how do the boats lie, and what is green this morning?` };
  const more = n % 12 === 0 ? '\n\n```js\nconst boats = 3;\nconsole.log(boats);\n```' : n % 10 === 0 ? '\n\n- The harbour\n- The garden\n- The old library' : '';
  return { seq: n, role: 'assistant', source_markdown: `${some(30 + (n * 7) % 60, n)}.\n\n${n === 32 || n === 92 ? `The ${FINDS} stands at the end of the pier. ` : ''}${some(40 + (n * 5) % 40, n + 9)}.${more}` };
});
const SIDES = [
  'الحديقة خلف المكتبة القديمة.',
  '| المكان | الوقت |\n|---|---|\n| الحديقة القديمة خلف المكتبة | الصباح |\n| الميناء | المساء |',
  '- قفازات\n- مفاتيح\n- خريطة',
  'The garden behind the old library.',
  '| Place | Time |\n|---|---|\n| The old garden behind the library | Morning |\n| Harbour | Evening |',
  '- Gloves\n- Keys\n- Map',
  'A list in a list, and numbers.',
  '- Tea\n  - شاي\n- قهوة\n  - Coffee',
  '1. كتاب\n2. Lamp',
].join('\n\n');
/** Each list item's own words, and the way they are read. */
const ITEMS = { 'قفازات': 'rtl', 'مفاتيح': 'rtl', 'خريطة': 'rtl', Gloves: 'ltr', Keys: 'ltr', Map: 'ltr', Tea: 'ltr', 'شاي': 'rtl', 'قهوة': 'rtl', Coffee: 'ltr', 'كتاب': 'rtl', Lamp: 'ltr' };

/** A made-up picture: hills in two colours, `size` square, as PNG. */
function png(size) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const hill = y > size * (0.6 + 0.12 * Math.sin((x / size) * 7)), at = y * (size * 3 + 1) + 1 + x * 3;
    raw.set(hill ? [40, 110 + Math.round((60 * x) / size), 80] : [120 + Math.round((80 * y) / size), 160, 220], at);
  }
  const part = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), part('IHDR', head), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]);
}

function fill(stub) {
  stub.hosts = [{ id: HOST, name: 'BarkBot Mac', online: true, enrolled: true, revoked: false }];
  stub.fleet = 'idle';
  stub.sessions = BOTS.map((b) => ({ id: b.session, execution_target: 'registered_host', execution_host_id: HOST, inserted_at: '2026-11-15T09:00:00Z', status: 'active' }));
  stub.prefs.set('barkbot.bots', { ids: BOTS.map((b) => b.id) });
  for (const b of BOTS) stub.prefs.set(`barkbot.bot.${b.id}`, { name: b.name, host_id: HOST, session_id: b.session, created_at: '2026-11-15T09:00:00Z' });
  const kept = (name, media_type, bytes) => {
    const id = createHash('sha256').update(bytes).digest('hex');
    stub.pictures.set(`${BEA.session}/${id}`, { data: bytes.toString('base64'), media_type });
    return { id, media_type, byte_size: bytes.length, url: `/v1/chat/sessions/${BEA.session}/attachments/${id}`, name };
  };
  stub.rowsBy.set(ADA.session, LONG);
  stub.rowsBy.set(BEA.session, [
    { seq: 1, role: 'user', source_markdown: 'What is this place?', attachments: [kept('hills.png', 'image/png', png(256)), kept('notes.txt', 'text/plain', Buffer.from('Gloves, keys, a map.\n'))] },
    { seq: 2, role: 'assistant', source_markdown: 'A green hill by the water.' },
    { seq: 3, role: 'user', source_markdown: 'ما هو الطقس اليوم؟' },
    { seq: 4, role: 'assistant', source_markdown: SIDES },
  ]);
  stub.rowsBy.set(CLEO.session, [{ seq: 1, role: 'user', source_markdown: 'apples please' }, { seq: 2, role: 'assistant', source_markdown: 'Here are the apples.' }]);
}

// ── In the page, before its own scripts ─────────────────────────────────────────────────────────
function inPage({ touch, theme, newest }) {
  try { localStorage.setItem('barkbot.theme', theme); localStorage.removeItem('barkbot.textSize'); } catch {}
  // What Safari has and this WebKit may not: our code asks for these three to know where it is.
  if (!('GestureEvent' in window)) window.GestureEvent = class GestureEvent extends UIEvent {};
  for (const [k, value] of [['maxTouchPoints', touch ? 5 : 0], ['platform', touch ? 'iPhone' : 'MacIntel']]) {
    try { Object.defineProperty(Navigator.prototype, k, { configurable: true, get: () => value }); } catch {}
  }
  const one = (s) => (typeof s === 'string' ? document.querySelector(s) : s);
  const transcript = () => document.querySelector('.convo .transcript') ?? document.querySelector('.transcript');
  const r1 = (n) => Math.round(n * 10) / 10;
  /** `read` is called with the conversation after each frame, when it has been drawn: a message sent from the frame comes after its layout and after
   *  all that was mended in it. If the conversation's size is not the one that layout told of, something changed since and has not been drawn: not read.
   *  `heard`: at each new size, before the frame is drawn. Answers how to stop. */
  const drawn = (read, heard) => {
    let on = true, of = null, column = null, size = null;
    const sizeOf = () => { const c = of.firstElementChild?.getBoundingClientRect(); return `${of.clientWidth} ${of.clientHeight} ${c?.width} ${c?.height}`; };
    const room = new ResizeObserver(() => { if (of) { size = sizeOf(); heard?.(); } });
    const after = new MessageChannel();
    const next = () => requestAnimationFrame(() => { if (on) after.port2.postMessage(0); });
    after.port1.onmessage = () => {
      if (!on) return;
      const t = transcript();
      if (t !== of || column !== (t?.firstElementChild ?? null)) { // the first time, or the page has made another
        room.disconnect(); of = t; column = t?.firstElementChild ?? null; size = null;
        if (t) { room.observe(t); if (column) room.observe(column); }
      } else if (t && sizeOf() === size) read(t);
      next();
    };
    next();
    return () => { on = false; room.disconnect(); after.port1.close(); };
  };
  let word = null, seen = null, stop = null;
  const look = {
    transcript,
    box: (s) => { const r = one(s)?.getBoundingClientRect(); return r && r.width ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height } : null; },
    inside: (s) => { const b = look.box(s); return !!b && b.left >= -0.5 && b.top >= -0.5 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5; },
    // In reach: the top thing at its own middle.
    reach: (s) => { const e = one(s), b = look.box(s); return !!b && e.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); },
    gap: () => { const t = transcript(); return t.scrollHeight - t.scrollTop - t.clientHeight; },
    // The last line of the first paragraph of the message `key` comes just under the header: as many lines as there are lie over it.
    read: (key) => {
      const t = transcript(), p = t.querySelector(`[data-key="${key}"] .bubble-text p`), tops = [];
      const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) for (const m of walk.currentNode.data.matchAll(/\S+/g)) {
        const r = document.createRange();
        r.setStart(walk.currentNode, m.index); r.setEnd(walk.currentNode, m.index + 1);
        tops.push(r.getBoundingClientRect().top);
      }
      t.scrollTop += tops.at(-1) - (t.getBoundingClientRect().top + 64);
    },
    // The first word in full sight under the header is the one a person reads. `over`: how much of its paragraph lies over it.
    mark: () => {
      const t = transcript(), line = t.getBoundingClientRect().top + 60;
      word = null;
      for (const words of t.querySelectorAll('.bubble-text')) {
        if (words.getBoundingClientRect().bottom < line) continue;
        const walk = document.createTreeWalker(words, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) for (const m of walk.currentNode.data.matchAll(/\S+/g)) {
          const r = document.createRange();
          r.setStart(walk.currentNode, m.index); r.setEnd(walk.currentNode, m.index + 1);
          const top = r.getBoundingClientRect().top;
          if (top < line) continue;
          const all = document.createRange();
          all.selectNodeContents(walk.currentNode.parentElement.closest('p, li, td, th, pre') ?? words);
          word = { r, top, all };
          return { word: m[0], top, over: r1(look.over()) };
        }
      }
      return null;
    },
    top: () => word?.r.getBoundingClientRect().top ?? null,
    over: () => (word ? word.r.getBoundingClientRect().top - word.all.getBoundingClientRect().top : null),
    // From now on, in every frame as it was drawn. Answers when the first one has been read.
    watch: () => {
      stop?.();
      const now = (seen = { most: 0, layout: 0, frames: 0, over: [Infinity, -Infinity] });
      return new Promise((ok) => {
        const far = () => (word ? Math.abs(look.top() - word.top) : 0);
        stop = drawn(() => {
          if (!word) return ok();
          const over = look.over();
          now.frames++; now.most = Math.max(now.most, far()); now.over = [Math.min(now.over[0], over), Math.max(now.over[1], over)];
          ok();
        }, () => { now.layout = Math.max(now.layout, far()); });
        setTimeout(ok, 1500);
      });
    },
    // How far the word has been from its place in any frame a person saw (`most`), and now. `layout`: the same as the lines had just been laid, before the
    // browser's own last word on the scroll; nobody saw that. `over`: the least and the most there was over the word in its paragraph: with one and the
    // same, no line over it broke anew.
    moved: () => {
      stop?.(); stop = null;
      if (!word || !seen) return null;
      const over = look.over();
      return { most: r1(seen.most), now: r1(Math.abs(look.top() - word.top)), layout: r1(seen.layout), frames: seen.frames, over: [r1(Math.min(seen.over[0], over)), r1(Math.max(seen.over[1], over))] };
    },
    // The side an element's words begin on, by where they lie in it. null: they fill it, and nothing can be said.
    side: (e) => {
      if (!e) return null;
      const r = document.createRange(); r.selectNodeContents(e);
      const w = r.getBoundingClientRect(), b = e.getBoundingClientRect(), left = w.left - b.left, right = b.right - w.right;
      return Math.abs(left - right) < 4 ? null : right < left ? 'right' : 'left';
    },
    // A list item: how far its own words, not those of a list in it, begin from its edge. Its dot or number stands just outside that edge, in the `dot` px
    // between it and its list's own. `room`: what is left beside the words; with none, both sides are the same.
    item: (li) => {
      const r = document.createRange(), under = li.querySelector(':scope > :is(ul, ol)');
      r.selectNodeContents(li);
      if (under) r.setEndBefore(under);
      const w = r.getBoundingClientRect(), b = li.getBoundingClientRect(), dir = getComputedStyle(li).direction, rtl = dir === 'rtl', list = li.closest('.bubble-text > :is(ul, ol)').getBoundingClientRect();
      return { words: r.toString().trim(), dir, from: r1(rtl ? b.right - w.right : w.left - b.left), room: r1(b.width - w.width), dot: r1(rtl ? list.right - b.right : b.left - list.left) };
    },
    // Where the conversation's very last letter stands.
    last: () => {
      const words = [...transcript().querySelectorAll('.bubble-text')].at(-1), walk = document.createTreeWalker(words, NodeFilter.SHOW_TEXT);
      let text = null;
      while (walk.nextNode()) if (/\S/.test(walk.currentNode.data)) text = walk.currentNode;
      if (!text) return null;
      const i = text.data.trimEnd().length, r = document.createRange();
      r.setStart(text, i - 1); r.setEnd(text, i);
      const b = r.getBoundingClientRect();
      return { top: b.top, bottom: b.bottom };
    },
    // A finger, by hand: only our own listeners hear it. The browser neither scrolls nor lifts anything by it.
    finger: (type, e, x, y) => {
      const ev = new Event(type, { bubbles: true, cancelable: true }), at = { identifier: 1, target: e, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y };
      const down = type === 'touchend' || type === 'touchcancel' ? [] : [at];
      for (const [k, v] of [['touches', down], ['targetTouches', down], ['changedTouches', [at]]]) Object.defineProperty(ev, k, { value: v });
      e.dispatchEvent(ev);
      return ev.defaultPrevented;
    },
    // The keyboard, by hand: the page keeps its height and only a part of it is seen (chat/above-keyboard.ts).
    keyboard: (seen) => {
      const view = (window.__view ??= window.visualViewport);
      for (const [k, value] of [['height', seen?.height], ['pageTop', seen?.top], ['offsetTop', seen?.top], ['scale', 1]]) { if (seen) Object.defineProperty(view, k, { configurable: true, value }); else delete view[k]; }
      view.dispatchEvent(new Event('resize'));
    },
    // A long conversation as it comes: its last rows first, the rest after them (rowsFirst.ts). `rows`: how many stood there, at each step.
    // From the first picture with the newest message on (`first`, ms after the page was asked for) till all have stood a while (`all`).
    // `early`: frames with rows in them before the page's own code had them, which is what puts it at its end.
    coming: { rows: [], first: null, all: null, frames: 0, furthest: 0, early: 0, done: false },
  };
  {
    const c = look.coming;
    let left = 600, still = 0;
    const end = drawn((t) => {
      const rows = t.querySelectorAll('.turn[data-key]'), n = rows.length;
      if (n && rows[n - 1].dataset.key === newest.key) {
        if (!('hydrated' in t.dataset)) c.early++;
        else {
          c.first ??= Math.round(performance.now());
          if (c.rows.at(-1) !== n) c.rows.push(n);
          c.frames++; c.furthest = Math.max(c.furthest, r1(look.gap()));
          if (n >= newest.n) { c.all ??= Math.round(performance.now()); still++; }
        }
      }
      if (still >= 15 || --left <= 0) { c.done = true; end(); }
    });
  }
  window.__look = look;
}

// ── The walk ────────────────────────────────────────────────────────────────────────────────────
// Written as it goes: if the time is up, what was measured till then is kept.
const keep = (text) => { if (SHOTS) appendFileSync(join(SHOTS, 'measured.txt'), `${text}\n`); };
const tell = (text) => { console.log(text); keep(text); };
const tally = { true: 0, false: 0, unknown: 0, unfinished: 0 };
const facts = new Set(); // those said
let taken = 0;
const troubles = new Map(); // what the console said, and how often
const stopped = new Map(); // addresses that are not BarkBot's own, and how often they were asked for

let base;
/** The page reaches BarkBot's own address and no other: each other request is stopped here, and printed at the end. This is Playwright's
 *  stop inside the browser, not a wall round the machine. */
async function ownOnly(context) {
  const other = (url) => url.host !== new URL(base).host;
  const note = (address) => { const u = new URL(address), k = `${u.protocol}//${u.host}${u.pathname}`.slice(0, 200); if (!stopped.has(k)) console.log(`  STOPPED, not BarkBot's own address: ${k}`); stopped.set(k, (stopped.get(k) ?? 0) + 1); };
  await context.route(other, (route) => { note(route.request().url()); return route.abort(); });
  await context.routeWebSocket(other, (socket) => { note(socket.url()); return socket.close(); });
}
/** One stop's own page, with the ways to it. */
async function stopPage(context, run, stop, had) {
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.setDefaultNavigationTimeout(60000);
  const heard = (text) => { const t = `${text}`.replaceAll(base, '').split('\n')[0].slice(0, 300); const was = troubles.get(t) ?? { n: 0, at: `${run.name} ${stop}` }; was.n++; troubles.set(t, was); };
  page.on('console', (m) => { if (m.type() === 'error') heard(m.text()); });
  page.on('pageerror', (e) => heard(`uncaught: ${e.message}`));
  page.on('dialog', (d) => d.accept().catch(() => {}));
  const ev = (f, a) => page.evaluate(f, a);
  const press = (s) => { const at = typeof s === 'string' ? page.locator(s).first() : s; return run.touch ? at.tap() : at.click(); };
  const seen = (s) => page.locator(s).first().isVisible();
  const open = async (address) => {
    await page.goto(`${base}${address}`);
    await until(() => ev(() => { const a = document.querySelector('.app'); return document.readyState === 'complete' && !!a && Object.keys(a).some((k) => k.startsWith('__reactFiber$')); }), 40000, `the page ${address}`);
    // A held scene takes no theme from the browser's store.
    await ev((t) => { if (t === 'light') document.documentElement.dataset.theme = 'light'; }, run.theme);
    await wait(500);
  };
  const line = (word, what, detail) => tell(`  ${word} · ${what}${detail === undefined ? '' : `  ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
  const say = (what, value, detail) => {
    tally[value === null ? 'unknown' : value]++;
    line(value === null ? 'can not be known here' : value, what, detail);
  };
  /** How this browser or this window is: neither true nor false, and once is enough. */
  const fact = (what, detail) => {
    const k = `${what} ${JSON.stringify(detail)}`;
    if (facts.has(k)) return;
    facts.add(k);
    line('a fact', what, detail);
  };
  /** The line read, by what `moved` saw: whether it stayed, and whether anything was asked of the page. */
  const held = (what, v) => {
    if (!v || !v.frames) return say(what, null, v ?? 'there was no word to follow');
    const stayed = Math.max(v.most, v.now) <= OFF, anew = v.over[1] - v.over[0] >= 10;
    say(`${what}${!stayed ? '' : anew ? ' (the lines over it in its paragraph broke anew, and it stood)' : ' (no line over it broke anew, so this asked nothing of the page)'}`, stayed, v);
  };
  const shot = async (name, clip) => {
    if (!SHOTS || !run.pictures.includes(name) || had.has(name)) return;
    if (taken >= MOST) return tell(`  no picture of ${name}: ${MOST} are taken`);
    taken++; had.add(name);
    const file = `${run.name}-${name}.png`;
    await page.screenshot({ path: join(SHOTS, file), ...(clip ? { clip } : {}) });
    tell(`  picture ${file}`);
  };
  // All its rows: the last ones stand there first, and the rest come right after.
  const talk = async (bot, rows) => {
    await open(`/?bot=${bot.id}`);
    await until(() => ev(([n, r]) => document.querySelector('.convo-head [role=heading]')?.textContent.trim() === n && document.querySelectorAll('.transcript .bubble').length >= r, [bot.name, rows]), 30000, `${bot.name}'s conversation`);
    await wait(500);
  };
  const isOpen = () => ev(() => document.querySelector('.app').dataset.panel === 'open');
  const panel = async (want) => {
    if ((await isOpen()) === want) return;
    await press(want ? 'button[aria-label="View conversation details"]' : 'aside.details button[aria-label="Close"]');
    await until(async () => (await isOpen()) === want, 4000, `the panel ${want ? 'open' : 'closed'}`);
    await wait(700); // its motion
  };
  const rail = async () => { if (await seen('.rail-toggle')) { await press('.rail-toggle'); await wait(500); } };
  const settings = async () => {
    await rail();
    await press('button[aria-label^="Open account menu"]');
    await press(page.locator('.overlay [role=menuitem]').filter({ hasText: /^\s*Settings/ }).first());
    await page.locator('[role=dialog][aria-label="BarkBot settings"]').waitFor();
    await wait(400);
  };
  /** Further up, in the middle of the conversation, at the last line of a long paragraph; the word read there. */
  const further = async () => {
    await ev((key) => __look.read(key), READ);
    await wait(300);
    await ev((key) => __look.read(key), READ); // rows passed on the way may have got their true height
    await wait(400);
    return ev(() => __look.mark());
  };
  return { page, ev, press, seen, open, say, fact, held, shot, talk, panel, isOpen, rail, settings, further, run };
}

const stops = {
  async open({ ev, say, shot, talk, run }) {
    await talk(ADA, ROWS);
    const v = await ev(() => ({ app: __look.box('.app'), high: innerHeight, wide: innerWidth, page: document.documentElement.scrollWidth, composer: __look.inside('.convo > .composer-wrap .composer'), name: __look.reach('.convo-head > .bot-pill'),
      gap: __look.gap(), letters: parseFloat(getComputedStyle(document.querySelector('.convo > .composer-wrap .prompt')).fontSize), coarse: matchMedia('(pointer: coarse)').matches, theme: document.documentElement.dataset.theme ?? null, ground: getComputedStyle(document.body).backgroundColor, bots: __look.box('.rail-toggle')?.width ?? null }));
    say('the app is just as tall as the window', Math.abs(v.app.height - v.high) < 1, { app: v.app.height, window: v.high });
    say('nothing lies outside the window at the side', v.page <= v.wide, { page: v.page, window: v.wide });
    say("the message box is whole in the window, and the bot's name in reach", v.composer && v.name);
    say('the conversation opens at its end', v.gap < 2, { gap: v.gap });
    await until(() => ev(() => __look.coming.done), 8000, 'the rows to stand still').catch(() => {});
    const c = await ev(() => __look.coming);
    say('and is at its end in every frame from the first with the newest message in it, also while the earlier ones come over it', c.frames ? c.furthest < 2 : null, c);
    say(`the window is ${run.theme}`, (v.theme === 'light') === (run.theme === 'light'), { theme: v.theme, ground: v.ground });
    if (run.touch) {
      say('the letters a person writes are 16 or more, so Safari does not zoom', v.coarse ? v.letters >= 16 : null, v.coarse ? { letters: v.letters } : 'this WebKit does not call its screen a touch screen (pointer: coarse), so that rule sleeps');
      say('letters keep their size held sideways, and nothing lies under the camera', null, 'no notch here, and -webkit-touch-callout, by which those rules know an iPhone, is not in WebKit on Linux');
    }
    await shot('open');
  },

  async long({ ev, say, fact, shot, talk }) {
    await talk(ADA, ROWS);
    const came = await ev(() => __look.coming);
    tell(`  the newest message stood there ${came.first ?? 'an unknown number of'} ms after the page was asked for, and all ${ROWS} ${came.all ?? 'an unknown number of'} ms after (a server for building with: slower than a built app)`);
    const far = await ev(() => ({ holds: getComputedStyle(__look.transcript()).getPropertyValue('overflow-anchor') === 'auto', rows: document.querySelectorAll('.transcript .turn.far').length, guessed: [...document.querySelectorAll('.transcript .turn.far')].filter((e) => getComputedStyle(e).contentVisibility === 'auto').length }));
    fact(far.holds
      ? 'this WebKit holds a reader\'s place by itself (overflow-anchor), as Chrome does and Safari 26 does not. It holds the top of the paragraph; the line in it is for our page to hold, and "panel", "letters" and "turned" measure that. There the rows far up have a guessed height on purpose'
      : 'this WebKit holds no place by itself, as Safari 26: our page alone holds it, and "panel", "letters" and "turned" measure that', far);
    if (!far.holds) say('the rows far up have no guessed height', far.rows > 0 ? far.guessed === 0 : null, far);
    // Up in steps of 400: the word read goes down by just that, or it jumped.
    const steps = await ev(async () => {
      const t = __look.transcript(), out = [];
      for (let i = 0; i < 40 && t.scrollTop > 400; i++) {
        const was = __look.mark();
        if (!was) break;
        t.scrollTop -= 400;
        await new Promise((ok) => setTimeout(ok, 120));
        out.push(Math.round(Math.abs(__look.top() - was.top - 400) * 10) / 10);
      }
      return out;
    });
    say('scrolled up in steps of 400, the words go just as far each time (by script, not by a wheel or a finger)', steps.length < 5 ? null : Math.max(...steps) <= OFF, { steps: steps.length, furthest: Math.max(0, ...steps) });
    await shot('long');
  },

  async panel({ ev, say, held, shot, talk, panel, isOpen, further }) {
    await talk(ADA, ROWS);
    const first = await isOpen();
    // As this browser is; then with no hold of its own, as in Safari 18 to 26.
    for (const [how, off] of [['', false], ["the browser's own hold switched off, as in Safari 18 to 26: ", true]]) {
      if (off) await ev(() => { __look.transcript().style.overflowAnchor = 'none'; });
      const at = await further();
      say(`${how}further up there is a word to follow, with lines of its paragraph over it`, at ? at.over >= 40 : null, at ?? 'none was found');
      await ev(() => __look.watch());
      await panel(!first);
      held(`${how}the panel ${first ? 'closes' : 'opens'}: the line read stays where it is, in every frame`, await ev(() => __look.moved()));
      await shot('panel');
      await ev(() => __look.watch());
      await panel(first);
      held(`${how}and it ${first ? 'opens' : 'closes'} again: still there`, await ev(() => __look.moved()));
    }
  },

  async letters({ page, ev, press, say, held, shot, talk, settings, further, run }) {
    await talk(ADA, ROWS);
    await further();
    await ev(() => __look.watch());
    await settings();
    await press(page.getByRole('radio', { name: 'Large', exact: true }));
    await wait(300);
    await press('.overlay button[aria-label="Close dialog"]');
    await wait(500);
    if (run.touch) await page.keyboard.press('Escape'); // the bot list, if it still lies over the words
    await wait(400);
    const v = await ev(() => ({ reply: getComputedStyle(document.querySelector('.bubble[data-role="assistant"]')).fontSize, moved: __look.moved() }));
    say('Text size, Large: a reply is written in 18', v.reply === '18px', { reply: v.reply });
    held('and the line read stays where it was, in every frame', v.moved);
    await shot('letters');
  },

  async plus({ page, ev, press, say, shot, talk }) {
    await talk(ADA, ROWS);
    await press('.convo > .composer-wrap button[aria-label="Composer actions"]');
    await page.locator('.composer-menu').waitFor();
    await wait(300);
    const v = await ev(() => ({ inside: __look.inside('.composer-menu'), menu: __look.box('.composer-menu'), plus: __look.box('.convo > .composer-wrap button[aria-label="Composer actions"]') }));
    say('the menu on + is whole in the window', v.inside, v.menu);
    say('and stands 4 over the +', Math.abs(v.plus.top - v.menu.bottom - 4) <= 1, { menu: v.menu.bottom, plus: v.plus.top });
    await shot('plus');
    await page.keyboard.press('Escape');
    await wait(300);
    say('Escape closes it', !(await ev(() => !!document.querySelector('.composer-menu'))));
  },

  async settings({ page, ev, press, say, fact, shot, talk, settings }) {
    await talk(CLEO, 2);
    await settings();
    const THEME = '.overlay button[role=combobox][aria-label="Theme"]';
    const v = await ev(() => ({ inside: __look.inside('[role=dialog][aria-label="BarkBot settings"]'), close: __look.reach('.overlay button[aria-label="Close dialog"]') }));
    say('Settings is whole in the window, with Close in reach', v.inside && v.close, v);
    await press(THEME);
    await wait(400);
    const list = await ev((s) => ({ open: document.querySelector(s).getAttribute('aria-expanded') === 'true', inside: __look.inside('.overlay [role=listbox][aria-label="Theme"]'), again: __look.reach(s), focus: document.activeElement === document.querySelector(s) }), THEME);
    say('a press on Theme opens its list, whole in the window', list.open && list.inside, list);
    await shot('settings');
    if (!list.again) return say('a second press on Theme closes it', null, 'the list lies over the row');
    await press(THEME);
    await wait(400);
    const shut = await ev((s) => document.querySelector(s).getAttribute('aria-expanded') !== 'true', THEME);
    // Only on a Mac and an iPhone does WebKit leave a pressed button without the focus; that is what made the list open again.
    await ev(() => { const b = document.createElement('button'); b.textContent = 'x'; b.id = 'probe'; b.style.cssText = 'position:fixed;left:8px;top:8px;width:40px;height:40px;z-index:9999'; (document.querySelector('.overlay') ?? document.body).append(b); });
    const pressed = await page.locator('#probe').click({ timeout: 3000 }).then(() => true, () => false);
    if (!pressed) return say('a second press on Theme closes it, and it stays closed', shut, 'whether a pressed button takes the focus here could not be asked');
    const takes = await ev(() => document.activeElement?.id === 'probe');
    say(`a second press on Theme closes it, and it stays closed${takes ? ' (in a browser where a pressed button takes the focus)' : ', though a pressed button takes no focus, as in Safari'}`, shut);
    fact(takes ? 'a pressed button takes the focus in this WebKit, on Linux. In Safari, on a Mac and an iPhone, it does not' : 'a pressed button takes no focus in this WebKit, as in Safari');
    if (takes) say('that it stays closed in Safari too, where the pressed button takes no focus', null, 'it once opened again there for just that, and this browser can not show it');
  },

  async newbot({ page, ev, say, shot, open }) {
    await open('/gate/oracle-new-bot-dialog');
    await page.locator('[role=dialog][aria-labelledby="new-bot-title"]').waitFor();
    const v = await ev(() => { const d = document.querySelector('[role=dialog][aria-labelledby="new-bot-title"]'), create = [...d.querySelectorAll('.dialog-foot button')].find((b) => b.textContent.trim() === 'Create'); return { inside: __look.inside(d), close: __look.reach(d.querySelector('.dialog-close')), create: __look.reach(create), box: __look.box(d) }; });
    say('Create new Bot is whole in the window, with Close and Create in reach', v.inside && v.close && v.create, v);
    await shot('newbot');
  },

  async library({ page, ev, press, say, shot, talk, panel }) {
    await talk(BEA, 4);
    await panel(true);
    await press(page.locator('aside.details [role=tab]').filter({ hasText: 'Library' }).first());
    await until(() => ev(() => document.querySelectorAll('aside.details .library-items .library-name').length >= 2), 8000, "the Library's two things");
    await wait(600);
    const v = await ev(() => { const imgs = [...document.querySelectorAll('aside.details .library-items img')]; return { names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((e) => e.textContent), inside: __look.inside('aside.details .library-items'), imgs: imgs.length, drawn: imgs.filter((i) => i.complete && i.naturalWidth > 0).length }; });
    say('the Library lists the picture and the file, whole in the window', v.names.length === 2 && v.inside, v);
    say('its small picture is drawn', v.imgs ? v.drawn === v.imgs : null, v.imgs ? undefined : 'no small picture was found to ask');
    await shot('library');
  },

  async viewer({ ev, say, shot, open, run }) {
    await open('/gate/oracle-picture-viewer');
    await until(() => ev(() => { const i = document.querySelector('.viewer .viewer-stage > img'); return !!i?.complete && i.naturalWidth > 0; }), 15000, "the viewer's picture");
    await wait(300);
    const read = () => ev(() => ({ on: document.documentElement.hasAttribute('data-keyboard'), picture: __look.box('.viewer .viewer-stage > img'), box: __look.box('.viewer .viewer-compose'), close: __look.reach('.viewer [aria-label="Back to chat"]'), send: __look.reach('.viewer .round-send'), field: __look.reach('.viewer .prompt') }));
    const rest = await read();
    const square = (p) => !!p && Math.abs(p.width - p.height) <= 1;
    say('the picture keeps its shape, clear of the message box, with Back to chat in reach', square(rest.picture) && rest.picture.bottom <= rest.box.top + 0.5 && rest.close, rest);
    await shot('viewer');
    if (!run.touch) return;
    const seen = run.width < run.height ? { top: 120, height: 340 } : { top: 60, height: 170 }, foot = seen.top + seen.height;
    await ev(() => document.querySelector('.viewer .prompt').focus());
    await ev((s) => __look.keyboard(s), seen);
    await wait(400);
    const keys = await read();
    say('the keyboard played: the message box stands right over it, in reach', keys.on && keys.field && Math.abs(foot - keys.box.bottom - 8) <= 1, { foot, on: keys.on, box: keys.box });
    say('and the whole picture stands over the box', square(keys.picture) && keys.picture.top >= seen.top && keys.picture.bottom <= keys.box.top, keys.picture);
    await shot('viewer-keys', { x: 0, y: seen.top, width: run.width, height: seen.height });
    await ev(() => __look.keyboard(null));
    await wait(400);
    const away = await read();
    say('the keyboard gone, picture and box are where they were', JSON.stringify([away.picture, away.box]) === JSON.stringify([rest.picture, rest.box]), { rest: rest.picture, now: away.picture });
    say('what it looks like while a real keyboard slides in', null, 'no keyboard here');
  },

  async keys({ page, ev, say, fact, shot, talk, run }) {
    await talk(ADA, ROWS);
    const side = run.width > run.height, PROMPT = '.convo > .composer-wrap .prompt';
    const seen = side ? { top: 60, height: 170 } : { top: 120, height: 380 }, foot = seen.top + seen.height;
    await ev((s) => document.querySelector(s).focus(), PROMPT);
    await ev((s) => __look.keyboard(s), seen);
    await wait(400);
    const read = () => ev(() => ({ on: document.documentElement.hasAttribute('data-keyboard'), app: __look.box('.app'), name: __look.box('.convo-head > .bot-pill'), box: __look.box('.convo > .composer-wrap .composer'), words: __look.box('.convo > .transcript'), last: __look.last(), gap: __look.gap() }));
    const v = await read();
    say("the keyboard played: the app is just the part in sight, with the bot's name at its top, clear of the message box",
      v.on && Math.abs(v.app.top - seen.top) < 1 && Math.abs(v.app.bottom - foot) < 1 && v.name.top >= seen.top && v.name.bottom <= v.box.top, { on: v.on, app: v.app, name: v.name });
    say('the message box is whole in it, its foot 16 over the keys', v.box.top >= seen.top && Math.abs(foot - v.box.bottom - 16) <= 1, { keys: foot, box: v.box });
    say('the conversation ends over the message box, not under it', v.words.bottom <= v.box.top + 0.5 && !!v.last && v.last.bottom <= v.box.top + 0.5, { words: v.words, last: v.last, box: v.box.top });
    say('and still stands at its end', v.gap < 2, { gap: v.gap });
    if (side) fact("held sideways with the keyboard, this is what is left between the bot's name and the message box, and where the last line stands", { from: v.name.bottom, to: v.box.top, last: v.last });
    else say("its last line is in sight, under the bot's name", !!v.last && v.last.top >= v.name.bottom, { name: v.name.bottom, last: v.last });
    await shot('keys', { x: 0, y: seen.top, width: run.width, height: seen.height });
    if (!side) return;
    await page.keyboard.insertText('the boats lie still in the harbour and the garden by the old library is green '.repeat(6));
    await wait(400);
    const long = await read(), grew = long.box.height - v.box.height;
    say('with a draft of several lines the message box grows upwards, and its foot stands there still', grew >= 40 ? Math.abs(foot - long.box.bottom - 16) <= 1 : null, { keys: foot, box: long.box, grew });
    // The page keeps a draft: the next stop would find it.
    await ev((s) => { const p = document.querySelector(s); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); }, PROMPT);
    await wait(400);
  },

  async search({ page, ev, press, seen, say, shot, talk, panel, run }) {
    await talk(ADA, ROWS);
    if (run.touch) {
      await panel(true);
      if (!(await seen('.convo-find'))) return say('Find has a button on a phone', false);
      await press('.convo-find');
    } else await page.keyboard.press('Meta+f');
    await page.locator('.find-field').waitFor();
    await wait(300);
    await press('.find-field');
    await page.keyboard.type(FINDS);
    await wait(900);
    const v = await ev(() => {
      const reg = globalThis.CSS?.highlights, all = reg ? [...(reg.get('find') ?? [])] : [...document.querySelectorAll('.find-mark')], cur = reg ? [...(reg.get('find-current') ?? [])][0] : document.querySelector('.find-current');
      const r = cur?.getBoundingClientRect(), t = __look.transcript().getBoundingClientRect();
      return { bar: document.querySelector('.find-bar').innerText.replace(/\s+/g, ' ').trim(), by: reg ? 'CSS highlights' : 'marks', marked: all.length, current: !!r && r.top >= t.top && r.bottom <= t.bottom };
    });
    say('both places with the word are marked', v.marked >= 1 && /\b2\b/.test(v.bar), v);
    say('and the one stood on is in sight', v.current);
    await shot('search');
  },

  async hold({ page, ev, say, shot, talk, rail, run }) {
    await talk(ADA, ROWS);
    await rail();
    const NAMES = () => [...document.querySelectorAll('.rail-list .rail-tile')].map((t) => t.getAttribute('aria-label').split(', ')[0]);
    const tile = (name) => page.locator(`.rail-list .rail-tile[aria-label^="${name}"]`).first();
    const middle = async (name) => { const b = await tile(name).boundingBox(); return b && [b.x + b.width / 2, b.y + b.height / 2]; };
    const touch = (type, x, y) => tile(BEA.name).evaluate((e, [type, x, y]) => __look.finger(type, e, x, y), [type, x, y]);
    const read = () => ev(() => ({ menus: document.querySelectorAll('[role=menu]').length, inside: __look.inside('[role=menu]'), lifted: document.querySelector('.rail-lifted .rail-tile')?.getAttribute('aria-label').split(', ')[0] ?? null, line: !!document.querySelector('.rail-drop-before, .rail-drop-after') }));
    const [x, y] = await middle(BEA.name), order = await ev(NAMES);
    // At once, as in a scroll.
    await touch('touchstart', x, y);
    for (const d of [8, 16, 24]) await touch('touchmove', x, y - d);
    await wait(700);
    const scrolled = await read();
    await touch('touchend', x, y - 24);
    await wait(200);
    say('a finger that moves at once opens no menu and carries no bot', scrolled.menus === 0 && !scrolled.lifted, scrolled);
    await touch('touchstart', x, y);
    await wait(800);
    const held = await read();
    say("a finger held on a bot opens the bot's menu, whole in the window", held.menus === 1 && held.inside, held);
    await shot('hold');
    const to = await middle(ADA.name);
    for (const part of [0.3, 0.6, 1]) { await touch('touchmove', x, y + (to[1] - y) * part); await wait(60); }
    await wait(200);
    const carried = await read();
    say('and moved then, the menu goes and the bot follows, with a line where it would land', carried.menus === 0 && carried.lifted === BEA.name && carried.line, carried);
    await shot('carry');
    await touch('touchend', x, to[1]);
    await wait(500);
    const after = await ev(NAMES);
    say('let go, the bot stands there', after.indexOf(BEA.name) < after.indexOf(ADA.name) && order.indexOf(BEA.name) > order.indexOf(ADA.name), { order, after });
    say('that Safari lets go of its own scroll and its own dragging while the finger is down', null, 'the finger is played, and only our own code hears it');
  },

  async arabic({ page, ev, say, shot, talk, panel }) {
    await talk(BEA, 4);
    await panel(false);
    await ev(() => [...document.querySelectorAll('.bubble-assistant .bubble-text table')].at(0)?.scrollIntoView({ block: 'center' }));
    await wait(400);
    const v = await ev(() => {
      const last = [...document.querySelectorAll('.bubble-assistant .bubble-text')].at(-1), dir = (e) => (e ? getComputedStyle(e).direction : null);
      const [ar, en] = [...last.querySelectorAll('table')];
      // The first column's short word, in a column made wide by a long one.
      const cell = (t) => t && [...t.querySelectorAll('td')].at(-2);
      return { ar: { cell: dir(cell(ar)), side: __look.side(cell(ar)) }, en: { cell: dir(cell(en)), side: __look.side(cell(en)) }, wide: last.scrollWidth <= last.clientWidth + 1, items: [...last.querySelectorAll('li')].map((li) => __look.item(li)) };
    });
    const both = (a, b) => (a === null || b === null ? null : a === 'right' && b === 'left');
    const all = Object.keys(ITEMS).length, wrong = v.items.filter((i) => ITEMS[i.words] !== i.dir);
    say('Arabic cells and list items read from the right, English ones from the left', v.ar.cell === 'rtl' && v.en.cell === 'ltr' && (v.items.length === all ? !wrong.length : null), { ar: v.ar, en: v.en, wide: v.wide, items: v.items.length, wrong });
    say("a table's words lie on the side they begin on", both(v.ar.side, v.en.side), [v.ar.side, v.en.side]);
    // One with no room beside its words lies on both sides at once, and says nothing.
    const told = (way) => v.items.filter((i) => i.dir === way && i.room > 25), off = (way) => told(way).filter((i) => Math.abs(i.from) > OFF || i.dot < 21);
    for (const [way, name] of [['rtl', 'an Arabic'], ['ltr', 'an English']]) {
      say(`the words of ${name} list item stand right by its dot or number, also in a list in a list`, told(way).length === all / 2 ? !off(way).length : null, off(way).length ? { away: off(way) } : { items: told(way).length, of: all / 2, furthest: Math.max(...told(way).map((i) => Math.abs(i.from))) });
    }
    await shot('arabic');
  },

  async turned({ page, ev, say, held, shot, talk, further, run }) {
    await page.setViewportSize({ width: run.height, height: run.width });
    await talk(ADA, ROWS);
    const at = await further();
    say('further up there is a word to follow, with lines of its paragraph over it', at ? at.over >= 40 : null, at ?? 'none was found');
    await ev(() => __look.watch());
    await page.setViewportSize({ width: run.width, height: run.height });
    await wait(900);
    held('the phone turned on its side: the line read stays under the header, in every frame', await ev(() => __look.moved()));
    await shot('turned');
    await ev(() => __look.watch());
    await page.setViewportSize({ width: run.height, height: run.width });
    await wait(900);
    held('and upright again: still there', await ev(() => __look.moved()));
  },

  async composed({ page, ev, say, talk, press }) {
    await talk(CLEO, 2);
    const PROMPT = '.convo > .composer-wrap .prompt';
    await press(PROMPT);
    await page.keyboard.type('half a word');
    const sent = () => stub.sent.length, was = sent();
    await ev((s) => {
      const e = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true });
      Object.defineProperty(e, 'keyCode', { value: 229 });
      document.querySelector(s).dispatchEvent(e);
    }, PROMPT);
    await wait(700);
    const words = await ev((s) => document.querySelector(s).innerText.trim(), PROMPT), held = sent() === was;
    await page.keyboard.press('Enter');
    await until(() => sent() > was, 5000, 'the message').catch(() => {});
    say('the Enter that takes a Japanese word, as Safari 26 sends it, sends nothing and leaves the words', held && words === 'half a word', { words });
    say('and the next Enter sends (without this the line above proves nothing)', sent() === was + 1, { sent: sent() - was });
    say('what a real Japanese keyboard does', null, 'the key is played');
  },
};

const RUNS = [
  { name: 'mac-dark', width: 1042, height: 760, theme: 'dark', stops: ['open', 'long', 'panel', 'letters', 'plus', 'settings', 'newbot', 'library', 'viewer', 'search', 'arabic', 'composed'],
    pictures: ['open', 'long', 'panel', 'letters', 'plus', 'settings', 'newbot', 'library', 'viewer', 'search', 'arabic'] },
  { name: 'mac-light', width: 1042, height: 760, theme: 'light', stops: ['open', 'settings', 'library', 'viewer', 'arabic'], pictures: ['open', 'settings', 'library', 'viewer', 'arabic'] },
  { name: 'phone-dark', width: 390, height: 844, touch: true, theme: 'dark', stops: ['open', 'long', 'panel', 'letters', 'plus', 'settings', 'newbot', 'library', 'viewer', 'keys', 'search', 'hold', 'arabic'],
    pictures: ['open', 'long', 'panel', 'letters', 'plus', 'settings', 'newbot', 'library', 'viewer', 'viewer-keys', 'keys', 'search', 'hold', 'carry', 'arabic'] },
  { name: 'phone-light', width: 390, height: 844, touch: true, theme: 'light', stops: ['open', 'viewer', 'hold', 'arabic'], pictures: ['open', 'viewer', 'hold', 'arabic'] },
  // Its keyboard is the one that took the message box in the first walk, so that is the picture here and not the one of Create new Bot.
  { name: 'phone-side-dark', width: 844, height: 390, touch: true, theme: 'dark', stops: ['open', 'turned', 'plus', 'settings', 'newbot', 'viewer', 'keys'], pictures: ['turned', 'settings', 'viewer-keys', 'keys'] },
  { name: 'phone-side-light', width: 844, height: 390, touch: true, theme: 'light', stops: ['open'], pictures: ['open'] },
];
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';

const { stub, port } = await standIn();
fill(stub);
const APP_PORT = await freePort();
base = `http://localhost:${APP_PORT}`;
const env = { ...process.env, BARKPARK_URL: `http://127.0.0.1:${port}`, BARKPARK_TOKEN: 'stand-in', BARKPARK_WORKSPACE: 'default', BARKPARK_PROJECT: 'default', BARKPARK_DATASET: 'production', BARKBOT_NAME: 'BarkBot', BARKBOT_VERSION: PINNED_VERSION };
kids.push(spawn('pnpm', ['-s', 'dev', '--port', String(APP_PORT), '--strictPort'], { cwd: path('app'), env, detached: true, stdio: 'ignore' }));
await until(async () => (await fetch(base)).status > 0, 90000, `the app on ${base}`);
tell(`WebKit ${browser.version()} · ${SHOTS ? `pictures in ${SHOTS}` : 'no pictures: BARKBOT_SHOTS is not set'}`);
keep(`${SANDBOX}${without ? '\nCHOSEN on the command line: --without-sandbox' : ''}`); // said above already

// What this WebKit has of its own, before anything is played. The server also makes its first page here, so no stop waits for that.
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: IPHONE, serviceWorkers: 'block' });
  try {
    await ownOnly(context);
    const page = await context.newPage();
    await page.goto(base, { timeout: 90000 });
    await wait(5000);
    tell(`Its own: ${JSON.stringify(await page.evaluate(() => ({
      GestureEvent: 'GestureEvent' in window, maxTouchPoints: navigator.maxTouchPoints, platform: navigator.platform, coarse: matchMedia('(pointer: coarse)').matches, speech: 'speechSynthesis' in window, clipboard: !!navigator.clipboard, share: 'share' in navigator, highlights: !!CSS.highlights, scrollend: 'onscrollend' in window,
      ...Object.fromEntries(['overflow-anchor: auto', '-webkit-touch-callout: none', '-webkit-text-size-adjust: 100%', 'user-select: none', 'field-sizing: content', 'animation-timeline: scroll()', 'scrollbar-width: none', 'content-visibility: auto', 'height: 100dvh'].map((r) => [r, CSS.supports(r)])),
    })))}`);
  } catch (e) { tell(`Its own could not be read: ${e.message.split('\n')[0]}`); }
  await context.close();
}

for (const run of RUNS) {
  const had = new Set(); // its pictures so far
  tell(`\n${run.name}: ${run.width} x ${run.height}${run.touch ? ', touch' : ''}`);
  // 2 to a point on both: an iPhone has 3, and its thinnest lines are thinner than here.
  const context = await browser.newContext({ viewport: { width: run.width, height: run.height }, deviceScaleFactor: 2, colorScheme: run.theme, serviceWorkers: 'block', ...(run.touch ? { isMobile: true, hasTouch: true, userAgent: IPHONE } : {}) });
  await ownOnly(context);
  await context.addInitScript(inPage, { touch: !!run.touch, theme: run.theme, newest: { key: `seq-${ROWS}`, n: ROWS } });
  for (const name of run.stops) {
    tell(` ${name}`);
    let s, timer;
    try {
      s = await stopPage(context, run, name, had);
      await Promise.race([stops[name](s), new Promise((_, no) => { timer = setTimeout(() => no(new Error('not done after 45 s')), 45000); })]);
    } catch (e) {
      tally.unfinished++;
      tell(`  NOT FINISHED, the walk goes on: ${String(e?.message ?? e).split('\n').slice(0, 3).join(' | ').slice(0, 400)}`);
      // The stop's own picture, if it never came: where it stood.
      await s?.shot(name).catch(() => {});
    } finally {
      clearTimeout(timer);
      await s?.page.close().catch(() => {});
    }
  }
  await context.close().catch(() => {});
}

tell(`\nRequests to other addresses, stopped: ${stopped.size || 'none'}`);
for (const [address, n] of stopped) tell(`  ${n} x ${address}`);
tell(`\nErrors in the page's console: ${troubles.size || 'none'}`);
for (const [text, { n, at }] of [...troubles].slice(0, 30)) tell(`  ${n} x, first at ${at}: ${text}`);
if (stub.other.length) tell(`Asked of the stand-in and not known there: ${[...new Set(stub.other)].slice(0, 10).join(', ')}`);
tell(`\n${tally.true} true, ${tally.false} false, ${tally.unknown} can not be known here, ${facts.size} facts, ${tally.unfinished} stops not finished, ${taken} pictures`);
await browser.close().catch(() => {});
process.exit(tally.true + tally.false > 0 ? 0 : 1);
