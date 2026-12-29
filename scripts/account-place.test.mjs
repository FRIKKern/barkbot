// Each Barkpark account has its own drafts, sent messages and half-made bot in this browser (app/src/chat/account.ts, app/src/server/account.ts): the real
// loadChat against a stand-in Barkpark, and the real drafts, outbox, Up and New Bot of each page (lib/tabs.mjs). A server is a set of modules of its own,
// as a restarted one is. All names are made up. Node only: no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { after, beforeEach, test } from 'node:test';
import { W, close, reset, sleep, tab, tick } from './lib/tabs.mjs';
import { clock, pages } from './lib/home-page.mjs';
import * as renames from '../app/src/chat/rename-again.ts';

const src = new URL('../app/src/', import.meta.url).href, js = (s) => 'data:text/javascript,' + encodeURIComponent(s);
const START = 'export const createServerFn = () => ({validator: (validate) => ({handler: (handle) => ({data}) => handle({data: validate(data)})})})';
registerHooks({ // read before lib/tabs.mjs' own
  resolve(name, c, next) {
    const of = c.parentURL?.startsWith(src) ? new URL(c.parentURL) : null, server = of?.searchParams.has('server');
    if (server && name === '@tanstack/react-start') return next(js(START), c);
    if (server && name === '@tanstack/react-start/server-only') return next(js(''), c);
    if (server && name.startsWith('.')) return { url: new URL(name.endsWith('.ts') ? name : `${name}.ts`, of).href + of.search, shortCircuit: true, format: 'module' };
    if (of?.pathname.endsWith('/new-bot-draft.ts') && name.startsWith('../')) return next(`${name}.ts`, c);
    return next(name, c);
  },
  load(url, c, next) {
    if (!url.startsWith(src) || !url.includes('?server=')) return next(url, c);
    return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(new URL(url.split('?')[0]), 'utf8'), { mode: 'transform' }) };
  },
});
Object.assign(process.env, { HOME: '/made-up-home', BARKPARK_URL: 'https://account-place.invalid', BARKPARK_WORKSPACE: 'default', BARKPARK_PROJECT: 'default', BARKPARK_DATASET: 'production', BARKBOT_HOST_NAME: 'Test Host' });
const alive = setInterval(() => {}, 1000), was = { fetch, warn: console.warn };
after(() => { clearInterval(alive); globalThis.fetch = was.fetch; console.warn = was.warn; });
console.warn = () => {};

// ── The stand-in Barkpark ──
const ACCOUNT = { 'ada-token': 'ada', 'ada-renewed': 'ada', 'bo-token': 'bo' }, MARK = 'barkbot.account'; // any other token has no account
const HOST = { id: 'test-host', name: 'Test Host', online: true, enrolled: true, revoked: false };
/** `onMark`: what a read of the mark meets first; what it answers, if anything, is the answer. */
const bark = { prefs: {}, onMark: null, marks: 0 };
const refuse = (status, code) => Response.json({ error: { code, message: 'made-up refusal' } }, { status });
globalThis.fetch = async (href, { method = 'GET', headers = {}, body } = {}) => {
  const { pathname, origin } = new URL(href), key = /\/v1\/prefs\/production\/(.+)$/.exec(pathname)?.[1];
  assert.equal(origin, 'https://account-place.invalid', 'only the stand-in is called');
  if (pathname.endsWith('/chat-hosts')) return Response.json({ hosts: [HOST] });
  if (pathname === '/v1/chat/sessions') return Response.json({ sessions: [] });
  if (!key) return refuse(404, 'not_found');
  const who = ACCOUNT[/^Bearer (.+)$/.exec(headers.authorization)?.[1]];
  if (!who) return refuse(403, 'no_user_identity');
  if (key === MARK && method === 'GET') { bark.marks++; const said = await bark.onMark?.(); if (said) return said; }
  const all = (bark.prefs[who] ??= new Map()), sent = body && JSON.parse(body);
  if (method === 'PUT') { if (headers['if-none-match'] === '*' && all.has(key)) return refuse(412, 'precondition_failed'); all.set(key, sent.value); }
  if (method === 'PATCH') { const had = all.get(key) ?? {}; all.set(key, { ...had, [sent.field]: sent.op === 'add' ? [...new Set([...(had[sent.field] ?? []), sent.item])] : sent.item }); }
  return Response.json({ key, dataset: 'production', value: structuredClone(all.get(key) ?? null) });
};
let servers = 0;
/** BarkBot's server, started with this sign-in. */
const serve = async (token) => {
  process.env.BARKPARK_TOKEN = token;
  const at = `?server=${++servers}`, api = await import(`${src}chat/api.ts${at}`), { conf } = await import(`${src}server/barkpark.ts${at}`);
  assert.equal(conf().token, token, 'the server keeps the sign-in it was started with');
  return api;
};

