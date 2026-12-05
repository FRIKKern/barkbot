// The picture viewer's message box follows Settings > General as Prompt does (Viewer.tsx's
// ComposerSettings, provided round Shell by routes/index.tsx): with Send with ⌘↵ on, plain Enter adds
// a line and Command+Enter sends; with Check spelling while typing off the box is not spell checked.
// Before, the box got none of them: Enter sent and spell check stayed on whatever the switches said.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, with the viewer's other rules).
import { createHash } from 'node:crypto';

const NAME = 'settings.png';
const WORDS = 'about these settings';

export async function viewerBoxSettings({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = createHash('sha256').update(`viewer box settings ${NAME}`).digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  const kept = stub.prefs.get('barkbot.settings');
  const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const box = () => ev(() => {
    const d = document.querySelector('[role=dialog].viewer');
    const b = d?.querySelector('.prompt');
    return { open: !!d, has: !!b, text: b?.innerText ?? null, spellcheck: b?.getAttribute('spellcheck') ?? null };
  });
  // A fresh page with the settings given, the viewer opened on the picture and its box focused, the words typed.
  const ready = async (settings) => {
    stub.prefs.set('barkbot.settings', { ...(kept ?? {}), ...settings });
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'one picture', attachments: [{ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAME }] }];
    await open(`${base}/`);
    const tile = () => ev(() => { const t = document.querySelector('.turn-attached .picture-tiles .tile-open'); if (!t) return null; const r = t.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await until(async () => !!(await tile()), 30000, 'the tile').catch(() => {});
    const at = await tile();
    if (at) await click(...at);
    await until(async () => (await box()).has, 3000, 'the viewer box').catch(() => {});
    if (settings.spellCheck === false) await until(async () => (await box()).spellcheck === 'false', 5000, 'the settings to be read').catch(() => {});
    await ev(() => document.querySelector('[role=dialog].viewer .prompt')?.focus());
    await page.send('Input.insertText', { text: WORDS });
    await pause(200);
    return box();
  };

  // Control: Send with ⌘↵ off, spell check on: plain Enter in the viewer's box sends.
  const c = await ready({ sendWithCmdEnter: false, spellCheck: true });
  precondition('the viewer opens on the stored picture with its box holding the words', c.open && c.has && c.text?.trim() === WORDS, { c });
  const c0 = stub.sent.length;
  await key('Enter');
  await until(() => stub.sent.length > c0, 8000, 'the Enter send').catch(() => {});
  await pause(300);
  const control = { sent: stub.sent.slice(c0).map((m) => m.content), before: c, after: await box() };
  check('control: with Send with ⌘↵ off, plain Enter in the viewer\'s box sends its words once, and the box carries no spellcheck="false"', JSON.stringify(control.sent) === JSON.stringify([WORDS]) && c.spellcheck !== 'false', control);

  // Both switches flipped for the account: the box follows them.
  const on = await ready({ sendWithCmdEnter: true, spellCheck: false });
  precondition('the viewer opens again with its box holding the words', on.open && on.has && on.text?.trim() === WORDS, { on });
  check('with Check spelling while typing off, the viewer\'s box is not spell checked (spellcheck="false"; it was on before whatever the switch said)', on.spellcheck === 'false', { on });
  const e0 = stub.sent.length;
  await key('Enter');
  await until(() => stub.sent.length > e0, 1500, 'a send').catch(() => {});
  await pause(300);
  const enter = { sent: stub.sent.length - e0, ...(await box()) };
  check('with Send with ⌘↵ on, plain Enter in the viewer\'s box sends nothing, keeps the words and adds a line, and the viewer stays open (it sent before)', enter.sent === 0 && enter.open && enter.text?.replace(/\n/g, '').trim() === WORDS && /\n/.test(enter.text ?? ''), enter);
  const m0 = stub.sent.length;
  const meta = (type, k, code, vk, modifiers = 4) => page.send('Input.dispatchKeyEvent', { type, key: k, code, modifiers, windowsVirtualKeyCode: vk });
  await meta('rawKeyDown', 'Meta', 'MetaLeft', 91);
  await meta('rawKeyDown', 'Enter', 'Enter', 13);
  await meta('keyUp', 'Enter', 'Enter', 13);
  await meta('keyUp', 'Meta', 'MetaLeft', 91, 0);
  await until(() => stub.sent.length > m0, 8000, 'the Command+Enter send').catch(() => {});
  await pause(300);
  const cmd = { sent: stub.sent.slice(m0).map((m) => m.content), ...(await box()) };
  check('with Send with ⌘↵ on, Command+Enter in the viewer\'s box sends its words once', cmd.sent.length === 1 && cmd.sent[0].trim() === WORDS, cmd);

  if ((await box()).open) await key('Escape');
  if (kept === undefined) stub.prefs.delete('barkbot.settings'); else stub.prefs.set('barkbot.settings', kept);
  stub.rows = [];
  stub.pictures.delete(`${session}/${id}`);
}
