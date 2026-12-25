// Words typed in the box under an open picture come back after the page is loaded again, in the bot's own Prompt, once and with that picture, as closing the
// viewer puts them there (routes/index.tsx aboutHolds). Before this a load lost them and said nothing. Control: emptied by hand, a load brings nothing.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, with the viewer's other rules).
import { createHash } from 'node:crypto';

const NAME = 'reload.png', WORDS = 'what is this drawn on';

export async function viewerReload({ check, precondition, ev, open, reload, base, until, wait, stub, click, session, page }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = createHash('sha256').update(`viewer reload ${NAME}`).digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'one picture', attachments: [{ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAME }] }];
  const state = () => ev(() => {
    const own = document.querySelector('.convo > .composer-wrap'), viewer = document.querySelector('[role=dialog].viewer');
    return { viewer: !!viewer, about: viewer?.querySelector('.prompt')?.innerText.trim() ?? null, own: own?.querySelector('.prompt')?.innerText.trim() ?? null, pictures: own?.querySelectorAll('.composer img').length ?? null, line: own?.querySelector('[role=alert]')?.textContent ?? null };
  });
  const type = async () => {
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(async () => !!(await tile()), 30000, 'the tile').catch(() => {});
    const at = await tile();
    if (at) await click(...at);
    await until(async () => (await state()).about !== null, 3000, 'the viewer box').catch(() => {});
    await ev(() => document.querySelector('[role=dialog].viewer .prompt')?.focus());
    await page.send('Input.insertText', { text: WORDS });
    await wait(300);
    return state();
  };
  const sent = stub.sent.length;
  await open(`${base}/`);
  const typed = await type();
  precondition('the viewer is open with the words in its box, and the bot\'s own is empty', typed.viewer && typed.about === WORDS && typed.own === '', typed);
  await reload();
  await until(async () => (await state()).own === WORDS, 8000, 'the words in Prompt').catch(() => {});
  await wait(300);
  const back = await state();
  check('words typed under an open picture, and the page loaded again: they stand once in the bot\'s Prompt with that picture and no line, the viewer is closed, and nothing was sent (they were gone before)',
    !back.viewer && back.own === WORDS && back.pictures === 1 && back.line === null && stub.sent.length === sent, { back });

  await open(`${base}/`);
  await type();
  await ev(() => { document.execCommand('selectAll'); document.execCommand('delete'); });
  await wait(300);
  const emptied = await state();
  await reload();
  await wait(1000);
  const after = await state();
  check('control: emptied by hand under the picture, a load brings nothing', emptied.about === '' && after.own === '' && after.pictures === 0, { emptied, after });
  stub.rows = [];
  stub.pictures.delete(`${session}/${id}`);
}