// ── A person at the page ──
let reloads = 0;
/** A page from this server. Barkpark may be slow to say the mark: asked again, till it is there. With none in the end the page opens as it is. */
const open = async (server, { tries = 200 } = {}) => {
  let chat = await server.loadChat({ data: null });
  for (let i = 1; i < tries && !chat.account; i++) { await sleep(2); chat = await server.loadChat({ data: null }); }
  assert.equal(chat.loadFailure, undefined); assert.equal(chat.host?.id, HOST.id);
  globalThis.document.querySelector = (q) => (q.includes('barkbot-account') && chat.account ? { content: chat.account } : null); // the document's head
  const t = Object.assign(await tab('s', { ls: W.disk }), { chat });
  [t.made, t.rail] = await Promise.all(['new-bot-draft', 'drafts'].map((f) => import(`${src}chat/${f}.ts?page=${t.n}`)));
  return t.start();
};
const sees = (t) => ({ words: t.box.text, files: t.box.files.map((f) => f.name), up: [...t.past.sentList('ada')], bot: t.made.openDraft(true).name, draft: t.rail.hasWords('ada') });
const NOTHING = { words: '', files: [], up: [], bot: '', draft: false };
const ADAS = { words: 'Tell Kim about the plan', files: ['plan.txt'], up: ['See you at nine'], bot: 'Robo', draft: true };
const until = async (is, what) => { for (let i = 0; i < 2000 && !is(); i++) await sleep(2); assert.ok(is(), what); };
const shut = async (t) => { await tick(); close(t); await tick(); };
/** Ada writes, attaches a file, has sent something before and half-made a bot, and closes the page. */
const adaWrites = async (t) => {
  await t.type(ADAS.words, [{ id: 'f', name: 'plan.txt', size: '3B', data: 'bm8=' }]);
  t.past.addSent('ada', ADAS.up[0]); t.made.keepDraft({ name: 'Robo' }, { live: true });
  await until(() => Object.values(W.dbs).some((d) => [...d.all.values()].some((w) => w.files?.some((f) => f.id === 'f'))), 'the file is kept');
  assert.ok(['Tell Kim', 'See you at nine', 'Robo'].every((x) => JSON.stringify(W.disk).includes(x)), 'the browser has it all');
  await shut(t);
};
beforeEach(() => { reset(); Object.assign(bark, { prefs: {}, onMark: null, marks: 0 }); reloads = 0; (globalThis.window ??= {}).location = { reload: () => { reloads++; } }; });

