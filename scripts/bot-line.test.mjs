// A bot's one-line description: the rule (components/oneLine.ts), and the server's side of it (chat/describe.ts,
// server/bots.ts), run against a stand-in Barkpark that keeps records and sets one field at a time as Barkpark does.
import assert from 'node:assert/strict';
import test from 'node:test';
import './lib/chat-server-fixture.mjs';

const { countOf, LINE_MAX, lineOf } = await import('../app/src/components/oneLine.ts');
const { LINE_GONE, LINE_NOT_KEPT, LINE_REFUSED, holds, lineRefused, lineWords } = await import('../app/src/chat/describe-again.ts');
const { botGone, describeBot } = await import('../app/src/chat/describe.ts');
const { loadChat, renameBot, sendMessage, startChat } = await import('../app/src/chat/api.ts');
const { focusAfterLine, lineSaver, shownLine } = await import('../app/src/chat/useDescribe.ts');
const { mainBotId, trusted } = await import('../app/src/server/bots.ts');

const BOT = '00000000-0000-4000-8000-000000000011', OTHER = '00000000-0000-4000-8000-000000000012', SESSION = '00000000-0000-4000-8000-000000000013';
const HOST = { id: 'test-host', name: 'Test Host', enrolled: true, revoked: false, online: true };
const at = '2026-12-22T10:00:00Z', key = (id) => `barkbot.bot.${id}`;
const FAMILY = '👨‍👩‍👧‍👦';
const record = (over = {}) => ({ name: 'Ada', host_id: HOST.id, session_id: null, created_at: at, ...over });
const session = { id: SESSION, execution_host_id: HOST.id, execution_target: 'registered_host', inserted_at: at, created_by: 'api_token:fixture' };

/** Every request but a preference's own, and every write to one, with the records as they then are. */
function barkpark(t, records) {
  const prefs = new Map([['barkbot.bots', { ids: Object.keys(records) }], ...Object.entries(records).map(([id, r]) => [key(id), r])]);
  const writes = [], sent = [];
  const it = { prefs, writes, sent, onPatch: null };
  t.mock.method(globalThis, 'fetch', async (url, init = {}) => {
    const { pathname } = new URL(url), method = init.method ?? 'GET', body = init.body ? JSON.parse(init.body) : null;
    const pref = /\/v1\/prefs\/[^/]+\/(.+)$/.exec(pathname)?.[1];
    if (pref) {
      if (method === 'PATCH') {
        writes.push({ pref, ...body });
        const answer = it.onPatch?.(body);
        if (answer) return answer;
        prefs.set(pref, { ...prefs.get(pref), [body.field]: body.item });
      }
      return Response.json({ key: pref, dataset: 'production', value: structuredClone(prefs.get(pref) ?? null) });
    }
    sent.push({ method, url: String(url), body: init.body ?? '' });
    if (pathname.endsWith('/chat-hosts')) return Response.json({ hosts: [HOST] });
    if (pathname === '/v1/auth/token') return Response.json({ id: 'fixture' });
    if (pathname.endsWith('/messages')) return Response.json({ accepted: true }, { status: 202 });
    if (pathname === '/v1/chat/sessions') return method === 'POST' ? Response.json(session, { status: 201 }) : Response.json({ sessions: [session] });
    return Response.json({ ...session, bot_folder: null, archived_at: null, messages: [], ...(method === 'PATCH' && { model_choice: body.model_choice }) });
  });
  return it;
}
const shown = async (id = BOT) => (await loadChat({ data: id })).bots.find((b) => b.id === id);

test('the rule: one trimmed line of at most 160 characters as a person counts them; empty is none; nothing is cut', () => {
  assert.equal(lineOf('  Keeps the notes  '), 'Keeps the notes');
  for (const none of ['', '   ', '\n', '\u200B', '\u3164']) assert.equal(lineOf(none), '', JSON.stringify(none));
  assert.equal(countOf(FAMILY), 1);
  for (const one of ['a', 'é', 'e\u0301', '🙂', FAMILY, '🇳🇴', '👍🏽']) {
    assert.equal(lineOf(one.repeat(LINE_MAX)), one.repeat(LINE_MAX), `${LINE_MAX} of ${one}`);
    assert.equal(lineOf(one.repeat(LINE_MAX + 1)), null, `${LINE_MAX + 1} of ${one}`);
  }
  for (const bad of ['two\nlines', 'two\r\nlines', 'a\tb', 'a\u0000b', 'a\u0085b', 'a\u2028b', 'a\u2029b', 'a\u202Eb', 'a\u2066b', 'half \uD83D', '\uDE42 half', 'e' + '\u0301'.repeat(5000), 7, null, undefined, {}, ['a']]) assert.equal(lineOf(bad), null, JSON.stringify(bad)?.slice(0, 40));
});

