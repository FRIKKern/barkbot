// Library lists the open conversation's pictures and files, newest first, by name; its search field, always there under
// the tabs (1.11.1, film-libtab), narrows
// them, and with none left it reads No matches for “<query>”. A press on a picture opens our viewer
// at it; a press on a file opens it at our route as its card does.
// Clear search and Escape empty the field and leave the focus in it; Escape with nothing typed closes the panel, as
// anywhere in it. The keyboard comes to it from the tab, and it is named Search. Words begun in an empty Library's search
// go on in this field when the first file comes.
// BARKBOT_SHOTS=<folder> saves library-field-<what>.png: dark at 1042 x 760 (the film's size), light, and both at 390.
// Control: an empty conversation shows the empty line, once no stored row has come for a second (stored-known.ts).
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after the picture viewer).
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FIELD = 'aside.details .library-find input[aria-label="Search"]';
const CLEAR = 'aside.details .library-find button[aria-label="Clear search"]';

export async function libraryItems({ check, precondition, ev, open, base, until, stub, click, page, session }) {
  // Typed into what has the focus (the caller's own type may focus the composer first).
  const type = async (text) => { await page.send('Input.insertText', { text }); await new Promise((r) => setTimeout(r, 30)); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const key = async (k, vk) => { await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: vk }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: vk }); await wait(200); };
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const TXT = Buffer.from('library note\n');
  const id = (s) => createHash('sha256').update(`library ${s}`).digest('hex');
  const [fileId, firstId, secondId] = ['notes.txt', 'first.png', 'second.png'].map(id);
  stub.pictures.set(`${session}/${fileId}`, { data: TXT.toString('base64'), media_type: 'text/plain' });
  for (const p of [firstId, secondId]) stub.pictures.set(`${session}/${p}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  const ref = (aid, media_type, bytes, name) => ({ id: aid, media_type, byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${aid}`, name });

  const look = () => ev((find, clear) => ({
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
    empty: document.querySelector('aside.details .library-empty p')?.textContent ?? null,
    field: !!document.querySelector(find),
    value: document.querySelector(find)?.value ?? null,
    clear: !!document.querySelector(clear),
    head: !!document.querySelector('aside.details .details-head :is(input, button)[aria-label="Search"]'),
    focus: (() => { const f = document.activeElement; return f && f !== document.body ? `${f.tagName.toLowerCase()} ${f.getAttribute('aria-label') ?? f.textContent.trim()}` : null; })(),
    caret: document.activeElement?.selectionStart ?? null,
    panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
    viewer: document.querySelector('[role=dialog].viewer #viewer-name')?.textContent ?? null,
  }), FIELD, CLEAR);
  const toLibrary = async () => {
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await until(async () => (await look()).tab === 'Library', 5000, 'the Library tab').catch(() => {});
  };

  // Control: no stored rows, the Library says its empty line.
  stub.rows = [];
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('aside.details [role=tab]'))), 30000, 'the panel').catch(() => {});
  await toLibrary();
  await until(async () => (await look()).empty !== null, 3000, 'the empty line').catch(() => {});
  const bare = await look();
  check('control: an empty conversation\'s Library lists nothing and shows its empty line', bare.tab === 'Library' && bare.names.length === 0 && bare.empty === 'Pages, files, and apps this Bot makes show up here', bare);

  // Words begun in the empty Library's search, as the first file comes: the field changes place, not the words nor the focus.
  await until(async () => (await look()).head, 5000, "the empty Library's Search").catch(() => {});
  const inHead = await look();
  await ev(() => document.querySelector('aside.details .details-head button[aria-label="Search"]')?.click());
  await until(async () => (await look()).focus === 'input Search', 3000, 'the field in the head').catch(() => {});
  await type('no');
  const begun = await look();
  stub.streams.forEach((s) => s.write(`id: 1\nevent: message\ndata: ${JSON.stringify({ seq: 1, role: 'user', source_markdown: 'a file', attachments: [ref(fileId, 'text/plain', TXT, 'notes.txt')] })}\n\n`));
  await until(async () => (await look()).names.length === 1, 5000, 'the first file').catch(() => {}); await wait(200);
  const came = await look();
  await type('t');
  const wentOn = await look();
  check('no typed in an empty Library\'s search, then the first file comes: the field stands under the tabs with no in it, the focus in it, and the next letter goes on after it (control: the search was in the head, and found nothing)',
    inHead.head && !inHead.field && begun.head && !begun.field && begun.focus === 'input Search' && begun.names.length === 0 && came.field && !came.head && came.value === 'no' && came.focus === 'input Search' && came.names[0] === 'notes.txt' && wentOn.value === 'not', { inHead, begun, came, wentOn });

  // The empty Library's search closed with Escape and the message box taken: the first file leaves the focus there.
  const PROMPT = '.convo > .composer-wrap .prompt', inPrompt = () => ev((p) => !!document.activeElement?.closest(p), PROMPT);
  stub.rows = [];
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('aside.details [role=tab]'))), 30000, 'the panel').catch(() => {});
  await toLibrary();
  await until(async () => (await look()).head, 5000, "the empty Library's Search").catch(() => {});
  await ev(() => document.querySelector('aside.details .details-head button[aria-label="Search"]')?.click());
  await until(async () => (await look()).focus === 'input Search', 3000, 'the field in the head').catch(() => {});
  const searched = await look();
  await key('Escape', 27);
  await until(async () => (await look()).focus === 'button Search', 3000, 'Search again').catch(() => {});
  const closed = await look();
  await ev((p) => document.querySelector(p)?.focus(), PROMPT);
  const before = await inPrompt();
  stub.streams.forEach((s) => s.write(`id: 1\nevent: message\ndata: ${JSON.stringify({ seq: 1, role: 'user', source_markdown: 'a file', attachments: [ref(fileId, 'text/plain', TXT, 'notes.txt')] })}\n\n`));
  await until(async () => (await look()).names.length === 1, 5000, 'the first file').catch(() => {}); await wait(200);
  const after = await inPrompt(), landed = await look();
  check('an empty Library\'s search closed with Escape, the message box taken, then the first file comes: the field stands under the tabs and the focus stays in the message box (control: the search had the focus, then its button, then the message box)',
    searched.focus === 'input Search' && closed.focus === 'button Search' && before && landed.names[0] === 'notes.txt' && landed.field && after, { searched, closed, before, landed, after });

  // A file, then a picture, then another: newest first is second.png, first.png, notes.txt.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'a file', attachments: [ref(fileId, 'text/plain', TXT, 'notes.txt')] },
    { seq: 2, role: 'user', source_markdown: 'a picture', attachments: [ref(firstId, 'image/png', PNG, 'first.png')] },
    { seq: 3, role: 'user', source_markdown: 'another', attachments: [ref(secondId, 'image/png', PNG, 'second.png')] },
  ];
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.turn-attached').length)) >= 3, 30000, 'the stored rows').catch(() => {});
  await toLibrary();
  await until(async () => (await look()).names.length === 3, 5000, 'the Library items').catch(() => {});
  const listed = await look();
  precondition('the stored rows are on the page with the Library open', listed.tab === 'Library', listed);
  check('stored rows with a file and two pictures: Library lists three names newest first (second.png, first.png, notes.txt), no empty line', JSON.stringify(listed.names) === JSON.stringify(['second.png', 'first.png', 'notes.txt']) && listed.empty === null, listed);

  const mid = (sel) => ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
  check('the search field is there before anything is pressed, empty and without Clear search, and no Search stands in the head; opening the Library leaves the focus out of it', listed.field && listed.value === '' && !listed.clear && !listed.head && listed.focus !== 'input Search', listed);

  // The keyboard: Tab from the Library tab comes to it; a screen reader has its name and that it is a field.
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.focus());
  await key('Tab', 9);
  const tabbed = await look();
  const heard = await (async () => {
    const { result } = await page.send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(FIELD)})` });
    if (!result?.objectId) return null;
    const { nodes } = await page.send('Accessibility.getPartialAXTree', { objectId: result.objectId, fetchRelatives: false });
    return { role: nodes?.[0]?.role?.value ?? null, name: nodes?.[0]?.name?.value ?? null };
  })();
  check('Tab from the Library tab goes to the field, and the browser\'s own tree names it Search, a field to write in', tabbed.focus === 'input Search' && heard?.role === 'textbox' && heard?.name === 'Search', { focus: tabbed.focus, heard });
  await ev(() => document.activeElement?.blur());

  const search = await mid(FIELD);
  if (search) await click(...search);
  await until(async () => (await look()).focus === 'input Search', 3000, 'the focus in the search field').catch(() => {});
  await type('notes');
  await until(async () => (await look()).names.length === 1, 3000, 'the filter').catch(() => {});
  const narrowed = await look();
  check('Search for the file leaves one: notes.txt (control: three before)', listed.names.length === 3 && JSON.stringify(narrowed.names) === JSON.stringify(['notes.txt']), narrowed);

  // A press on the file opens it at our route by its name, in a new tab with no opener.
  await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
  const file = await mid('aside.details .library-item');
  if (file) await click(...file);
  const opened = await ev(() => window.__opened);
  check('a press on the file opens it at our route by its name, as its card does', opened.length === 1 && opened[0][0] === `/api/chat/${session}/attachments/${fileId}?name=notes.txt` && opened[0][1] === '_blank' && opened[0][2] === 'noopener,noreferrer', { opened });

  await ev((f) => { const e = document.querySelector(f); e?.focus(); e?.setSelectionRange(e.value.length, e.value.length); }, FIELD);
  await type('zzqx');
  await until(async () => (await look()).names.length === 0, 3000, 'no match').catch(() => {});
  const none = await look();
  check('a query no item fits lists none and reads No matches for “noteszzqx”', none.names.length === 0 && none.empty === 'No matches for “noteszzqx”', none);

  // Clear search: all three back, the field still there with the focus in it.
  const clearSearch = await mid(CLEAR);
  if (clearSearch) await click(...clearSearch);
  await until(async () => (await look()).names.length === 3, 3000, 'the full list').catch(() => {});
  const cleared = await look();
  check('Clear search empties the field and brings all three back; the field stays, with the focus in it, Clear search goes, and the panel stays open (control: noteszzqx was in it)', none.value === 'noteszzqx' && none.clear && cleared.field && cleared.value === '' && !cleared.clear && cleared.names.length === 3 && cleared.focus === 'input Search' && cleared.panel === 'open', { none, cleared });

  // Escape: an input method's own does nothing here; the next empties the field; one with nothing typed closes the panel.
  await type('notes'); await wait(100);
  await ev((f) => document.querySelector(f)?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', isComposing: true, bubbles: true, cancelable: true })), FIELD);
  await wait(200);
  const composing = await look();
  await key('Escape', 27);
  const escaped = await look();
  check('Escape with notes typed empties the field, the focus in it and the panel open; an input method\'s Escape before it left notes there', composing.value === 'notes' && composing.names.length === 1 && composing.panel === 'open' && escaped.value === '' && escaped.names.length === 3 && escaped.focus === 'input Search' && escaped.panel === 'open', { composing, escaped });
  await key('Escape', 27);
  await until(async () => (await look()).panel === 'closed', 3000, 'the panel to close').catch(() => {});
  const shut = await look();
  await ev(() => document.querySelector('button[aria-label="View conversation details"]')?.click());
  await until(async () => (await look()).panel === 'open', 3000, 'the panel again').catch(() => {}); await wait(400);
  check('Escape in the field with nothing typed closes the panel, as Escape anywhere in it does', escaped.panel === 'open' && shut.panel === 'closed', shut);

  // A press on Library while on it keeps what is typed; Activity and back drops it, and takes no focus.
  await ev((f) => document.querySelector(f)?.focus(), FIELD);
  await type('notes'); await toLibrary(); await wait(200);
  const same = await look();
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click()); await wait(200);
  const away = await look();
  await toLibrary(); await wait(200);
  const again = await look();
  check('a press on Library while on it keeps notes in the field; on Activity there is no field, and back on Library it is empty, the focus not in it', same.value === 'notes' && same.names.length === 1 && away.tab === 'Activity' && !away.field && !away.head && again.value === '' && again.names.length === 3 && again.focus !== 'input Search', { same, away, again });

  // A press on first.png opens our viewer at it.
  const picture = await ev(() => { const b = [...document.querySelectorAll('aside.details .library-item')].find((x) => x.textContent.includes('first.png')); const r = b?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (picture) await click(...picture);
  await until(async () => (await look()).viewer !== null, 3000, 'the viewer').catch(() => {});
  const viewed = await look();
  check('a press on a picture in the Library opens our viewer at it (its name in the bar)', /first\.png/.test(viewed.viewer ?? ''), viewed);
  await ev(() => document.querySelector('[role=dialog].viewer button[aria-label="Back to chat"]')?.click());

  if (process.env.BARKBOT_SHOTS) {
    const size = async (width, height, deviceScaleFactor) => { await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false }); await until(() => ev((w) => innerWidth === w, width), 5000, 'the size').catch(() => {}); await wait(250); };
    const save = async (what) => writeFileSync(join(process.env.BARKBOT_SHOTS, `library-field-${what}.png`), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    try {
      for (const theme of ['dark', 'light']) for (const [width, height, dense] of [[1042, 760, 1], [390, 800, 2]]) {
        const at = `${theme}-${width}`;
        await size(width, height, dense);
        await ev((t) => localStorage.setItem('barkbot.theme', t), theme);
        await open(`${base}/`);
        await until(async () => (await ev(() => document.querySelectorAll('.turn-attached').length)) >= 3, 30000, 'the stored rows').catch(() => {});
        if ((await look()).panel !== 'open' || width < 792) await ev(() => { const p = document.querySelector('button[aria-label="View conversation details"]'); if (p?.getAttribute('aria-expanded') === 'false') p.click(); });
        await wait(500); await toLibrary(); await wait(300);
        await save(at);
        await ev((f) => document.querySelector(f)?.focus(), FIELD);
        await wait(100); await save(`${at}-focus`);
        await type('notes'); await wait(200); await save(`${at}-typed`);
        await type('zzqx'); await wait(200); await save(`${at}-none`);
      }
    } finally {
      await ev(() => localStorage.removeItem('barkbot.theme')).catch(() => {});
      await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    }
  }

  stub.rows = [];
  for (const p of [fileId, firstId, secondId]) stub.pictures.delete(`${session}/${p}`);
}
