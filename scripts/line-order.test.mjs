// The line over the message box, where two or more things are to be said at once (app/src/chat/outbox.ts): every reason stays, nothing is said twice, and
// the order is the same: what became of these words and why, what was not kept, what other tabs did, and last to look in the conversation.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {SAID} from './lib/app-lines.mjs';
import {W, tab, writer, sleep, tick, reset, close} from './lib/tabs.mjs';

const {o, conv} = await tab();
const NOT = 'This message was not sent (runtime unavailable).', SLOW = 'This message was not sent: its conversation did not open in time.', AGAIN = 'Send it again.', WHEN = 'Send it again when the computer is reachable.';
const NONE = 'This message had no answer from Barkpark, so it may have been sent', EARLIER = 'An earlier try had no answer, so it may have been sent';
const LOOK = ': look in the conversation before sending it again.', SAFE = ', but sending it again is safe: it will not go twice.';
const OTHER = 'Some of this was written in another tab.', LATER = 'A later version of this was sent.', FIRST = 'Look in the conversation before sending it.', THEN = 'Look in the conversation before sending it again.';
const FILES = 'Not kept, so add again: one.txt, two.txt.';
const both = (line, ...tabs) => o.withTabs(line, tabs), times = (l, what) => l.split(what).length - 1;

const PAIRS = [
  // what stands together, how it comes, what is read
  ['not sent, may have gone', o.asOne([NOT, `${EARLIER}${LOOK}`]), `${NOT} ${EARLIER}${LOOK}`],
  ['not sent: send again, may have gone', o.asOne([`${SLOW} ${AGAIN}`, `${EARLIER}${LOOK}`]), `${SLOW} ${EARLIER}${LOOK}`],
  ['not sent, again is safe', o.asOne([NOT, `${NONE}${SAFE}`]), `${NOT} ${NONE}${SAFE}`],
  ['not sent: when it can be reached, may have gone', o.asOne([`${NOT} ${WHEN}`, `${EARLIER}${LOOK}`]), `${NOT} ${EARLIER}${LOOK}`],
  ['not sent: when it can be reached, a later version', both(`${NOT} ${WHEN}`, o.LATER), `${NOT} ${LATER} ${FIRST}`],
  ['a reason with no full stop, may have gone', o.asOne(['rate limit exceeded', `${EARLIER}${LOOK}`]), `rate limit exceeded. ${EARLIER}${LOOK}`],
  ['a reason with no full stop, a later version', both('rate limit exceeded', o.LATER), `rate limit exceeded. ${LATER} ${FIRST}`],
  ['a reason with no full stop, alone', o.asOne(['rate limit exceeded']), 'rate limit exceeded'],
  ['not sent, a later version', both(NOT, o.LATER), `${NOT} ${LATER} ${FIRST}`],
  ['not sent: send again, a later version', both(`${SLOW} ${AGAIN}`, o.LATER), `${SLOW} ${LATER} ${FIRST}`],
  ['not sent, another tab', both(NOT, o.OTHER_TABS), `${NOT} ${OTHER}`],
  ['not sent: send again, another tab', both(`${SLOW} ${AGAIN}`, o.OTHER_TABS), `${SLOW} ${AGAIN} ${OTHER}`],
  ['not sent, files', o.asOne([NOT, FILES]), `${NOT} ${FILES}`],
  ['two reasons', o.asOne([NOT, `${SLOW} ${AGAIN}`, NOT]), `${NOT} ${SLOW} ${AGAIN}`],
  ['may have gone, again is safe', o.asOne([`${EARLIER}${LOOK}`, `${NONE}${SAFE}`]), `${EARLIER}${LOOK}`],
  ['again is safe, may have gone', o.asOne([`${NONE}${SAFE}`, `${EARLIER}${LOOK}`]), `${EARLIER}${LOOK}`],
  ['may have gone, a later version', both(`${NONE}${LOOK}`, o.LATER), `${NONE}. ${LATER} ${FIRST}`],
  ['may have gone, another tab', both(`${NONE}${LOOK}`, o.OTHER_TABS), `${NONE}. ${OTHER} ${THEN}`],
  ['may have gone, files', o.asOne([`${NONE}${LOOK}`, FILES]), `${NONE}. ${FILES} ${THEN}`],
  ['again is safe, a later version', both(`${NONE}${SAFE}`, o.LATER), `${NONE}. ${LATER} ${FIRST}`],
  ['again is safe, another tab', both(`${NONE}${SAFE}`, o.OTHER_TABS), `${NONE}${SAFE} ${OTHER}`],
  ['a later version, another tab', both('', o.LATER, o.OTHER_TABS), `${OTHER} ${LATER} ${FIRST}`],
  ['a later version, files', both(FILES, o.LATER), `${FILES} ${LATER} ${FIRST}`],
  ['another tab, files', both(FILES, o.OTHER_TABS), `${FILES} ${OTHER}`],
  ['files of two', o.asOne(['Not kept, so add again: one.txt.', `${NOT} Not kept, so add again: two.txt.`]), `${NOT} ${FILES}`],
  ['all of it', o.asOne([`${NOT} ${o.OTHER_TABS}`, `${NONE}${LOOK}`, FILES, o.LATER]), `${NOT} ${NONE}. ${FILES} ${OTHER} ${LATER} ${FIRST}`],
];
for (const [what, got, line] of PAIRS) test(`${what}: "${line}"`, () => {
  assert.equal(got, line);
  assert.equal(both(got, got), line, 'said of itself once more, it is the same');
  assert.equal(o.asOne([got, got]), line);
  assert.ok(times(line, 'ook in the conversation') <= 1);
  assert.equal(o.mayHaveGone(got), /may have been sent/.test(line));
  const own = o.asWritten(got); // its person writes
  assert.doesNotMatch(own, /another tab|later version/);
  assert.equal(times(own, 'ook in the conversation'), /may have been sent[.:]/.test(line) ? 1 : 0, own);
  assert.equal(o.asWritten(own), own);
});
test('a file whose name begins with the words that say what was not kept: its name is said, whole and once', () => {
  const ODD = 'Not kept, so add again: one.txt', line = `${NOT}${o.missing([ODD])}`;
  assert.equal(o.asOne([line]), `${NOT} Not kept, so add again: ${ODD}.`);
  assert.equal(o.asOne([line, line]), `${NOT} Not kept, so add again: ${ODD}.`);
  const all = `${NOT} ${NONE}. Not kept, so add again: ${ODD}, two.txt. ${THEN}`, got = o.asOne([line, `${NONE}${LOOK}${o.missing(['two.txt'])}`]);
  assert.equal(got, all); assert.equal(o.asOne([got]), all, 'read again');
  assert.equal(o.asOne([o.missing([ODD, 'two.txt', ODD]).trim()]), `Not kept, so add again: ${ODD}, two.txt, ${ODD}.`, 'two files of one name');
});
// Every line of the app that says that something was not sent, as it stands in the source: a reason, one sentence, and after it only what ADVICE knows.
const without = (line) => o.ADVICE.reduce((l, [advice]) => l.replaceAll(advice, ''), line).trim();
const asks = (line) => /\b(send|sending|resend|enter|try|retry)\b[^.]*\b(again|once more|now|anew)\b|\bresend\b|\bsend\b[^.]*\balone\b/i.test(without(line));
const UNSENT = /not sent|nothing was sent|not gone yet|nothing was done with it|not taken|cannot take/, DOUBT = '${MAY_HAVE_GONE}';
/** What is wrong with a line that says that something was not sent, or null. */
const wrong = (line) => (line.includes(DOUBT) ? null : asks(line) ? 'asks to send again' : /[.!?] +\S/.test(without(line).replace(/\$\{(?:[^{}]|\{[^}]*\})*\}/g, 'x').replace(/\([^)]*\)/g, '')) ? 'says more than its reason' : null);
const LINES = SAID.map(({line}) => line).filter((l) => UNSENT.test(l));
test('no line of the app that says that something was not sent has an advice that is not known', () => {
  assert.ok(LINES.length >= 14, `${LINES.length} found`);
  for (const l of LINES) assert.equal(wrong(l), null, l);
  // Only a draft saved before the folder advice changed can still ask this. It must still lose the retry beside a warning.
  const old = 'A bot in its own folder needs a newer chat host: update barkpark-chat-host, then send again.';
  const unused = o.ADVICE.map(([advice]) => advice).filter((advice) => !SAID.some(({name, line}) => name !== 'chat/outbox.ts' && line.includes(advice)));
  assert.deepEqual(unused, [old]);
  assert.equal(o.unasked(old), 'A bot in its own folder needs a newer chat host: update barkpark-chat-host.');
  assert.ok(LINES.includes(conv.CANNOT_RUN_HERE));
  assert.match(conv.CANNOT_RUN_HERE, /^The bot's computer cannot run this conversation, so nothing was sent/);
  assert.match(conv.CANNOT_RUN_HERE, /Claude installed and signed in/);
  assert.equal(o.unasked(conv.CANNOT_RUN_HERE), conv.CANNOT_RUN_HERE);
  // Controls: a new one is found, whatever its words.
  for (const more of ['Send it again tomorrow.', 'Wait a little, then send it once more.', 'Press Enter now.', 'Have another go.']) assert.ok(wrong(`This message was not sent: \${why}. ${more}`), more);
});
// The quiet line and the conversation's too: «Press Send again» alone is of a button of its own, for the message before.
// «Send it before…» is Composer.tsx's own, for words the browser can't keep, and it is not said where another line says to look first (not-kept.test.mjs).
// WaitBox cannot send. Its note is gone before the conversation's box can ask you to look first (cmd-switch.mjs).
test('no line of the app asks for the words in the box to be sent in a way that is not known', () => {
  const send = (l) => /\bsend\b[^.]*\b(again|after|now|later|then)\b|\benter again\b/i.test(without(l.replace(/\$\{(?:[^{}]|\{[^}]*\})*\}/g, 'x')));
  const requests = SAID.filter(({line}) => send(line)).map(({name, line}) => `${name}: ${line}`);
  assert.deepEqual([...new Set(requests)], [
    'components/Composer.tsx: Send it before you load the page again.',
    'components/WaitBox.tsx: ${name} is still opening. Press Command+Enter again when the conversation is here.',
    'components/WaitBox.tsx: ${name} is still opening. Press Enter again when the conversation is here.',
    'routes/index.tsx: Press Send again after.',
  ]);
  for (const more of ['Ada is done. Send this now.', 'Then send it after a while.', 'Press Enter again.']) assert.ok(send(more), more); // controls
});
test('each of them, beside «look in the conversation»: its reason stays, and nothing asks to send again', () => {
  for (const l of LINES.filter((x) => !x.includes(DOUBT))) for (const got of [both(l, o.LATER), o.asOne([l, `${EARLIER}${LOOK}`]), o.asOne([`${EARLIER}${LOOK}`, l]), o.doubted({doubt: true}, l, `${EARLIER}${LOOK}`, (x) => x)]) {
    assert.ok(got.startsWith(without(l)), got); assert.ok(!o.ADVICE.some(([advice]) => got.includes(advice)), got); assert.equal(times(got, 'ook in the conversation'), 1, got);
  }
});
test('in another place on the page, while the line over the box says to look: the same reason, and nothing that asks to send again', () => {
  for (const l of LINES.filter((x) => !x.includes(DOUBT))) { const got = o.unasked(l); assert.ok(got.startsWith(without(l).replace(/^This message was not sent(?=:| \()/, 'This time it was not sent')), got); assert.ok(!o.ADVICE.some(([advice]) => got.includes(advice)), got); assert.equal(o.unasked(got), got); }
  // An earlier try may have gone: only this one is said not to have been sent.
  assert.equal(o.unasked(`${NOT} ${WHEN}`), 'This time it was not sent (runtime unavailable).');
  assert.deepEqual([o.unasked('Send it again.'), o.unasked('Ada is still answering. Send this after.')], ['', 'Ada is still answering.']);
  for (const [, got, line] of PAIRS) assert.equal(o.looks(got), times(line, 'ook in the conversation') > 0, line);
});
test('the words of the page itself are those of this table', () => {
  assert.deepEqual([conv.NO_ANSWER, conv.NO_ANSWER_SAFE, o.missing(['one.txt', 'two.txt'])], [`${NONE}${LOOK}`, `${NONE}${SAFE}`, ` ${FILES}`]);
});

const open = async (bot) => { const t = await writer(bot); await tick(); return t; };
const write = async (t, words, files) => { t.write(words, files); await sleep(3); };
const send = async (t, end = 'ok') => { await t.send(end); await sleep(20); };
const shut = async (...tabs) => { for (const t of tabs) close(t); await tick(); };
/** A's message ends so, C writes it on and sends that (`then`: what C has at last). */
const sent = async (end, ...then) => { reset(); const A = await open(); await write(A, 'can you'); await send(A, end); const C = await open(); for (const w of then) await write(C, w); await send(C); return A; };
for (const [end, own] of [['refuse', NOT], ['lost', `${NONE}.`], ['500', `${NONE}.`]]) {
  test(`${end}, and a later version of it sent from another tab: both are said, at once, after another bot, and loaded again`, async () => {
    const A = await sent(end, 'can you please'), line = `${own} ${LATER} ${FIRST}`;
    assert.equal(A.says(), line);
    await A.show('bo'); await A.show('ada'); await sleep(5); assert.equal(A.says(), line);
    await shut(A); const B = await open(); assert.deepEqual([B.m.box.text, B.says()], ['can you', line], 'loaded again');
    await shut(B); const C = await open(); assert.deepEqual([C.m.box.text, C.says()], ['can you', line], 'and once more');
    await write(C, 'can you c'); assert.equal(C.says(), end === 'refuse' ? NOT : `${NONE}${LOOK}`);
  });
  test(`${end}, and just that sent from another tab: both are said`, async () => {
    const A = await sent(end, 'can you please', 'can you');
    assert.deepEqual([A.m.box.text, A.says()], ['can you', `${own} This was sent from another tab. ${THEN}`]);
  });
}
test('two that come together, one with only a word of another tab: why the other was not sent stays', () => {
  const left = (id, text, line) => ({out: {id, text, items: [], at: 1}, held: {id, text, pictures: [], files: []}, line, whole: true, from: id});
  const join = (...lines) => o.join(lines.map((l, i) => left(`${i}`, `words ${i}`, l)), o.EMPTY, (l) => o.asWritten(conv.besideOthers(l))).line;
  assert.equal(join(OTHER, `${NOT} ${WHEN}`), `${NOT} ${WHEN}`); assert.equal(join(`${NOT} ${WHEN}`, `${NONE}${LOOK}`), `${NOT} ${NONE}${LOOK}`); assert.equal(join(NOT, OTHER), NOT);
  assert.equal(join(NOT, `${NONE}${SAFE}`), `${NOT} ${NONE}${LOOK}`);
  assert.equal(join(`${NONE}${LOOK}`, `${NOT} ${FILES}`), `${NOT} ${NONE}. ${FILES} ${THEN}`);
});
test('a file that was not kept, and an older version of what was sent: the file is said before what to do', async () => {
  reset(); const A = await open(); await write(A, 'see this', [{id: 'f', name: 'one.txt', size: '3B', data: 'bm8='}]); await sleep(20);
  const B = await open(); await write(B, 'see this one', []); await send(B); await shut(A, B);
  W.dbs = {}; const C = await open();
  assert.deepEqual([C.m.box.text, C.says()], ['see this', `Not kept, so add again: one.txt. ${LATER} ${FIRST}`]);
});
test('a picture that only another conversation has is left there, and an older version of what was sent: both are said', async () => {
  reset(); const A = await open(), LINE = `${LATER} ${FIRST}`;
  A.m.box = {id: A.o.newId(), text: 'see this', pictures: [{id: 'p', name: 'image.png', data: '', ref: 'p', of: 'another'}], files: [], line: LINE};
  await A.d.hold('ada', A.m.box, {maybe: '', beside: (l) => o.asWritten(l)}); await sleep(20); await shut(A);
  for (const k of Object.keys(W.disk)) if (k.startsWith('barkbot.own.')) delete W.disk[k]; // of a browser that had no room for a place of its own
  const B = await open();
  assert.deepEqual([B.m.box.text, B.says()], ['see this', `Left in its own conversation: image.png. ${LINE}`]);
});
