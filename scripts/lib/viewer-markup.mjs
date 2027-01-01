// Mark up in the picture viewer draws on the picture and puts the marked copy in the composer: a
// stored message with one 120x80 white picture; Mark up lays a canvas over it, a drag across it draws
// a stroke, and Done closes the viewer and leaves one waiting picture "mark marked.png" in the
// conversation's composer, a PNG at the picture's own size whose pixels differ from the original.
// Done sends nothing. Control: Escape while marking leaves mark-up only, the viewer stays open on the
// picture. Before, Mark up was drawn only (aria-disabled) and a press did nothing.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after viewerEnds).
import { createHash } from 'node:crypto';

const NAME = 'mark.png';

export async function viewerMarkup({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const id = createHash('sha256').update(`viewer markup ${NAME}`).digest('hex');
  const route = `/api/chat/${session}/attachments/${id}`;
  const button = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const rows = stub.rows, previous = stub.pictures.get(`${session}/${id}`);
  try {
    stub.rows = [];
    await open(`${base}/`);
    const picture = async (id, width, height) => {
      const data = await ev((w, h) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
        return c.toDataURL('image/png').split(',')[1];
      }, width, height);
      stub.pictures.set(`${session}/${id}`, { data, media_type: 'image/png' });
      stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a picture to mark up', attachments: [{ id, media_type: 'image/png', byte_size: Buffer.from(data, 'base64').length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAME }] }];
    };
    await picture(id, 120, 80);
    await open(`${base}/`);
    const sent0 = stub.sent.length, up0 = stub.uploads.length;
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile');
    const at = await tile();
    precondition('the stored row with one picture shows its tile', !!at, { at });
    await click(...at);
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      const mid = (el) => { const r = el?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; };
      const canvas = d?.querySelector('.markup-canvas');
      const r = canvas?.getBoundingClientRect();
      const img = d?.querySelector('.viewer-stage img');
      return {
        open: !!d,
        loaded: !!img && img.complete && img.naturalWidth > 0,
        caption: d?.querySelector('.viewer-caption')?.textContent ?? null,
        mark: mid(d?.querySelector('[aria-label="Mark up image"]')),
        canvas: r ? { x: r.x, y: r.y, w: r.width, h: r.height, natural: [canvas.width, canvas.height] } : null,
        done: d?.querySelector('.markup-tools') ? (() => { const b = [...d.querySelectorAll('.markup-tools button')].find((x) => x.textContent === 'Done'); return { at: mid(b), disabled: b?.disabled ? 'and drops the focus' : b?.getAttribute('aria-disabled') === 'true' }; })() : null,
        waiting: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])')].map((x) => ({ name: x.getAttribute('aria-label'), src: x.querySelector('img')?.getAttribute('src') ?? null })),
      };
    });
    await until(async () => (await seen()).loaded, 5000, 'the picture');
    const start = await seen();
    precondition('the viewer is open on the loaded picture with Mark up', start.open && start.loaded && !!start.mark && start.caption === `${NAME} · 1 / 1`, { start });

    // Control: Escape while marking leaves mark-up only.
    await click(...start.mark);
    await until(async () => (await seen()).canvas?.w > 0, 5000, 'the mark-up canvas');
    const marking = await seen();
    precondition('Done is present and off on the empty canvas', marking.done?.at && marking.done.disabled === true, marking);
    await click(...marking.done.at);
    const pressed = await seen();
    precondition('mark-up is still open before Escape', pressed.open && pressed.canvas && pressed.done?.disabled === true, pressed);
    await key('Escape');
    await until(async () => !(await seen()).canvas, 5000, 'mark-up to end');
    const left = await seen();
    check('control: Mark up lays a canvas of the picture\'s own size (120x80) over it, where Done is off and a press on it does nothing; Escape leaves mark-up and the viewer stays open on the picture',
      !!marking.canvas && marking.canvas.natural.join('x') === '120x80' && marking.canvas.w > 0 && marking.done?.disabled === true
        && pressed.open && !!pressed.canvas && pressed.done?.disabled === true && left.waiting.length === 0
        && left.open && !left.canvas && left.caption === `${NAME} · 1 / 1`, { marking, pressed, left });

    // A drag across the picture, then Done.
    const begin = async (s) => {
      precondition('the loaded picture is not being marked', s.loaded && s.mark && !s.canvas && s.caption === `${NAME} · 1 / 1`, s);
      await click(...s.mark);
      await until(async () => (await seen()).canvas?.w > 0, 5000, 'the mark-up canvas');
      const empty = await seen();
      precondition('Mark up opens again', empty.canvas?.h > 0 && empty.done?.disabled === true, empty);
    };
    const drag = async (fraction = 0.5) => {
      const { canvas: c, done } = await seen();
      precondition('the drag starts on a blank picture', c?.w > 0 && c.h > 0 && done?.disabled === true, { c, done });
      const y = c.y + c.h * fraction;
      await button('mouseMoved', c.x + c.w * 0.2, y);
      await button('mousePressed', c.x + c.w * 0.2, y);
      try {
        for (let i = 1; i <= 10; i++) await button('mouseMoved', c.x + c.w * (0.2 + 0.06 * i), y);
      } finally {
        await button('mouseReleased', c.x + c.w * 0.8, y);
      }
      await until(async () => (await seen()).done?.disabled === false, 5000, 'Done after the stroke');
    };
    await begin(left);
    await drag();
    const drawn = await seen();
    precondition('after the drag Done is enabled', drawn.done && drawn.done.disabled === false, { drawn });
    await click(...drawn.done.at);
    await until(async () => { const s = await seen(); return !s.open && s.waiting.length === 1; }, 10000, 'the marked copy to wait');
    const after = await seen();
    const copy = after.waiting[0];
    const pixels = copy?.src ? await ev(async (a, b) => {
      const load = (s) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('load')); i.src = s; });
      const px = (i) => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
      try {
        const [m, o] = await Promise.all([load(a), load(b)]);
        const pm = px(m), po = px(o);
        let differ = 0;
        if (pm.length === po.length) for (let k = 0; k < pm.length; k += 4) if (pm[k] !== po[k] || pm[k + 1] !== po[k + 1] || pm[k + 2] !== po[k + 2]) differ++;
        return { size: [m.naturalWidth, m.naturalHeight], original: [o.naturalWidth, o.naturalHeight], differ };
      } catch (e) { return { error: e.message }; }
    }, copy.src, route) : null;
    check('Mark up, a drag across the stage and Done close the viewer and leave one waiting picture "mark marked.png", a PNG at the picture\'s own size whose pixels differ from the original; nothing sent (Mark up did nothing before)',
      !after.open && after.waiting.length === 1 && copy.name === 'mark marked.png' && copy.src?.startsWith('data:image/png;base64,')
        && pixels?.size?.join('x') === '120x80' && pixels.original?.join('x') === '120x80' && pixels.differ > 0
        && stub.sent.length === sent0 && stub.uploads.length === up0, { after: { ...after, waiting: after.waiting.map((w) => w.name) }, pixels, sent: stub.sent.length - sent0 });
    precondition('one marked copy to remove', after.waiting.length === 1 && copy.name === 'mark marked.png', { name: copy?.name });
    await ev(() => document.querySelector('.convo > .composer-wrap .attach-pic-remove').click());
    await until(async () => !(await seen()).waiting.length, 5000, 'the marked copy removed');

    // In a short window the tools used to take every press on a small icon.
    const icon = createHash('sha256').update('viewer markup icon').digest('hex');
    const original = stub.rows;
    precondition('the icon belongs to this run', !stub.pictures.has(`${session}/${icon}`), { icon });
    try {
      await picture(icon, 32, 32);
      await open(`${base}/`);
      await until(tile, 30000, 'the icon tile');
      const here = await tile();
      await click(...here);
      await until(async () => (await seen()).loaded, 5000, 'the icon');
      await begin(await seen());
      await drag(0.25);
      await page.send('Emulation.setDeviceMetricsOverride', { width: 640, height: 300, deviceScaleFactor: 1, mobile: false });
      const layout = () => ev(() => {
        const canvas = document.querySelector('.markup-canvas');
        const box = (q) => document.querySelector(q).getBoundingClientRect();
        const c = canvas.getBoundingClientRect(), img = box('.viewer-stage img');
        return {
          aligned: innerHeight === 300 && c.width === 32 && c.height === 32 && canvas.width === 32 && canvas.height === 32
            && ['top', 'left', 'width', 'height'].every((k) => Math.abs(img[k] - c[k]) <= 0.5),
          hit: document.elementFromPoint(c.x + 16, c.y + 16) === canvas,
          edges: [box('.viewer-top').bottom, box('.markup-tools').top, box('.markup-tools').bottom, c.top, c.bottom,
            box('.viewer-caption').top, box('.viewer-caption').bottom, box('.viewer-strip').top],
        };
      });
      await until(async () => (await layout()).aligned, 5000, 'the canvas to follow the icon on resize');
      const short = await layout();
      const clear = short.hit && short.edges.every((y, i, a) => !i || y >= a[i - 1]);
      check('after a resize to 640 by 300 the whole icon is between the pens and caption and takes the pointer', clear, short);
      if (clear) {
        const undo = await ev(() => {
          const r = [...document.querySelectorAll('.markup-word')].find((b) => b.textContent === 'Undo').getBoundingClientRect();
          return [r.x + r.width / 2, r.y + r.height / 2];
        });
        await click(...undo);
        await until(async () => (await seen()).done?.disabled === true, 5000, 'Undo to lift the first stroke');
        await drag();
        await click(...(await seen()).done.at);
        await until(async () => { const s = await seen(); return !s.open && s.waiting.length === 1; }, 10000, 'one marked icon');
        const marked = await ev(async () => {
          const img = document.querySelector('.convo > .composer-wrap .attach-pic img');
          await img.decode();
          const c = document.createElement('canvas'), g = c.getContext('2d');
          g.drawImage(img, 0, 0);
          const pixel = (y) => [...g.getImageData(16, y, 1, 1).data];
          return { size: [img.naturalWidth, img.naturalHeight], undone: pixel(8), drawn: pixel(16) };
        });
        check('Done keeps only the second stroke on the 32px icon after a resize and Undo, without sending it',
          marked.size.join() === '32,32' && marked.undone.join() === '255,255,255,255' && marked.drawn.join() === '255,59,48,255'
            && stub.sent.length === sent0 && stub.uploads.length === up0, { marked });
        await ev(() => document.querySelector('.convo > .composer-wrap .attach-pic-remove').click());
        await until(async () => !(await seen()).waiting.length, 5000, 'the marked icon removed');
      }
    } finally {
      stub.rows = original;
      stub.pictures.delete(`${session}/${icon}`);
      await page.send('Emulation.clearDeviceMetricsOverride');
    }

    // Catch the detached link that savePicture clicks. Count fresh changes to the polite status
    // and to the draft itself, so clearing and putting back the words cannot pass for keeping them.
    const trial = async (ink, text) => {
      await open(`${base}/`);
      await until(tile, 30000, 'the stored tile again');
      const here = await tile();
      precondition('the viewer is closed and the stored tile is ready', here && !(await seen()).open, { here });
      await click(...here);
      await until(async () => (await seen()).loaded, 10000, 'the stored picture again');
      await begin(await seen());
      const sent = stub.sent.length, attempts = stub.keyed.length, uploads = stub.uploads.length;
      const untouched = () => stub.sent.length === sent && stub.keyed.length === attempts && stub.uploads.length === uploads;
      const state = () => ev(() => {
        const d = document.querySelector('.viewer'), c = d?.querySelector('.markup-canvas');
        const prompt = d?.querySelector('.prompt'), line = d?.querySelector('.markup-said');
        const on = (b) => !!b?.getClientRects().length && !b.matches(':disabled, [aria-disabled=true]');
        const tool = (name) => [...(d?.querySelectorAll('.markup-word') ?? [])].find((b) => b.textContent === name);
        const box = (el) => {
          const r = el?.getBoundingClientRect();
          return r && { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
        };
        return {
          picture: box(d?.querySelector('.viewer-stage img')), canvas: box(c),
          words: prompt?.innerText, focused: !!prompt && document.activeElement === prompt,
          send: on(d?.querySelector('[aria-label="Send message"]')), download: on(d?.querySelector('[aria-label="Download media"]')),
          marking: d?.querySelector('[aria-label="Mark up image"]')?.getAttribute('aria-pressed'),
          pixels: c?.toDataURL(), done: on(tool('Done')), undo: on(tool('Undo')), redo: on(tool('Redo')),
          line: line?.innerText, visible: !!line?.getBoundingClientRect().height && getComputedStyle(line).visibility === 'visible',
          status: d?.querySelector('.viewer-said')?.textContent,
          live: [...(d?.querySelectorAll('[role=status], [role=alert], [aria-live]') ?? [])].filter((x) => x.textContent.includes('Press Done')).length,
          ...window.__markPress?.events,
        };
      });
      const blank = await state();
      precondition('empty viewer box and canvas, no refusal yet', blank.words === '' && !blank.send && blank.pixels && !blank.undo && !blank.done && blank.line === '' && blank.status === '', blank);
      await drag();
      const stroke = await state();
      precondition('a fresh stroke before typing', stroke.pixels && stroke.pixels !== blank.pixels && stroke.done && stroke.undo && !stroke.words, stroke);
      await ev(() => document.querySelector('.viewer .prompt').focus());
      precondition('the empty viewer box has focus', (await state()).focused, {});
      if (ink) {
        // Let the initial ResizeObserver delivery pass before changing the height of the panel.
        await ev(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
        const five = 'Look\nat\nthe\nred\nline';
        const originalSize = (s) => s.picture?.width === 120 && s.picture.height === 80;
        const aligned = (s) => originalSize(s) && s.canvas && Object.keys(s.picture).every((k) => Math.abs(s.picture[k] - s.canvas[k]) <= 0.5);
        const before = await state();
        precondition('the stroke covers the original picture with the box empty', before.focused && before.words === '' && !before.send && aligned(before) && before.pixels === stroke.pixels, before);
        const moved = (s) => s.words === five && originalSize(s) && s.picture.top < before.picture.top - 1;
        try {
          await page.send('Input.insertText', { text: five });
          await until(async () => moved(await state()), 5000, 'five lines to move the picture up without resizing it');
          await until(async () => { const s = await state(); return moved(s) && aligned(s); }, 5000, 'the canvas to follow the moved picture within half a pixel');
          const after = await state();
          check('the same stroke follows the picture when five lines move it without resizing it',
            moved(after) && aligned(after) && after.pixels === stroke.pixels && after.undo && after.done && untouched(), { before, after });
        } finally {
          await ev(() => { const p = document.querySelector('.viewer .prompt'); p.focus(); getSelection().selectAllChildren(p); });
          await key('Backspace');
          await until(async () => {
            const s = await state();
            return s.focused && s.words === '' && !s.send && aligned(s) && s.picture.top === before.picture.top;
          }, 5000, 'the empty box and drawing back in their starting places');
        }
      }
      await page.send('Input.insertText', { text });
      await until(async () => { const s = await state(); return s.words === text && s.send; }, 5000, 'the viewer draft');
      const drawnWith = (s) => s.pixels === stroke.pixels && s.undo && s.done && s.words === text && s.send && s.download && s.marking === 'true';
      const typed = await state();
      precondition('the draft and the same stroke, both actions available', drawnWith(typed) && !typed.line && !typed.status && untouched(), typed);
      try {
        await ev(() => {
          const proto = HTMLAnchorElement.prototype, click = proto.click, own = Object.hasOwn(proto, 'click');
          const events = { saved: [], heard: [], edits: 0 };
          const status = document.querySelector('.viewer-said[role=status][aria-live=polite]');
          const speech = new MutationObserver((records) => events.heard.push(...records.map(() => status.textContent.trim())));
          const edits = new MutationObserver(() => events.edits++);
          window.__markPress = { events, restore() {
            speech.disconnect();
            edits.disconnect();
            if (own) proto.click = click;
            else delete proto.click;
          } };
          speech.observe(status, { subtree: true, childList: true, characterData: true });
          edits.observe(document.querySelector('.viewer .prompt'), { subtree: true, childList: true, characterData: true });
          proto.click = function () { if (this.hasAttribute('download')) events.saved.push([this.getAttribute('href'), this.download]); else click.call(this); };
        });
        const press = (name) => ev((label) => document.querySelector(`.viewer button[aria-label="${label}"]`).click(), name);
        const clean = (s) => !s.saved.length && !s.heard.length && !s.edits && untouched();
        if (!ink) {
          const before = await state();
          precondition('one stroke to undo, no action yet', drawnWith(before) && clean(before), before);
          await ev(() => [...document.querySelectorAll('.viewer .markup-word')].find((b) => b.textContent === 'Undo').click());
          await until(async () => (await state()).redo, 5000, 'Redo after undoing the only stroke');
          const undone = await state();
          precondition('Mark up is still on with no ink before Download', undone.marking === 'true' && undone.pixels === blank.pixels && !undone.done && !undone.undo && undone.download && undone.words === text && clean(undone), undone);
          await press('Download media');
          await until(async () => (await state()).saved.length > 0, 5000, 'the original download after Undo');
          const got = await state();
          check('control: with no stroke left Download saves the original once without a warning', JSON.stringify(got.saved) === JSON.stringify([[route, NAME]]) && !got.heard.length && !got.line && !got.status, got);
        } else {
          const line = 'Press Done first to add the marked copy to your message.';
          const refuse = async (action) => {
            const keyboard = action.endsWith('Enter');
            if (keyboard) await ev(() => document.querySelector('.viewer .prompt').focus());
            await ev(() => { window.__markPress.events.heard.length = 0; });
            const before = await state();
            precondition(`${action}: words and stroke intact, no new announcement or action`, drawnWith(before) && clean(before) && (!keyboard || before.focused), before);
            if (action === 'Enter') await key('Enter');
            else if (action === 'Command+Enter') await ev(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true, cancelable: true })));
            else await press(action);
            await until(async () => { const s = await state(); return s.heard.length || s.saved.length || stub.sent.length > sent; }, 15000, `${action} to answer`);
            const s = await state();
            check(`${action} with ink: Done first, said once on this press, words and pixels stay, nothing sent or saved`,
              drawnWith(s) && s.visible && s.line === line && s.live === 1 && s.status !== before.status && s.heard.length === 1 && s.heard[0] === line
                && !s.saved.length && !s.edits && untouched(), { s, sent: stub.sent.slice(sent) });
          };
          await refuse('Download media');
          // On the old page Download failed the check above. Measure Send independently.
          await ev(() => { window.__markPress.events.saved.length = 0; });
          await refuse('Send message');
          await refuse('Send message');
          await refuse('Enter');
          await refuse('Command+Enter');
          const cancel = await state();
          precondition('the drawing and words are still there before leaving Mark up', drawnWith(cancel) && !cancel.edits && !cancel.saved.length && untouched(), cancel);
          await press('Mark up image');
          await until(async () => (await state()).marking === 'false', 5000, 'mark-up to close');
        }
        const ready = await state();
        precondition('Send still has the exact draft and no earlier send or edit', ready.words === text && ready.send && !ready.edits && !ready.line && untouched()
          && (ink ? ready.marking === 'false' && !ready.pixels && !ready.saved.length : ready.marking === 'true' && ready.pixels === blank.pixels && ready.saved.length === 1), ready);
        await press('Send message');
        await until(async () => stub.sent.length > sent && !(await seen()).open, 15000, 'the allowed message and viewer close');
        const messages = stub.sent.slice(sent), final = await state();
        check(`after ${ink ? 'leaving Mark up' : 'Undo with Mark up still on'}, Send posts the original with those words once`,
          messages.length === 1 && messages[0].content === text && JSON.stringify(messages[0].attachments) === JSON.stringify([{ id, name: NAME }])
            && stub.keyed.length === attempts + 1 && stub.uploads.length === uploads && final.saved.length === ready.saved.length, { messages, final });
      } finally {
        await ev(() => { window.__markPress?.restore(); delete window.__markPress; });
      }
    };
    await trial(false, 'What road is this?');
    await trial(true, 'Which road is circled?');
  } finally {
    stub.rows = rows;
    if (previous) stub.pictures.set(`${session}/${id}`, previous);
    else stub.pictures.delete(`${session}/${id}`);
  }
}