test('each account has its own box, Up and new bot: a new one starts empty, and one that comes back finds all of its own', async () => {
  const ada = await open(await serve('ada-token')), bot = ada.chat.botId; await adaWrites(ada);
  const bo = await open(await serve('bo-token')); assert.equal(bo.chat.botId, bot, 'the same bot is open');
  assert.deepEqual(sees(bo), NOTHING);
  await bo.type('Lunch at one'); bo.past.addSent('ada', 'Hello from Bo'); bo.made.keepDraft({ name: 'Pip' }, { live: true }); await shut(bo);
  const back = await open(await serve('ada-token')); assert.deepEqual(sees(back), ADAS); await shut(back);
  const again = await open(await serve('bo-token')); assert.deepEqual(sees(again), { words: 'Lunch at one', files: [], up: ['Hello from Bo'], bot: 'Pip', draft: true });
});
test('a page that is open while the account changes writes on for the account it was opened with, and is loaded anew once another page has met the new one', async () => {
  const ada = await open(await serve('ada-token')); await ada.type('First words');
  const same = await open(await serve('ada-token')); W.deliver(ada); assert.equal(reloads, 0, 'the same account in another tab'); await shut(same);
  const bo = await open(await serve('bo-token')); assert.deepEqual(sees(bo), NOTHING);
  await ada.type('Late words'); await shut(bo);
  const next = await open(await serve('bo-token')); assert.deepEqual(sees(next), NOTHING, 'the new account\'s own box is as it was');
  W.deliver(ada); assert.equal(reloads, 1, 'it is loaded anew');
  ada.fire('pageshow', { persisted: true }); assert.equal(reloads, 2, 'kept by the browser for Back, and shown again');
  await shut(ada); await shut(next);
  assert.equal(sees(await open(await serve('ada-token'))).words, 'Late words');
});
test('an open page learns which account it is by what it asks every few seconds, and is loaded anew when that changed', async () => {
  const ada = await open(await serve('ada-token')), server = await serve('bo-token');
  let said; for (let i = 0; i < 200 && !said; i++) { said = (await server.computerOnline({ data: { hostId: HOST.id } })).account; await sleep(2); }
  assert.equal(typeof said, 'string', 'the answer names the account');
  const { otherAccount } = await import(`${src}chat/account.ts?page=${ada.n}`);
  assert.deepEqual([otherAccount(ada.chat.account), otherAccount(undefined), reloads], [false, false, 0]);
  assert.deepEqual([otherAccount(said), reloads], [true, 1]);
});
test('two first loads at once, from two servers, agree on one mark; it is random, and another account has another', async () => {
  const two = [await serve('ada-token'), await serve('ada-token')], held = [];
  bark.onMark = () => (bark.marks <= 2 ? new Promise((ok) => { held.push(ok); if (held.length === 2) held.forEach((go) => go()); }) : undefined);
  const marks = await Promise.all(two.map(async (s) => { for (let i = 0; i < 500; i++) { const { account } = await s.loadChat({ data: null }); if (account) return account; await sleep(2); } return null; }));
  assert.equal(held.length, 2, 'both read the mark before either wrote it');
  assert.match(marks[0], /^[0-9a-f-]{36}$/); assert.equal(marks[1], marks[0]);
  const other = (await open(await serve('bo-token'))).chat.account; assert.match(other, /^[0-9a-f-]{36}$/); assert.notEqual(other, marks[0]);
});

for (const [what, answer] of [
  ['failed at Barkpark', () => refuse(500, 'internal')],
  ['came too soon after others', () => refuse(429, 'rate_limited')],
  ['had no word from Barkpark itself', () => new Response('busy', { status: 403 })],
  ['got no answer', () => { throw new Error('made-up lost connection'); }],
]) test(`an open page asks for its account again after a read that ${what}, once with each question, and is loaded anew when it changed`, async () => {
  const ada = await open(await serve('ada-token')), server = await serve('bo-token'), { otherAccount } = await import(`${src}chat/account.ts?page=${ada.n}`);
  bark.marks = 0; bark.onMark = () => (bark.marks === 1 ? answer() : undefined);
  const ask = async () => (await server.computerOnline({ data: { hostId: HOST.id } })).account;
  assert.equal(await ask(), undefined, 'the read failed, so the first answer names no account');
  let said; for (let i = 0; i < 500 && !said; i++) { said = await ask(); await sleep(2); }
  assert.equal(typeof said, 'string', 'a later answer names it'); assert.equal(bark.marks, 2, 'one read that failed, and one more');
  assert.deepEqual([otherAccount(said), reloads], [true, 1]);
});
test('control: after Barkpark has refused the read for good, an open page\'s questions do not make it again; a load does', async () => {
  const server = await serve('ada-token'), warned = [], warn = console.warn;
  bark.marks = 0; bark.onMark = () => refuse(403, 'forbidden');
  const ask = async () => (await server.computerOnline({ data: { hostId: HOST.id } })).account;
  try {
    console.warn = (line) => { if (line.includes('which account')) warned.push(line); };
    assert.equal(await ask(), undefined); await until(() => warned.length === 1, 'the refusal came'); await tick();
    for (let i = 0; i < 20; i++) { assert.equal(await ask(), undefined); await tick(); }
    assert.deepEqual([bark.marks, warned.length], [1, 1], 'no read after the refusal');
    await server.loadChat({ data: null }); await until(() => warned.length === 2, 'the load asked'); assert.equal(bark.marks, 2);
  } finally { console.warn = warn; }
});

