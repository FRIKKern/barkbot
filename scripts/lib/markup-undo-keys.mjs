// Mark up's keys (MarkUp.tsx): a stored message with one 120x80 white picture; Mark up, two drags
// across it. Command+Z (Ctrl+Z off a Mac) leaves the canvas exactly as it was after the first stroke and
// enables Redo; Shift+Command+Z gives back the two-stroke canvas and Redo goes disabled. A new stroke
// after an undo leaves Redo disabled. Undo and Redo pressed with Enter till nothing is left keep the focus, and in forced
// colours the one that is off is the system's grey. Control: Escape still only leaves Mark up, the viewer stays open on
// the picture. Before, the keys did nothing while marking and an undone stroke could not come back.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after viewerMarkup).
import { createHash } from 'node:crypto';

const NAME = 'undo.png';

export async function markupUndoKeys({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const id = createHash('sha256').update(`markup undo keys ${NAME}`).digest('hex');
  const button = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  try {
    stub.rows = [];
    await open(`${base}/`);
    const data = await ev(() => { const c = document.createElement('canvas'); c.width = 120; c.height = 80; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 120, 80); return c.toDataURL('image/png').split(',')[1]; });
    const bytes = Buffer.from(data, 'base64');
    stub.pictures.set(`${session}/${id}`, { data, media_type: 'image/png' });
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a picture to mark up twice', attachments: [{ id, media_type: 'image/png', byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAME }] }];
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile').catch(() => {});
    const at = await tile();
    precondition('the stored row with one picture shows its tile', !!at, { at });
    await click(...at);
    // The canvas's pixels as a PNG, and how many of them are painted.
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      const mid = (el) => { const r = el?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; };
      const canvas = d?.querySelector('.markup-canvas');
      const r = canvas?.getBoundingClientRect();
      const img = d?.querySelector('.viewer-stage img');
      const word = (w) => { const b = [...(d?.querySelectorAll('.markup-tools button') ?? [])].find((x) => x.textContent === w); return b ? { at: mid(b), disabled: b.disabled || b.getAttribute('aria-disabled') === 'true' } : null; };
      let painted = null;
      if (canvas) { const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; painted = 0; for (let k = 3; k < px.length; k += 4) if (px[k]) painted++; }
      return {
        open: !!d,
        loaded: !!img && img.complete && img.naturalWidth > 0,
        caption: d?.querySelector('.viewer-caption')?.textContent ?? null,
        mark: mid(d?.querySelector('[aria-label="Mark up image"]')),
        canvas: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
        pixels: canvas ? canvas.toDataURL('image/png') : null,
        painted,
        undo: word('Undo'),
        redo: word('Redo'),
      };
    });
    await until(async () => (await seen()).loaded, 5000, 'the picture').catch(() => {});
    const start = await seen();
    precondition('the viewer is open on the loaded picture with Mark up', start.open && start.loaded && !!start.mark && start.caption === `${NAME} · 1 / 1`, { start: { ...start, pixels: undefined } });

    await click(...start.mark);
    await until(async () => !!(await seen()).canvas, 3000, 'the mark-up canvas').catch(() => {});
    const c = (await seen()).canvas;
    precondition('Mark up lays its canvas over the picture', !!c && c.w > 0, { c });
    const drag = async (fy) => {
      const y = c.y + c.h * fy;
      await button('mouseMoved', c.x + c.w * 0.2, y);
      await button('mousePressed', c.x + c.w * 0.2, y);
      for (let i = 1; i <= 10; i++) await button('mouseMoved', c.x + c.w * (0.2 + 0.06 * i), y);
      await button('mouseReleased', c.x + c.w * 0.8, y);
    };
    const mac = await ev(() => /Mac|iPhone|iPad/.test(navigator.platform));
    const z = async (shift) => {
      const modifiers = (mac ? 4 : 2) | (shift ? 8 : 0), k = shift ? 'Z' : 'z';
      await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers });
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers });
    };
    const strip = (s) => ({ ...s, pixels: s.pixels?.length ?? null });

    await drag(0.3);
    const one = await seen();
    await drag(0.7);
    const two = await seen();
    precondition('two drags paint two strokes: each adds painted pixels, Redo is there and disabled',
      one.painted > 0 && two.painted > one.painted && two.pixels !== one.pixels && two.redo?.disabled === true, { one: strip(one), two: strip(two) });

    await z(false);
    await until(async () => (await seen()).pixels === one.pixels, 3000, 'the one-stroke canvas').catch(() => {});
    const undone = await seen();
    await z(true);
    await until(async () => (await seen()).pixels === two.pixels, 3000, 'the two-stroke canvas').catch(() => {});
    const redone = await seen();
    check(`${mac ? 'Command' : 'Ctrl'}+Z in Mark up leaves the canvas pixels as after the first stroke and enables Redo; Shift+${mac ? 'Command' : 'Ctrl'}+Z gives back the two-stroke pixels and Redo goes disabled (the keys did nothing before)`,
      undone.pixels === one.pixels && undone.redo?.disabled === false && undone.undo?.disabled === false && undone.open
        && redone.pixels === two.pixels && redone.redo?.disabled === true && redone.open && redone.caption === `${NAME} · 1 / 1`,
      { undone: strip(undone), redone: strip(redone) });

    await z(false);
    await until(async () => (await seen()).redo?.disabled === false, 3000, 'Redo to enable').catch(() => {});
    await drag(0.5);
    const fresh = await seen();
    check('a new stroke after an undo leaves nothing to redo: Redo is disabled', fresh.redo?.disabled === true && fresh.painted > one.painted, { fresh: strip(fresh) });

    // Forced colours, while Undo is on and Redo is off: the word that is off is the system's grey, the other is not.
    const inks = () => ev(() => {
      const probe = document.createElement('span'); probe.style.cssText = 'forced-color-adjust: none; color: GrayText'; document.body.append(probe);
      const grey = getComputedStyle(probe).color; probe.remove();
      const of = (w) => getComputedStyle([...document.querySelectorAll('.viewer .markup-word')].find((b) => b.textContent === w)).color;
      return { forced: matchMedia('(forced-colors: active)').matches, grey, undo: of('Undo'), redo: of('Redo') };
    });
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'forced-colors', value: 'active' }] });
    await until(async () => (await inks()).forced, 3000, 'forced colours').catch(() => {});
    const forced = await inks();
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [] });
    check('forced colours: Redo, which is off, is the system\'s grey, and Undo, which is on, is not', forced.forced && forced.redo === forced.grey && forced.undo !== forced.grey, forced);

    // Two strokes stand. Three presses of Enter on Undo, then on Redo: the last of each finds nothing left, and the focus stays where it is.
    const enter = async (w) => {
      await ev((w) => [...document.querySelectorAll('.viewer .markup-word')].find((b) => b.textContent === w)?.focus(), w);
      for (let i = 0; i < 3; i++) await key('Enter');
      return { ...(await seen()), focus: await ev(() => (document.activeElement?.closest('.markup-tools') ? document.activeElement.textContent : null)) };
    };
    const gone = await enter('Undo');
    const again = await enter('Redo');
    check('Enter on Undo till nothing is left, and once more: no ink, Undo off, and Undo still has the focus; the same on Redo gives both strokes back (before, each dropped the focus to the page as it turned off)',
      gone.painted === 0 && gone.undo?.disabled === true && gone.redo?.disabled === false && gone.focus === 'Undo'
        && again.pixels === fresh.pixels && again.redo?.disabled === true && again.undo?.disabled === false && again.focus === 'Redo',
      { gone: strip(gone), again: strip(again) });

    await key('Escape');
    await until(async () => !(await seen()).canvas, 3000, 'mark-up to end').catch(() => {});
    const left = await seen();
    check('control: Escape still only leaves Mark up; the viewer stays open on the picture', left.open && !left.canvas && left.caption === `${NAME} · 1 / 1`, { left: strip(left) });
  } finally {
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [] }).catch(() => {});
    await ev(() => document.querySelector('[role=dialog].viewer [aria-label="Back to chat"]')?.click()).catch(() => {});
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
