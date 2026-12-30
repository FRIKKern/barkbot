// Mark up keeps the drawing by picture (MarkUp.tsx): a stored message with two 120x80 light pictures;
// Mark up on the first, two drags across it, Escape. Pressing Mark up again on the same picture finds
// the strokes still there: Undo is enabled and the canvas has the same ink pixels. Control: Escape,
// Right to the second picture, Mark up opens blank (Undo disabled, no ink). Before, leaving mark-up
// threw the strokes away and Mark up always opened blank.
// On that second picture two fingers then draw at once: two lines, and nothing between them.
// Back on the first, let Done finish after Escape, once without edits and once after replacing a stroke.
// Then hold two presses across Back. The reopened editor must get its answer even if the first copy lands first.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after markupUndoKeys).
import { createHash } from 'node:crypto';

const NAMES = ['kept-a.png', 'kept-b.png'];

export async function markupKept({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const ids = NAMES.map((n) => createHash('sha256').update(`markup kept ${n}`).digest('hex'));
  const rows = stub.rows, pictures = ids.map((id) => stub.pictures.get(`${session}/${id}`));
  const marked = 'kept-a marked.png', fillers = ['kept-1.png', 'kept-2.png', 'kept-3.png'];
  const removeCopies = () => ev((names) => {
    document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => {
      if (names.includes(b.closest('[role=listitem]').getAttribute('aria-label'))) b.click();
    });
  }, [marked, ...fillers]);
  const button = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  try {
    stub.rows = [];
    await open(`${base}/`);
    const [a, b, ...fills] = await ev(() => ['#fff', '#eee', '#faa', '#afa', '#aaf'].map((colour) => {
      const c = document.createElement('canvas');
      c.width = 120; c.height = 80;
      const g = c.getContext('2d');
      g.fillStyle = colour;
      g.fillRect(0, 0, 120, 80);
      return c.toDataURL('image/png').split(',')[1];
    }));
    const data = [a, b];
    precondition('each picture has its own PNG', new Set([...data, ...fills]).size === 5, {});
    ids.forEach((id, i) => stub.pictures.set(`${session}/${id}`, { data: data[i], media_type: 'image/png' }));
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'two pictures to mark up', attachments: ids.map((id, i) => ({ id, media_type: 'image/png', byte_size: Buffer.byteLength(data[i], 'base64'), url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAMES[i] })) }];
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    const openFirst = async () => {
      await until(tile, 30000, 'the tile');
      const at = await tile();
      precondition('the stored row with two pictures shows its first tile', !!at && !(await seen()).open, { at });
      await click(...at);
      await until(async () => (await seen()).loaded, 15000, 'the picture');
    };
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      const mid = (el) => { const r = el?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; };
      const canvas = d?.querySelector('.markup-canvas');
      const r = canvas?.getBoundingClientRect();
      const img = d?.querySelector('.viewer-stage img');
      const word = (w) => { const b = [...(d?.querySelectorAll('.markup-tools button') ?? [])].find((x) => x.textContent === w); return b ? { at: mid(b), disabled: b.disabled ? 'and drops the focus' : b.getAttribute('aria-disabled') === 'true' } : null; };
      let painted = null;
      if (canvas) { const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; painted = 0; for (let k = 3; k < px.length; k += 4) if (px[k]) painted++; }
      return {
        open: !!d,
        loaded: !!img && img.complete && img.naturalWidth > 0,
        caption: d?.querySelector('.viewer-caption')?.textContent ?? null,
        mark: mid(d?.querySelector('[aria-label="Mark up image"]')),
        back: mid(d?.querySelector('[aria-label="Back to chat"]')),
        said: d?.querySelector('.markup-said')?.textContent ?? null,
        canvas: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
        pixels: canvas ? canvas.toDataURL('image/png') : null,
        painted,
        undo: word('Undo'),
        done: word('Done'),
        chips: [...document.querySelectorAll('.convo > .composer-wrap .composer-attachments [role=listitem]')].map((x) => x.getAttribute('aria-label')),
        reading: !!document.querySelector('.convo > .composer-wrap [data-read=reading]'),
      };
    });
    const strip = (s) => ({ ...s, pixels: s.pixels?.length ?? null });
    await openFirst();
    const start = await seen();
    precondition('the viewer is open on the first loaded picture with Mark up', start.open && start.loaded && !!start.mark && start.caption === `${NAMES[0]} · 1 / 2`, { start: strip(start) });

    const markOn = async () => {
      const before = await seen();
      precondition('a loaded picture outside mark-up', before.loaded && before.mark && !before.canvas, strip(before));
      await click(...before.mark);
      await until(async () => (await seen()).canvas?.w > 0, 15000, 'the mark-up canvas');
      return seen();
    };
    const leave = async () => {
      const before = await seen();
      precondition('Escape starts in mark-up', !!before.canvas, strip(before));
      await key('Escape');
      await until(async () => { const s = await seen(); return s.open && !s.canvas; }, 15000, 'mark-up to end');
    };
    const first = await markOn();
    const c = first.canvas;
    precondition('Mark up lays its canvas over the picture, blank', !!c && c.w > 0 && first.painted === 0 && first.undo?.disabled === true, { first: strip(first) });
    const hasChips = (s, names) => !s.reading && s.chips.length === names.length && names.every((n, i) => s.chips[i] === n);
    const loadedCopies = () => ev(() => [...document.querySelectorAll('.convo > .composer-wrap .attach-pic img')]
      .filter((img) => img.complete && img.naturalWidth === 120 && img.naturalHeight === 80).map((img) => img.src.split(',')[1]));
    const drag = async (fy, previous, names = []) => {
      const s = await seen(), c = s.canvas;
      precondition('a drag starts on the expected first drawing', s.caption === start.caption && c?.w > 0 && c.h > 0 &&
        s.pixels === previous.pixels && hasChips(s, names), strip(s));
      const y = c.y + c.h * fy;
      await button('mouseMoved', c.x + c.w * 0.2, y);
      try {
        await button('mousePressed', c.x + c.w * 0.2, y);
        for (let i = 1; i <= 10; i++) await button('mouseMoved', c.x + c.w * (0.2 + 0.06 * i), y);
      } finally {
        await button('mouseReleased', c.x + c.w * 0.8, y);
      }
      await until(async () => { const d = await seen(); return d.painted > s.painted && d.undo?.disabled === false; }, 15000, 'fresh ink from this drag');
    };
    await drag(0.3, first);
    const top = await seen();
    precondition('the first drag alone paints ink', top.painted > 0 && top.undo?.disabled === false, strip(top));
    await drag(0.7, top);
    const drawn = await seen();
    precondition('the second drag adds ink and Undo stays enabled', drawn.painted > top.painted && drawn.pixels !== top.pixels &&
      drawn.undo?.disabled === false, { drawn: strip(drawn) });

    await leave();
    const left = await seen();
    precondition('Escape leaves mark-up, the viewer stays on the first picture', left.open && !left.canvas && left.caption === `${NAMES[0]} · 1 / 2`, { left: strip(left) });
    const again = await markOn();
    check('Escape, then Mark up again on the same picture: Undo is enabled and the canvas has the same ink pixels (the strokes were thrown away before)',
      again.undo?.disabled === false && again.painted > 0 && again.pixels === drawn.pixels && again.caption === `${NAMES[0]} · 1 / 2`, { again: strip(again), drawn: strip(drawn) });

    await leave();
    precondition('Right starts on the first picture', (await seen()).caption === start.caption, {});
    await key('ArrowRight');
    await until(async () => { const s = await seen(); return s.caption === `${NAMES[1]} · 2 / 2` && s.loaded; }, 15000, 'the second picture');
    const other = await markOn();
    check('control: Mark up on another picture opens blank: Undo disabled, no ink',
      other.caption === `${NAMES[1]} · 2 / 2` && !!other.canvas && other.painted === 0 && other.undo?.disabled === true, { other: strip(other) });

    // On that blank one two fingers draw at once, one across the top and one across the foot. How far the ink reaches in the top 35 %, in the
    // middle 20 % and in the lowest 35 % of the canvas, as parts of its width; null where there is none.
    const touch = (type, touchPoints = []) => page.send('Input.dispatchTouchEvent', { type, touchPoints });
    const reach = () => ev(() => {
      const c = document.querySelector('.viewer .markup-canvas'), px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      return Object.fromEntries([['top', 0, 0.35], ['middle', 0.4, 0.6], ['foot', 0.65, 1]].map(([name, from, to]) => {
        let left = Infinity, right = -1;
        for (let y = Math.ceil(from * c.height); y < Math.floor(to * c.height); y++) for (let x = 0; x < c.width; x++) if (px[(y * c.width + x) * 4 + 3]) { left = Math.min(left, x); right = Math.max(right, x); }
        return [name, right < 0 ? null : [left / c.width, right / c.width]];
      }));
    });
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const blank = await seen();
    precondition('two fingers start on a blank second picture', blank.caption === other.caption && blank.painted === 0 &&
      blank.undo?.disabled === true && blank.canvas?.w > 0, strip(blank));
    const p = blank.canvas, two = (x) => [{ id: 1, x: p.x + p.w * x, y: p.y + p.h * 0.2 }, { id: 2, x: p.x + p.w * x, y: p.y + p.h * 0.8 }];
    try {
      await touch('touchStart', two(0.2));
      for (let i = 1; i <= 6; i++) await touch('touchMove', two(0.2 + 0.1 * i));
    } finally {
      await touch('touchEnd');
    }
    const across = (r) => !!r && r[0] < 0.25 && r[1] > 0.75;
    await until(async () => { const r = await reach(); return across(r.top) && across(r.foot); }, 15000, 'both lines');
    const fingers = await reach();
    check('two fingers at once: each draws a line of its own across the picture, and nothing is drawn between them (before, both moved the last line, which shot to and fro)',
      across(fingers.top) && across(fingers.foot) && fingers.middle === null, { fingers });
    await leave();
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });

    // Hold just this Done's real PNG. Count the synchronous handoff even if React has yet to paint a chip.
    const hold = async (ink, names = [], slot = 'first') => {
      const s = await seen();
      precondition('Done has the expected drawing, box and no prior answer', s.caption === start.caption && s.painted > 0 && s.pixels === ink &&
        s.done?.disabled === false && s.said === '' && hasChips(s, names) &&
        await ev((k) => !window.__keptCopies?.[k] && (k === 'first' || !!window.__keptCopies?.first?.give), slot), strip(s));
      await ev((k) => {
        const copies = window.__keptCopies ??= {};
        const real = HTMLCanvasElement.prototype.toBlob;
        const done = [...document.querySelectorAll('.viewer .markup-tools button')].find((b) => b.textContent === 'Done');
        const pending = copies[k] = { restore: () => {
          done.removeEventListener('click', arm, true);
          HTMLCanvasElement.prototype.toBlob = real;
        } };
        function capture(callback, ...args) {
          if (this.width !== 120 || this.height !== 80 || args[0] !== 'image/png') return real.call(this, callback, ...args);
          pending.restore();
          return real.call(this, (blob) => {
            if (blob?.size && blob.type === 'image/png') pending.give = () => callback(blob);
          }, ...args);
        }
        function arm() { HTMLCanvasElement.prototype.toBlob = capture; }
        done.addEventListener('click', arm, { capture: true, once: true });
      }, slot);
      await click(...s.done.at);
      await until(() => ev((k) => !!window.__keptCopies[k].give, slot), 15000, 'the PNG from this press');
      const busy = await seen();
      precondition('Done is busy and nothing has arrived', busy.done?.disabled === true && busy.pixels === ink &&
        busy.said === '' && hasChips(busy, names), strip(busy));
      return busy;
    };
    const release = (slot = 'first') => ev((k) => {
      const copies = [];
      const take = (e) => {
        const file = e.detail?.length === 1 && e.detail[0];
        copies.push(file instanceof File && file.type === 'image/png' && file.size > 0 ? file.name : 'expected one PNG');
      };
      window.addEventListener('barkbot:attach-files', take);
      try {
        window.__keptCopies[k].give();
        return copies;
      } finally {
        window.removeEventListener('barkbot:attach-files', take);
        delete window.__keptCopies[k];
      }
    }, slot);

    const second = await seen();
    precondition('back on the second picture outside mark-up', second.caption === other.caption && !second.canvas, strip(second));
    await key('ArrowLeft');
    await until(async () => { const s = await seen(); return s.caption === start.caption && s.loaded; }, 15000, 'the first picture again');
    await markOn();
    await hold(drawn.pixels);
    await leave();
    const accepted = await release();
    await until(async () => { const s = await seen(); return !s.open && s.chips.length && !s.reading; }, 15000, 'the marked copy after Escape');
    const box = await seen();
    check('Escape without editing still gives the box exactly one marked picture',
      accepted.join() === 'kept-a marked.png' && box.chips.join() === 'kept-a marked.png', { accepted, box: strip(box) });
    precondition('the control copy is ready to remove', hasChips(box, [marked]) && !box.open, strip(box));
    await removeCopies();
    await until(async () => !(await seen()).chips.length, 15000, 'the control copy removed');
    await openFirst();
    const cleared = await markOn();
    precondition('the accepted drawing is gone', cleared.caption === start.caption && cleared.painted === 0 && cleared.undo?.disabled === true, strip(cleared));
    await drag(0.3, cleared);
    const original = await seen(), before = await reach();
    precondition('the new export has only the top line', across(before.top) && !before.middle && !before.foot, { before });
    await hold(original.pixels);
    await leave();
    const restored = await markOn();
    precondition('Undo can remove the exported stroke', restored.caption === start.caption && restored.pixels === original.pixels &&
      restored.undo?.disabled === false && restored.done?.disabled === false, strip(restored));
    await click(...restored.undo.at);
    await until(async () => { const s = await seen(); return s.painted === 0 && s.undo?.disabled === true; }, 15000, 'a blank canvas after Undo');
    const undone = await seen();
    precondition('the replacement starts without ink', undone.painted === 0 && undone.undo?.disabled === true, strip(undone));
    await drag(0.7, undone);
    const newer = await seen(), lines = await reach();
    precondition('only the replacement line is visible and the box is empty', newer.painted > 0 && newer.pixels !== original.pixels &&
      across(lines.foot) && !lines.top && !lines.middle && newer.undo?.disabled === false && !newer.chips.length && !newer.reading, { newer: strip(newer), lines });
    const late = await release();
    // On the broken version let the unwanted handoff finish before reopening the original.
    if (late.length) await until(async () => { const s = await seen(); return !s.open && s.chips.length && !s.reading; }, 15000, 'the unwanted copy');
    const after = await seen();
    check('the old Done hands nothing over and leaves the replacement open for editing',
      !late.length && !after.chips.length && !after.reading && after.caption === start.caption && after.pixels === newer.pixels &&
      after.undo?.disabled === false && after.done?.disabled === false, { late, after: strip(after) });
    if (after.canvas) await leave();
    if (!after.open) await openFirst();
    const kept = await markOn();
    check('reopening restores the replacement stroke', kept.caption === start.caption && kept.painted > 0 &&
      kept.pixels === newer.pixels && kept.undo?.disabled === false && hasChips(kept, []), strip(kept));

    // Back removes the first viewer. Its copy can still take a place, but cannot close the second viewer.
    const back = async (s) => {
      precondition('Back starts in the first picture with the viewer open', s.caption === start.caption && !!s.back, strip(s));
      await click(...s.back);
      await until(async () => !(await seen()).open, 15000, 'Back to close the viewer');
    };
    // A new stroke replaces the saved drawing and cancels any older export. Let the first
    // land in the reopened editor before drawing again, then require both versions in order.
    await back(await hold(newer.pixels));
    await openFirst();
    const single = await markOn();
    precondition('the bottom stroke is back before the first answer', single.pixels === newer.pixels &&
      single.undo?.disabled === false && single.done?.disabled === false && hasChips(single, []), strip(single));
    const firstAnswer = await release();
    await until(async () => hasChips(await seen(), [marked]) && (await loadedCopies()).length === 1, 15000, 'the late first PNG');
    const landed = await seen(), [firstPng] = await loadedCopies();
    precondition('the late first copy lands once and leaves the drawing editable', firstAnswer.length === 1 &&
      firstAnswer[0] === marked && landed.caption === start.caption && landed.pixels === single.pixels &&
      landed.done?.disabled === false && landed.undo?.disabled === false && landed.said === '' && !!firstPng &&
      hasChips(landed, [marked]), { firstAnswer, landed: strip(landed) });
    await drag(0.3, landed, [marked]);
    const both = await seen(), strokes = await reach();
    precondition('a new top stroke joins the bottom stroke', both.pixels !== landed.pixels && both.painted > landed.painted &&
      across(strokes.top) && across(strokes.foot) && !strokes.middle && both.undo?.disabled === false, { strokes, both: strip(both) });
    await hold(both.pixels, [marked]);
    const secondAnswer = await release();
    await until(async () => {
      const s = await seen();
      return !s.open && hasChips(s, [marked, marked]) && (await loadedCopies()).length === 2;
    }, 15000, 'both copies in the box and the viewer closed');
    const finished = await seen(), pngs = await loadedCopies();
    check('Done after Back and one more stroke closes its viewer and adds its own copy beside the first',
      secondAnswer.length === 1 && secondAnswer[0] === marked && !finished.open && hasChips(finished, [marked, marked]) &&
      pngs.length === 2 && pngs[0] === firstPng && !!pngs[1] && pngs[1] !== firstPng, { secondAnswer, finished: strip(finished) });
    await removeCopies();
    await until(async () => hasChips(await seen(), []), 15000, 'both versions removed');

    // Separately keep both Done callbacks pending on the same drawing. The first clears
    // the saved entry while the live editor is busy. Count each handoff before deduplication.
    const twice = async (ink, names) => {
      await back(await hold(ink));
      if (names.length) {
        const empty = await seen();
        precondition('room for three pictures before reopening', !empty.open && hasChips(empty, []), strip(empty));
        await ev((names, fills) => {
          const detail = names.map((name, i) => {
            const png = Uint8Array.from(atob(fills[i]), (c) => c.charCodeAt(0));
            return new File([png], name, { type: 'image/png' });
          });
          window.dispatchEvent(new CustomEvent('barkbot:attach-files', { detail, cancelable: true }));
        }, names, fills);
        await until(async () => hasChips(await seen(), names) && (await loadedCopies()).join() === fills.join(),
          15000, 'three different PNGs loaded unchanged');
      }
      await openFirst();
      await markOn();
      await hold(ink, names, 'second');
      const one = await release();
      const waiting = [...names, marked];
      await until(async () => hasChips(await seen(), waiting), 15000, 'the first copy after Back');
      const live = await seen();
      const pending = one.length === 1 && one[0] === marked && hasChips(live, waiting) && live.caption === start.caption &&
        live.pixels === ink && live.said === '' && live.done?.disabled === true;
      check('control: the first copy lands once while the reopened editor still waits for the second', pending, { one, live: strip(live) });
      precondition('only the live Done is left to answer', pending, strip(live));
      const two = await release('second');
      // Even the swallowed callback turns busy off. Observe that transition on the broken version too.
      await until(async () => {
        const s = await seen();
        return !s.open || s.done?.disabled === false;
      }, 15000, 'the second Done to finish');
      return { handed: two.length === 1 && two[0] === marked, two, waiting };
    };
    await openFirst();
    const clean = await markOn();
    precondition('both accepted strokes are gone', clean.painted === 0 && clean.undo?.disabled === true, strip(clean));
    await drag(0.7, clean);
    const room = await twice((await seen()).pixels, []);
    if (room.handed) await until(async () => {
      const s = await seen();
      return !s.open && !s.reading && s.chips.includes(marked);
    }, 15000, 'the second answer to close the reopened viewer');
    const closed = await seen();
    check('even with both exports pending together the second Done hands over its own PNG and closes its viewer',
      room.handed && !closed.open && !closed.reading && closed.chips.includes(marked), { room, closed: strip(closed) });
    if (closed.open) await back(closed);
    await removeCopies();
    await until(async () => hasChips(await seen(), []), 15000, 'all marked copies removed');
    await openFirst();
    const fresh = await markOn();
    precondition('the accepted strokes are gone before the reverse order', fresh.painted === 0 && fresh.undo?.disabled === true, strip(fresh));
    await drag(0.3, fresh);
    const old = await seen();
    await back(await hold(old.pixels));
    await openFirst();
    const reopened = await markOn();
    precondition('the first copy is pending with its stroke restored', reopened.pixels === old.pixels && reopened.painted > 0 &&
      reopened.undo?.disabled === false, strip(reopened));
    await drag(0.7, reopened);
    const edited = await seen();
    precondition('the reverse order exports both strokes', edited.pixels !== reopened.pixels &&
      edited.painted > reopened.painted && edited.undo?.disabled === false, strip(edited));
    await hold(edited.pixels, [], 'second');
    const latest = await release('second');
    await until(async () => { const s = await seen(); return !s.open && hasChips(s, [marked]); }, 15000, 'the edited copy first');
    precondition('only the edited copy has arrived', latest.length === 1 && latest[0] === marked, { latest });
    const stale = await release();
    await openFirst();
    const clear = await markOn();
    check('control: after the edited copy clears the entry, the earlier Done still adds nothing',
      !stale.length && hasChips(clear, [marked]) && clear.painted === 0 && clear.undo?.disabled === true, { stale, clear: strip(clear) });
    await back(clear);
    await removeCopies();
    await until(async () => hasChips(await seen(), []), 15000, 'the edited copy removed');
    await openFirst();
    const empty = await markOn();
    precondition('the full-box case starts without ink', empty.painted === 0 && empty.undo?.disabled === true, strip(empty));
    await drag(0.3, empty);
    const retry = await seen();
    const full = await twice(retry.pixels, fillers);
    if (full.handed) await until(async () => /holds four/.test((await seen()).said), 15000, 'a fresh reason for the refusal');
    const refused = await seen();
    check('the first copy took the last place: the second Done explains why and leaves the drawing editable',
      full.handed && hasChips(refused, full.waiting) && refused.caption === start.caption &&
      refused.said === 'The message holds four pictures and files already: remove one to add this copy' &&
      refused.pixels === retry.pixels && refused.undo?.disabled === false && refused.done?.disabled === false, { full, refused: strip(refused) });
    await leave();
    const returned = await markOn();
    check('the refused drawing survives leaving and returning to Mark up', returned.caption === start.caption &&
      returned.painted > 0 && returned.pixels === retry.pixels && returned.undo?.disabled === false &&
      hasChips(returned, full.waiting), strip(returned));
  } finally {
    try {
      await ev(() => {
        Object.values(window.__keptCopies ?? {}).forEach((copy) => copy.restore());
        delete window.__keptCopies;
        document.querySelector('[role=dialog].viewer [aria-label="Back to chat"]')?.click();
      });
      await removeCopies();
    } finally {
      stub.rows = rows;
      ids.forEach((id, i) => {
        if (pictures[i]) stub.pictures.set(`${session}/${id}`, pictures[i]);
        else stub.pictures.delete(`${session}/${id}`);
      });
      await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
  }
}
