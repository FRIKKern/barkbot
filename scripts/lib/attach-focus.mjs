// A line in Prompt, + by the keyboard, Attach files, a file picked: Enter then sends one message with the file, and no menu opens.
// Then, on a page of its own by the keyboard and by the mouse: letters typed after the pick come after the words that stood there.
// The chooser is held by the browser's debug port, so no file window of the system opens.
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

export async function attachFocus({check, precondition, ev, open, base, until, wait, stub, key, click, page}) {
  const FILE = '.convo > .composer-wrap input[type=file]', LINE = 'Here is the note', PLUS = '.convo button[aria-label="Composer actions"]';
  const dir = mkdtempSync(join(tmpdir(), 'attach-focus-')), note = join(dir, 'note.txt');
  writeFileSync(note, 'a note\n');
  const now = () => ev(() => {
    const f = document.activeElement;
    return {focus: f?.getAttribute('aria-label') ?? f?.tagName ?? null, menu: !!document.querySelector('[role=menu]'), words: document.querySelector('.convo > .composer-wrap .prompt')?.innerText.trim(),
      tiles: [...document.querySelectorAll('.convo > .composer-wrap .attach-file:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')), chosen: window.__chosen ?? 0};
  });
  const pick = async () => {
    const {root} = await page.send('DOM.getDocument'), {nodeId} = await page.send('DOM.querySelector', {nodeId: root.nodeId, selector: FILE});
    await page.send('DOM.setFileInputFiles', {nodeId, files: [note]});
    await until(async () => (await now()).tiles.length === 1, 10000, 'the file, read');
  };
  const start = async () => {
    stub.rows = [];
    await open(`${base}/`);
    await until(() => ev((q) => !!document.querySelector(q), FILE), 15000, 'the composer');
    await page.send('Page.setInterceptFileChooserDialog', {enabled: true});
    await ev((q) => { window.__chosen = 0; document.querySelector(q).addEventListener('click', () => { window.__chosen++; }); document.querySelector('.convo > .composer-wrap .prompt').focus(); }, FILE);
    await page.send('Input.insertText', {text: LINE});
  };
  const middle = (q) => ev((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, q);
  // A key down with its letter, as a keyboard sends it: with the focus on a button the page itself brings it to Prompt.
  const letter = async (c) => {
    const k = {key: c, code: `Key${c.toUpperCase()}`, windowsVirtualKeyCode: c.toUpperCase().charCodeAt(0)};
    await page.send('Input.dispatchKeyEvent', {type: 'keyDown', ...k, text: c, unmodifiedText: c});
    await page.send('Input.dispatchKeyEvent', {type: 'keyUp', ...k});
  };
  try {
    await start();
    const sent0 = stub.sent.length;
    await ev((q) => document.querySelector(q).focus(), PLUS);
    await key('Enter');
    await until(async () => (await now()).menu, 5000, 'the + menu');
    await key('Escape');
    await until(async () => !(await now()).menu, 5000, 'the menu to shut');
    const escaped = await now();
    check('control: Escape shuts the + menu and the focus is on +', escaped.focus === 'Composer actions' && escaped.words === LINE, escaped);
    await key('Enter');
    await until(async () => (await now()).menu, 5000, 'the + menu again');
    await key('ArrowDown'); await key('Enter');
    await until(async () => (await now()).chosen > 0, 5000, 'the chooser to be asked for');
    await pick();
    const picked = await now();
    console.log(`  the focus after the pick: ${picked.focus}`);
    precondition('the file waits, the line stands, the chooser was asked for once', picked.tiles[0] === 'note.txt' && picked.words === LINE && picked.chosen === 1 && !picked.menu, picked);
    check('after Attach files and a pick the focus is in Prompt', picked.focus === 'Prompt', picked);
    await key('Enter');
    await until(() => stub.sent.length > sent0, 5000, 'the message').catch(() => {});
    await wait(300);
    const sent = stub.sent.slice(sent0), after = await now();
    check('Enter then sends one message with the file, and no menu is open', sent.length === 1 && sent[0].content === LINE && sent[0].attachments?.length === 1 && !after.menu, {sent, after});
    for (const by of ['keyboard', 'mouse']) {
      await start();
      if (by === 'mouse') await click(...await middle(PLUS));
      else { await ev((q) => document.querySelector(q).focus(), PLUS); await key('Enter'); }
      await until(async () => (await now()).menu, 5000, `the + menu, by the ${by}`);
      if (by === 'mouse') await click(...await middle('.composer-menu [role=menuitem]'));
      else { await key('ArrowDown'); await key('Enter'); }
      await until(async () => (await now()).chosen > 0, 5000, 'the chooser to be asked for');
      await pick();
      const before = await now();
      console.log(`  the focus after the pick, + pressed by the ${by} from Prompt: ${before.focus}`);
      precondition(`by the ${by}: the file waits and the line stands`, before.words === LINE && !before.menu, before);
      for (const c of 'and') await letter(c);
      await wait(200);
      const typed = await now();
      check(`by the ${by}: letters typed after the pick come after the words that stood in Prompt`, typed.words === `${LINE}and`, typed);
    }
  } finally {
    await page.send('Page.setInterceptFileChooserDialog', {enabled: false}).catch(() => {});
    rmSync(dir, {recursive: true, force: true});
  }
}
