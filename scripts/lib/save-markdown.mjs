// Command+S saves the open conversation as a Markdown file (Shell.tsx saveMarkdown, chat/share.ts
// shareMarkdown): one download named '<bot> <YYYY-MM-DD>.md' whose text opens each message with a
// '**You**, <time>' or '**<bot>**, <time>' line and keeps the reply's markdown as the bot sent it,
// and the key is taken, so the browser never saves the page. The download is caught in the page:
// each <a download> click is recorded with its name and the Blob behind it, and goes no further.
// Control: an empty conversation downloads nothing and Share's line says 'Nothing to save yet'.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside Share).
export async function saveMarkdown({ check, precondition, ev, open, base, until, stub, page }) {
  const REPLY = '## Plan\n\n- read the file\n- **then** answer\n\n```js\nconst x = 1\n```';
  const catchDownloads = () => ev(() => {
    window.__saved = [];
    window.__taken = [];
    HTMLAnchorElement.prototype.click = function () {
      if (!this.download) return;
      const got = { name: this.download, text: null };
      window.__saved.push(got);
      fetch(this.href).then((r) => r.text()).then((t) => { got.text = t; }, () => {});
    };
    addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 's') window.__taken.push(e.defaultPrevented); });
  });
  const save = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 's', code: 'KeyS', windowsVirtualKeyCode: 83, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 's', code: 'KeyS', windowsVirtualKeyCode: 83, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
  };
  const look = () => ev(() => ({
    saved: window.__saved ?? null,
    taken: window.__taken ?? null,
    tip: document.querySelector('.tip[role=tooltip]')?.textContent ?? null,
    bot: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
  }));

  // Control: no stored rows, Command+S downloads nothing and says so.
  stub.rows = [];
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('header.convo-head button.share'))), 30000, 'the Share button').catch(() => {});
  await catchDownloads();
  await save();
  await until(async () => (await look()).tip !== null, 3000, 'the save note').catch(() => {});
  const bare = await look();
  check('control: an empty conversation: Command+S downloads nothing, the key is taken, and Share says Nothing to save yet',
    Array.isArray(bare.saved) && bare.saved.length === 0 && bare.taken?.[0] === true && bare.tip === 'Nothing to save yet', bare);

  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'please plan it', inserted_at: '2026-11-30T10:00:00Z' },
    { seq: 2, role: 'assistant', source_markdown: REPLY, inserted_at: '2026-11-30T10:01:00Z' },
  ];
  await open(`${base}/`);
  await until(async () => /then/.test(await ev(() => document.querySelector('.convo')?.innerText ?? '')), 30000, 'the stored rows').catch(() => {});
  precondition('the two stored rows are on the page', /please plan it/.test(await ev(() => document.querySelector('.convo')?.innerText ?? '')), {});
  await catchDownloads();
  await save();
  await until(async () => (await look()).saved?.[0]?.text != null, 3000, 'the saved text').catch(() => {});
  const done = await look();
  const file = done.saved?.[0] ?? { name: '', text: '' };
  const text = file.text ?? '';
  const safe = (done.bot ?? '').replace(/[/\\:]/g, '-');
  check("with two stored rows, Command+S starts one download named '<bot> <YYYY-MM-DD>.md' whose text holds **You** over your words and the reply's markdown as sent, and the browser's own save is stopped",
    done.saved?.length === 1 && done.taken?.[0] === true && !!done.bot
      && file.name.startsWith(`${safe} `) && /\d{4}-\d{2}-\d{2}\.md$/.test(file.name)
      && /^\*\*You\*\*, .+\n\nplease plan it\n\n/.test(text)
      && text.includes(`**${done.bot}**, `) && text.includes(REPLY),
    { done, text });
  stub.rows = [];
}
