// The New line (app/src/chat/seen.ts, Transcript.tsx): a conversation opened with replies past the
// highest stored row you saw shows one separator, "New messages", right above the first of them; a
// send drops it. Control: with every row seen there is none. The page keeps what you saw in the
// browser (barkbot.seen.<conversation id>); open() clears it, so a reload here keeps the stored seq.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section, after timeRows).
export async function newLine({ check, precondition, ev, open, reload, base, until, wait, stub, page }) {
  const rows = () => ev(() => [...document.querySelectorAll('.transcript .column > *')].map((e) =>
    e.classList.contains('new-line') ? `new ${e.getAttribute('role')} ${e.getAttribute('aria-label')}` : e.querySelector('.bubble') ? `${e.querySelector('.bubble').dataset.role} ${e.querySelector('.bubble-text')?.innerText.trim()}` : null).filter(Boolean));
  const kept = () => ev(() => { try { return Object.keys(localStorage).filter((k) => k.startsWith('barkbot.seen.')).map((k) => [k, localStorage.getItem(k)]); } catch { return []; } });
  const store = (k, v) => ev((k, v) => localStorage.setItem(k, v), k, v);
  const at = (seq, role, text, s) => ({ seq, role, source_markdown: text, inserted_at: `2026-11-15T10:00:${s}Z` });
  stub.rows = [at(1, 'user', 'what changed', '00'), at(2, 'assistant', 'an old reply', '05'), at(3, 'assistant', 'a new reply', '10'), at(4, 'assistant', 'a newer reply', '15')];
  const four = async () => {
    await until(async () => (await rows()).filter((x) => !x.startsWith('new')).length >= 4, 30000, 'the stored rows').catch(() => {});
    await wait(500);
    return rows();
  };
  await open(`${base}/`);
  let r = await four();
  const k = await kept();
  precondition('the live page shows the four stored rows and keeps seq 4 as seen for its one conversation', r.filter((x) => !x.startsWith('new')).length === 4 && k.length === 1 && k[0][1] === '4', { r, k });
  const KEY = k[0][0];
  await store(KEY, '2');
  await reload();
  r = await four();
  const news = r.filter((x) => x.startsWith('new'));
  const shown = r;
  // A send now: the line goes.
  await ev(() => document.querySelector('.prompt').focus());
  await page.send('Input.insertText', { text: 'thanks' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await until(async () => (await rows()).includes('user thanks'), 8000, 'our message').catch(() => {});
  await wait(200);
  const after = await rows();
  // Control: every row seen.
  await store(KEY, '4');
  await reload();
  const all = await four();
  check('with seen seq 2 stored for the conversation and rows 1..4, the page shows one New separator directly above row 3; after a send it is gone; with seen seq 4 there is none',
    news.length === 1 && news[0] === 'new separator New messages' && shown[shown.indexOf(news[0]) + 1] === 'assistant a new reply' && shown[shown.indexOf(news[0]) - 1] === 'assistant an old reply' &&
    after.includes('user thanks') && !after.some((x) => x.startsWith('new')) &&
    all.filter((x) => !x.startsWith('new')).length === 4 && !all.some((x) => x.startsWith('new')), { shown, after, all });
  stub.rows = [];
}
