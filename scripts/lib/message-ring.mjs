// The ring on the message the keyboard has reached (transcript.css), with real keys on the live page: it is round the
// words where there are any, and round the pictures where they are alone, as on 1.11.1 (picture t-09); it is 2 px in the
// ink of the one who wrote it; and all of the message is in sight under the header, its words too (oneMessage.ts
// bringIn), whichever way you came: Alt+Down from above, Alt+Up from below, Tab from the header, Shift+Tab from Prompt.
// Reply and More stand where the ring is: 18 and 44 from what wears it and level with its middle, one pair only, and Tab
// comes to the two once, Reply first. Control: with the pointer on a picture they stand beside the pictures.
// The words under a file have the same even colour as words alone, in both themes, yours and the bot's: the file's shade is not seen through them.
// Controls: with the message whole in sight already nothing scrolls; in a window too low for the whole of it the words,
// which wear the ring, are what shows.
import { createHash } from 'node:crypto';
import { decode } from './pixels.mjs';

// A black picture: the ring stands on the page beside it.
const picture = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACgAAAAoCAAAAACpleexAAAAFUlEQVR42mNgGAWjYBSMglEwCmgHAAZoAAFIOgNnAAAAAElFTkSuQmCC', 'base64');

const VK = { Escape: 27, Enter: 13, ArrowDown: 40, ArrowUp: 38, Home: 36, End: 35, Tab: 9 }, ALT = 1, SHIFT = 8, HEAD = 60;
// The ink at 60%: on your message's own ground, and on the page round a picture.
const INK = { dark: { words: 172, pictures: 154 }, light: { words: 103, pictures: 112 } };
const FILL = 14;
const KINDS = { words: FILL, pictures: FILL + 2, 'pictures and words': FILL + 4, 'a file and words': FILL + 6 };

// Whether the words under a file look as words alone, from the greys of the two (`plain`, below). Each row is within 1, and the
// top is not darker than the foot by more than 2 over the five rows. That sum counts one way: a shade only darkens. In dark the
// bot's top reads up to 4 lighter with no shade in it (Linux, 26 December 2026: 3.6). The conversation is drawn on a see-through
// layer of whole steps, so a see-through bubble is rounded once more than one on a whole ground, down: a step of 255 at the
// most, which nobody sees. The shade seen through the words takes 3.5 or more by reckoning (main-view.test.mjs has both).
export function asAlone(alone, under) {
  const off = alone && under && ['upper', 'lower'].map((k) => under[k].map((v, i) => Math.round((v - alone[k][i]) * 100) / 100)), sum = (a) => a.reduce((n, v) => n + v, 0);
  return { off, same: !!off && alone.tall === under.tall && off.flat().every((v) => Math.abs(v) <= 1) && sum(off[0]) - sum(off[1]) >= -2 };
}

