// The conversation's live status (app/src/chat/status-line.ts, Transcript's .sr-status): "<bot> replied"
// only for a reply that lands while the conversation is open, as on the oracle. Before, the replayed
// stored rows of any conversation ending in a reply made it say "<bot> replied" on every open and
// reload. The captures hold both sides: a resting conversation ending in the bot's row with the status
// empty, and the states taken right after a live reply reading "Oracle replied". Node only: no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { path, readState } from './lib/data.mjs';
import { newReply, statusLine } from '../app/src/chat/status-line.ts';

const OPENED = Date.parse('2026-12-12T10:00:00Z');
const before = '2026-12-12T09:59:00Z', after = '2026-12-12T10:00:05Z';
const old = [{ key: 'seq-1', role: 'user', text: 'apples please', seq: 1 }, { key: 'seq-2', role: 'assistant', text: 'Here are the apples.', seq: 2, at: before }];
const line = (bubbles, more = {}) => statusLine('Ada', { ask: null, working: null, bubbles, live: true, openedAt: OPENED, turned: false, ...more });
const working = { label: '', leaving: false, first: true, held: false, since: OPENED };

// What a capture's out-of-sight status (the 1 x 1 role=status at -1,-1 under the page) says, and the role of its last message.
const said = (id) => {
  const s = readState(`${id}.json`);
  const status = s.elements.filter((e) => e.role === 'status' && e.box?.[0] === -1 && e.box?.[1] === -1 && e.box?.[2] === 1);
  const words = status.flatMap((x) => s.elements.filter((e) => e.parent === x.i && e.text).map((e) => e.text));
  const last = s.elements.filter((e) => e.role === 'article' && e.dataRole).at(-1)?.dataRole;
  return { words, last };
};

test('the oracle: a conversation resting on the bot\'s reply has the status empty; right after a live reply it reads replied', () => {
  for (const id of ['oracle-turn-1040', 'oracle-main-1280', 'oracle-library']) assert.deepEqual(said(id), { words: [], last: 'assistant' }, id);
  for (const id of ['oracle-pictures-sent', 'oracle-file-sent', 'oracle-choice-answered']) assert.deepEqual(said(id).words, ['Oracle replied'], id);
});

test('a conversation opened on a stored reply says nothing, before and after its rows replay', () => {
  assert.equal(line([]), '');
  assert.equal(line(old), '', 'an old stored reply is not news');
  // No time on the row (a stand-in's row): still not news.
  assert.equal(line([old[0], { ...old[1], at: undefined }]), '');
});

test('a reply that lands while it is open says replied, once its turn is over', () => {
  const live = [...old, { key: 'local-1', role: 'user', text: 'and pears' }, { key: 'k-9', role: 'assistant', text: 'Pears are soft.' }];
  assert.equal(line(live, { working }), 'Ada is working');
  assert.equal(line(live, { working: { ...working, ended: true } }), 'Ada replied');
  assert.equal(line(live), 'Ada replied', 'heard live: no stored row yet');
  // A reconnect's tail lands the reply as a stored row written after the page opened.
  assert.equal(line([...old, { key: 'seq-3', role: 'assistant', text: 'Late.', seq: 3, at: after }]), 'Ada replied');
  // A turn this page saw: its reply is news whatever the server's clock wrote on the row.
  assert.equal(line([...old, { key: 'seq-3', role: 'assistant', text: 'Late.', seq: 3, at: before }], { turned: true }), 'Ada replied');
});

test('questions, asks and Working read as before; the person\'s own last message says nothing', () => {
  assert.equal(line(old, { ask: { id: 'a', what: 'ask you something', detail: null, answering: null, questions: [{ question: 'Which tree?', header: null, multi: false, options: [] }] } }), 'Ada asked: Which tree?');
  assert.equal(line(old, { ask: { id: 'a', what: 'write a.txt', detail: null, answering: null } }), 'Ada asks to write a.txt');
  assert.equal(line(old, { working }), 'Ada is working');
  assert.equal(line(old, { working: { ...working, leaving: true } }), '');
  assert.equal(line([...old, { key: 'local-1', role: 'user', text: 'hi' }], { turned: true }), '');
  assert.equal(newReply(undefined, OPENED, true), false);
});

test('a gate scene (not live) keeps its captured words: a last reply reads replied', () => {
  assert.equal(line(old, { live: false }), 'Ada replied');
  assert.equal(line([old[0]], { live: false }), '');
});

test('the transcript\'s status says statusLine, timed from when the conversation opened', () => {
  const src = readFileSync(path('app', 'src', 'components', 'Transcript.tsx'), 'utf8');
  const status = src.slice(src.indexOf('className="sr-status"'), src.indexOf('</div>', src.indexOf('className="sr-status"')));
  assert.match(status, /\{statusLine\(bot, \{ask, working, bubbles, live, openedAt: m\.at, turned: m\.turned, awaited\}\)\}/);
  assert.match(src, /if \(ask \|\| \(working && !working\.leaving && !working\.ended\)\) m\.turned = true/);
});
