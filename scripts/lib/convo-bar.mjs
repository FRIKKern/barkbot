// The conversation's scroll bar as Grok Bot 1.11.1 draws it (app/src/components/convoBar.ts, transcript.css .convo-bar), with a real mouse
// on the live page at 1042 x 760, read from pictures at 1x as the real one's were: 6 wide, 1 in from the column's edge, 27 on 18, round
// ends, down to 5 above the window's foot at the end of the conversation.
//  1. There with the pointer over the conversation, a message, a message's button and Jump to latest. Gone at rest, and with the pointer
//     on the bot list, the name, Share, the panel and the message box.
//  2. No message moves for it: they stand 16 in from both edges of the column, 104 to 706 with the panel open, with it and without it, in
//     a long conversation and in a short one, which has no bar. The browser's own bar takes no room; the checks' Chrome hides it anyway
//     (--hide-scrollbars), so this rule holds the element we draw, which no such flag reaches.
//  3. It goes with the scroll, and it can be dragged: it stays under the pointer, marks no words and takes no focus. Controls: a press
//     beside its length moves nothing, and what lies under it is what a press reaches.
//  4. In light it is as strong against white as it is in dark against 18. At 390 wide it lies over no message and no button.
//  5. A finger brings no bar. Control: the mouse brings it back.
//  6. A line over the message box makes room after the last words (linesRoom.ts), with no scroll and the pointer still: the bar goes with it.
// BARKBOT_SHOTS=<folder> saves convo-bar-<end|up|light|390-end|390-up>.png, the pointer over the conversation in each.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decode } from './pixels.mjs';

