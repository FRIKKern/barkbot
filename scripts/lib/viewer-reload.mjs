// Words typed in the box under an open picture come back after the page is loaded again, in the bot's own Prompt, once and with that picture, as closing the
// viewer puts them there (routes/index.tsx aboutHolds). Before this a load lost them and said nothing. Control: emptied by hand, a load brings nothing.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, with the viewer's other rules).
import { createHash } from 'node:crypto';

const NAME = 'reload.png', WORDS = 'what is this drawn on';

export async function viewerReload({ check, precondition, ev, open, reload, base, until, stub, click, session, page }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = createHash('sha256').update(`viewer reload ${NAME}`).digest('hex');
  const second = createHash('sha256').update('viewer reload second').digest('hex');
  const route = (ref) => `/api/chat/${session}/attachments/${ref}`;
  const rows = stub.rows, sent = stub.sent.length, posts = stub.keyed.length, keys = [id, second].map((ref) => `${session}/${ref}`);
  const unsent = () => stub.sent.length === sent && stub.keyed.length === posts;
  precondition('both picture ids are new', id !== second && keys.every((key) => !stub.pictures.has(key)), keys);
  const state = () => ev(() => {
    const own = document.querySelector('.convo > .composer-wrap'), viewer = document.querySelector('[role=dialog].viewer');
    const out = Object.keys(localStorage).filter((k) => k.startsWith('barkbot.out.')).map((k) => JSON.parse(localStorage.getItem(k)));
    const row = out.length === 1 && out[0].state === 'box' && out[0].apart ? out[0] : null;
    return {
      viewer: !!viewer, about: viewer?.querySelector('.prompt')?.innerText.trim() ?? null, own: own?.querySelector('.prompt')?.innerText.trim() ?? null,
      pictures: own?.querySelectorAll('.composer img').length ?? null, line: own?.querySelector('[role=alert]')?.textContent ?? null,
      src: own?.querySelector('.composer img')?.getAttribute('src'), shown: viewer?.querySelector('.viewer-stage img')?.getAttribute('src'),
      warning: viewer?.querySelector('.composer-refused [role=alert]')?.innerText ?? null,
      count: out.length, saved: row?.id, text: row?.text, ref: row?.items.length === 1 ? row.items[0].ref : null,
      refused: window.__viewerWrites?.refused, boxes: window.__viewerWrites?.boxes, page: JSON.parse(sessionStorage.getItem('barkbot.tab'))?.page,
    };
  });
  // The picture is kept separately. Wait for this row's picture, not just its words or an earlier write.
  const saved = (s, ref) => s.saved && s.text === WORDS && s.ref === ref && ev((key, ref) => new Promise((resolve, reject) => {
    const db = indexedDB.open('barkbot-waiting');
    db.onerror = () => reject(db.error);
    db.onblocked = () => reject(new Error('waiting store blocked'));
    db.onsuccess = () => {
      if (!db.result.objectStoreNames.contains('waiting')) { db.result.close(); return reject(new Error('waiting store missing')); }
      const read = db.result.transaction('waiting').objectStore('waiting').get('out:' + key);
      db.result.close();
      read.onerror = () => reject(read.error);
      read.onsuccess = () => resolve(read.result?.pictures?.length === 1 && read.result.pictures[0].ref === ref);
    };
  }), s.saved, ref);
  const press = async (selector) => {
    const point = () => ev((q) => {
      const button = document.querySelector(q), r = button?.getBoundingClientRect();
      if (!r?.width || !r.height || button.getAttribute('aria-disabled') === 'true') return null;
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      return button.contains(document.elementFromPoint(x, y)) ? [x, y] : null;
    }, selector);
    await until(point, 8000, selector);
    const at = await point();
    precondition('the button can be pressed', !!at, selector);
    await click(...at);
  };
  const type = async (pair = false) => {
    const attachments = (pair ? [id, second] : [id]).map((id) => ({
      id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAME,
    }));
    stub.rows = [{ seq: 1, role: 'user', source_markdown: pair ? 'two pictures' : 'one picture', attachments }];
    await open(`${base}/`);
    const tile = '.turn-attached .picture-tiles .tile-open';
    await until(() => ev((q, n) => document.querySelectorAll(q).length === n, tile, attachments.length), 30000, 'the picture tiles');
    const start = await state();
    precondition('no viewer, saved message or draft in Prompt', !start.viewer && !start.count && start.own === '' && start.pictures === 0, start);
    await press(tile);
    await until(async () => (await state()).shown === route(id), 8000, 'the first picture');
    const empty = await state();
    const focused = await ev(() => {
      const box = document.querySelector('[role=dialog].viewer .prompt');
      box?.focus();
      return !!box && document.activeElement === box;
    });
    precondition('the box under A is focused, empty and quiet', focused && empty.about === '' && empty.warning === null && !empty.count, empty);
    await ev(() => {
      const watch = window.__viewerWrites = { set: Storage.prototype.setItem, boxes: 0, refused: 0 };
      Storage.prototype.setItem = function (k, v) {
        const box = this === localStorage && k.startsWith('barkbot.out.') && JSON.parse(v).state === 'box';
        if (box) watch.boxes++;
        if ((watch.block === 'probe' && k === 'barkbot.room') || (watch.block === 'box' && box)) {
          watch.refused++;
          throw new DOMException('full', 'QuotaExceededError');
        }
        return watch.set.call(this, k, v);
      };
    });
    await page.send('Input.insertText', { text: WORDS });
    await until(async () => saved(await state(), id), 10000, 'A and the words saved together');
    const typed = await state();
    precondition('the viewer is open with the words in its box, and the bot\'s own is empty', typed.viewer && typed.about === WORDS && typed.own === '', typed);
    precondition('A saved once, no warning or refusal yet', typed.shown === route(id) && typed.boxes === 1 && typed.warning === null &&
      typed.refused === 0 && typed.pictures === 0 && typed.page && await saved(typed, id) && unsent(), typed);
    return typed;
  };
  const restore = () => ev(() => {
    if (window.__viewerWrites) Storage.prototype.setItem = window.__viewerWrites.set;
    delete window.__viewerWrites;
  });
  const prompt = async () => {
    await until(async () => { const s = await state(); return !s.viewer && s.own === WORDS && s.pictures === 1; }, 10000, 'the words and picture in Prompt');
    return state();
  };
  const backWith = (s, ref) => !s.viewer && s.own === WORDS && s.pictures === 1 && s.src === route(ref) && s.line === null && unsent();
  const change = async (block) => {
    const a = await type(true);
    if (block) await ev((what) => { window.__viewerWrites.block = what; }, block);
    await press('.viewer-thumb[aria-label="View media 2 of 2"]:not([aria-current])');
    await until(async () => (await state()).shown === route(second), 8000, 'B open instead of A');
    if (block) {
      await until(async () => (await state()).refused > 0, 8000, `the ${block} refused after choosing B`);
      await until(async () => (await state()).warning?.includes("This browser can't keep what you write."), 8000, 'the warning under B before reload');
    } else await until(async () => saved(await state(), second), 10000, 'B saved with the same words');
    const b = await state();
    precondition('B open over the same words, Prompt empty', b.shown === route(second) && b.about === WORDS && b.own === '' && b.pictures === 0, b);
    if (block) check(`a refused ${block} warns before reload and leaves the earlier draft intact`,
      b.refused > 0 && b.warning?.includes("This browser can't keep what you write.") && b.saved === a.saved && await saved(b, id), { a, b });
    else check('the new picture fits and replaces the old one without a warning', b.warning === null && b.saved !== a.saved && await saved(b, second), b);
  };
  // Restore the storage methods even when a check fails before we leave this document.
  const whileOpen = async (run) => {
    try { return await run(); } finally { await restore(); }
  };
  try {
    keys.forEach((key) => stub.pictures.set(key, { data: PNG.toString('base64'), media_type: 'image/png' }));
    await whileOpen(type);
    await reload();
    const back = await prompt();
    check('words typed under an open picture, and the page loaded again: they stand once in the bot\'s Prompt with that picture and no line, the viewer is closed, and nothing was sent (they were gone before)',
      backWith(back, id), { back });

    const before = await whileOpen(type);
    const selected = await ev(() => {
      const p = document.querySelector('.viewer .prompt');
      return p && document.activeElement === p && document.execCommand('selectAll') && getSelection().toString().trim();
    });
    precondition('just the typed words are selected for deletion', selected === WORDS, { selected });
    await ev(() => document.execCommand('delete'));
    await until(async () => { const s = await state(); return s.about === '' && s.count === 0; }, 8000, 'the viewer and its stored row emptied');
    const emptied = await state();
    await reload();
    // A new page has taken its lock and finished reading this bot's draft (draft-kept.ts load).
    await until(() => ev(async (previous) => {
      const tab = JSON.parse(sessionStorage.getItem('barkbot.tab')), { held, pending } = await navigator.locks.query();
      return tab?.page && tab.page !== previous && !tab.went && held.some((l) => l.name === 'barkbot.page.' + tab.page) &&
        ![...held, ...pending].some((l) => l.name.startsWith('barkbot.draft.'));
    }, before.page), 10000, 'the new page to finish reading the draft');
    const after = await state();
    check('control: emptied by hand under the picture, a load brings nothing', emptied.about === '' && after.own === '' && after.pictures === 0 &&
      !after.viewer && !after.count && unsent(), { before, emptied, after });

    await whileOpen(change);
    await press('.viewer [aria-label="Back to chat"]');
    const closed = await prompt();
    check('Back to chat puts B and the words in Prompt once', backWith(closed, second), closed);
    await whileOpen(change);
    await reload();
    const replaced = await prompt();
    check('reload with B open brings back B once and sends nothing', backWith(replaced, second), replaced);
    await whileOpen(() => change('probe'));
    await reload();
    const kept = await prompt();
    check('after the warning the earlier picture and words survive reload, unsent', backWith(kept, id), kept);
    await whileOpen(() => change('box'));
    await reload();
    const late = await prompt();
    check('even if the write fails after the space check, A survives reload once, unsent', backWith(late, id), late);
  } finally {
    stub.rows = rows;
    keys.forEach((key) => stub.pictures.delete(key));
  }
}