export async function messageRing({ check, precondition, ev, open, base, until, windowFocus, stub, page, session, shot = async () => {} }) {
  const press = async (key, modifiers = 0) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: VK[key], modifiers }); };
  // Until nothing scrolls and no transition runs, three frames in a row, 3 s at most.
  const still = () => ev(async () => {
    const t = document.querySelector('.transcript'), end = performance.now() + 3000;
    for (let was = NaN, n = 0; n < 3 && performance.now() < end;) {
      await new Promise((ok) => requestAnimationFrame(ok));
      if (t.scrollTop === was && !document.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running')) n++; else { n = 0; was = t.scrollTop; }
    }
  });
  const look = async () => {
    await still();
    return ev((HEAD) => {
      const t = document.querySelector('.transcript'), v = t.getBoundingClientRect(), rows = [...t.querySelectorAll('[data-key]')], row = document.activeElement;
      const of = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, top: r.top, right: r.right, bottom: r.bottom }; };
      const next = row.nextElementSibling, both = row.matches?.('.turn-attached') && next && next.dataset.key === undefined && next.querySelector('.bubble');
      const from = of(row), to = both ? of(next) : from;
      const rings = [...t.querySelectorAll('.bubble, .tile, .file-box, .qcard-box')].filter((e) => { const s = getComputedStyle(e); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0; });
      return { at: rows.indexOf(row), top: t.scrollTop, view: [v.top + HEAD, v.bottom], whole: [from.top, to.bottom], rings: rings.map((e) => ({ on: e.matches('.bubble') ? 'words' : e.matches('.tile') ? 'picture' : 'file', mine: (e.closest('.turn') === row) || (!!both && e.closest('.turn') === next), ...of(e) })) };
    }, HEAD);
  };
  // Every pair in sight that is a message's own: the middles of its two, and the control that has the focus.
  const pairs = async () => {
    await still();
    return ev(() => {
      const mid = (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, a = document.activeElement;
      const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2 }; };
      const row = a.closest('.turn')?.matches('[data-key]') ? a.closest('.turn') : a.closest('.turn')?.previousElementSibling, next = row?.nextElementSibling;
      const words = row && (row.querySelector(':scope > .bubble') ?? (next && next.dataset.key === undefined ? next.querySelector('.bubble') : null)), tile = document.querySelectorAll('.turn-attached .tile');
      return {
        shown: [...document.querySelectorAll('.transcript .msg-actions:not(.pic-actions)')].filter((g) => { const s = getComputedStyle(g); return s.visibility === 'visible' && Number(s.opacity) > 0.99; }).map((g) => ({ reply: mid(g.querySelector('[data-act=reply]')), more: mid(g.querySelector('[data-act=more]')) })),
        on: a.closest('.msg-actions:not(.pic-actions)') ? a.dataset.act : a.matches('.turn') ? 'message' : a.closest('.transcript') ? 'other' : 'out', words: words ? box(words) : null,
        first: row?.querySelector('.tile') ? box(row.querySelector('.tile')) : null, menu: !!document.querySelector('.msg-menu'), last: tile.length ? box([...tile].at(-3)) : null,
      };
    });
  };
  const beside = (p, of) => !!of && p.shown.length === 1 && [[p.shown[0].reply, 18], [p.shown[0].more, 44]].every(([[x, y], off]) => Math.abs(of.x - off - x) <= 1 && Math.abs(of.y - y) <= 1);
  const inside = (a, b, view) => a >= view[0] - 0.5 && b <= view[1] + 0.5;
  // The ring as drawn, 2 px of the ink and none 2 px further in: round words across the middle of the top edge, which is
  // straight (a message of one line ends in half circles, whose outermost pixel is smoothed: 165 where the edge is 174);
  // round a picture across its right edge, halfway down.
  const drawn = async (l) => {
    const r = l.rings.at(-1); if (!r) return null;
    const img = decode((await page.send('Page.captureScreenshot', { format: 'png' })).data), y = Math.round((r.top + r.bottom) / 2), x = Math.round(r.right), mid = Math.round((r.x + r.right) / 2), top = Math.round(r.top);
    const at = (i, j) => (i >= 0 && i < img.width && j >= 0 && j < img.height ? img.at(i, j)[0] : null), px = (dx) => at(x + dx, y);
    return r.on === 'picture' ? { ring: [px(1), px(2)], beside: px(5) } : { ring: [at(mid, top), at(mid, top + 1)], beside: at(mid, top + 4) };
  };
  const rightly = (l, kind) => l.at === KINDS[kind] && l.rings.length === (kind === 'pictures' ? 3 : 1) && l.rings.every((r) => r.mine && r.on === (kind === 'pictures' ? 'picture' : 'words') && inside(r.top, r.bottom, l.view));
  const inkOf = (theme, kind) => INK[theme][kind === 'pictures' ? 'pictures' : 'words'];
  const inked = (d, ink) => !!d && d.ring.every((v) => v !== null && Math.abs(v - ink) <= 4) && Math.abs(d.beside - ink) > 20;
  const log = () => ev(() => document.querySelector('.transcript').focus({ preventScroll: true }));
  const go = async (k, way) => {
    await log();
    const rows = await ev(() => document.querySelectorAll('.transcript [data-key]').length);
    await press(way === 'ArrowDown' ? 'Home' : 'End', ALT);
    for (let n = way === 'ArrowDown' ? k : rows - 1 - k; n > 0; n--) await press(way, ALT);
    return look();
  };
  // The colour of a message of one line, clear of its ring and its words: five rows under its top edge and five over its foot, each the mean of 8 px.
  const plain = async (words, role) => {
    const box = () => ev((w) => { const b = [...document.querySelectorAll('.transcript .bubble')].find((x) => x.querySelector('.bubble-text')?.textContent.trim() === w), r = b?.getBoundingClientRect(); return r ? { x: r.x + r.width / 2, top: r.top, bottom: r.bottom } : null; }, words);
    // The bot's look on the same bubble: its colour alone is another, not its place.
    const as = (to) => ev(([w, to]) => { const b = [...document.querySelectorAll('.transcript .bubble')].find((x) => x.querySelector('.bubble-text')?.textContent.trim() === w); b.classList.remove('bubble-user', 'bubble-assistant'); b.classList.add(`bubble-${to}`); b.scrollIntoView({ block: 'center' }); }, [words, to]);
    if (!(await box())) return null;
    await as(role); await still();
    const r = await box(), img = decode((await page.send('Page.captureScreenshot', { format: 'png' })).data), x = Math.round(r.x), top = Math.round(r.top), foot = Math.round(r.bottom);
    await as('user');
    const row = (y) => Array.from({ length: 8 }, (_, i) => img.at(x + i, y)[0]).reduce((a, b) => a + b) / 8;
    return { tall: foot - top, upper: [2, 3, 4, 5, 6].map((n) => row(top + n)), lower: [7, 6, 5, 4, 3].map((n) => row(foot - n)) };
  };
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

  const id = createHash('sha256').update(picture).digest('hex'), file = 'f'.repeat(64);
  const att = (i, type, name, bytes) => ({ id: i, media_type: type, byte_size: bytes, url: `/v1/chat/sessions/${session}/attachments/${i}`, name });
  const pics = ['a.png', 'b.png', 'c.png'].map((n) => att(id, 'image/png', n, picture.length)), note = [att(file, 'text/plain', 'note.txt', 25)];
  const kept = stub.rows, before = await ev(() => document.documentElement.getAttribute('data-theme')).catch(() => null);
  stub.pictures.set(`${session}/${id}`, { data: picture.toString('base64'), media_type: 'image/png' });
  const fill = (n) => Array.from({ length: n }, (_, i) => ({ role: i % 2 ? 'user' : 'assistant', source_markdown: `Line ${i + 1} of what was said around it.` }));
  const mine = (source_markdown, attachments) => ({ role: 'user', source_markdown, ...(attachments && { attachments }) }), said = { role: 'assistant', source_markdown: 'Got it.' };
  stub.rows = [...fill(FILL), mine('Only words here.'), said, mine('', pics), said, mine('Name the colour of each square in one line.', pics), said, mine('What does this file say?', note), ...fill(FILL)].map((r, i) => ({ seq: i + 1, ...r }));
  const total = stub.rows.length;
  try {
    for (const width of [1042, 390]) {
      await size(width, 760);
      await open(`${base}/`); await windowFocus(true);
      await until(() => ev((n) => document.querySelectorAll('.transcript [data-key]').length === n && [...document.querySelectorAll('.tile img')].length === 6 && [...document.querySelectorAll('.tile img')].every((x) => x.naturalWidth > 0), total), 30000, 'the messages and their pictures').catch(() => {});
      precondition(`${width}: ${total} messages stand in the conversation, more than it has room for`, await ev((n) => { const t = document.querySelector('.transcript'); return t.querySelectorAll('[data-key]').length === n && t.scrollHeight > t.clientHeight + 400; }, total));
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 }); // no message under the pointer
      for (const theme of ['dark', 'light']) {
        await ev((t) => (t === 'light' ? document.documentElement.setAttribute('data-theme', t) : document.documentElement.removeAttribute('data-theme')), theme);
        for (const kind of Object.keys(KINDS)) for (const way of theme === 'dark' ? ['ArrowDown', 'ArrowUp'] : ['ArrowDown']) {
          const l = await go(KINDS[kind], way), d = await drawn(l), p = await pairs();
          check(`${width}, ${theme}, Alt+${way} to ${kind}: a ring of 2 px in ${inkOf(theme, kind)} round ${kind === 'pictures' ? 'each picture' : 'the words alone'}, and the whole message in sight`, rightly(l, kind) && inside(...l.whole, l.view) && inked(d, inkOf(theme, kind)), { l, d });
          check(`${width}, ${theme}, Alt+${way} to ${kind}: Reply and More, one pair, stand 18 and 44 from ${kind === 'pictures' ? 'the pictures' : 'the words'} and level with their middle`, beside(p, kind === 'pictures' ? p.first : p.words), p);
        }
        await ev(() => document.activeElement.blur());
        for (const role of ['user', 'assistant']) {
          const alone = await plain('Only words here.', role), under = await plain('What does this file say?', role);
          const { off, same } = asAlone(alone, under);
          check(`${width}, ${theme}: ${role === 'user' ? 'your' : "the bot's"} words under a file have the colour of words alone, as even at the top as at the foot`, same, { off, alone, under });
        }
      }
      await ev(() => document.documentElement.removeAttribute('data-theme'));

      for (const kind of ['pictures and words', 'a file and words']) for (const [key, from, most] of [['Tab', '.share', 3], ['Shift+Tab', '.prompt', 30]]) {
        await go(KINDS[kind], 'ArrowDown');
        await ev((s) => { document.querySelector(s).focus(); document.querySelector('.transcript').scrollTop = 0; }, from);
        let l = await look();
        for (let n = 0; n < most && l.at !== KINDS[kind]; n++) { await press('Tab', key === 'Tab' ? 0 : SHIFT); l = await look(); }
        check(`${width}: ${key} from ${from === '.share' ? 'the header' : 'Prompt'} to ${kind}: the ring round the words, the whole message in sight`, rightly(l, kind) && inside(...l.whole, l.view), l);
      }

      for (const kind of ['pictures and words', 'a file and words']) {
        await go(KINDS[kind], 'ArrowDown');
        const met = []; let p, ok = true;
        for (let n = 0; n < 16; n++) { await press('Tab'); p = await pairs(); if (p.on === 'reply' || p.on === 'more') { met.push(p.on); ok &&= beside(p, p.words); } if (p.on === 'out' || p.on === 'more') break; }
        const at = await look();
        for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: VK.Enter, ...(type === 'keyDown' && { text: '\r' }) });
        const open = await pairs(); await press('Escape'); const shut = await pairs();
        await press('ArrowDown', ALT); const next = await look();
        check(`${width}: Tab from ${kind} comes to Reply, then More, once each, beside the words; More's menu opens there, Escape gives the focus back, and Alt+Down goes on to the next message`, met.join() === 'reply,more' && ok && open.menu && !shut.menu && shut.on === 'more' && beside(shut, shut.words) && next.at === KINDS[kind] + 1, { met, ok, p, open, shut, at: at.at, next: next.at });
      }
      await go(KINDS['pictures and words'], 'ArrowDown'); await ev(() => document.activeElement.blur());
      const pic = (await pairs()).last; // the row's first picture
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pic.x + 20, y: pic.y + 20 });
      const under = await pairs();
      check(`${width}: with the pointer on a picture sent with words, they stand beside the pictures alone (control)`, beside(under, under.last), under);
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });

      // The pointer left lying on a picture while the keyboard is in the message, and then moved there: the keyboard's pair
      // stays, alone (the two do the same, and a picture's own two are still on its pill). All the way out with Tab.
      await go(KINDS['pictures and words'], 'ArrowDown');
      const lies = (await pairs()).last;
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: lies.x + 20, y: lies.y + 20 });
      const lying = await pairs();
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: lies.x + 30, y: lies.y + 30 });
      const moved = await pairs(), way = [], at = [];
      for (let n = 0; n < 16; n++) { await press('Tab'); const p = await pairs(); if (p.on === 'out') { way.push('out'); break; } if (p.on === 'reply' || p.on === 'more') { way.push(p.on); at.push(p); await shot(`pair-${width}-${p.on}`); } }
      check(`${width}: with the pointer on a picture while the keyboard is in the message, lying there or moved, one pair stands, beside the words, also with the keyboard on Reply and More themselves, and Tab meets it once on its way out`, beside(lying, lying.words) && beside(moved, moved.words) && at.every((p) => beside(p, p.words)) && way.join() === 'reply,more,out', { lying, moved, at, way });
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });

      // A touch screen with a keyboard: nothing is ever under a pointer there. Back from More, past the pictures.
      await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await go(KINDS['pictures and words'], 'ArrowDown');
      const touch = await ev(() => matchMedia('(hover: none)').matches), back = [];
      for (let n = 0; n < 16 && (await pairs()).on !== 'more'; n++) await press('Tab');
      for (let n = 0; n < 16; n++) { await press('Tab', SHIFT); const p = await pairs(); back.push(p.on); if (p.on === 'message' || p.on === 'out') break; }
      check(`${width}: with touch only and a keyboard, Shift+Tab from More meets Reply once, then the pictures, then the message`, touch && back[0] === 'reply' && back.filter((v) => v === 'reply' || v === 'more').length === 1 && back.at(-1) === 'message', { touch, back });
      await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });

      // In the middle of the window, with what is beside it in sight too: the keys move the focus and nothing else.
      await go(KINDS['pictures and words'], 'ArrowDown');
      await ev(() => { const t = document.querySelector('.transcript'), r = document.activeElement.getBoundingClientRect(), v = t.getBoundingClientRect(); t.scrollTop += r.top - v.top - 240; });
      const stood = (await look()).top, tops = [];
      for (const [k, m] of [['ArrowDown', ALT], ['ArrowUp', ALT], ['ArrowUp', ALT], ['ArrowDown', ALT], ['Tab', 0], ['Tab', SHIFT]]) { await press(k, m); const l = await look(); tops.push(l.top); }
      check(`${width}: with it all in sight, Alt+Down, Alt+Up, Tab and Shift+Tab scroll nothing (control)`, tops.length === 6 && tops.every((v) => v === stood), { stood, tops });

      // Too low a window for the pictures and the words at once.
      await size(width, 300);
      for (const way of ['ArrowDown', 'ArrowUp']) {
        const l = await go(KINDS['pictures and words'], way), room = l.view[1] - l.view[0];
        check(`${width} by 300, Alt+${way}: the message is taller than the room, and its words with the ring are whole in sight`, (width === 390 || l.whole[1] - l.whole[0] > room) && rightly(l, 'pictures and words'), { l, room });
      }
    }
  } finally {
    stub.rows = kept; stub.pictures.delete(`${session}/${id}`);
    await ev((t) => (t ? document.documentElement.setAttribute('data-theme', t) : document.documentElement.removeAttribute('data-theme')), before).catch(() => {});
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  }
}
