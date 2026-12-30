// Activity's Turns row (app/src/chat/turns.ts) says what the person asked. Reply and Quote put the words they are for into the
// message first, as '> ' lines in a paragraph of their own (QuoteSelection.tsx quoted, Composer.tsx take), and the row was cut at
// 60 from the message's start: it showed the bot's words, and two answers to one reply gave two rows that read the same.
// The quotes here are made by the app's own quoted(), read out of its source, so a new way to write one is met here.
// Node only: React and the server calls are stand-ins, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';
import { harness } from './lib/conversation-hook.mjs';

const module = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const STUBS = {
  react: 'export const useCallback = (f) => f, useEffect = () => {}, useRef = (v) => ({current: v}), useState = (v) => [v, () => {}];',
  './api': 'export const answerApproval = () => {}, answerQuestion = () => {}, sendMessage = () => {}, uploadAttachment = () => {};',
};
registerHooks({
  resolve(specifier, context, next) {
    if (specifier in STUBS) return next(module(STUBS[specifier]), context);
    // The app's own imports leave out .ts, as vite reads them.
    if (specifier.startsWith('./') && !/\.[a-z]+$/.test(specifier) && context.parentURL?.includes('/app/src/')) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});
const { turns } = await import('../app/src/chat/turns.ts');

const source = readFileSync(new URL('../app/src/components/QuoteSelection.tsx', import.meta.url), 'utf8');
const written = /^export const quoted = [^]*?\n\}\n/m.exec(source)?.[0];
assert.ok(written, 'quoted() is found in QuoteSelection.tsx');
const { quoted } = await import(module(stripTypeScriptTypes(written)));

const NOW = new Date('2026-12-28T12:00:00Z');
const asked = (text, more = {}) => ({ key: 'u1', role: 'user', text, at: '2026-12-28T09:00:00Z', ...more });
// The one row of a conversation with one message in it.
const row = (text, more) => {
  const { shown, total } = turns([asked(text, more)], [], NOW);
  assert.deepEqual([shown.length, total], [1, 1], 'one message, one row');
  return shown[0].words;
};
// The box's paragraphs as the message holds them: an empty line between two (innerText). That the box gives it is not shown
// here but in scripts/lib/quote-key.mjs, which presses Quote and Reply, writes an answer and reads what was sent.
const message = (...paragraphs) => paragraphs.join('\n\n');
const quote = (words) => {
  const lines = quoted(words);
  assert.ok(lines.length && lines.every((l) => l.startsWith('>')), 'the quote has lines, each one marked');
  return lines.join('\n');
};

const REPLY = 'The build fails because the token in CI ran out last night, so nothing was published.';
const ANSWER = 'Try again with the new token';

// Each of these is red without the mend: the row holds the quoted words.
for (const [name, text, words] of [
  ['an answer under a quoted reply', message(quote(REPLY), ANSWER), ANSWER],
  ['an answer under a short quote', message(quote('moon'), 'Why that one?'), 'Why that one?'],
  ['an answer under a reply of many paragraphs', message(quote(`${REPLY}\n\n\nTwo ways on:\n\n- a new token\n- no token`), ANSWER), ANSWER],
  ['an answer under a reply with a code block', message(quote('It says:\n\n```\nnpm error 401\n\nnpm error token\n```\n\nSo it stops.'), ANSWER), ANSWER],
  ['an answer under your own message, which held a quote', message(quote(message(quote(REPLY), ANSWER)), 'Did you?'), 'Did you?'],
  ['words typed before the quote and after it', message('Two things.', quote(REPLY), ANSWER), `Two things. ${ANSWER}`],
  ['words typed before the quote alone', message('Is this so?', quote(REPLY)), 'Is this so?'],
  ['two quotes, each answered', message(quote(REPLY), 'Yes.', quote('Shall I also tag it?'), 'No.'), 'Yes. No.'],
  ['two quotes after each other, one answer', message(quote(REPLY), '', quote('Shall I also tag it?'), 'Yes to both'), 'Yes to both'],
  ['a > of your own in the answer stays', message(quote(REPLY), 'Which one?\n> 5 or less'), 'Which one? > 5 or less'],
  ['a fenced block of your own in the answer stays', message(quote(REPLY), '```\nnpm t\n\n> app test\n\nok\n```'), '``` npm t > app test ok ```'],
  ['a line of your own that starts with ```code``` opens no block round the quote', message('```npm t``` says:', quote(REPLY), '```\nboom\n```'), '```npm t``` says: ``` boom ```'],
  ['a code block cut off in the quote opens none in the answer', message(quote('Run:\n\n```js\nconst a = 1'), '```\nx\n```'), '``` x ```'],
  ['words quoted with bare lines, spaces and line ends of every kind round them', message(quote('\r\n \n  first  \r\n\t\r\n    second\t\n\u00a0\n> third \n\n '), ANSWER), ANSWER],
  ['a quote behind a ```` block that shows a ``` block', message('````\n```\na\n```\n````', quote(REPLY), 'ok'), '```` ``` a ``` ```` ok'],
  ['a > alone is all you answered', message(quote(REPLY), '>'), '>'],
  ['a quote of one mark', message(quote('>'), 'What is this?'), 'What is this?'],
  // Written as the buttons write it, so it can not be told from a quote of theirs.
  ['a paragraph you marked with "> " yourself is left out too', 'This fails:\n\n> app test\n\nWhy?', 'This fails: Why?'],
  ['a long answer is cut at 60 of its own', message(quote(REPLY), 'x'.repeat(70)), `${'x'.repeat(60)}…`],
]) {
  test(`the Turns row shows your own words: ${name}`, () => assert.equal(row(text), words));
}

