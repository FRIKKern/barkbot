// A read of the page that is refused does not take away a bot's page that stands (app/src/chat/page-before.ts). No browser, no Barkpark.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test, {after} from 'node:test';

const MODULE = new URL('../app/src/chat/page-before.ts', import.meta.url).href;
const HOST = {id: 'h', name: 'made-up', online: true};
let pages = 0;
/** A page loaded anew, in a browser or on the server. */
const load = (where = 'browser') => {
  if (where === 'browser') globalThis.window = {};
  else delete globalThis.window;
  return import(`${MODULE}?page=${++pages}`);
};
after(() =>{ delete globalThis.window; });
/** What a read says of the bot `botId`. `readAt`: when it began. */
const read = (botId, readAt, more = {}) => ({bots: [{id: 'ada', name: 'Ada'}, {id: 'bea', name: 'Bea'}], botId, bot: botId === 'ada' ? 'Ada' : 'Bea', host: HOST, sessionId: `s-${botId}`, startedAt: '2026-01-01', notice: null, sessions: {ada: 's-ada', bea: 's-bea'}, asked: botId, readAt, voice: `${botId}'s`, ...more});
const AWAY = {loadFailure: 'unavailable'};

test('a bot that was read before stays when it cannot be read again, and it is said', async () => {
  const {orBefore} = await load();
  const bea = read('bea', 1);
  assert.equal(orBefore(bea, 'bea'), bea, 'what was read is given as it is');
  orBefore(read('ada', 2), 'ada');
  const kept = orBefore(AWAY, 'bea');
  assert.deepEqual([kept.botId, kept.asked, kept.voice, kept.sessionId, kept.startedAt, kept.host === HOST], ['bea', 'bea', "bea's", 's-bea', '2026-01-01', true]);
  assert.match(kept.notice, /could not be read just now, so this page may not be up to date/);
  const again = read('bea', 9);
  assert.equal(orBefore(again, 'bea').notice, null, 'read again, nothing is said');
});

test('a bot that was never read on this page, and an access that is gone, are told as before', async () => {
  const {orBefore} = await load();
  assert.equal(orBefore(AWAY, 'bea'), AWAY);
  orBefore(read('ada', 1), 'ada');
  assert.equal(orBefore(AWAY, 'bea'), AWAY, 'another bot was read');
  assert.equal(orBefore(AWAY, null), AWAY, 'an address with no bot was never read');
  for (const loadFailure of ['unauthorized', 'forbidden', 'not-found', 'rejected']) {
    const gone = {loadFailure};
    assert.equal(orBefore(gone, 'ada'), gone);
  }
});

test('the page the server read counts, also at an address that names no bot', async () => {
  const {keepRead, orBefore} = await load();
  keepRead(read('ada', null, {asked: null}));
  orBefore(read('bea', 5), 'bea');
  assert.deepEqual([orBefore(AWAY, null).botId, orBefore(AWAY, null).asked, orBefore(AWAY, 'ada').asked], ['ada', null, 'ada']);
});

test('the list of bots and the conversation are the newest read ones', async () => {
  const {keepRead, orBefore} = await load();
  orBefore(read('bea', 1, {sessionId: null, startedAt: null, sessions: {ada: 's-ada'}}), 'bea');
  orBefore(read('ada', 7, {bots: [{id: 'ada', name: 'Ada'}, {id: 'bea', name: 'Beatrice'}, {id: 'cleo', name: 'Cleo'}]}), 'ada');
  keepRead(read('ada', 3, {bots: []})); // an older one that comes late
  const kept = orBefore(AWAY, 'bea');
  assert.deepEqual([kept.bots.length, kept.bot, kept.sessionId, kept.startedAt, kept.readAt], [3, 'Beatrice', 's-bea', null, 7]);
  orBefore(read('ada', 8, {bots: [{id: 'ada', name: 'Ada'}]}), 'ada');
  assert.equal(orBefore(AWAY, 'bea'), AWAY, 'a bot that is not among them any more does not come back');
});

test('a bot whose own record could not be read stays open, and no other one is opened in its place', async () => {
  const {orBefore} = await load();
  const instead = read('ada', 4, {asked: 'bea', missed: 'unread'});
  assert.equal(orBefore(instead, 'bea'), instead, 'never read here: the other one is opened, and says so');
  orBefore(read('bea', 5), 'bea');
  const kept = orBefore(read('ada', 6, {asked: 'bea', missed: 'unread'}), 'bea');
  assert.deepEqual([kept.botId, kept.missed], ['bea', undefined]);
  const gone = read('ada', 7, {asked: 'bea', missed: 'gone', bots: [{id: 'ada', name: 'Ada'}]});
  assert.equal(orBefore(gone, 'bea'), gone, 'one that is not among them does not');
});

test('no computer is no page to keep: it has its own Check again', async () => {
  const {orBefore} = await load();
  orBefore(read('no-computer', 1, {host: null, asked: null, bots: [{id: 'no-computer', name: 'BarkBot'}]}), null);
  assert.equal(orBefore(AWAY, null), AWAY);
});

test('the server keeps nothing: what one person was shown is never another one\'s page', async () => {
  const {orBefore} = await load('server');
  orBefore(read('bea', null), 'bea');
  assert.equal(orBefore(AWAY, 'bea'), AWAY);
  globalThis.window = {};
  assert.equal(orBefore(AWAY, 'bea'), AWAY, 'nor is it there afterwards');
});

test('the page wires it: every read of the page goes through it, and the one the server made is kept once the page is up', () => {
  const page = readFileSync(new URL('../app/src/routes/index.tsx', import.meta.url), 'utf8');
  assert.match(page, /loader: async \(\{deps\}\) => orBefore\(await loadPage\(deps\.bot\), deps\.bot\),/);
  assert.match(page, /\n {2}useEffect\(\(\) => keepRead\(data\), \[\]\)\n/);
});
