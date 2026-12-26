// A run that fails (turn_failed, process_failed, error, protocol_error) shows Send again beside its
// error line: a press sends the person's last message once more, as a new message, naming its
// pictures by their stored ids and its text files by stored id and name, so nothing is uploaded twice.
// Before, the line was all, and the person had to retype or re-attach. Control: a turn that completes
// shows no Send again. The first time, Send again alone on the row under its line begins at the line's left edge, at 390 in both themes
// (BARKBOT_SHOTS=<folder> saves send-again-alone-390-<theme>.png). Last, the same of No thanks on the MinMacs line, which comes when a
// second reading 10 s after the first still says pressure (no-thanks-alone-390-<theme>.png), and pressed it goes. Run on the live page against the stand-in Barkpark (behaviour.mjs, beside turnEnds).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { actsRight, aloneAt390, backTo, lineActs } from './line-acts.mjs';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const NOTE = 'a note to send again\n';

export async function sendAgain({ check, precondition, ev, say, until, wait, stub, page, key }) {
  const seen = () => ev(() => ({ line: document.querySelector('.chat-error')?.textContent ?? null, button: !!document.querySelector('.chat-error .chat-retry') }));
  const idle = () => until(() => ev(() => !document.querySelector('.working')), 3000, 'the line to go').catch(() => {});

  // One round: attach (it waits in the composer as `chip`), send `words`, a turn that completes, a
  // turn that fails, then Send again. Answers what reached the stand-in, or null when nothing waited.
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
    await page.send('Input.insertText', { text: words }); await key('Enter');
    await until(() => stub.sent.length > sent0, 15000, 'the message to reach the stand-in').catch(() => {});
    const first = stub.sent[sent0] ?? null;
    const firstUploads = stub.uploads.length - up0;
    await until(() => ev((w) => [...document.querySelectorAll('.bubble[data-role="user"]')].at(-1)?.textContent?.includes(w) ?? false, words), 5000, 'the sent bubble').catch(() => {});

    // Control: a turn that completes leaves no line and no Send again.
    say('turn_started'); say('turn_completed');
    await idle(); await wait(300);
    const done = await seen();

    // The run fails: its line keeps its words and gains Send again.
    say('turn_started'); say('turn_failed', { error: 'The model gave up on purpose' });
    await until(async () => (await seen()).button, 3000, 'Send again').catch(() => {});
    const failed = await seen();
    if (failed.button && chip.startsWith('.attach-pic')) {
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
    await ev(() => document.querySelector('.chat-error .chat-retry')?.click());
    await until(() => stub.sent.length > sent1, 10000, 'the message sent again').catch(() => {});
    await wait(600);
    const again = stub.sent.slice(sent1);
    const oldKey = [...stub.keyed.slice(0, keyed1)].reverse().find((k) => k.content === words)?.key;
    const newKey = stub.keyed.slice(keyed1).find((k) => k.content === words)?.key;
    const after = await seen();
    say('turn_started'); say('turn_completed');
    await idle();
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

  // The MinMacs line with its No thanks: a normal reading in one turn, and pressure twice in the next, over 10 s apart (chat/minmacsAdvisory.ts).
  const KEPT = 'barkbot.minmacs.Studio.pressure', NO = '.chat-note[role=status] .chat-retry';
  const pulse = (phase) => say('minmacs_advisory', { native: { ts: Math.floor(Date.now() / 1000), quota: 'ok', usedBytes: 0, pulse: { host: 'Studio', phase, freeGiB: 12, reclaimGiB: 7, reclaimAgeSec: 20 } } });
  const there = () => ev((s) => document.querySelector(s)?.textContent ?? null, NO);
  await idle();
  await ev((k) => localStorage.removeItem(k), KEPT);
  try {
    say('turn_started'); pulse('normal'); await wait(1200); say('turn_completed'); await idle();
    say('turn_started'); pulse('pressure'); await wait(11500); pulse('pressure');
    await until(async () => (await there()) !== null, 3000, 'the MinMacs line').catch(() => {});
    const up = await there();
    precondition('the MinMacs line stands with No thanks', up === 'No thanks', { up });
    const alone = await aloneAt390({ ev, page, wait }, NO, 'no-thanks', '.chat-note[role=status]');
    check('No thanks on the MinMacs line at 390, light and dark: beside its words with the room before it, and alone on the next row from the line\'s left edge', actsRight(alone.light) && actsRight(alone.dark), alone);
    await ev((s) => document.querySelector(s)?.click(), NO);
    await until(async () => (await there()) === null, 3000, 'the line to go').catch(() => {});
    check('pressed, No thanks takes its line away', up !== null && (await there()) === null);
  } finally {
    say('turn_completed'); await idle();
    await ev((k) => localStorage.removeItem(k), KEPT);
  }
}
