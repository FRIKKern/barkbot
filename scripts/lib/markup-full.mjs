// Mark up's Done on a message already holding four (MarkUp.tsx, Viewer.tsx, Composer.tsx): four 120x80
// pictures dropped on the conversation wait in the composer; a press on the first opens the viewer on
// it, Mark up, a drag, Done. The viewer stays open in mark-up, a line says the message holds four,
// Undo is still enabled and four still wait. Control: one taken out, three wait; the same picture,
// Mark up, a drag, Done: the viewer closes and a fourth chip "full-1 marked.png" waits. Before, Done
// closed the viewer and let the strokes go, then the composer refused the copy: the drawing was lost.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after markupNoZoom).
import { createHash } from 'node:crypto';

const NAMES = ['full-1.png', 'full-2.png', 'full-3.png', 'full-4.png'];

// A stored picture large enough for a real drag. Its address stays the same on returning to this bot.
export async function drawingRow(ev, stub, session) {
  const data = await ev(() => {
    const c = document.createElement('canvas');
    c.width = 160; c.height = 100;
    const g = c.getContext('2d');
    g.fillStyle = 'white'; g.fillRect(0, 0, c.width, c.height);
    return c.toDataURL().split(',')[1];
  });
  const png = Buffer.from(data, 'base64'), id = createHash('sha256').update(png).digest('hex');
  stub.pictures.set(`${session}/${id}`, { data, media_type: 'image/png' });
  return { seq: 1, role: 'user', source_markdown: 'old plan', attachments: [{ id, name: 'plan.png', media_type: 'image/png', byte_size: png.length, url: `/v1/chat/sessions/${session}/attachments/${id}` }] };
}

/** What the viewer shows once Done has its answer: the line, the viewer gone, or Done to press again. The browser makes the
 *  copy when it has time, on a busy Mac more than 3 s after the press. Until then Done is off and there is no line, which says nothing yet. */
export async function afterDone(seen, until) {
  let s = null, busy = false;
  await until(async () => {
    s = await seen();
    busy ||= !!s.done?.disabled;
    return !s.open || !!s.said || (busy && s.done?.disabled === false);
  }, 15000, 'Done to have its answer').catch(() => {});
  return s;
}