test('a name that comes with a page\'s mark is written only by a server that has the same mark, and one that comes with an empty mark never; a request with no mark in it is written as before', async () => {
  const one = (await open(await serve('ada-token'))).chat, id = one.botId, stores = [bark.prefs.ada];
  bark.prefs = {}; // an empty store: its mark is made anew
  const server = await serve('ada-token'), two = (await open(server)).chat; stores.push(bark.prefs.ada);
  assert.equal(two.botId, id, 'the Main Bot has the same id'); assert.notEqual(two.account, one.account);
  const names = () => stores.map((s) => s.get(`barkbot.bot.${id}`).name), [old, now] = names();
  const NOT_SAME = renames.NOT_SAME, rename = async (at, name, account) => at.renameBot({ data: { id, name, ...(account !== undefined && { account }) } });
  for (const mark of [one.account, '']) await assert.rejects(rename(server, 'Not Written', mark), { message: NOT_SAME });
  assert.deepEqual(names(), [old, now], 'nothing was written');
  // Just started, and its read of the mark fails: in doubt nothing is written, whatever mark the name comes with.
  bark.onMark = () => refuse(500, 'internal');
  const fresh = await serve('ada-token');
  for (const mark of [two.account, '']) await assert.rejects(rename(fresh, 'Not Written', mark), { message: NOT_SAME });
  assert.deepEqual(names(), [old, now]);
  // Controls: the same mark, also at a server that has not been asked before once it can read its own, and a request with none in it.
  assert.deepEqual(await rename(server, 'Typed Here', two.account), { name: 'Typed Here' });
  assert.deepEqual(names(), [old, 'Typed Here']);
  bark.onMark = null;
  let kept; for (let i = 0; i < 500 && !kept; i++) { kept = await rename(fresh, 'Tried Again', two.account).catch((e) => { assert.equal(e.message, NOT_SAME); }); await sleep(2); }
  assert.deepEqual([kept, names()], [{ name: 'Tried Again' }, [old, 'Tried Again']]);
  await rename(server, 'With No Mark');
  assert.deepEqual(names(), [old, 'With No Mark']);
});

// As before there were marks: with none of these has the account changed.
test('control: the same account after a renewed sign-in finds all of it', async () => {
  await adaWrites(await open(await serve('ada-token')));
  assert.deepEqual(sees(await open(await serve('ada-renewed'))), ADAS); assert.equal(reloads, 0);
});
for (const [what, token, onMark] of [
  ['a read of the mark that fails', 'ada-token', () => refuse(500, 'internal')],
  ['an answer that is no mark', 'ada-token', () => Response.json({ key: MARK, dataset: 'production', value: { mark: 7 } })],
  ['a sign-in with no account', 'loose-token', null],
]) test(`control: with ${what}, what was kept stays in its place`, async () => {
  await adaWrites(await open(await serve('ada-token')));
  bark.onMark = onMark;
  assert.deepEqual(sees(await open(await serve(token), { tries: 3 })), ADAS); assert.equal(reloads, 0);
});
test('control: a read of the mark that never answers does not hold the page', async () => {
  await adaWrites(await open(await serve('ada-token')));
  let go; const stuck = new Promise((ok) => { go = ok; });
  try {
    bark.onMark = () => stuck;
    let late; const page = open(await serve('ada-token'), { tries: 1 }), over = new Promise((_, no) => { late = setTimeout(() => no(new Error('the page waited for the mark')), 30_000); });
    try { assert.deepEqual(sees(await Promise.race([page, over])), ADAS); } finally { clearTimeout(late); }
  } finally { go(refuse(500, 'internal')); }
});
test('control: what was kept before there were marks is still there after', async () => {
  bark.onMark = () => refuse(500, 'internal');
  await adaWrites(await open(await serve('ada-token'), { tries: 1 }));
  assert.equal(W.disk[MARK], undefined, 'no mark is known here');
  bark.onMark = null;
  assert.deepEqual(sees(await open(await serve('ada-token'))), ADAS); assert.equal(reloads, 0);
});

