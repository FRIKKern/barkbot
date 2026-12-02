// Command+S saves the open conversation as a Markdown file (Shell.tsx, chat/share.ts shareMarkdown):
// one download named '<bot> <YYYY-MM-DD>.md' whose text opens each message with a '**<who>**, <time>'
// line and keeps the reply's markdown as the bot sent it. Share's hover tooltip names the shortcut.
// Control: an empty conversation downloads nothing and Share's line says 'Nothing to save yet'.
// The download is caught in the page: a press on the download link is recorded, never followed.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside shareCopy).
const S = { key: 's', code: 'KeyS', windowsVirtualKeyCode: 83 };

export async function saveMarkdown({ check, precondition, ev, open, base, until, page, stub }) {
  const catchSaves = () => ev(() => {
    window.__saved = [];
    HTMLAnchorElement.prototype.click = function () {
      if (!this.download) return;
      const entry = { name: this.download, text: null };
      window.__saved.push(entry);
      fetch(this.href).then((r) => r.text()).then((t) => { entry.text = t; }, () => { entry.text = ''; });
    };
  });
  const save = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...S, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...S, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
  };
  const look = () => ev(() => ({
    saved: window.__saved ?? null,
    tip: document.querySelector('.tip[role=tooltip]')?.textContent ?? null,
  }));
  const shareButton = () => ev(() => !!document.querySelector('header.convo-head button.share'));

  // Control: no stored rows, Command+S saves nothing and says so.
  stub.rows = [];
  await open(`${base}/`);
  await until(shareButton, 30000, 'the Share button').catch(() => {});
  await catchSaves();
  await save();
  await until(async () => (await look()).tip !== null, 3000, 'the save note').catch(() => {});
  const bare = await look();
  check("control: an empty conversation: Command+S downloads nothing and Share's line says Nothing to save yet",
    Array.isArray(bare.saved) && bare.saved.length === 0 && bare.tip === 'Nothing to save yet', bare);

  const reply = '# Plan\n\n- **first** step\n- `second` step';
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'please plan *this*', inserted_at: '2026-11-30T10:00:00Z' },
    { seq: 2, role: 'assistant', source_markdown: reply, inserted_at: '2026-11-30T10:01:00Z' },
  ];
  await open(`${base}/`);
  await until(async () => /first/.test(await ev(() => document.querySelector('.transcript')?.innerText ?? '')), 30000, 'the stored rows').catch(() => {});
  precondition('the two stored rows are on the page', /first/.test(await ev(() => document.querySelector('.transcript')?.innerText ?? '')), {});
  await catchSaves();
  await save();
  await until(async () => typeof (await look()).saved?.[0]?.text === 'string', 3000, 'the download').catch(() => {});
  const done = await look();
  const file = done.saved?.[0] ?? { name: '', text: '' };
  check("two stored rows: Command+S starts one download named '<bot> <YYYY-MM-DD>.md' whose text holds **You** over your words as typed and the reply's markdown as sent",
    done.saved?.length === 1 && / \d{4}-\d{2}-\d{2}\.md$/.test(file.name) && !/[/\\:]/.test(file.name)
      && /^\*\*You\*\*, .+\n\nplease plan \*this\*\n\n\*\*.+\*\*, .+\n\n/.test(file.text) && file.text.includes(reply),
    { done });

  // Share's hover tooltip names the shortcut.
  const at = await ev(() => { const r = document.querySelector('header.convo-head button.share')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (at) await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] });
  await until(async () => /Save as Markdown/.test((await look()).tip ?? ''), 3000, 'the Share tooltip').catch(() => {});
  const hover = await look();
  check('the pointer on Share shows a tooltip naming the save shortcut (Save as Markdown, S)', /^Save as Markdown.*S$/.test(hover.tip ?? ''), hover);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 520, y: 380 });
  stub.rows = [];
}
