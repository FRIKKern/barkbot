// A run that fails (turn_failed, process_failed, error, protocol_error) shows Send again beside its
// error line when the question is known: a press sends that message once more, as a new message, naming its
// pictures by their stored ids and its text files by stored id and name, so nothing is uploaded twice.
// Before, the line was all, and the person had to retype or re-attach. Control: a turn that completes
// shows no Send again. The first time, Send again alone on the row under its line begins at the line's left edge, at 390 in both themes
// (BARKBOT_SHOTS=<folder> saves send-again-alone-390-<theme>.png). Run on the live page against the stand-in Barkpark (behaviour.mjs, beside turnEnds).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { actsRight, backTo, lineActs } from './line-acts.mjs';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const NOTE = 'a note to send again\n';

// For rules that need a real retry target. A row from history alone cannot
// identify the turn. Leave the stand-in's automatic reply off for this send.
export async function askHere({ stub, ev, page, key, until }, words) {
  const shown = () => ev((w) => [...document.querySelectorAll('.bubble-user:not([data-sending]) .bubble-text')].some((b) => b.textContent === w), words);
  if (await shown()) throw new Error('Question already on the page before Enter');
  await ev(() => document.querySelector('.convo > .composer-wrap .prompt').focus());
  await page.send('Input.insertText', { text: words });
  const previous = stub.afterTake, n = stub.sent.length, posts = stub.keyed.length;
  try {
    stub.afterTake = { status: 202, body: { accepted: true } };
    await key('Enter');
    await until(() => stub.sent[n]?.content === words && shown(), 15000, 'the accepted local question');
    if (stub.sent.length !== n + 1 || stub.keyed.length !== posts + 1) throw new Error('Expected one post for the local question');
  } finally { stub.afterTake = previous; }
}

