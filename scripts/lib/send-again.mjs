// A run that fails (turn_failed, process_failed, error, protocol_error) shows Send again beside its
// error line when the question is known: a press sends that message once more, as a new message, naming its
// pictures and files by stored id and name, so nothing is uploaded twice.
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
  const seen = () => ev(() => {
    const alerts = document.querySelectorAll('.chat-error'), buttons = document.querySelectorAll('.chat-error .chat-retry');
    return { line: alerts[0]?.textContent ?? null, reason: alerts[0]?.firstChild?.textContent, alerts: alerts.length, button: !!buttons.length, buttons: buttons.length };
  });
  const idle = () => until(() => ev(() => !!document.querySelector('.convo [role=log]') && !document.querySelector('.working')), 15000, 'the line to go');
  const prompt = () => ev(() => document.querySelector('.convo > .composer-wrap .prompt')?.innerText.trim());
  const copiesOf = (words, sending) => ev(([w, pending]) => [...document.querySelectorAll('.bubble-user')].filter((b) =>
    b.hasAttribute('data-sending') === pending && b.querySelector('.bubble-text')?.textContent === w).length, [words, sending]);
  const pressAgain = async (words, line, posts) => {
    const before = await seen();
    precondition('one settled question, empty Prompt and its own failure before Send again',
      !!line && before.line === line && before.alerts === 1 && before.buttons === 1 && await prompt() === '' && await copiesOf(words, false) === 1 && await copiesOf(words, true) === 0 &&
      stub.keyed.length === posts, before);
    const pressed = await ev((expected) => {
      const alert = document.querySelector('.chat-error'), button = alert?.querySelector('button.chat-retry');
      if (alert?.textContent !== expected || button?.textContent.trim() !== 'Send again' || button.disabled || !button.getClientRects().length ||
        document.querySelectorAll('.chat-error .chat-retry').length !== 1 || document.querySelector('.bubble-user[data-sending]')) return false;
      button.click();
      return true;
    }, line);
    precondition('Send again was still on that line at the press', pressed, before);
  };

  // A 202 without the stand-in's automatic turn. We play each send's own turn below.
  const send = async (press, ms, what, retry) => {
    const previous = stub.afterTake, n = stub.sent.length;
    const { promise, resolve } = Promise.withResolvers();
    try {
      stub.afterTake = { status: 202, body: { accepted: true }, when: retry ? promise : undefined };
      await press();
      await until(() => stub.sent.length > n, ms, what);
      if (retry) {
        await until(async () => await copiesOf(retry, true) === 1, 15000, 'the retry on its way');
        const pending = await seen();
        check(`Send again is gone while the answer for "${retry}" is held`, !pending.button && pending.line === null, pending);
      }
    } finally { stub.afterTake = previous; resolve(); }
  };
  const shown = (words) => ev((t) => [...document.querySelectorAll('.bubble-text')].some((b) => b.textContent === t), words);
  const history = [...stub.rows];
  let seq = Math.max(0, ...history.map((r) => r.seq));
  const row = (role, source_markdown, attachments) => history.push({ seq: ++seq, role, source_markdown, attachments });
  const replayRows = async (words, fresh = words) => {
    const before = stub.rows, opened = stub.opened.length, sid = stub.to.at(-1);
    precondition('the conversation is open and its new stored words are absent before the drop',
      !!sid && !stub.slow.has(sid) && stub.streams.some((r) => r.sid === sid) && !await shown(fresh) && !/^Reconnecting/.test((await seen()).line), { sid, fresh });
    try {
      stub.slow.add(sid);
      stub.streams.filter((r) => r.sid === sid).forEach((r) => r.destroy());
      await until(async () => /^Reconnecting/.test((await seen()).line), 15000, 'the line covered during reconnect');
      precondition('the new row still waits for this opening', !await shown(fresh), { fresh });
      stub.rows = history;
      stub.slow.delete(sid);
      await until(async () => stub.opened.slice(opened).includes(sid) && !/^Reconnecting/.test((await seen()).line) &&
        await ev(() => !!document.querySelector('.share[data-stored=known]')) && await shown(words) && await shown(fresh), 30000, 'the replayed rows');
    } finally { stub.slow.delete(sid); stub.rows = before; }
  };

  // The conversation stays open while the computer goes away and comes back.
  const refuseOffline = async (words, first, line, keyed0, up0) => {
    const state = () => ev(() => document.querySelector('.computer-state')?.textContent);
    const { hosts, failSend } = stub, online = await state(), ref = first.attachments?.[0];
    const n = stub.keyed.length, taken = stub.sent.length, refused = stub.failedSends.length;
    const reason = 'This message was not sent (the stand-in could not take it). Send it again when the computer is reachable.';
    precondition('the computer is reachable and the note has one stored id before it goes away',
      hosts.length === 1 && hosts[0].online && ['Working', 'Asleep'].includes(online) && !failSend && !stub.afterTake &&
      first.attachments?.length === 1 && typeof ref?.id === 'string' && !!ref.id && ref.name === 'note.txt' && stub.uploads.length === up0 + 1 &&
      n === keyed0 + 1 && !!stub.keyed[keyed0].key && !line.includes(reason), { online, first });
    try {
      stub.hosts = [{ ...hosts[0], online: false }];
      stub.failSend = true;
      await until(async () => await state() === 'Unreachable', 30000, 'the computer to go away');
      precondition('no retry before the offline press', stub.keyed.length === n && stub.failedSends.length === refused && stub.sent.length === taken, { n, refused, taken });
      await pressAgain(words, line, n);
      await until(async () => stub.failedSends.length > refused && (await seen()).line?.startsWith(reason) && await copiesOf(words, true) === 0, 30000, 'the offline refusal');
      const away = await seen(), post = stub.keyed[n], attempt = stub.failedSends[refused];
      check('the computer refused one retry of this note before taking it, leaving only the original question',
        await state() === 'Unreachable' && stub.keyed.length === n + 1 && !!post?.key && post.key !== stub.keyed[keyed0].key && post.to === stub.keyed[keyed0].to &&
        stub.failedSends.length === refused + 1 && attempt.content === words && JSON.stringify(attempt.attachments) === JSON.stringify(first.attachments) &&
        stub.sent.length === taken && stub.uploads.length === up0 + 1 && await copiesOf(words, false) === 1 && await prompt() === '', { away, post, attempt });
      stub.failSend = failSend;
      stub.hosts = hosts;
      await until(async () => await state() === online, 30000, 'the computer to come back');
      const reads = stub.hostReads;
      await until(() => stub.hostReads > reads, 30000, 'another computer status read after the page showed it back');
      const back = await seen();
      check('the computer coming back makes no post and no upload',
        stub.keyed.length === n + 1 && stub.failedSends.length === refused + 1 && stub.sent.length === taken && stub.uploads.length === up0 + 1 &&
        await copiesOf(words, false) === 1 && await copiesOf(words, true) === 0 && await prompt() === '', { away, back });
      check('Send again stays with the offline refusal while away and when back',
        away.line?.startsWith(reason) && away.reason === reason && away.alerts === 1 && away.buttons === 1 &&
        back.alerts === 1 && back.buttons === 1 && back.reason === reason && back.line === away.line, { away, back });
      return back.line;
    } finally { stub.hosts = hosts; stub.failSend = failSend; }
  };

  // One round: the first turn fails, the retry completes. Answer what reached the stand-in.
  const round = async (words, chip, attach, offline = false) => {
    await idle();
    const up0 = stub.uploads.length, sent0 = stub.sent.length, keyed0 = stub.keyed.length;
    const chips = () => ev(() => document.querySelectorAll('.convo > .composer-wrap :is(.attach-file,.attach-pic)').length);
    precondition('a fresh question starts with an empty composer', await prompt() === '' && await chips() === 0 && !await shown(words), { words });
    await attach();
    const waits = () => ev((c) => document.querySelectorAll(`.convo > .composer-wrap ${c}`).length, chip);
    await until(async () => (await waits()) === 1, 15000, `the waiting ${chip}`);
    const waiting = await waits();
    precondition(`one ${chip} waits in the composer before ${words}`, waiting === 1, { waiting });
    await ev(() => document.querySelector('.convo > .composer-wrap .prompt').focus());
    await page.send('Input.insertText', { text: words });
    await until(async () => await prompt() === words, 15000, 'the new words in Prompt');
    precondition('the new words and attachment are ready before Enter',
      await prompt() === words && await ev(() => document.activeElement.matches('.convo > .composer-wrap .prompt')) && await waits() === 1 && await chips() === 1 && !await shown(words) && !(await seen()).alerts &&
      stub.sent.length === sent0 && stub.keyed.length === keyed0 && stub.uploads.length === up0, { words });
    await send(() => key('Enter'), 30000, 'the message to reach the stand-in');
    const first = stub.sent[sent0] ?? null;
    const firstUploads = stub.uploads.length - up0;
    await until(async () => await copiesOf(words, false) === 1 && await copiesOf(words, true) === 0 &&
      await ev((w) => [...document.querySelectorAll('.bubble[data-role="user"] .bubble-text')].at(-1)?.textContent === w, words) && await prompt() === '' && await chips() === 0, 15000, 'the accepted question and cleared Prompt');
    precondition('one post and no failure before the turn', first?.content === words && stub.sent.length === sent0 + 1 && stub.keyed.length === keyed0 + 1 &&
      !!stub.keyed[keyed0].key && stub.keyed[keyed0].content === words && !!stub.keyed[keyed0].to && stub.keyed[keyed0].to === stub.to.at(-1) && !(await seen()).alerts, { first });

    // One turn fails before a word is heard, the other in the middle of its answer.
    const picture = chip.startsWith('.attach-pic'), part = picture ? 'the unfinished answer' : offline ? 'before the computer went away' : 'halfway through the note';
    precondition('no part of this reply has appeared yet', !await shown(part), { part });
    say('turn_started');
    if (!picture) say('text_delta', { native: { delta: part } });
    say('turn_failed', { error: 'The model gave up on purpose' });
    await until(async () => (await seen()).button && (picture || await shown(part)), 15000, 'Send again');
    const failed = await seen();
    const ref = first?.attachments?.[0];
    precondition('one failed question with Send again and one fresh upload', failed.button && /gave up on purpose/.test(failed.line) && firstUploads === 1 &&
      first.attachments?.length === 1 && typeof ref?.id === 'string' && !!ref.id && ref.id === stub.uploads[up0] && (!offline || ref.id !== stub.uploads[up0 - 1]) &&
      ref.name === (picture ? 'dot.png' : 'note.txt'), { first, failed });
    const attachments = [{ ...ref, media_type: picture ? 'image/png' : 'text/plain' }];
    if (failed.button) {
      const requests = stub.keyed.length;
      precondition('the turn failed with the expected words on screen', await shown(part) === !picture, { picture, part });
      row('user', words, attachments); row('assistant', part);
      // Notes already show their partial answer. Only a later stored row proves the replay reached it.
      const fresh = picture ? part : offline ? 'The connection went away.' : 'The file ended here.';
      if (!picture) row('assistant', fresh);
      await replayRows(part, fresh);
      const copies = await ev((t) => [...document.querySelectorAll('.bubble-user .bubble-text')].filter((b) => b.textContent === t).length, words);
      const replay = await seen();
      check(picture ? 'a late row claiming the local picture and a partial reply leave the original retry intact' : 'a local turn that spoke before failing keeps Send again after a reconnect',
        copies === 1 && replay.button && replay.line === failed.line && stub.keyed.length === requests, { copies, failed, replay, requests: stub.keyed.length - requests });
    }
    if (failed.button && picture) {
      const alone = {}, original = await ev(() => document.documentElement.getAttribute('data-theme'));
      try {
        for (const theme of ['light', 'dark']) {
          await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 760, deviceScaleFactor: 2, mobile: false });
          await ev((t) => { document.documentElement.dataset.theme = t; }, theme); await wait(350);
          await until(() => ev((t) => innerWidth === 390 && document.documentElement.dataset.theme === t && document.fonts.status === 'loaded', theme), 15000, 'the narrow layout and fonts');
          const was = (await seen()).reason;
          precondition('the failure text is still there before measuring it', !!was && was === failed.reason, { was });
          try {
            alone[theme] = await lineActs(ev, '.chat-error .chat-retry'); await wait(300);
            if (process.env.BARKBOT_SHOTS) { const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(process.env.BARKBOT_SHOTS, `send-again-alone-390-${theme}.png`), Buffer.from(data, 'base64')); }
          } finally { await backTo(ev, was); }
        }
      } finally {
        try { await page.send('Emulation.clearDeviceMetricsOverride'); }
        finally { await ev((t) => { if (t === null) delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; }, original); }
        await wait(350);
      }
      check('Send again at 390, light and dark: beside its line\'s words with the room before it, and alone on the next row from the line\'s left edge', actsRight(alone.light) && actsRight(alone.dark), alone);
    }
    const up1 = stub.uploads.length, sent1 = stub.sent.length;
    const line = offline ? await refuseOffline(words, first, failed.line, keyed0, up0) : failed.line;
    const keyed1 = stub.keyed.length;
    precondition('only the original message and its one upload were taken before the retry', sent1 === sent0 + 1 && stub.sent.length === sent1 &&
      keyed1 === keyed0 + (offline ? 2 : 1) && up1 === up0 + 1 && stub.uploads.length === up1, { first, line });
    await send(() => pressAgain(words, line, keyed0 + (offline ? 2 : 1)), 30000, 'the message sent again', words);
    await until(async () => await copiesOf(words, false) === 2 && await copiesOf(words, true) === 0, 15000, 'the two accepted copies');
    const again = stub.sent.slice(sent1);
    const oldKey = stub.keyed.slice(keyed0, keyed1).findLast((k) => k.content === words)?.key;
    const newKey = stub.keyed.slice(keyed1).find((k) => k.content === words)?.key;
    const after = await seen();
    // Control: the retry completes and leaves no line or Send again.
    row('user', words, attachments);
    await idle();
    const reply = offline ? 'I have the file again.' : 'The note is clear.';
    precondition('no earlier reply or error stands for this turn', !await shown(reply) && !after.alerts && stub.sent.length === sent1 + 1, { reply, after });
    say('turn_started');
    await until(() => ev(() => !!document.querySelector('.working:not(.leaving)')), 15000, 'the retry turn to start');
    if (!picture) say('text_delta', { native: { delta: reply } });
    say('turn_completed');
    await idle();
    if (!picture) await until(() => shown(reply), 15000, 'the completed reply');
    const done = await seen();
    const ok = !!first && first.content === words && Array.isArray(first.attachments) && first.attachments.length === 1 && firstUploads === 1
      && done.line === null && !done.button
      && /gave up on purpose/.test(failed.line ?? '') && failed.button
      && again.length === 1 && again[0].content === words && JSON.stringify(again[0].attachments) === JSON.stringify(first.attachments)
      && stub.keyed.length === keyed1 + 1 && stub.sent.length === sent1 + 1 && stub.keyed[keyed1].to === stub.keyed[keyed0].to && newKey !== stub.keyed[keyed0].key
      && stub.uploads.length === up1 && up1 === up0 + 1 && !!oldKey && !!newKey && newKey !== oldKey && !after.button
      && await copiesOf(words, false) === 2 && await copiesOf(words, true) === 0 && await prompt() === '';
    return { ok, first, firstUploads, done, failed, again, uploads: stub.uploads.length - up1, keys: [oldKey, newKey], after };
  };

  // A picture dropped on the transcript waits in the composer, then goes with "please".
  const pic = await round('please', '.attach-pic:not([data-read=reading])', () => ev((b64) => {
    const dt = new DataTransfer();
    dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'dot.png', { type: 'image/png' }));
    document.querySelector('.convo [role=log]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, PNG));
  check("after a turn_failed following the message please with a picture, Send again sends please once more with the same id and dot.png under a new key and uploads nothing; control: a turn_completed shows no Send again",
    pic.ok && pic.first.attachments[0].name === 'dot.png', pic);

  // A text file picked on the chooser waits in the composer, then goes with "read it".
  const attachNote = (contents = NOTE) => ev((x) => {
    const input = document.querySelector('.convo > .composer-wrap input[type=file]');
    const dt = new DataTransfer();
    dt.items.add(new File([x], 'note.txt', { type: 'text/plain' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, contents);
  const note = await round('read it', '.attach-file:not([data-read=reading])', attachNote);
  {
    const ref = note.first?.attachments?.[0];
    check("after a turn_failed following the message read it with note.txt, Send again sends read it once more naming the same stored file by {id, name: note.txt} (not as a picture id) under a new key and uploads nothing; control: a turn_completed shows no Send again",
      note.ok && typeof ref === 'object' && ref !== null && typeof ref.id === 'string' && ref.name === 'note.txt'
        && typeof note.again[0].attachments[0] === 'object' && note.again[0].attachments[0].id === ref.id && note.again[0].attachments[0].name === 'note.txt', note);
  }

  // A phone question was stored before the answer to the previous send. Its
  // own answer fails before the question is here. No live start after that.
  const requests = stub.keyed.length, phone = 'From the phone', later = 'Asked after the failure';
  precondition('the previous question has its own answer', await shown('The note is clear.') && !(await seen()).alerts && !await shown('I was about to') && !await shown(phone), { note });
  say('turn_started'); say('text_delta', { native: { delta: 'I was about to' } });
  say('turn_failed', { error: 'The phone turn failed' });
  await until(async () => /phone turn failed/.test((await seen()).line), 15000, 'the failure before the phone row');
  const early = await seen();
  row('user', phone); row('assistant', 'The note is clear.'); row('assistant', 'I was about to');
  await replayRows(phone);
  const late = await seen();
  check('a late phone question keeps its failure without offering to resend the previous question',
    !early.button && !late.button && late.line === early.line && await shown('I was about to') && stub.keyed.length === requests, { early, late });
  row('user', later);
  await replayRows(later);
  await until(async () => !(await seen()).line, 15000, 'the newer question to supersede the failure');
  const newer = await seen();
  check('a question after the failed answer still retires the failure without a request',
    !newer.line && !newer.button && stub.keyed.length === requests, { late, newer });

  const resumed = await round('read it after the outage', '.attach-file:not([data-read=reading])', () => attachNote('a different note for the outage\n'), true);
  check('one press after the computer returns sends the same words and stored note once without another upload', resumed.ok, resumed);
}
