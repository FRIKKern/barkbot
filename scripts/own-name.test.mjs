// The person's own name (app/src/chat/me-rules.ts): what may be kept, and that what they wrote is never lost or written over,
// whatever order saves, failures and other windows come in. The real rules, no browser, no Barkpark. Made-up names only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { NAME_MAX, NO_ME, mayKeep, meSaver, meWords, nameOf, readMe } from '../app/src/chat/me-rules.ts';

test('a name is kept as it is written: Arabic, emoji and accents whole, the space round it off', () => {
  for (const name of ['Ada Test', 'سارة تجربة', 'Zoë 👩‍👩‍👧', '李 小', "O'Test <b>"]) {
    assert.equal(nameOf(`  ${name} `), name);
    assert.ok(mayKeep('name', name));
  }
});

test('nothing to see is no name, and that may be kept: it takes the name away', () => {
  for (const typed of ['', '   ', '\u200B', '\u3164', '\t\n']) assert.equal(nameOf(typed), '');
  assert.ok(mayKeep('name', ''));
});

test('line breaks, marks that turn the text after it round, and half an emoji are no part of a name', () => {
  assert.equal(nameOf('Ada\nTest\u202E'), 'AdaTest');
  assert.equal(nameOf('Ada\uD83D'), 'Ada');
  for (const odd of ['Ada\u202E', ' Ada', 'Ada\uD83D', 7, null, undefined, {}]) assert.equal(mayKeep('name', odd), false);
});

test('200 letters may be kept, 201 may not; the field stops at 200', () => {
  assert.ok(mayKeep('name', 'x'.repeat(200)));
  assert.equal(mayKeep('name', 'x'.repeat(201)), false);
  assert.equal(NAME_MAX, 200);
  assert.match(readFileSync(new URL('../app/src/components/overlays/Account.tsx', import.meta.url), 'utf8'), /maxLength=\{NAME_MAX\}/);
});

test('what the store holds is read by the same rule, and another field is never kept', () => {
  assert.deepEqual(readMe({ name: 'Ada Test', email: 'made@up' }), { name: 'Ada Test', picture: '' });
  for (const odd of [null, 'x', { name: 7 }, { name: 'x'.repeat(201) }]) assert.deepEqual(readMe(odd), NO_ME);
  assert.equal(mayKeep('email', 'made@up'), false);
});

test('the line of a failed save holds no name', () => {
  assert.equal(meWords('name', 'Ada Test', 'no answer'), 'Your name may not be saved: no answer');
  assert.equal(meWords('name', '', 'no answer'), 'Your name may not be removed: no answer');
});

/** A window whose saves and reads are answered by the test. */
function window_(name = 'Old') {
  const w = { saves: [], reads: [], told: 0, now: { name, lines: {}, said: '' } };
  const held = (list, more) => new Promise((ok, no) => list.push({ ...more, ok, no: (m) => no(new Error(m)) }));
  w.saver = meSaver(w.now, { save: (field, value) => held(w.saves, { value }), read: () => held(w.reads), show: (now) => (w.now = now), tell: () => w.told++ });
  return w;
}
const settle = () => new Promise((r) => setImmediate(r));

test('a save that fails keeps what was written, says so, and Try again saves it', async () => {
  const w = window_();
  void w.saver.save('name', 'Ada Test');
  assert.equal(w.now.name, 'Ada Test', 'shown at once');
  w.saves[0].no('no answer'); await settle();
  assert.deepEqual([w.now.name, w.now.lines.name, w.told], ['Ada Test', { text: 'Your name may not be saved: no answer', again: true }, 0]);
  void w.saver.again('name');
  assert.equal(w.now.lines.name, undefined);
  w.saves[1].ok(); await settle();
  assert.deepEqual([w.saves[1].value, w.now.name, w.now.lines, w.now.said, w.told], ['Ada Test', 'Ada Test', {}, 'Your name is saved', 1]);
});

test('an older save that fails late says nothing over a newer one', async () => {
  const w = window_();
  void w.saver.save('name', 'Ada'); void w.saver.save('name', 'Ada Test');
  w.saves[1].ok(); await settle(); w.saves[0].no('late'); await settle();
  assert.deepEqual([w.now.name, w.now.lines], ['Ada Test', {}]);
});

test('a name kept in another window comes here; one that is not known to be kept here stays', async () => {
  const w = window_();
  void w.saver.hear(); w.reads[0].ok({ name: 'From there' }); await settle();
  assert.equal(w.now.name, 'From there');
  void w.saver.save('name', 'Mine'); w.saves[0].no('no answer'); await settle();
  void w.saver.hear(); w.reads[1].ok({ name: 'From there' }); await settle();
  assert.deepEqual([w.now.name, !!w.now.lines.name], ['Mine', true]);
});

test('two windows save in the same moment: both end on what Barkpark holds', async () => {
  const w = window_();
  void w.saver.save('name', 'Mine');
  void w.saver.hear(); w.reads[0].ok({ name: 'Theirs' }); await settle();
  assert.equal(w.now.name, 'Mine', 'not while mine is on its way');
  w.saves[0].ok(); await settle();
  w.reads[1].ok({ name: 'Theirs' }); await settle(); // theirs landed last
  assert.equal(w.now.name, 'Theirs');
});

test('a read that began before a save never puts the old name back', async () => {
  const w = window_();
  void w.saver.hear();
  void w.saver.save('name', 'New'); w.saves[0].ok(); await settle();
  w.reads[0].ok({ name: 'Old' }); await settle();
  assert.equal(w.now.name, 'New');
});

test('a failed read takes nothing away; read again, the name comes', async () => {
  const w = window_('');
  w.saver = meSaver({ ...w.now, unread: 'no answer' }, { save: async () => {}, read: () => new Promise((ok) => w.reads.push({ ok })), show: (now) => (w.now = now), tell() {} });
  void w.saver.reread(); w.reads[0].ok({ name: '', readFailed: 'still none' }); await settle();
  assert.equal(w.now.unread, 'still none');
  void w.saver.reread(); w.reads[1].ok({ name: 'Ada Test' }); await settle();
  assert.deepEqual([w.now.name, w.now.unread], ['Ada Test', undefined]);
});
