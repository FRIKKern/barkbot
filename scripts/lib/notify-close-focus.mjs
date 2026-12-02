// A reply notification shown while the page stays visible but its window lacks focus (BarkBot behind
// another app) closes once the window takes the focus back, as one shown on a hidden tab closes when
// the tab is shown again (app/src/chat/notify.ts). Control: it stays open while the window still lacks
// focus. A stub Notification (granted) that records close(), document.hidden false and
// document.hasFocus (read from window.__focused) go in before the page loads. Run inside the
// stand-in's open conversation (behaviour.mjs, after replyNotify).
const FAKE = `window.__notes = []; window.__focused = true;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  document.hasFocus = () => window.__focused;
  class Note {
    constructor(title, o = {}) {
      for (const r of window.__notes) if (o.tag && r.tag === o.tag) r.closed = true;
      this.rec = { title, body: o.body ?? null, tag: o.tag ?? null, closed: false };
      window.__notes.push(this.rec);
    }
    close() { this.rec.closed = true; }
  }
  Note.permission = 'granted'; Note.requestPermission = () => Promise.resolve('granted');
  Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });`;
const textItem = { native: { params: { item: { type: 'text' } } } };

export async function notifyCloseFocus({ check, precondition, ev, open, base, until, wait, stub, say, page }) {
  const replies = () => ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length);
  const notes = () => ev(() => window.__notes ?? null);

  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a long task' }, { seq: 2, role: 'assistant', source_markdown: 'an earlier reply' }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await until(async () => (await replies()) === 1, 8000, 'the stored reply').catch(() => {});
  precondition('a visible page with the stub Notification shows the stored reply', (await replies()) === 1 && Array.isArray(await notes()));

  // Behind another app: the window lacks focus, a reply lands, one notification opens.
  await ev(() => { window.__focused = false; window.__notes = []; });
  say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: 'Done behind.' } }); say('item_completed', textItem); say('turn_completed');
  await until(async () => (await replies()) === 2, 5000, 'the stand-in reply').catch(() => {});
  await wait(300);
  const shown = await notes();
  precondition('a reply on a visible page whose window lacks focus opens one notification', shown?.length === 1 && shown[0].body === 'Done behind.' && !shown[0].closed, { shown });

  // Control: still without focus, a while later, the notification stays open.
  await wait(500);
  const away = await notes();
  check('control: a reply notification stays open while the window still lacks focus', away?.length === 1 && away[0].closed === false, { away });

  // The window takes the focus back (no visibilitychange: the page was visible all along).
  await ev(() => { window.__focused = true; window.dispatchEvent(new Event('focus')); });
  await wait(100);
  const back = await notes();
  check('a reply notification shown while the window lacked focus is closed once the window takes the focus', back?.length === 1 && back[0].closed === true, { back });

  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  stub.rows = [];
}