// These last: lib/home-page.mjs takes the page's window with it as it ends.
test('the document brings the mark in its head, and a load after the account changed leaves the drawing to the page that is loaded anew', async (t) => {
  let route, other = false; const asked = [];
  const p = await pages(t, {
    createFileRoute: () => (options) => (route = options), ACCOUNT_META: 'barkbot-account', otherAccount: (mark) => (asked.push(mark), other),
    loadSettings: async () => ({}), loadVoice: async () => ({}), loadChat: async () => ({ botId: 'ada', account: 'mark-1' }),
  });
  await p.mount('routes/index.tsx');
  assert.equal(typeof route.head, 'function', 'the page has a head of its own');
  assert.deepEqual(route.head({ loaderData: { account: 'mark-1' } }).meta, [{ name: 'barkbot-account', content: 'mark-1' }]);
  for (const loaderData of [undefined, { loadFailure: 'unavailable' }, { botId: 'ada' }]) assert.deepEqual(route.head({ loaderData }).meta, []);
  assert.equal((await route.loader({ deps: { bot: null } })).account, 'mark-1');
  other = true; let drew = false; void route.loader({ deps: { bot: null } }).then(() => { drew = true; });
  await until(() => asked.length === 2, 'the second load asked'); await tick();
  assert.deepEqual([asked, drew], [['mark-1', 'mark-1'], false]);
});
test('the page looks at the account in each answer to what it asks every few seconds', async (t) => {
  while (W.tabs.length < 3) await tab(); // the page's outbox is a tab's own, by its number (lib/tabs.mjs)
  const pass = clock(t, 1_800_000_000_000), none = () => {}, settled = () => ({ mount: none, again: none, pick: none, rename: none }), asked = [], looked = [];
  const convo = { bubbles: [], botState: 'idle', ask: null, ready: true, stopped: false, error: null, working: null, picture: none, turn: () => ({ state: 'idle', runs: false, sentAt: 0, heardAt: 0, endedAt: 0, going: false }) };
  const p = await pages(t, {
    computerOnline: async ({ data }) => { asked.push(data.hostId); return { online: true, lastSeenAt: null, account: `mark-${asked.length}` }; }, otherAccount: (mark) => (looked.push(mark), false),
    useConversation: () => ({ ...convo }),
    besideOthers: (x) => x, plainLine: (x) => x, renamer: settled, voiceSaver: settled, createFileRoute: () => () => ({}), useRouter: () => ({}), useNavigate: () => none, placeholderFor: () => '',
    draftKept: { load: async () => null, placed: none },
  });
  const page = await p.mount('routes/index.tsx');
  page.draw({
    chat: { host: { id: HOST.id, online: true }, botId: 'kim', bot: 'Kim', bots: [{ id: 'kim', name: 'Kim' }], sessionId: 's-1', startedAt: null, sessions: {} },
    openBox: { current: null }, described: { notes: {} }, previews: {}, previewTimes: {}, state: 'idle', working: [], waitingBots: [], unread: [],
    onOpened: none, onReturn: none, onPick: none, onKeep: none, onDraft: none, prefs: {}, onPref: none, voice: {}, onVoice: none, onRenamed: none,
  });
  await p.soon(); assert.deepEqual([asked, looked], [[], []], 'nothing is asked yet');
  for (const marks of [['mark-1'], ['mark-1', 'mark-2']]) {
    pass(5000); await p.soon();
    assert.deepEqual(asked, marks.map(() => HOST.id), 'the page asked'); assert.deepEqual(looked, marks);
  }
});