test('the server refuses such a line before anything is read or written, whatever the page did', async (t) => {
  const b = barkpark(t, { [BOT]: record() });
  for (const description of ['x'.repeat(161), 'two\nlines', 'a\u0007b', null, undefined, 7]) await assert.rejects(async () => describeBot({ data: { id: BOT, description } }), { message: LINE_REFUSED });
  assert.deepEqual([b.writes, b.sent], [[], []]);
});

test('a line is saved trimmed, shows after a reload, and an empty one takes it away', async (t) => {
  const b = barkpark(t, { [BOT]: record() });
  assert.equal((await shown()).description, undefined);
  assert.deepEqual(await describeBot({ data: { id: BOT, description: `  Notes ${FAMILY} ` } }), { description: `Notes ${FAMILY}` });
  assert.equal((await shown()).description, `Notes ${FAMILY}`);
  await describeBot({ data: { id: BOT, description: '  ' } });
  assert.equal((await shown()).description, undefined);
  assert.deepEqual(b.writes.map((w) => [w.pref, w.op, w.field, w.item]), [[key(BOT), 'set', 'description', `Notes ${FAMILY}`], [key(BOT), 'set', 'description', '']]);
});

test('only the caller\'s own bot: another computer\'s, another\'s conversation or no such id is not written', async (t) => {
  const foreign = barkpark(t, { [BOT]: record({ host_id: 'another-host' }), [OTHER]: record({ session_id: '00000000-0000-4000-8000-000000000099' }) });
  for (const id of [BOT, OTHER, 'not-an-id', '../barkbot.bots']) await assert.rejects(async () => describeBot({ data: { id, description: 'mine now' } }), { message: LINE_NOT_KEPT }, id);
  assert.deepEqual(foreign.writes, []);
});

test('a bot removed in another window: said as gone, before or after the write, and nothing is written for it', async (t) => {
  const b = barkpark(t, { [BOT]: record(), [OTHER]: record() });
  b.prefs.set(key(BOT), null);
  await assert.rejects(async () => describeBot({ data: { id: BOT, description: 'Notes' } }), { message: LINE_GONE });
  assert.deepEqual(b.writes, []);
  b.onPatch = () => { b.prefs.set(key(OTHER), {}); }; // removed between the read and the write
  await assert.rejects(async () => describeBot({ data: { id: OTHER, description: 'Notes' } }), { message: LINE_GONE });
});

test('the Main Bot, shown before it is saved, is not gone, and neither is a bot whose record cannot be read: the words stay', async (t) => {
  const b = barkpark(t, { [BOT]: record() });
  await assert.rejects(async () => describeBot({ data: { id: mainBotId(HOST.id), description: 'Notes' } }), { message: LINE_NOT_KEPT });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: { code: 'internal', message: 'internal' } }, { status: 500 }));
  const why = await describeBot({ data: { id: BOT, description: 'Notes' } }).then(() => null, (e) => e.message);
  assert.ok(why && why !== LINE_GONE, why);
  for (const w of [LINE_NOT_KEPT, why, 'fetch failed']) assert.equal(holds({ name: 'Notes', why: w, tries: 1, trying: false }), true, w);
  assert.equal(holds({ name: 'Notes', why: LINE_GONE, tries: 1, trying: false }), false);
  assert.equal(lineWords({ name: 'Notes', why: LINE_GONE, tries: 1, trying: false }), LINE_GONE);
  assert.deepEqual(b.writes, []);
});