test('two answers to one reply give two rows that can be told apart, in their order, each with its own message and time', () => {
  const talk = [
    { key: 'b0', role: 'assistant', text: REPLY, at: '2026-12-28T08:59:00Z' },
    asked(message(quote(REPLY), ANSWER), { key: 'u1' }),
    { key: 'b1', role: 'assistant', text: 'Done.', at: '2026-12-28T09:01:12Z' },
    asked(message(quote(REPLY), 'And who is told?'), { key: 'u2', at: '2026-12-28T09:05:00Z' }),
  ];
  const { shown, total } = turns(talk, [], NOW);
  assert.equal(total, 2);
  assert.deepEqual(shown.map((t) => [t.key, t.took, t.words]), [['u2', 'no reply yet', 'And who is told?'], ['u1', 'replied in 1m 12s', ANSWER]]);
});

// Green without the mend too.
test('control: a quote sent alone keeps its words, also with a file beside it', () => {
  assert.equal(row(quote('The moon pulls the sea.')), '> The moon pulls the sea.');
  assert.equal(row(quote('red.png'), { files: [{ name: 'notes.txt' }] }), '> red.png');
  assert.equal(row(message(quote('One.'), quote('Two.'))), '> One. > Two.');
});

test('control: a message without a quote reads as it did, a > of your own with it', () => {
  for (const [text, words] of [
    ['and the tests?', 'and the tests?'],
    ['One thing.\n\nAnd  one\nmore.', 'One thing. And one more.'],
    ['is a > b here?', 'is a > b here?'],
    ['Which is it?\n> 5 or less', 'Which is it? > 5 or less'],
    ['> 5 is too many\nmake it 3', '> 5 is too many make it 3'],
    ['>80% of it\n\nis done', '>80% of it is done'],
    ['>>> print(1)\n\nsays nothing', '>>> print(1) says nothing'],
    ['Why?\n\n```\nnpm t\n\n> app test\n\nok\n```', 'Why? ``` npm t > app test ok ```'],
    ['Why?\n\n~~~\n\n> app test\n\n~~~\nsee', 'Why? ~~~ > app test ~~~ see'],
    ['````\n```\na\n```\n\n> app test\n\nok\n````', '```` ``` a ``` > app test ok ````'],
    ['y'.repeat(70), `${'y'.repeat(60)}…`],
  ]) assert.equal(row(text), words);
  assert.equal(row('', { files: [{ name: 'notes.txt' }] }), 'Sent attachments');
});

// Use the conversation's own send and rollback. The harness loads its crossing-send
// copy of the hook with live state, separate from the no-op React above.
async function sendFile(t, response) {
  let pending;
  const h = await harness(t, {
    auto: false, crosses: true,
    send: async () => {
      const { bubbles } = h.view();
      pending = { bubbles, activity: turns(bubbles, [], NOW) };
      return response;
    },
  });
  h.reopen();
  assert.deepEqual(h.view().bubbles, []);
  const result = await h.view().send('', [{ file: true, id: 'file-1', name: 'notes.txt', data: '' }]);
  assert.ok(pending, 'the file reached the message request');
  assert.deepEqual(pending.bubbles.map((b) => [b.role, b.text, b.files[0].name, b.sending]), [['user', '', 'notes.txt', true]]);
  assert.deepEqual(pending.activity, { shown: [], total: 0 });
  const { bubbles } = h.view();
  return { result, key: pending.bubbles[0].key, bubbles, activity: turns(bubbles, [], NOW) };
}

test('a file alone first appears in Turns when accepted', async (t) => {
  const { result, key, activity } = await sendFile(t, { accepted: true });
  assert.equal(result, null);
  assert.equal(activity.total, 1);
  assert.deepEqual(activity.shown.map((r) => [r.key, r.words, r.took]), [[key, 'Sent attachments', 'no reply yet']]);
});

test('a refused file never appears in Turns, even while the request is open', async (t) => {
  const { result, bubbles, activity } = await sendFile(t, { refused: 'host_cannot_receive_attachments' });
  assert.match(result, /nothing was sent/);
  assert.deepEqual(bubbles, []);
  assert.deepEqual(activity, { shown: [], total: 0 });
});

test('words still sending have no row and do not count', () => {
  const question = asked('How far?', { sending: true });
  assert.deepEqual(turns([question], [], NOW), { shown: [], total: 0 });
  assert.equal(row(question.text), 'How far?');
});