const rows = (n) => Array.from({ length: n }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: the boats lie still in the harbour, and the garden by the old library is green all the way down to the water.` }));
const near = (a, b, by = 0.6) => typeof a === 'number' && Math.abs(a - b) <= by;
const light = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

export async function convoBar({ check, precondition, ev, open, base, until, wait, stub, page }) {
  const size = async (width, height) => { await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await wait(300); };
  const mouse = (type, [x, y], more = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'none', ...more });
  const picture = async (name) => { const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); if (name && process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, `convo-bar-${name}.png`), Buffer.from(data, 'base64')); return decode(data); };
  const look = () => ev(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const box = (e) => { const r = e?.getBoundingClientRect(); return r && r.width ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom } : null; };
    const q = (s) => document.querySelector(s), bar = q('.convo-bar'), t = q('.transcript');
    if (!t) return ok(null);
    ok({
      bar: bar && box(bar), shown: !!bar && bar.getBoundingClientRect().height > 0 && getComputedStyle(bar).visibility === 'visible', unheard: bar?.getAttribute('aria-hidden') === 'true',
      convo: box(q('.convo')), column: box(q('.transcript .column')), panel: q('.app')?.dataset.panel, own: t.offsetWidth - t.clientWidth,
      held: bar?.hasAttribute('data-held'), top: t.scrollTop, run: t.scrollHeight - t.clientHeight, room: t.clientHeight, bubbles: document.querySelectorAll('.transcript .bubble').length,
      // As far right as a message's bubble or a button that can be pressed goes.
      furthest: Math.max(...[...document.querySelectorAll('.transcript .bubble, .convo button')].filter((e) => { const s = getComputedStyle(e); return s.visibility === 'visible' && s.pointerEvents !== 'none'; }).map((e) => e.getBoundingClientRect().right)),
      focus: document.activeElement?.className ?? null, marked: String(getSelection()),
    });
  }))));
  const middle = (sel, last = false) => ev((sel, last) => { const all = [...document.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.top >= 60 && r.bottom <= innerHeight - 80; }), e = last ? all.at(-1) : all[0], r = e?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel, last);
  const anywhere = (sel) => ev((sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r?.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
  const point = async (at) => { await mouse('mouseMoved', at); await wait(120); return look(); };
  const scroll = async (part) => { await ev((part) => { const t = document.querySelector('.transcript'); t.scrollTop = (t.scrollHeight - t.clientHeight) * part; }, part); await wait(200); };
  const talk = async (n) => {
    stub.rows = rows(n);
    await open(`${base}/`);
    await until(async () => (await look())?.bubbles >= n, 30000, 'the stored rows');
    await wait(300);
  };
  // In the empty edge at the conversation's left, clear of every message.
  const over = (l) => [l.convo.left + 7, l.convo.top + 300];
  const stands = (l) => near(l.column.left, l.convo.left + 16) && near(l.column.right, l.convo.right - 16) && (l.panel !== 'open' || (near(l.column.left, 104) && near(l.column.right, 706)));

  const saved = { fleet: stub.fleet, rows: stub.rows };
  try {
    stub.fleet = null;
    await size(1042, 760);
    await talk(40);
    await mouse('mouseMoved', [1, 1]);
    const rest = await look();
    precondition('forty stored rows at 1042 x 760, longer than the window and at their end', !!rest && rest.bubbles >= 40 && rest.run > 400 && near(rest.top, rest.run, 1), rest);

    const on = await point(over(rest));
    check('at rest there is no scroll bar; with the pointer over the conversation there is one, and a screen reader hears nothing of it', !rest.shown && on.shown && on.unheard, { rest, on });
    check("at the end of the conversation it is 6 wide, 1 in from the column's edge, and ends 5 above the window's foot", on.shown && near(on.bar.right - on.bar.left, 6) && near(on.convo.right - on.bar.right, 1) && near(760 - on.bar.bottom, 5), on);
    check('no message moves for it, the browser\'s own bar takes no room, and they stand 16 in from both edges, 104 to 706 with the panel open', stands(rest) && stands(on) && near(rest.column.left, on.column.left, 0.01) && near(rest.column.right, on.column.right, 0.01) && rest.own === 0 && on.own === 0, { rest, on });

    // The colour, 10 above its foot and across it, and one corner.
    const read = (img, l) => { const x = Math.round(l.bar.left), y = Math.round(l.bar.top + 10); return { inside: [0, 1, 2, 3, 4, 5].map((i) => img.at(x + i, y)[0]), left: img.at(x - 1, y)[0], right: img.at(x + 6, y)[0], above: img.at(x + 3, Math.round(l.bar.top) - 6)[0], corner: img.at(x, Math.round(l.bar.top))[0], tip: img.at(x + 3, Math.round(l.bar.top))[0] }; };
    if (on.bar) await scroll(0.5);
    const up = await point(over(rest));
    const dark = up.shown ? read(await picture('up'), up) : null;
    check('in dark it is 27 on 18 all across, with 18 on both sides and over it (no track), and its ends are round', !!dark && dark.inside.every((v) => near(v, 27, 1)) && [dark.left, dark.right, dark.above].every((v) => near(v, 18, 1)) && dark.corner <= 21 && dark.tip >= 24, dark);
    await scroll(1);
    await point(over(rest));
    await picture('end');

    // Where the pointer is.
    await scroll(0.5);
    const places = { bubble: await middle('.transcript .turn-assistant .bubble') };
    precondition('a message of the bot stands in sight', !!places.bubble, places);
    const seen = { bubble: (await point(places.bubble)).shown };
    const button = await ev((at) => { const b = document.elementFromPoint(...at)?.closest('.turn')?.querySelector('.msg-action'), r = b?.getBoundingClientRect(); return r?.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, places.bubble);
    const jump = await anywhere('.jump-latest');
    precondition('the message has a button, and Jump to latest is there', !!button && !!jump, { button, jump });
    seen.button = (await point(button)).shown;
    seen.jump = (await point(jump)).shown;
    check("it is there with the pointer on a message, on a message's button and on Jump to latest", seen.bubble && seen.button && seen.jump, seen);
    const gone = {};
    for (const [what, sel] of Object.entries({ name: '.bot-pill', share: '.share', box: '.convo > .composer-wrap .composer', bots: '.rail', panel: 'aside.details' })) {
      const at = await anywhere(sel);
      if (!at) { gone[what] = 'not there'; continue; }
      const before = (await point(over(rest))).shown;
      gone[what] = before && !(await point(at)).shown;
    }
    check('it is gone with the pointer on the name, Share, the message box and the bot list, and on the panel where that is open', ['name', 'share', 'box', 'bots'].every((k) => gone[k] === true) && (rest.panel === 'open' ? gone.panel === true : gone.panel !== false), gone);

    // With the scroll.
    const track = 750, long = Math.max(24, (track * 760) / (760 + rest.run)), spots = {};
    for (const part of [0, 0.5, 1]) { await scroll(part); spots[part] = await point(over(rest)); }
    check('its length is the share of the conversation in the window, and it goes from 5 under the top to 5 above the foot with the scroll', Object.entries(spots).every(([part, l]) => l.shown && near(l.bar.bottom - l.bar.top, long, 1.5) && near(l.bar.top, 5 + (track - long) * part, 2.5)), { long, spots });

    // A drag, in the conversation's middle. The words have the focus first, so a drag that took it would show.
    await scroll(0.5);
    await ev(() => document.querySelector('.convo > .composer-wrap .composer textarea, .convo > .composer-wrap .prompt')?.focus());
    const from = await point(over(rest)), hold = from.bar && [from.bar.left + 3, (from.bar.top + from.bar.bottom) / 2];
    let held = null, there = null, after = null, beside = null, under = null;
    if (hold) {
      under = await ev((at) => { const e = document.elementFromPoint(...at); return e?.className ?? null; }, hold);
      await point(hold);
      await mouse('mousePressed', hold, { button: 'left', buttons: 1, clickCount: 1 });
      await mouse('mouseMoved', [hold[0], hold[1] - 60], { button: 'left', buttons: 1 });
      await wait(150);
      held = await look();
      // Out over a message, the button still down: it is there, and follows.
      await mouse('mouseMoved', [hold[0] - 200, hold[1] - 100], { button: 'left', buttons: 1 });
      await wait(150);
      there = await look();
      await mouse('mouseReleased', [hold[0] - 200, hold[1] - 100], { button: 'left', buttons: 0, clickCount: 1 });
      await mouse('mouseMoved', [hold[0] - 200, hold[1] + 40]);
      await wait(150);
      after = await look();
      const empty = [hold[0], after.bar.top > 200 ? 100 : 600];
      await mouse('mouseMoved', empty);
      await mouse('mousePressed', empty, { button: 'left', buttons: 1, clickCount: 1 });
      await mouse('mouseMoved', [empty[0], empty[1] + 40], { button: 'left', buttons: 1 });
      await mouse('mouseReleased', [empty[0], empty[1] + 40], { button: 'left', buttons: 0, clickCount: 1 });
      await wait(150);
      beside = await look();
    }
    check('dragged, it stays under the pointer and takes the conversation with it, also with the pointer out over the messages, until the button is let go',
      !!held && held.shown && near(held.bar.top, from.bar.top - 60, 2) && held.top < from.top - 60 && there.shown && near(there.bar.top, from.bar.top - 100, 2) && near(after.top, there.top, 1), { from, held, there, after });
    check('the drag marks no words and takes no focus', !!after && after.marked === '' && after.focus === from.focus, { from: from.focus, after });
    check('a press on it lands on the conversation under it, not on the bar; control: one beside its length moves nothing', under === 'transcript' && !!beside && near(beside.top, after.top, 1), { under, after: after?.top, beside: beside?.top });
    await scroll(1);
    const foot = await point(over(rest)), below = foot.bar && (await ev((at) => { const e = document.elementFromPoint(...at); return !!e?.closest('.composer-wrap') && !e.closest('.convo-bar'); }, [foot.bar.left + 3, foot.bar.bottom - 4]));
    check('at the end, by the message box, a press reaches what is under the bar', below === true, { below, foot });

    // Make the shortest bar without adding hundreds of rows. Take it anew at each end.
    const height = await ev(() => document.querySelector('.transcript .column').style.minHeight);
    const stretch = (h, top) => ev((h, top) => { const t = document.querySelector('.transcript'); t.firstElementChild.style.minHeight = h; t.scrollTop = top ?? t.scrollHeight; }, h, top);
    const short = async (bottom, held) => {
      let l;
      await until(async () => {
        l = await look();
        return l?.shown && l.held === held && l.run > 40000 && near(l.bar.bottom - l.bar.top, 24) && near(l.top, bottom ? l.run : 0);
      }, 10000, `the short bar ${held ? 'held' : 'free'} at the ${bottom ? 'bottom' : 'top'}`);
      return l;
    };
    try {
      await stretch('50000px', null);
      for (const up of [true, false]) {
        const start = await short(up, false);
        const x = start.bar.left + 3, grab = [x, start.bar.top + 12], to = [x, start.convo.top + (up ? 17 : start.room - 12)];
        precondition('all 24 pixels can be grabbed in the transcript', start.bar.bottom <= start.convo.top + start.room && await ev(([x, y]) => document.elementFromPoint(x, y) === document.querySelector('.transcript'), grab), start);
        await mouse('mouseMoved', grab);
        try {
          await mouse('mousePressed', grab, { button: 'left', buttons: 1, clickCount: 1 });
          await mouse('mouseMoved', to, { button: 'left', buttons: 1 });
          const end = await short(!up, true);
          check(`the shortest bar drags all the way ${up ? 'up' : 'down'}`, end.run === start.run && near(end.bar.top + 12, to[1]), { start, end });
        } finally { await mouse('mouseReleased', to, { button: 'left', buttons: 0, clickCount: 1 }); }
      }

      // A real notice over the box, level with the middle of the shortest bar.
      const empty = () => ev(() => {
        const wrap = document.querySelector('.convo > .composer-wrap');
        return wrap?.querySelector('.prompt')?.textContent === '' && !wrap.querySelector('.attach-file, .attach-pic, .composer-lines > :not(:empty)');
      });
      const before = await short(true, false);
      precondition('the box is empty before the long paste', await empty(), before);
      try {
        await mouse('mouseMoved', over(before));
        const taken = await ev(() => {
          const p = document.querySelector('.convo > .composer-wrap .prompt'), data = new DataTransfer();
          p.focus();
          data.setData('text/plain', 'x'.repeat(4001));
          return !p.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }));
        });
        await until(() => ev(() => {
          const wrap = document.querySelector('.convo > .composer-wrap');
          return wrap.querySelector('.composer-refused')?.textContent === 'The pasted text waits as a file' &&
            !!wrap.querySelector('.attach-file[aria-label="Pasted text.txt"]:not([data-read=reading])') && !wrap.querySelector('.composer').getAnimations().length;
        }), 10000, 'the pasted file and the box at its new height');
        await stretch('50000px', null);
        const start = await short(true, false), x = start.bar.left + 3, y = start.bar.top + 12, grab = [x, y], to = [x, start.convo.top + 17];
        await mouse('mouseMoved', grab);
        const img = await picture(), ink = img.at(Math.round(x), Math.round(y)), edge = img.at(Math.round(start.bar.right), Math.round(y));
        const now = await short(true, false);
        precondition('the free bar is at the end beside the paste notice and the press reaches the transcript',
          taken && near(now.bar.bottom, now.convo.top + now.room) && near(now.bar.top + 12, y) && near(now.bar.left + 3, x) && await ev(([x, y]) => {
            const line = document.querySelector('.convo > .composer-wrap .composer-refused'), r = line?.getBoundingClientRect();
            return line?.textContent === 'The pasted text waits as a file' && r.top <= y && y < r.bottom && document.elementFromPoint(x, y) === document.querySelector('.transcript');
          }, grab), now);
        try {
          await mouse('mousePressed', grab, { button: 'left', buttons: 1, clickCount: 1 });
          await mouse('mouseMoved', to, { button: 'left', buttons: 1 });
          const end = await short(false, true);
          check('beside the paste notice the shortest bar shows its own colour against the page and drags up',
            ink.length === 3 && edge.length === 3 && ink.every((v, i) => near(v, 27, 1) && near(edge[i], 18, 1) && v !== edge[i]) &&
            end.run === now.run && near(end.bar.top + 12, to[1]), { ink, edge, now, end });
        } finally { await mouse('mouseReleased', to, { button: 'left', buttons: 0, clickCount: 1 }); }
      } finally {
        await ev(() => {
          const wrap = document.querySelector('.convo > .composer-wrap'), p = wrap.querySelector('.prompt');
          // Also clear a paste that went in as words if the file never appeared.
          if (p.textContent) { p.focus(); document.execCommand('selectAll'); document.execCommand('delete'); }
          const file = wrap.querySelector('.attach-file[aria-label="Pasted text.txt"]');
          if (file) file.querySelector('.attach-file-remove[aria-label="Remove Pasted text.txt"]').click();
        });
        await until(empty, 10000, 'the pasted file, its notice and Undo to go');
        await mouse('mouseMoved', [before.bar.left + 3, before.bar.top + 12]);
      }
    } finally { await stretch(height, foot.top); }

    // Light, the same bar.
    const theme = await ev(() => document.documentElement.getAttribute('data-theme'));
    try {
      await ev(() => document.documentElement.setAttribute('data-theme', 'light'));
      await scroll(0.5);
      const l = await point(over(rest)), pale = l.shown ? read(await picture('light'), l) : null, strong = { light: pale && contrast(pale.inside[3], pale.left), dark: dark && contrast(dark.inside[3], dark.left) };
      check('in light it is as strong against the white page as in dark against 18', !!pale && !!dark && pale.left === 255 && pale.inside.every((v) => v === pale.inside[0]) && near(strong.light, strong.dark, 0.02), { pale, strong });
    } finally { await ev((t) => (t === null ? document.documentElement.removeAttribute('data-theme') : document.documentElement.setAttribute('data-theme', t)), theme); }

    // Narrow.
    await size(390, 800);
    const narrow = {};
    for (const [name, part] of [['end', 1], ['up', 0.5]]) { await scroll(part); const l = await look(); narrow[name] = await point(over(l)); await picture(`390-${name}`); }
    check('at 390 it is there too, right of every message and button, and the messages stand 16 in from both edges', Object.values(narrow).every((l) => l.shown && near(l.convo.right - l.bar.right, 1) && l.furthest <= l.bar.left && near(l.column.left, l.convo.left + 16) && near(l.column.right, l.convo.right - 16)), narrow);
    await size(1042, 760);
    await scroll(0.5);
    const wide = await point(over(rest));
    check('at 1042 too it is right of every message and button', wide.shown && wide.furthest <= wide.bar.left, wide);

    // A line comes over the message box and goes, made here, 200 high. The pointer lies still all the while.
    const right = (l) => { const long = Math.max(24, (track * 760) / (760 + l.run)); return l.shown && near(l.bar.bottom - l.bar.top, long, 1.5) && near(l.bar.top, 5 + ((track - long) * l.top) / l.run, 1.5); };
    await ev(() => { const d = document.createElement('div'); d.id = 'convo-bar-line'; d.style.cssText = 'flex:none;height:200px'; document.querySelector('.convo > .composer-wrap > .composer-lines')?.append(d); });
    await wait(200);
    const more = await look();
    await ev(() => document.getElementById('convo-bar-line')?.remove());
    await wait(200);
    const less = await look();
    precondition('the line makes the conversation over 100 longer and nothing scrolls, and without it all is as before', more.run - wide.run > 100 && near(more.top, wide.top) && near(less.run, wide.run) && near(less.top, wide.top), { wide, more, less });
    check('as the room after the last words grows and goes again with no scroll and the pointer still, the bar has its right length and place at once', right(wide) && right(more) && right(less), { wide, more, less });

    // A finger.
    let tapped = null;
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    try {
      const [x, y] = over(rest);
      await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y + 30 }] });
      await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await wait(300);
      tapped = await look();
    } finally { await page.send('Emulation.setTouchEmulationEnabled', { enabled: false }); }
    const back = await point([over(rest)[0], over(rest)[1] + 20]);
    check('after a tap there is no bar; control: the mouse brings it back', !!tapped && !tapped.shown && back.shown, { tapped, back });

    // Few messages.
    await talk(2);
    await mouse('mouseMoved', [1, 1]);
    const few = await look(), fewOn = await point(over(few));
    precondition('two stored rows all fit', few.bubbles >= 2 && few.run <= 1, few);
    check('when all the messages fit there is no bar, and they stand where a long conversation\'s do', !fewOn.shown && stands(few) && stands(fewOn) && near(few.column.left, rest.column.left, 0.01) && near(few.column.right, rest.column.right, 0.01), { few, fewOn, long: rest.column });
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    Object.assign(stub, saved);
  }
}