export async function markupFull({ check, precondition, ev, open, base, until, stub, click, page }) {
  const button = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const chips = () => ev(() => [...document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')));
  const back = () => ev(() => document.querySelector('[role=dialog].viewer [aria-label="Back to chat"]')?.click());
  const clear = () => ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click()));
  try {
    stub.rows = [];
    await open(`${base}/`);
    await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer') && !!document.querySelector('.convo [role=log]')), 15000, 'the composer and transcript').catch(() => {});
    await clear();
    // Four 120x80 pictures, each its own shade, drawn in the page and dropped on the transcript.
    await ev(async (names) => {
      const dt = new DataTransfer();
      for (const [i, n] of names.entries()) {
        const c = document.createElement('canvas');
        c.width = 120; c.height = 80;
        const g = c.getContext('2d');
        g.fillStyle = `rgb(255, 255, ${255 - i * 20})`;
        g.fillRect(0, 0, 120, 80);
        const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
        dt.items.add(new File([blob], n, { type: 'image/png' }));
      }
      document.querySelector('.convo [role=log]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    }, NAMES);
    await until(async () => (await chips()).length === 4, 5000, 'the four dropped pictures').catch(() => {});
    const four = await chips();
    precondition('four dropped pictures wait in the composer', four.join() === NAMES.join(), { four });

    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      const mid = (el) => { const r = el?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; };
      const canvas = d?.querySelector('.markup-canvas');
      const r = canvas?.getBoundingClientRect();
      const img = d?.querySelector('.viewer-stage img');
      const word = (w) => { const b = [...(d?.querySelectorAll('.markup-tools button') ?? [])].find((x) => x.textContent === w); return b ? { at: mid(b), disabled: b.disabled ? 'and drops the focus' : b.getAttribute('aria-disabled') === 'true' } : null; };
      return {
        open: !!d,
        loaded: !!img && img.complete && img.naturalWidth > 0,
        caption: d?.querySelector('.viewer-caption')?.textContent ?? null,
        mark: mid(d?.querySelector('[aria-label="Mark up image"]')),
        canvas: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
        undo: word('Undo'),
        done: word('Done'),
        said: d?.querySelector('.markup-said')?.textContent ?? null,
        focus: document.activeElement?.closest('.markup-tools') ? document.activeElement.textContent : null,
      };
    });
    // Open the first waiting picture, Mark up, drag across it.
    const markFirst = async (selector = '.convo > .composer-wrap .attach-pic:not([data-read=reading]) .attach-pic-open') => {
      const at = await ev((q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, selector);
      if (!at) return null;
      await click(...at);
      await until(async () => (await seen()).loaded, 5000, 'the picture').catch(() => {});
      const s = await seen();
      if (!s.mark) return s;
      await click(...s.mark);
      await until(async () => !!(await seen()).canvas, 3000, 'the mark-up canvas').catch(() => {});
      const c = (await seen()).canvas;
      if (!c) return seen();
      const y = c.y + c.h / 2;
      await button('mouseMoved', c.x + c.w * 0.2, y);
      await button('mousePressed', c.x + c.w * 0.2, y);
      for (let i = 1; i <= 10; i++) await button('mouseMoved', c.x + c.w * (0.2 + 0.06 * i), y);
      await button('mouseReleased', c.x + c.w * 0.8, y);
      return seen();
    };

    const drawn = await markFirst();
    precondition('the viewer opens on the first waiting picture; Mark up and a drag enable Done',
      drawn?.open && drawn.caption === `${NAMES[0]} · 1 / 4` && !!drawn.canvas && drawn.done?.disabled === false, { drawn });
    await click(...drawn.done.at);
    const full = await afterDone(seen, until);
    const still = await chips();
    check('four waiting, Done on a marked picture: the viewer stays in mark-up, a line says the message holds four, Undo is still enabled, Done has the focus and four still wait (before, the viewer closed and the drawing was lost)',
      full.open && !!full.canvas && /holds four/.test(full.said ?? '') && full.undo?.disabled === false && full.focus === 'Done' && still.join() === NAMES.join(), { full, still });

    // Enter held on Done, which has the focus: one copy for the press, none for its repeats. A repeat comes only when Done has answered, as one
    // that finds it at work makes no copy anyway. Control: let go and pressed again, it makes one more.
    await ev(() => { const real = HTMLCanvasElement.prototype.toBlob; window.__copies = { n: 0, back: () => { HTMLCanvasElement.prototype.toBlob = real; } }; HTMLCanvasElement.prototype.toBlob = function (...a) { window.__copies.n++; return real.apply(this, a); }; });
    const enter = (type, autoRepeat = false) => page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' && { text: '\r', autoRepeat }) });
    const copies = () => ev(() => window.__copies.n);
    const answered = () => until(async () => { const s = await seen(); return s.done?.disabled === false && !!s.said; }, 15000, 'Done to have its answer').catch(() => {});
    await enter('keyDown'); await answered();
    const held = { first: await copies() };
    for (let i = 0; i < 4; i++) { await enter('keyDown', true); await answered(); }
    await enter('keyUp'); held.repeats = await copies();
    await enter('keyDown'); await enter('keyUp'); await answered();
    Object.assign(held, { again: await copies(), focus: (await seen()).focus });
    await ev(() => window.__copies.back());
    check('Enter held on Done with a full message makes one copy, not one at each repeat, and Done keeps the focus (control: let go and pressed again, it makes one more)',
      held.first === 1 && held.repeats === 1 && held.again === 2 && held.focus === 'Done', { held });

    // Control: one taken out, three wait; Done closes the viewer and the copy waits as the fourth.
    await back();
    await until(async () => !(await seen()).open, 3000, 'the viewer to close').catch(() => {});
    await ev(() => [...document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove')].at(-1)?.click());
    await until(async () => (await chips()).length === 3, 3000, 'three to wait').catch(() => {});
    const three = await chips();
    precondition('one taken out, three wait', three.join() === NAMES.slice(0, 3).join(), { three });
    const again = await markFirst();
    precondition('the first waiting picture in mark-up again, Done enabled', again?.open && again.done?.disabled === false, { again });
    await click(...again.done.at);
    await until(async () => !(await seen()).open && (await chips()).length === 4, 15000, 'the copy to wait').catch(() => {});
    const after = await seen();
    const taken = await chips();
    check('control: with three waiting, Done closes the viewer and a fourth chip "full-1 marked.png" waits',
      !after.open && taken.join() === [...NAMES.slice(0, 3), 'full-1 marked.png'].join(), { after, taken });

    const sid = stub.streams.at(-1).sid;
    const park = async (words) => {
      await ev(() => document.querySelector('.convo .prompt').focus());
      await page.send('Input.insertText', { text: words });
      for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      await until(() => ev((t) => [...document.querySelectorAll('.bubble-user .bubble-text')].some((b) => b.textContent === t), words), 3000, 'the parked message');
    };
    for (const how of ['paste', 'drop']) {
      const s = stub.sent.length;
      stub.slow.add(sid);
      try {
        await open(`${base}/`);
        await park(how);
        await ev(async (how) => {
          const dt = new DataTransfer(), paste = how === 'paste';
          const screen = await new Promise((ok) => document.createElement('canvas').toBlob(ok));
          dt.items.add(paste ? new File([screen], 'screen.png', { type: 'image/png' }) : new File(['note'], 'note.txt', { type: 'text/plain' }));
          const event = { bubbles: true, cancelable: true };
          document.querySelector('.convo .prompt').dispatchEvent(paste ? new ClipboardEvent('paste', { ...event, clipboardData: dt }) : new DragEvent('drop', { ...event, dataTransfer: dt }));
        }, how);
        const note = () => ev(() => document.querySelector('.convo .composer-refused [role=alert]')?.innerText);
        await until(note, 2000, 'why the file did not wait').catch(() => {});
        const line = await note();
        check(`a ${how} while opening says the file was not added and can be tried again`,
          /file was not added.*Try again/.test(line) && stub.sent.length === s && !await ev(() => !!document.querySelector('.convo .composer-attachments')), { line });
      } finally { stub.slow.delete(sid); }
      await until(() => stub.sent.length > s, 8000, 'the parked message to go');
      await until(() => ev(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))), 5000, 'the send answered');
      const sent = stub.sent.slice(s);
      check('the original message goes alone', sent.length === 1 && sent[0].content === how && !sent[0].attachments?.length, { sent });
    }

    const row = await drawingRow(ev, stub, sid);
    stub.rows = [row];
    try {
      await open(`${base}/`);
      await until(() => ev(() => !!document.querySelector('.turn-attached .tile-open')), 10000, 'the earlier picture');
      const s = stub.sent.length;
      stub.slow.add(sid);
      stub.streams.filter((r) => r.sid === sid).forEach((r) => r.destroy());
      await until(() => ev(() => /Reconnecting/.test(document.querySelector('.chat-error')?.textContent)), 8000, 'the stream down');
      await park('please wait');
      const ink = await markFirst('.turn-attached .tile-open');
      precondition('a drawing and a parked send', ink?.done?.disabled === false && stub.sent.length === s, { ink });
      await click(...ink.done.at);
      const refused = await afterDone(seen, until);
      const kept = refused.open && refused.undo?.disabled === false && refused.focus === 'Done' && /not ready.*Try Done again/.test(refused.said) && !await ev(() => !!document.querySelector('.composer-attachments'));
      check('Done while reconnecting leaves the drawing editable with a reason and no chip', kept, { refused });
      stub.slow.delete(sid);
      await until(() => stub.sent.length > s, 10000, 'the original send');
      if (kept) {
        await until(() => ev(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))), 5000, 'the send answered');
        await click(...refused.done.at);
        await until(async () => !(await seen()).open && (await chips()).length === 1, 15000, 'the same drawing accepted once');
      }
      const copies = await chips(), sent = stub.sent.slice(s);
      console.log('  Drawing before reconnect and after one more Done', { refused, copies, sent });
      check('one more Done after reconnect adds just the marked copy, never a second send',
        kept && copies.join() === 'plan marked.png' && sent.length === 1 && sent[0].content === 'please wait' && !sent[0].attachments?.length, { copies, sent });
    } finally {
      stub.slow.delete(sid);
      stub.pictures.delete(`${sid}/${row.attachments[0].id}`);
      stub.rows = [];
    }
  } finally {
    await back().catch(() => {});
    await clear().catch(() => {});
  }
}
