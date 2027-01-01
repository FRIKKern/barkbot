// More > Copy on a bot's answer (app/src/components/MessageActions.tsx), then a real paste of the real clipboard. In a field that takes formatted
// text, as a mail or a document does, there is a heading, a list, a table, bold and a link, as Share's copy gives. In a plain field the same
// copy is the answer's exact markdown. On the old code two checks are red: More > Copy gives no text/html, and that field shows ** and |.
// That this browser's clipboard carries both forms at all is a precondition, so a red is never a clipboard that does not.
// Controls: Share, on the same page, gives text/html with real elements, before the change too; the plain field; a message the person
// wrote pastes as typed in both fields. What each of the two put on the clipboard is printed as a line of its own, red or green.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after message-copy-focus).
import { waitForStored } from './share-status.mjs';

const FORMULA = '=SUBSTITUTE(A1,"  "," ")';
const ANSWER = ['## Tide times', '', 'The **spring** tide, see [the table](https://example.com/tides).', '', '- flood', '- ebb', '', '| Day | High |', '| --- | --- |', '| Monday | **06:12** |',
  '', 'Clean up the day names with `' + FORMULA + '`.'].join('\n');
const OWN = 'Is **spring** | neap right?';

export async function copyFormatted({ check, precondition, ev, open, base, until, key, stub, page, windowFocus }) {
  const mayCopy = async (setting) => { for (const more of [{}, { allowWithoutSanitization: true }]) await page.send('Browser.setPermission', { permission: { name: 'clipboard-write', ...more }, setting, origin: base }); };
  const mac = await ev(() => /Mac|iPhone|iPad/.test(navigator.platform));
  /** Command+V, or Ctrl+V where that is the key, with the focus in the field called `id`. */
  const paste = async (id) => {
    await ev((id) => { const f = document.getElementById(id); f.replaceChildren(); if ('value' in f) f.value = ''; f.focus(); }, id);
    const v = { key: 'v', code: 'KeyV', windowsVirtualKeyCode: 86, modifiers: mac ? 4 : 2 };
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...v, ...(mac && { commands: ['paste'] }) });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...v });
    await until(() => ev((id) => { const f = document.getElementById(id); return !!(f.value ?? f.textContent); }, id), 3000, 'the paste').catch(() => {});
  };
  /** What stands in the two fields after a paste in each, and what the browser said was on the clipboard (`types`, `html`). */
  const pasted = async () => {
    await ev(() => { window.__onClipboard = { types: [], html: '' }; });
    await paste('paste-rich');
    await paste('paste-plain');
    return ev(() => {
      const f = document.getElementById('paste-rich'), words = (q) => [...f.querySelectorAll(q)].map((e) => e.textContent.trim());
      return { heading: words('h2'), items: words('ul li'), cells: words('table th, table td'), bold: words('strong, b'), links: [...f.querySelectorAll('a')].map((a) => [a.textContent, a.href]), words: f.innerText, ...window.__onClipboard, plain: document.getElementById('paste-plain').value };
    });
  };
  /** The clipboard holds this before each copy, so what is pasted after it is never an older copy. */
  const EMPTY = 'nothing copied yet';
  const empty = () => ev((t) => navigator.clipboard.writeText(t), EMPTY);
  const drawn = (got) => JSON.stringify([got.heading, got.items, got.cells, got.links]) === JSON.stringify([['Tide times'], ['flood', 'ebb'], ['Day', 'High', 'Monday', '06:12'], [['the table', 'https://example.com/tides']]])
    && ['spring', '06:12'].every((w) => got.bold.includes(w));
  const print = (what, got) => console.log(`    ${what} put on the clipboard: ${got.types.join(', ')}; text/html: ${got.html ? JSON.stringify(got.html.slice(0, 400)) : 'none'}`);
  const more = (role) => `.turn-${role} .msg-action[data-act="more"]`;
  /** More, then its first row, Copy, by the keyboard; the last note has gone first. Gives back the note. */
  const copy = async (role) => {
    const note = () => ev(() => document.querySelector('[role=tooltip]')?.textContent ?? null);
    await until(async () => (await note()) === null, 4000, 'the last note to go').catch(() => {});
    await ev((c) => document.querySelector(c)?.focus(), more(role));
    await key('Enter');
    const onCopy = () => ev(() => document.activeElement?.getAttribute('role') === 'menuitem' && document.activeElement.textContent.trim() === 'Copy');
    await until(onCopy, 3000, 'the menu').catch(() => {});
    precondition(`More is open on the ${role} message, on Copy`, await onCopy(), {});
    await key('Enter');
    await until(async () => (await note()) !== null, 3000, 'the note').catch(() => {});
    return note();
  };

  try {
    stub.rows = [
      { seq: 1, role: 'user', source_markdown: OWN },
      { seq: 2, role: 'assistant', source_markdown: ANSWER },
    ];
    await open(`${base}/`);
    await windowFocus(true);
    const shown = () => ev((all) => !!document.querySelector('.bubble[data-role="assistant"] .bubble-text table') && all.every((c) => document.querySelector(c)), [more('user'), more('assistant')]);
    await until(shown, 30000, 'the stored messages and their More').catch(() => {});
    precondition('the live page shows both messages and their More', await shown(), {});
    const formula = await ev(() => document.querySelector('.bubble-assistant p code')?.innerText);
    precondition('the reply shows two spaces to replace with one', formula === FORMULA, { formula });
    await mayCopy('granted');
    // Two fields of the check's own: one takes formatted text, the other plain text only.
    await ev(() => {
      const box = document.createElement('div');
      box.id = 'paste-fields';
      box.style.cssText = 'position:fixed;left:0;top:0;width:400px;height:300px;z-index:99999;background:#fff;color:#000';
      box.innerHTML = '<div id="paste-rich" contenteditable="true" style="height:150px;overflow:auto"></div><textarea id="paste-plain" style="width:100%;height:120px"></textarea>';
      document.body.append(box);
      document.getElementById('paste-rich').addEventListener('paste', (e) => { window.__onClipboard = { types: [...e.clipboardData.types], html: e.clipboardData.getData('text/html') }; });
    });
    const wrote = await ev(() => navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob(['**both**'], { type: 'text/plain' }), 'text/html': new Blob(['<p><strong>both</strong></p>'], { type: 'text/html' }) })]).then(() => true, (e) => String(e)));
    const works = await pasted();
    precondition("this browser's clipboard carries both forms to the two fields", wrote === true && works.bold.join() === 'both' && works.words.trim() === 'both' && works.plain === '**both**', { wrote, works });

    // Share first: it already gives formatted text, before this change and after it.
    await waitForStored(ev, until);
    await empty();
    await ev(() => document.querySelector('header.convo-head button.share').focus());
    await key('Enter');
    const shareSaid = () => ev(() => [...document.querySelectorAll('[role=tooltip]')].some((t) => t.textContent === 'Copied'));
    await until(shareSaid, 5000, "Share's note").catch(() => {});
    precondition('Share says Copied', await shareSaid(), {});
    const shared = await pasted();
    print('Share', shared);
    check("control: Share puts text/html beside text/plain on the clipboard, and it pastes as a heading, a list, a table, bold and a link",
      shared.types.includes('text/plain') && shared.types.includes('text/html') && drawn(shared) && shared.plain.endsWith(ANSWER), shared);

    await empty();
    const said = await copy('assistant');
    const got = await pasted();
    precondition('More > Copy put something on the clipboard', got.plain !== EMPTY, { said, got });
    print('More > Copy', got);
    check("More > Copy on a bot's answer puts text/html beside text/plain on the clipboard", got.types.includes('text/plain') && got.types.includes('text/html') && !!got.html, { types: got.types, html: got.html });
    check('pasted in a formatted field it has its heading, list, table, bold and link, and no ** or |', drawn(got) && !/\*\*|\||##/.test(got.words), got);
    check('control: the same copy pasted in a plain field is the exact markdown, and the note says Copied', got.plain === ANSWER && said === 'Copied', { said, plain: got.plain });
    // innerText sees what the reader sees. The underlying HTML can hold two spaces while showing only one.
    check('Share and More > Copy both show the formula with two spaces followed by one in a formatted paste',
      shared.words.includes(FORMULA) && got.words.includes(FORMULA), { share: shared.words, copy: got.words });

    await empty();
    const saidOwn = await copy('user');
    const own = await pasted();
    check('control: a message the person wrote pastes as typed in both fields, with nothing made bold',
      own.words.trim() === OWN && own.plain === OWN && !own.types.includes('text/html') && !own.bold.length && saidOwn === 'Copied', { saidOwn, own });
  } finally {
    await mayCopy('prompt').catch(() => {});
    await ev(() => { document.getElementById('paste-fields')?.remove(); delete window.__onClipboard; document.activeElement?.blur?.(); }).catch(() => {});
    stub.rows = [];
  }
}