export async function sendAgain({ check, precondition, ev, say, until, wait, stub, page, key }) {
  const seen = () => ev(() => ({ line: document.querySelector('.chat-error')?.textContent ?? null, button: !!document.querySelector('.chat-error .chat-retry') }));
  const idle = () => until(() => ev(() => !document.querySelector('.working')), 3000, 'the line to go').catch(() => {});

  // A 202 without the stand-in's automatic turn. We play each send's own turn below.
  const send = async (press, ms, what) => {
    const previous = stub.afterTake, n = stub.sent.length;
    try {
      stub.afterTake = { status: 202, body: { accepted: true } };
      await press();
      await until(() => stub.sent.length > n, ms, what).catch(() => {});
    } finally { stub.afterTake = previous; }
  };
  const shown = (words) => ev((t) => [...document.querySelectorAll('.bubble-text')].some((b) => b.textContent === t), words);
  const history = [...stub.rows];
  let seq = Math.max(0, ...history.map((r) => r.seq));
  const row = (role, source_markdown, attachments) => history.push({ seq: ++seq, role, source_markdown, attachments });
  const replayRows = async (words) => {
    const before = stub.rows, opened = stub.opened.length, sid = stub.to.at(-1);
    try {
      stub.rows = history;
      stub.slow.add(sid);
      stub.streams.forEach((r) => r.destroy());
      await until(async () => /^Reconnecting/.test((await seen()).line), 6000, 'the line covered during reconnect');
      stub.slow.delete(sid);
      await until(async () => stub.opened.length > opened && !/^Reconnecting/.test((await seen()).line) && await shown(words), 12000, 'the replayed rows');
    } finally { stub.slow.delete(sid); stub.rows = before; }
  };

  // One round: the first turn fails, the retry completes. Answer what reached the stand-in.
  const round = async (words, chip, attach) => {
    await idle();
    const up0 = stub.uploads.length;
    await attach();
    const waits = () => ev((c) => document.querySelectorAll(`.convo > .composer-wrap ${c}`).length, chip);
    await until(async () => (await waits()) === 1, 5000, `the waiting ${chip}`).catch(() => {});
    const waiting = await waits();
    precondition(`one ${chip} waits in the composer before ${words}`, waiting === 1, { waiting });
    if (waiting !== 1) return null;
    const sent0 = stub.sent.length;
    await ev(() => document.querySelector('.prompt').focus());
    await page.send('Input.insertText', { text: words });
    await send(() => key('Enter'), 15000, 'the message to reach the stand-in');
    const first = stub.sent[sent0] ?? null;
    const firstUploads = stub.uploads.length - up0;
    await until(() => ev((w) => [...document.querySelectorAll('.bubble[data-role="user"]')].at(-1)?.textContent?.includes(w) ?? false, words), 5000, 'the sent bubble').catch(() => {});

    // One turn fails before a word is heard, the other in the middle of its answer.
    const picture = chip.startsWith('.attach-pic'), part = picture ? 'the unfinished answer' : 'halfway through the note';
    say('turn_started');
    if (!picture) say('text_delta', { native: { delta: part } });
    say('turn_failed', { error: 'The model gave up on purpose' });
    await until(async () => (await seen()).button, 3000, 'Send again').catch(() => {});
    const failed = await seen();
    const ref = first?.attachments?.[0];
    if (picture) precondition('the picture has a stored id', typeof ref === 'string', { first });
    const attachments = [picture ? { id: ref, media_type: 'image/png', name: 'dot.png' } : { ...ref, media_type: 'text/plain' }];
    if (failed.button) {
      const requests = stub.keyed.length;
      precondition('the turn failed with the expected words on screen', await shown(part) === !picture, { picture, part });
      row('user', words, attachments); row('assistant', part);
      await replayRows(part);
      const copies = await ev((t) => [...document.querySelectorAll('.bubble-user .bubble-text')].filter((b) => b.textContent === t).length, words);
      const replay = await seen();
      check(picture ? 'a late row claiming the local picture and a partial reply leave the original retry intact' : 'a local turn that spoke before failing keeps Send again after a reconnect',
        copies === 1 && replay.button && replay.line === failed.line && stub.keyed.length === requests, { copies, failed, replay, requests: stub.keyed.length - requests });
    }
    if (failed.button && picture) {
      const alone = {};
      try {
        for (const theme of ['light', 'dark']) {
          await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 760, deviceScaleFactor: 2, mobile: false });
          await ev((t) => { document.documentElement.dataset.theme = t; }, theme); await wait(350);
          alone[theme] = await lineActs(ev, '.chat-error .chat-retry'); await wait(300);
          if (process.env.BARKBOT_SHOTS) { const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(process.env.BARKBOT_SHOTS, `send-again-alone-390-${theme}.png`), Buffer.from(data, 'base64')); }
          if (alone[theme]) await backTo(ev, alone[theme].was);
        }
      } finally {
        await page.send('Emulation.clearDeviceMetricsOverride'); await ev(() => { delete document.documentElement.dataset.theme; }); await wait(350);
      }
      check('Send again at 390, light and dark: beside its line\'s words with the room before it, and alone on the next row from the line\'s left edge', actsRight(alone.light) && actsRight(alone.dark), alone);
    }
    const up1 = stub.uploads.length, sent1 = stub.sent.length, keyed1 = stub.keyed.length;
    await send(() => ev(() => document.querySelector('.chat-error .chat-retry')?.click()), 10000, 'the message sent again');
    await wait(600);
    const again = stub.sent.slice(sent1);
    const oldKey = [...stub.keyed.slice(0, keyed1)].reverse().find((k) => k.content === words)?.key;
    const newKey = stub.keyed.slice(keyed1).find((k) => k.content === words)?.key;
    const after = await seen();
    // Control: the retry completes and leaves no line or Send again.
    row('user', words, attachments);
    say('turn_started');
    if (!picture) say('text_delta', { native: { delta: 'The note is clear.' } });
    say('turn_completed');
    await idle(); await wait(300);
    const done = await seen();
    const ok = !!first && first.content === words && Array.isArray(first.attachments) && first.attachments.length === 1 && firstUploads === 1
      && done.line === null && !done.button
      && /gave up on purpose/.test(failed.line ?? '') && failed.button
      && again.length === 1 && again[0].content === words && JSON.stringify(again[0].attachments) === JSON.stringify(first.attachments)
      && stub.uploads.length === up1 && !!newKey && newKey !== oldKey && !after.button;
    return { ok, first, firstUploads, done, failed, again, uploads: stub.uploads.length - up1, keys: [oldKey, newKey], after };
  };

  // A picture dropped on the transcript waits in the composer, then goes with "please".
  const pic = await round('please', '.attach-pic:not([data-read=reading])', () => ev((b64) => {
    const dt = new DataTransfer();
    dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'dot.png', { type: 'image/png' }));
    document.querySelector('.convo [role=log]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, PNG));
  if (pic) check("after a turn_failed following the message please with a picture, Send again sends please once more naming the same stored picture id under a new key and uploads nothing; control: a turn_completed shows no Send again",
    pic.ok && typeof pic.first.attachments[0] === 'string', pic);

  // A text file picked on the chooser waits in the composer, then goes with "read it".
  const note = await round('read it', '.attach-file:not([data-read=reading])', () => ev((x) => {
    const input = document.querySelector('.convo > .composer-wrap input[type=file]');
    const dt = new DataTransfer();
    dt.items.add(new File([x], 'note.txt', { type: 'text/plain' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, NOTE));
  if (note) {
    const ref = note.first?.attachments?.[0];
    check("after a turn_failed following the message read it with note.txt, Send again sends read it once more naming the same stored file by {id, name: note.txt} (not as a picture id) under a new key and uploads nothing; control: a turn_completed shows no Send again",
      note.ok && typeof ref === 'object' && ref !== null && typeof ref.id === 'string' && ref.name === 'note.txt'
        && typeof note.again[0].attachments[0] === 'object' && note.again[0].attachments[0].id === ref.id && note.again[0].attachments[0].name === 'note.txt', note);
  }

  // A phone question was stored before the answer to the previous send. Its
  // own answer fails before the question is here. No live start after that.
  const requests = stub.keyed.length, phone = 'From the phone', later = 'Asked after the failure';
  precondition('the previous question has its own answer', await shown('The note is clear.'), { note });
  say('turn_started'); say('text_delta', { native: { delta: 'I was about to' } });
  say('turn_failed', { error: 'The phone turn failed' });
  await until(async () => /phone turn failed/.test((await seen()).line), 3000, 'the failure before the phone row');
  const early = await seen();
  row('user', phone); row('assistant', 'The note is clear.'); row('assistant', 'I was about to');
  await replayRows(phone);
  const late = await seen();
  check('a late phone question keeps its failure without offering to resend the previous question',
    !early.button && !late.button && late.line === early.line && await shown('I was about to') && stub.keyed.length === requests, { early, late });
  row('user', later);
  await replayRows(later);
  await until(async () => !(await seen()).line, 3000, 'the newer question to supersede the failure').catch(() => {});
  const newer = await seen();
  check('a question after the failed answer still retires the failure without a request',
    !newer.line && !newer.button && stub.keyed.length === requests, { late, newer });
}