test('is this bot removed: yes only for one that was read and is not there; a read that fails is no answer; nothing is written', async (t) => {
  const b = barkpark(t, { [BOT]: record(), [OTHER]: record({ host_id: 'another-host' }) });
  const gone = async (id) => botGone({ data: { id } });
  b.prefs.set('barkbot.bots', { ids: [] }); // a list without them says nothing
  for (const id of [BOT, OTHER, mainBotId(HOST.id), 'no-computer', 'not-an-id', undefined]) assert.equal(await gone(id), false, id);
  b.prefs.set(key(BOT), null);
  assert.equal(await gone(BOT), true);
  assert.deepEqual(b.writes, []);
  const fine = globalThis.fetch;
  for (const [what, path, answer] of [
    ['the record', 'barkbot.bot.', () => Response.json({ error: { code: 'internal' } }, { status: 500 })],
    ['the record, another answer', 'barkbot.bot.', () => Response.json({})],
    ['the record, no connection', 'barkbot.bot.', () => { throw new TypeError('fetch failed'); }],
    ['the computers', '/chat-hosts', () => Response.json({ error: { code: 'internal' } }, { status: 500 })],
  ]) {
    t.mock.method(globalThis, 'fetch', async (url, init) => (String(url).includes(path) ? answer() : fine(url, init)));
    await assert.rejects(gone(BOT), undefined, what);
  }
});

test('an old record without the line, and one whose line is no such line, both read as none, and the bot still shows', async (t) => {
  assert.equal(trusted(BOT, record(), [HOST]).description, undefined);
  for (const description of ['x'.repeat(161), 'two\nlines', '', 7, null, { a: 1 }, ['a']]) {
    const bot = trusted(BOT, record({ description }), [HOST]);
    assert.deepEqual([bot?.name, bot?.description], ['Ada', undefined], JSON.stringify(description)?.slice(0, 30));
  }
  barkpark(t, { [BOT]: record(), [OTHER]: record({ name: 'Bea', description: 'two\nlines' }) });
  const { bots } = await loadChat({ data: BOT });
  assert.deepEqual(bots.map((b) => [b.name, 'description' in b]), [['Ada', false], ['Bea', false]]);
});

test('a line, a name and a conversation saved at the same moment all stay', async (t) => {
  const b = barkpark(t, { [BOT]: record({ shape: 'star' }) });
  await Promise.all([
    describeBot({ data: { id: BOT, description: 'Keeps the notes' } }),
    renameBot({ data: { id: BOT, name: 'Ada Two' } }),
    startChat({ data: { botId: BOT, hostId: HOST.id } }),
  ]);
  assert.deepEqual(b.prefs.get(key(BOT)), record({ shape: 'star', name: 'Ada Two', description: 'Keeps the notes', session_id: SESSION }));
  // Each wrote its own field and no other.
  assert.deepEqual(b.writes.map((w) => `${w.op} ${w.field}`).sort(), ['set description', 'set name', 'set session_id']);
});

test('the line never reaches the bot: no request for a conversation or a message holds it', async (t) => {
  const b = barkpark(t, { [BOT]: record({ description: 'SECRET-LINE' }) });
  await startChat({ data: { botId: BOT, hostId: HOST.id } });
  assert.equal((await sendMessage({ data: { id: SESSION, content: 'Hello there', key: 'k' } })).accepted, true);
  await describeBot({ data: { id: BOT, description: 'SECRET-LINE two' } });
  const posts = b.sent.filter((r) => r.method !== 'GET');
  assert.ok(posts.some((r) => r.url.endsWith('/sessions')) && posts.some((r) => r.url.endsWith('/messages') && r.body.includes('Hello there')), 'control: both were sent');
  assert.deepEqual(b.sent.filter((r) => /SECRET|description/.test(decodeURIComponent(r.url) + r.body)), []);
});