test('a pending message leaves the earlier answer in place, even if its own reply arrives early', () => {
  const first = asked('How far?');
  const answer = { key: 'b1', role: 'assistant', text: 'Two miles.', at: '2026-12-28T09:01:12Z' };
  const next = asked('How long?', { key: 'u2', at: '2026-12-28T09:02:00Z', sending: true });
  const early = { key: 'b2', role: 'assistant', text: 'An hour.', at: '2026-12-28T09:02:08Z' };
  const before = turns([first, answer], [], NOW);
  assert.deepEqual(before.shown.map((r) => [r.key, r.words, r.took]), [['u1', 'How far?', 'replied in 1m 12s']]);
  assert.equal(before.total, 1);
  assert.deepEqual(turns([first, answer, next], [], NOW, false, 1), before);
  assert.deepEqual(turns([first, answer, next], [], NOW, true), before);
  assert.deepEqual(turns([first, answer, next, early], [], NOW), before);
  assert.deepEqual(turns([first, answer, next, early], [], NOW, true), before);
  assert.deepEqual(turns([first, answer, next, early], [], NOW, 'waiting'), before);
  const accepted = turns([first, answer, { ...next, sending: undefined }, early], [], NOW);
  assert.equal(accepted.total, 2);
  assert.deepEqual(accepted.shown.map((r) => [r.key, r.took]), [['u2', 'replied in 8s'], ['u1', 'replied in 1m 12s']]);
});

// Green on the first version of the row (cut from the message's start), red where any paragraph of ">" lines was left out and a
// block ended at the first ``` or ~~~ line: words of the person's own went without a trace.
for (const [name, text, words] of [
  ['a ```` block that shows a ``` block, a > line in the inner one', '````md\n```\nnpm t\n\n> app test\n\nok\n```\n````', '````md ``` npm t > app test ok ``` ````'],
  ['a ~~~~ block that shows a ~~~ block, a > line in the inner one', '~~~~md\n~~~\nnpm t\n\n> app test\n\nok\n~~~\n~~~~', '~~~~md ~~~ npm t > app test ok ~~~ ~~~~'],
  ['a ```js line does not end a ``` block', '```\nnpm t\n```js\n\n> app test\n\nok\n```', '``` npm t ```js > app test ok ```'],
  ['a > alone is a sign you wrote', 'A sign\n\n>\n\nor <', 'A sign > or <'],
  ['a > alone with spaces after it', 'A sign\n\n>  \n\nor <', 'A sign > or <'],
  ['a paragraph whose first line is a bare >', 'This:\n\n>\n> app test\n\nok', 'This: > > app test ok'],
  ['a paragraph whose last line is a bare >', 'This:\n\n> app test\n>\n\nok', 'This: > app test > ok'],
  ['words behind a lone line end in a > line', 'This:\n\n> app test\rmine\n\nok', 'This: > app test mine ok'],
]) {
  test(`control: words of your own that Reply and Quote can not have written stay: ${name}`, () => assert.equal(row(text), words));
}

// Two independent fence scans let a mark inside the first block steal the next block's opener.
// A NUL in the message used to take the place of the first quote marker.
for (const [name, text, words] of [
  ['a tilde line inside backticks', '```\n~~~\n```\n\n~~~\n\n> x\n\n~~~', '``` ~~~ ``` ~~~ > x ~~~'],
  ['a backtick line inside tildes and a quote between blocks', message('~~~\n```\n~~~', quote('moon'), '```\n\n> y\n\n```'), '~~~ ``` ~~~ ``` > y ```'],
  ['a NUL before code and a real quote', message('a\0b', '```\n\n> x\n\n```', quote('moon'), 'Why?'), 'a\0b ``` > x ``` Why?'],
]) {
  test(`the Turns row keeps the code after ${name}`, () => assert.equal(row(text), words));
}

test('control: mixed line endings keep code offsets and an outside quote is still left out', () => {
  assert.equal(row(message('a\r\nb\rc\n~~~~md\n~~~\n\n> x\n\n~~~~~', quote('moon'), 'Why?')), 'a b c ~~~~md ~~~ > x ~~~~~ Why?');
});

test('control: the rows, their keys, times and number are the same whether a message holds a quote or not', () => {
  const talk = (first) => turns([
    asked(first, { key: 'u1' }),
    { key: 'b1', role: 'assistant', text: 'Done.', at: '2026-12-28T09:01:12Z' },
    asked('and the tests?', { key: 'u2', at: '2026-12-28T09:05:00Z' }),
    asked('and the docs?', { key: 'u3', at: '2026-12-28T09:06:00Z' }),
  ], [], NOW, true, 3);
  const bare = ({ shown, total }) => ({ total, rows: shown.map(({ key, when, took }) => ({ key, when, took })) });
  const held = bare(talk(message(quote(REPLY), ANSWER)));
  assert.deepEqual(held.rows.map((r) => [r.key, r.took]), [['u3', 'Working'], ['u2', 'no reply yet'], ['u1', 'replied in 1m 12s']]);
  assert.deepEqual(held, bare(talk(ANSWER)));
});
