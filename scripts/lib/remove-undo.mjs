// A remove on a waiting picture or file (Attachments.tsx) shows 'Removed <name>' with an Undo for 5 s
// (Composer.tsx); Undo puts the item back where it was and the line goes. Before this a mis-click on the
// small cross lost the item for good.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after removeFocus).
import { createHash } from 'node:crypto';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export async function removeUndo(args) {
  const { stub, open, base } = args;
  const fixture = { rows: [], sent: [], keyed: [], to: [], uploads: [], pictures: new Map(), idem: new Map() };
  const saved = Object.fromEntries(Object.keys(fixture).map((k) => [k, stub[k]]));
  try {
    Object.assign(stub, fixture);
    await pictures(args);
    for (const how of ['both ready', 'Undo', 'Command+Z']) await lastFile(args, how);
  } finally {
    Object.assign(stub, saved);
    await open(`${base}/`);
  }
}

async function pictures({ check, precondition, ev, open, base, until, wait, stub }) {
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer')), 15000, 'the composer').catch(() => {});
  const sent0 = stub.sent.length;
  await ev((b64) => {
    const dt = new DataTransfer();
    for (const n of ['a.png', 'b.png']) dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), n], n, { type: 'image/png' }));
    document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, PNG);
  const seen = () => ev(() => {
    const w = document.querySelector('.convo > .composer-wrap');
    return {
      waiting: [...w.querySelectorAll('.attach-file:not([data-read=reading]), .attach-pic:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
      line: w.querySelector('.composer-undo')?.textContent.trim() ?? null,
    };
  });
  await until(async () => (await seen()).waiting.length === 2, 5000, 'the two waiting pictures').catch(() => {});
  const s0 = await seen();
  precondition('a.png and b.png wait in the composer, with no Removed line', JSON.stringify(s0.waiting) === '["a.png","b.png"]' && s0.line === null, { s0 });
  if (s0.waiting.length !== 2) return;

  const removeA = async () => {
    await ev(() => document.querySelector('.convo > .composer-wrap button[aria-label="Remove a.png"]')?.click());
    await until(async () => (await seen()).waiting.length === 1, 3000, 'a.png removed').catch(() => {});
    return seen();
  };
  const s1 = await removeA();
  check('removing a.png leaves b.png waiting and shows "Removed a.png" with an Undo (it was gone for good before)',
    JSON.stringify(s1.waiting) === '["b.png"]' && s1.line === 'Removed a.png Undo', { s1 });
  await ev(() => [...document.querySelectorAll('.convo > .composer-wrap .composer-undo button')].find((b) => b.textContent === 'Undo')?.click());
  await until(async () => (await seen()).waiting.length === 2, 3000, 'a.png back').catch(() => {});
  const s2 = await seen();
  check('Undo puts a.png back first in the waiting row and the line goes; nothing is sent',
    JSON.stringify(s2.waiting) === '["a.png","b.png"]' && s2.line === null && stub.sent.length === sent0, { s2 });

  // Control: with no Undo the line goes by itself after 5 s, and a.png stays out.
  const s3 = await removeA();
  await wait(6000);
  const s4 = await seen();
  check('control: after 6 s with no Undo the Removed line is gone and only b.png waits',
    s3.line === 'Removed a.png Undo' && JSON.stringify(s4.waiting) === '["b.png"]' && s4.line === null && stub.sent.length === sent0, { s3, s4 });
}

async function lastFile({ check, precondition, ev, open, base, until, stub }, how) {
  const slow = how !== 'both ready', sent = stub.sent.length, uploads = stub.uploads.length;
  await open(`${base}/`);
  const see = () => ev(() => {
    const box = document.querySelector('.convo > .composer-wrap');
    return {
      files: [...box.querySelectorAll('.attach-file')].map((x) => x.getAttribute('aria-label')),
      reading: box.querySelector('.attach-file[data-read=reading]')?.getAttribute('aria-label') ?? null,
      held: !!window.__undoRead?.release, reads: window.__undoRead?.reads,
      line: box.querySelector('.composer-undo')?.textContent.trim() ?? null,
    };
  });
  const remove = (name) => ev((n) => document.querySelector(`.convo > .composer-wrap button[aria-label="Remove ${n}"]`).click(), name);
  try {
    await ev((slow) => {
      const real = FileReader.prototype.readAsDataURL, read = window.__undoRead = { reads: 0, real };
      FileReader.prototype.readAsDataURL = function (file) {
        if (file.name !== 'b.txt' || ++read.reads !== 1 || !slow) return real.call(this, file);
        read.release = () => {
          read.release = null;
          this.addEventListener('load', () => { read.finished = true; }, { once: true });
          real.call(this, file);
        };
      };
      const dt = new DataTransfer();
      for (const name of ['a.txt', 'b.txt']) dt.items.add(new File([name], name, { type: 'text/plain' }));
      document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    }, slow);
    const second = (s) => s.reads === 1 && s.held === slow && s.reading === (slow ? 'b.txt' : null);
    await until(async () => {
      const s = await see();
      return s.files.join() === 'a.txt,b.txt' && second(s) && s.line === null;
    }, 5000, 'a.txt ready and b.txt ' + (slow ? 'held' : 'ready'));
    await remove('a.txt');
    await until(async () => (await see()).line === 'Removed a.txt Undo', 3000, 'the first Undo');
    const first = await see();
    precondition(`${how}: a.txt has Undo and only b.txt remains`,
      first.line === 'Removed a.txt Undo' && first.files.join() === 'b.txt' && second(first), first);
    await remove('b.txt');
    await until(async () => !(await see()).files.length, 3000, 'both cards removed');
    const last = await see();
    check(`${how}: the second Remove replaces the first Undo`, last.line === 'Removed b.txt Undo' && last.held === slow, last);
    await ev((keys) => {
      const box = document.querySelector('.convo > .composer-wrap');
      if (!keys) return box.querySelector('.composer-undo button').click();
      const prompt = box.querySelector('.prompt');
      prompt.focus();
      prompt.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true, bubbles: true, cancelable: true }));
    }, how === 'Command+Z');
    await until(async () => {
      const s = await see();
      return s.files.length > 0 && !s.reading && s.line === null;
    }, 5000, 'the restored file to finish');
    const back = await see();
    check(`${how}: only b.txt comes back, with a new read if interrupted`,
      back.files.join() === 'b.txt' && back.reads === (slow ? 2 : 1) && back.held === slow, back);
    if (slow) {
      await ev(() => window.__undoRead.release());
      await until(() => ev(() => window.__undoRead.finished), 5000, 'the original read to finish late');
    }
    await ev(() => document.querySelector('.convo > .composer-wrap .round-send[aria-label="Send message"]').click());
    await until(() => stub.sent.length > sent && ev(() => !!document.querySelector('.turn-attached .file-card:not([aria-disabled])')), 8000, 'the accepted attachment message');
    const messages = stub.sent.slice(sent), files = messages[0].attachments;
    const id = createHash('sha256').update('b.txt').digest('hex');
    check(`${how}: Send takes b.txt once and never a.txt`, messages.length === 1 && files?.length === 1 &&
      files[0].name === 'b.txt' && files[0].id === id && stub.uploads.length === uploads + 1 && stub.uploads[uploads] === id, { messages, back });
  } finally {
    await ev(() => {
      const read = window.__undoRead;
      if (!read) return;
      FileReader.prototype.readAsDataURL = read.real;
      delete window.__undoRead;
      read.release?.();
    });
  }
}