test('a failed save says so, and only a refusal before the write is said as sure', async (t) => {
  const b = barkpark(t, { [BOT]: record({ description: 'Old' }) });
  b.onPatch = () => Response.json({ error: { code: 'internal', message: 'internal' } }, { status: 500 });
  await assert.rejects(async () => describeBot({ data: { id: BOT, description: 'New' } }));
  assert.equal((await shown()).description, 'Old');
  const note = { name: 'New', why: 'internal', tries: 1, trying: false };
  assert.equal(lineWords(note), 'The description may not have been saved, so a reload may show the old one: internal');
  assert.equal(lineWords({ ...note, tries: 2 }), 'The description may still not be saved after 2 tries, so a reload may show the old one: internal');
  assert.equal(lineWords({ ...note, why: LINE_NOT_KEPT }), `The description was not saved, so a reload will show the old one: ${LINE_NOT_KEPT}`);
  // In another bot's conversation it says whose.
  assert.equal(lineWords(note, 'Ada'), 'The description of Ada may not have been saved, so a reload may show the old one: internal');
  assert.equal(lineWords({ ...note, tries: 0, why: 'it has 172 characters, and the most is 160' }, 'Ada'), 'The description of Ada is not saved: it has 172 characters, and the most is 160');
  assert.equal(lineWords({ ...note, why: LINE_GONE }, "$& Ada"), '$& Ada was removed while its description was saved, so it is not kept');
  assert.equal(lineRefused('x'.repeat(172)), 'it has 172 characters, and the most is 160');
  assert.equal(lineRefused('fine'), null);
});

test('the words of one bot stay with it: another bot\'s answer, or an older one, says nothing about them', async () => {
  const calls = [], notes = {};
  const saver = lineSaver((id, line) => new Promise((ok, no) => calls.push({ id, line, ok, no })), (id, note) => { if (note) notes[id] = note; else delete notes[id]; });
  const tick = () => new Promise((r) => setImmediate(r));
  saver.describe(BOT, 'first'); saver.describe(OTHER, 'hers'); await tick();
  assert.deepEqual(calls.map((c) => [c.id, c.line]), [[BOT, 'first'], [OTHER, 'hers']]);
  assert.equal(saver.busy(), true);
  calls[0].no(new Error('fetch failed')); calls[1].ok(); await tick();
  assert.deepEqual([notes[BOT].name, notes[BOT].why, notes[OTHER]], ['first', 'fetch failed', undefined]);
  // Try again sends the same words; a newer line waits for it, so the newest is written last.
  saver.again(BOT); await tick(); saver.describe(BOT, 'second'); await tick();
  assert.deepEqual(calls.map((c) => c.line), ['first', 'hers', 'first']);
  calls[2].ok(); await tick(); await tick();
  assert.equal(calls[3].line, 'second');
  // Too long: nothing is sent, and the older save's good answer does not take its note away.
  saver.describe(BOT, 'x'.repeat(161)); await tick();
  calls[3].ok(); await tick();
  assert.deepEqual([calls.length, notes[BOT].tries, saver.busy()], [4, 0, true]);
  saver.describe(BOT, 'third'); await tick(); calls[4].ok(); await tick(); await tick();
  assert.deepEqual([notes[BOT], saver.busy()], [undefined, false]);
});

test('after a Try again that saved, the focus goes to the field, or to Prompt, never away from where the person went, nor for another bot', () => {
  const doc = (inPage, matches = true, bot = BOT) => { const went = []; return { went, activeElement: { matches: () => matches, dataset: { bot }, closest: () => (inPage ? {} : null) }, querySelector: (s) => ({ focus: () => went.push(s) }) }; };
  for (const [d, want] of [[doc(true), ['.bot-page-line']], [doc(false), ['.convo > .composer-wrap .prompt']], [doc(true, false), []], [doc(true, true, OTHER), []]]) { focusAfterLine(d, BOT); assert.deepEqual(d.went, want); }
});

test('a saved line gives way to a read that began after it was saved, and to no older one; one not saved never does', () => {
  const saved = { line: 'mine', savedAt: 100 };
  assert.equal(shownLine(saved, 'from another window', 101), 'from another window');
  assert.equal(shownLine(saved, undefined, 101), undefined);
  for (const readAt of [99, 100, null]) assert.equal(shownLine(saved, 'old', readAt), 'mine', String(readAt));
  assert.equal(shownLine({ line: 'not saved', savedAt: null }, 'old', 999), 'not saved');
  assert.equal(shownLine({ line: '', savedAt: null }, 'old', 1), '');
  assert.equal(shownLine(undefined, 'read', null), 'read');
});
