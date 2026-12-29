// Done can finish after Back to chat. Hold the real PNG, then deliver it at a precisely
// observed point in the pick, without replacing the viewer, editor or file reader.
import { drawingRow } from './markup-full.mjs';

export async function markupOtherBot({ check, precondition, ev, open, base, until, stub, click, page, rec, session, tileOf, host, ada, bo, sa, sb }) {
  const was = { prefs: stub.prefs, sessions: stub.sessions, rowsBy: stub.rowsBy, holdHosts: stub.holdHosts };
  const row = await drawingRow(ev, stub, sa);
  const box = () => ev(() => ({
    bot: document.querySelector('.convo > .composer-wrap:not(.composer-opening) .prompt')?.dataset.bot,
    log: !!document.querySelector('.convo [role=log]'),
    chips: [...document.querySelectorAll('.convo .composer-attachments [role=listitem]')].map((c) => c.getAttribute('aria-label')),
    reading: !!document.querySelector('.convo [data-read=reading]'),
    note: document.querySelector('.convo .composer-refused')?.textContent,
    stayed: !!window.__beforeCopy && document.activeElement === window.__beforeCopy,
  }));
  const ready = (id) => until(async () => { const b = await box(); return b.bot === id && b.log; }, 10000, 'the requested editor and log');
  const pick = async (name) => {
    const at = await tileOf(name);
    precondition(`${name} in the rail`, !!at, { at });
    await click(...at);
  };
  const mark = async () => {
    await until(() => ev(() => !!document.querySelector('.turn-attached .tile-open')), 10000, 'the stored tile');
    await ev(() => document.querySelector('.turn-attached .tile-open').click());
    await until(() => ev(() => document.querySelector('.viewer-stage img')?.naturalWidth === 160), 5000, 'the plan');
    await ev(() => document.querySelector('.viewer [aria-label="Mark up image"]').click());
    await until(() => ev(() => document.querySelector('.markup-canvas')?.getBoundingClientRect().width > 0), 5000, 'the drawing surface');
  };
  const ink = () => ev(() => {
    const c = document.querySelector('.markup-canvas');
    const undo = [...document.querySelectorAll('.markup-tools button')].find((b) => b.textContent === 'Undo');
    return { image: c.toDataURL(), undo: !!undo && !undo.disabled && undo.getAttribute('aria-disabled') !== 'true' };
  });
  const release = () => ev(async () => {
    const field = document.querySelector('.who-name');
    field.focus();
    window.__beforeCopy = field;
    window.__giveCopy();
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok())));
  });
  try {
    stub.sessions = [session(sa), session(sb)];
    stub.prefs = new Map([['barkbot.bots', { ids: [ada, bo] }], [`barkbot.bot.${ada}`, rec('Ada', host, sa)], [`barkbot.bot.${bo}`, rec('Bo', host, sb)]]);
    stub.rowsBy = new Map([[sa, [row]], [sb, []]]);
    for (const when of ['at Bo', 'loading Bo', 'still at Ada']) {
      await open(`${base}/?bot=${ada}`);
      await ready(ada);
      await mark();
      const blank = await ink();
      const [x, y, w] = await ev(() => { const r = document.querySelector('.markup-canvas').getBoundingClientRect(); return [r.left, r.top + r.height / 2, r.width]; });
      const drag = (type, part) => page.send('Input.dispatchMouseEvent', { type, x: x + w * part, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
      await drag('mousePressed', 0.2); await drag('mouseMoved', 0.8); await drag('mouseReleased', 0.8);
      const drawn = await ink();
      precondition('a fresh stroke with Undo enabled', drawn.undo && drawn.image !== blank.image, { when });
      let resume;
      try {
        await ev(() => {
          const real = HTMLCanvasElement.prototype.toBlob;
          window.__restoreBlob = () => { HTMLCanvasElement.prototype.toBlob = real; };
          HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
            window.__restoreBlob();
            return real.call(this, (blob) => { if (blob) window.__giveCopy = () => callback(blob); }, ...args);
          };
          [...document.querySelectorAll('.markup-tools button')].find((b) => b.textContent === 'Done').click();
        });
        await until(() => ev(() => !!window.__giveCopy), 15000, 'the PNG held at Done');
        await ev(() => document.querySelector('.viewer [aria-label="Back to chat"]').click());
        await until(() => ev(() => !document.querySelector('.viewer')), 3000, 'back to chat');
        if (when === 'still at Ada') {
          await release();
          await until(async () => { const b = await box(); return b.chips.length && !b.reading; }, 5000, 'one finished copy').catch(() => {});
          const b = await box();
          check('Back to chat without leaving Ada still adds one marked copy', b.bot === ada && !b.reading && b.chips.join() === 'plan marked.png', b);
          continue;
        }
        const n = stub.hostReads;
        if (when === 'loading Bo') stub.holdHosts = new Promise((ok) => { resume = ok; });
        await pick('Bo');
        if (resume) {
          await until(async () => stub.hostReads > n && await ev((id) => document.querySelector('.who-name')?.value === 'Bo' && document.querySelector('.convo > .composer-wrap:not(.composer-opening) .prompt')?.dataset.bot === id, ada), 5000, 'Bo loading with Ada leaving');
          await release();
          const leaving = await box();
          check('the departing box takes no copy', leaving.bot === ada && !leaving.chips.length && !leaving.reading, leaving);
          stub.holdHosts = null; resume();
        }
        await ready(bo);
        if (!resume) await release();
        const there = await box();
        await pick('Ada'); await ready(ada);
        const back = await box();
        await mark();
        const again = await ink();
        check(`${when}: no chip on either bot, no message or focus change at Bo, the same stroke editable at Ada`,
          !there.chips.length && !there.reading && !there.note && (when !== 'at Bo' || there.stayed) && !back.chips.length && !back.reading && again.undo && again.image === drawn.image,
          { there, back, undo: again.undo, sameInk: again.image === drawn.image });
        await ev(() => document.querySelector('.viewer [aria-label="Back to chat"]').click());
      } finally {
        stub.holdHosts = null; resume?.();
        await ev(() => window.__restoreBlob?.());
      }
    }
  } finally {
    Object.assign(stub, was);
    stub.pictures.delete(`${sa}/${row.attachments[0].id}`);
  }
}
