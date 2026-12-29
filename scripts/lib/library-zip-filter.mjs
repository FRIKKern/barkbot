// Library's Download all follows the kind filter (Details.tsx keepable): with two pictures, a text
// file and a linked page, Pictures picked saves a zip naming only the two pictures, Files only the
// text file, and under Links (pages, not files) no Download all is drawn.
// Control: All saves all three files.
// Hold notes.txt under Files, fail it under Files or Pictures, then follow the words and inspect the next request.
// The download is caught in the page as library-zip.mjs catches it.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryZip).
import { createHash } from 'node:crypto';
import { readZip } from './library-zip.mjs';

export async function libraryZipFilter({ check, precondition, ev, open, base, until, stub, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const TXT = Buffer.from('filtered zip note\n');
  const id = (s) => createHash('sha256').update(`library zip filter ${s}`).digest('hex');
  const [fileId, firstId, secondId] = ['notes.txt', 'first.png', 'second.png'].map(id);
  const ref = (aid, media_type, bytes, name) => ({ id: aid, media_type, byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${aid}`, name });
  const rows = [
    { seq: 1, role: 'user', source_markdown: 'a file', attachments: [ref(fileId, 'text/plain', TXT, 'notes.txt')] },
    { seq: 2, role: 'user', source_markdown: 'a picture', attachments: [ref(firstId, 'image/png', PNG, 'first.png')] },
    { seq: 3, role: 'user', source_markdown: 'another', attachments: [ref(secondId, 'image/png', PNG, 'second.png')] },
    { seq: 4, role: 'assistant', source_markdown: 'See https://example.org/a for more.' },
  ];

  const look = () => ev(() => ({
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    kind: document.querySelector('aside.details .library-kind[aria-checked=true]')?.textContent.trim() ?? null,
    names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
    button: !!document.querySelector('aside.details .details-head button[aria-label="Download all"]'),
    note: document.querySelector('aside.details .library-note')?.textContent ?? null,
    status: document.querySelector('.library-download-status')?.textContent ?? null,
    busy: !!document.querySelector('aside.details .lib-download[aria-busy=true]'),
    held: !!window.__zipFilter?.release,
    ids: window.__zipFilter?.ids ?? [],
    saved: window.__zipFilter?.saved ?? [],
    heard: window.__zipFilter?.heard ?? [],
    sameStatus: window.__zipFilter?.status === document.querySelector('.library-download-status'),
    liveChanges: window.__zipFilter?.liveChanges,
  }));
  const pickKind = async (label, n) => {
    await ev((label) => [...document.querySelectorAll('aside.details .library-kind')].find((b) => b.textContent.trim() === label)?.click(), label);
    await until(async () => { const l = await look(); return l.kind === label && l.names.length === n; }, 5000, `the ${label} filter`);
    return look();
  };
  const install = () => ev((session, fileId) => {
    const real = window.fetch, click = HTMLAnchorElement.prototype.click;
    const ownClick = Object.hasOwn(HTMLAnchorElement.prototype, 'click');
    const prefix = `/api/chat/${session}/attachments/`;
    const state = window.__zipFilter = { ids: [], saved: [], heard: [] };
    const observer = new MutationObserver((changes) => {
      state.liveChanges += changes.length;
      changes.forEach((change) => change.addedNodes.forEach((node) => state.heard.push(node.textContent)));
    });
    state.restore = () => {
      observer.disconnect();
      window.fetch = real;
      if (ownClick) HTMLAnchorElement.prototype.click = click;
      else delete HTMLAnchorElement.prototype.click;
      state.release?.();
      delete window.__zipFilter;
    };
    state.status = document.querySelector('.library-download-status');
    observer.observe(state.status, { childList: true, subtree: true, characterData: true });
    window.fetch = (input, init) => {
      const path = new URL(input?.url ?? input, location.href).pathname;
      if (path.startsWith(prefix)) {
        const aid = path.slice(prefix.length);
        state.ids.push(aid);
        if (aid === state.failId) return Promise.resolve(new Response(null, { status: 502 }));
        if (state.hold && aid === fileId) {
          state.hold = false;
          return new Promise((resolve) => {
            state.release = () => { delete state.release; resolve(new Response(null, { status: 502 })); };
          });
        }
      }
      return real(input, init);
    };
    HTMLAnchorElement.prototype.click = function () {
      if (!this.download) return click.call(this);
      const got = { name: this.download, b64: null };
      state.saved.push(got);
      real(this.href).then((r) => r.arrayBuffer()).then((b) => {
        got.b64 = btoa(String.fromCharCode(...new Uint8Array(b)));
      });
    };
  }, session, fileId);
  const press = (hold, failId = null) => ev((hold, failId) => {
    Object.assign(window.__zipFilter, { hold, failId, ids: [], saved: [], heard: [], liveChanges: 0 });
    document.querySelector('aside.details .details-head button[aria-label="Download all"]').click();
  }, hold, failId);
  const downloadAll = async (failId = null) => {
    await press(false, failId);
    await until(async () => { const l = await look(); return !l.busy && l.saved[0]?.b64; }, 10000, 'the saved zip');
    const l = await look();
    const entries = readZip(Buffer.from(l.saved[0].b64, 'base64'));
    return { saved: l.saved.length, names: entries.map((e) => e.name), ids: l.ids, note: l.note,
      report: entries.find((e) => e.name === 'MISSING.txt')?.bytes.toString() };
  };

  const failFile = async (switchToPictures, changeAfter = false) => {
    const start = await pickKind('Files', 1);
    precondition('Files shows notes.txt with Download all ready and no old warning',
      start.names[0] === 'notes.txt' && start.button && !start.busy && !start.held && start.note === null, start);
    await press(true);
    try {
      await until(async () => { const l = await look(); return l.held && l.busy && l.status === 'Preparing download for 1 file.'; }, 10000, 'notes.txt held under Files');
      const pending = switchToPictures ? await pickKind('Pictures', 2) : await look();
      precondition('only notes.txt requested, still held with no outcome', pending.held && pending.busy && pending.ids.join() === fileId
        && pending.note === null && pending.saved.length === 0 && pending.kind === (switchToPictures ? 'Pictures' : 'Files'), pending);
    } finally {
      await ev(() => window.__zipFilter.release?.());
    }
    await until(async () => { const l = await look(); return !l.busy && l.note && l.status !== 'Preparing download for 1 file.'; }, 10000, 'the failed download');
    const failed = await look();
    const advice = switchToPictures ? 'Choose Files, then try Download all again.' : 'Try Download all again.';
    const expected = `No files downloaded. “notes.txt” could not be fetched right now. ${advice}`;
    check(switchToPictures ? 'under Pictures the warning points back to Files once' : 'control: under Files the original warning is heard once',
      failed.kind === (switchToPictures ? 'Pictures' : 'Files') && failed.note === expected && failed.status === expected && failed.saved.length === 0
        && JSON.stringify(failed.heard) === JSON.stringify(['Preparing download for 1 file.', expected]), failed);

    if (changeAfter) {
      const once = (l) => l.sameStatus && l.status === expected && failed.liveChanges > 0 && l.liveChanges === failed.liveChanges
        && l.ids.join() === fileId && !l.busy && !l.held && !l.saved.length
        && JSON.stringify(l.heard) === JSON.stringify(['Preparing download for 1 file.', expected]);
      precondition('the Files failure was heard once before changing filters', failed.kind === 'Files' && failed.note === expected && once(failed), failed);
      const pictures = await pickKind('Pictures', 2);
      check('after the failure, Pictures points back to Files without another announcement',
        pictures.note === 'No files downloaded. “notes.txt” could not be fetched right now. Choose Files, then try Download all again.'
          && once(pictures), pictures);
      const back = await pickKind('Files', 1);
      check('back under Files the advice is plain again and still heard only once',
        back.note === expected && back.button && back.names[0] === 'notes.txt' && once(back), back);
    }

    // On the old page the words say only to press again, so this really requests pictures there.
    if (failed.note.includes('Choose Files,')) await pickKind('Files', 1);
    if (switchToPictures) {
      const returned = await look();
      check('following Choose Files removes the extra step without repeating the failure',
        returned.kind === 'Files' && returned.note === 'No files downloaded. “notes.txt” could not be fetched right now. Try Download all again.'
          && returned.sameStatus && returned.status === expected && returned.liveChanges === failed.liveChanges
          && JSON.stringify(returned.heard) === JSON.stringify(['Preparing download for 1 file.', expected]), returned);
    }
    const again = await downloadAll();
    check(`following the warning under ${failed.kind} requests notes.txt again and saves it`,
      again.ids.join() === fileId && again.saved === 1 && again.names.join() === 'notes.txt' && again.note === null, again);
  };

  const kept = { rows: stub.rows, pictures: stub.pictures };
  try {
    stub.rows = rows;
    stub.pictures = new Map(kept.pictures);
    stub.pictures.set(`${session}/${fileId}`, { data: TXT.toString('base64'), media_type: 'text/plain' });
    const picture = { data: PNG.toString('base64'), media_type: 'image/png' };
    stub.pictures.set(`${session}/${firstId}`, picture);
    stub.pictures.set(`${session}/${secondId}`, { ...picture });
    await open(`${base}/`);
    await until(() => ev(() => !!document.querySelector('aside.details [role=tab]') && !!document.querySelector('.library-download-status')), 30000, 'the panel and download status');
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await until(async () => { const l = await look(); return l.tab === 'Library' && l.names.length === 4; }, 30000, 'the Library items');
    const listed = await look();
    precondition('two pictures, a text file and a linked page are in the Library under All', listed.kind === 'All' && listed.names.length === 4 && listed.button, listed);
    await install();

    const pics = await pickKind('Pictures', 2);
    const picZip = pics.button ? await downloadAll() : null;
    check('two pictures and a text file: pick Pictures, Download all, the caught zip names only the two pictures',
      !!picZip && picZip.saved === 1 && JSON.stringify(picZip.names) === JSON.stringify(['second.png', 'first.png']), { shown: pics.names, picZip });

    const files = await pickKind('Files', 1);
    const fileZip = files.button ? await downloadAll() : null;
    check('pick Files, Download all, the caught zip names only the text file',
      !!fileZip && fileZip.saved === 1 && JSON.stringify(fileZip.names) === JSON.stringify(['notes.txt']), { shown: files.names, fileZip });

    const links = await pickKind('Links', 1);
    check('under Links no Download all is drawn', links.kind === 'Links' && links.names.length === 1 && !links.button, links);

    const all = await pickKind('All', 4);
    const allZip = all.button ? await downloadAll() : null;
    check('control: All zips all three', !!allZip && allZip.saved === 1 && JSON.stringify(allZip.names) === JSON.stringify(['second.png', 'first.png', 'notes.txt']), { allZip });

    await failFile(false);
    await failFile(true);
    await failFile(false, true);

    const ready = await pickKind('Pictures', 2);
    precondition('Pictures is ready for a fresh download', ready.button && !ready.busy && !ready.held && ready.note === null, ready);
    const partial = await downloadAll(firstId);
    const warning = 'Download started for 1 of 2 files. “first.png” could not be fetched right now. ';
    const details = ' See MISSING.txt in the ZIP for details.';
    check('the saved report points back to Pictures even when the panel needs no reminder',
      partial.saved === 1 && partial.names.join() === 'second.png,MISSING.txt' && partial.ids.join() === [secondId, firstId].join()
        && partial.note === warning + 'Try Download all again.' + details
        && partial.report === 'Library filter: Pictures\nThese files from the Library are not in this ZIP:\n\n"first.png": Could not be fetched right now. Try Download all again under Pictures.\n', partial);
    const onLinks = await pickKind('Links', 1);
    check('Links has no download button and points back to Pictures before the ZIP details',
      !onLinks.button && onLinks.note === warning + 'Choose Pictures, then try Download all again.' + details, onLinks);
  } finally {
    Object.assign(stub, kept);
    await ev(() => window.__zipFilter?.restore());
  }
}
