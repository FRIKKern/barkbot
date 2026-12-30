// A picture that has not come yet, stepped to in the viewer (Viewer.tsx, viewer.css .viewer-late): the stage draws nothing of the picture
// before it and says Loading till the new one is in. Six stored pictures, each in a colour of its own; the stand-in holds back the bytes of
// the fourth and the sixth (`late`, behaviour.mjs). Opened at the third, its own picture focused, then Right. What is drawn is read off the
// page's pixels. Before: the third stood there, under "four.png · 4 / 6", till the fourth had come.
// Right before each of the two is let go it is looked at again: still nothing of the one before, the word still to be seen, no failure line.
// Then the fourth comes: it is drawn, the word goes, not before, the focus is where it was, and the polite status has said Loading once.
// The old 400% pan and 125% pill while waiting now give way to fit and no pill, even with the previous picture's dimensions simulated.
// Loading stays centred, also at 320 x 268. A cached picture needs no Loading. Corrupt bytes get one Try again before the final line.
// On a fresh visit a late picture fails, then comes back fitted on Try again. Only then does + give 125%.
// At 1042 wide in dark and 390 in light. Every wait that runs out is a red.
// BARKBOT_SHOTS=<folder> saves viewer-late-<theme>-<width>.png. Run on the live page against the stand-in Barkpark (behaviour.mjs).
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { decode } from './pixels.mjs';

const PICS = [['one.png', [200, 40, 40]], ['two.png', [40, 160, 60]], ['three.png', [32, 96, 160]], ['four.png', [200, 120, 20]], ['five.png', [120, 60, 170]], ['six.png', [20, 150, 150]]];
const [, , THREE, FOUR, FIVE] = PICS.map(([, colour]) => colour);
const line = (n) => `${PICS[n - 1][0]} · ${n} / 6`, told = (n) => `${PICS[n - 1][0]}, ${n} of 6`;
const NO_PICTURE = 'This picture cannot be shown';
const LATER = 'This picture could not be loaded just now';

/** A made-up picture, 200 square, in one colour. */
function plain(colour) {
  const part = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(200, 0); head.writeUInt32BE(200, 4); head[8] = 8; head[9] = 2;
  const row = Buffer.from([0, ...Array.from({ length: 200 }, () => colour).flat()]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(Buffer.concat(Array.from({ length: 200 }, () => row)))), part('IEND', Buffer.alloc(0))]);
}
const [W, H] = [200, 200];
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 4);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const centred = (w, v) => w && [0, 1].every((i) => {
  const start = v.stage[i], end = start + v.size[i];
  return start <= w[i] && w[i] < w[i + 2] && w[i + 2] <= end && Math.abs((w[i] + w[i + 2] - start - end) / 2) <= 2;
});

export async function viewerLate({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const run = Date.now().toString(36), gates = [], made = []; // pictures of this run's own: the browser keeps those it has had
  const rowsBefore = stub.rows;
  let themeBefore; // the stored choice and the attribute can differ (Follow system)
  const resize = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const seen = () => ev(() => {
    const d = document.querySelector('[role=dialog].viewer'), st = d?.querySelector('.viewer-stage');
    if (!st) return null;
    const box = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    // The letters' own place, not that of the element they are in, which may be larger.
    const letters = (el) => { const r = document.createRange(); r.selectNodeContents(el); return box(r); };
    const img = st.querySelector('img'), word = [...st.querySelectorAll('*')].find((el) => !el.children.length && el.textContent.trim() === 'Loading');
    const retry = st.querySelector('.viewer-retry'), on = document.activeElement, caption = d.querySelector('.viewer-caption');
    const controls = ['[aria-label="Mark up image"]', '[aria-label="Download media"]', '.viewer-copy'];
    return {
      retry: retry?.textContent ?? null, ready: !!retry && !retry.matches(':disabled, [aria-disabled=true], [aria-busy=true]'),
      onRetry: !!retry && on === retry, inViewer: d.contains(on), onThumb: on === d.querySelector('.viewer-thumb.on'),
      actions: controls.map((s) => d.querySelector(s)?.matches(':enabled:not([aria-disabled=true])') ?? null),
      pills: window.__viewerLate?.pills ?? [], taken: window.__viewerLate?.taken ?? [],
      line: d.querySelector('.viewer-caption').textContent, said: d.querySelector('.viewer-said').textContent,
      img: img && { alt: img.alt, src: img.src, isIn: img.complete && img.naturalWidth > 0, waits: !img.complete, box: box(img), focused: on === img },
      how: st.classList.contains('scaled') ? 'scaled' : st.classList.contains('zoomed') ? 'own' : 'fitted',
      size: [st.clientWidth, st.clientHeight], viewport: [innerWidth, innerHeight], pill: d.querySelector('.viewer-zoom')?.textContent ?? null,
      from: [st.scrollLeft, st.scrollTop], room: [st.scrollWidth - st.clientWidth, st.scrollHeight - st.clientHeight],
      word: word ? { box: letters(word), full: word.checkVisibility() && getComputedStyle(word).opacity === '1' } : null,
      broken: st.querySelector('.viewer-broken p')?.textContent ?? null, stage: box(st), caption: getComputedStyle(caption).display === 'none' ? null : box(caption),
      thumbs: [...d.querySelectorAll('.viewer-thumb')].map((b) => { const i = b.querySelector('img'); return !!i && i.complete && i.naturalWidth > 0; }),
    };
  });
  // Waits till `read` gives what is wanted: whether it did, and what it gave last.
  const comes = async (what, want, read = seen) => {
    let last = null, late = null;
    await until(async () => { last = await read(); return !!last && want(last); }, 8000, what).catch((e) => { late = e.message; });
    return { ok: late === null, last, late };
  };
  const shot = async (clip) => (await page.send('Page.captureScreenshot', { format: 'png', ...(clip && { clip }) })).data;
  const colourAt = async ([x, y]) => decode(await shot({ x: Math.round(x), y: Math.round(y), width: 1, height: 1, scale: 1 })).at(0, 0);
  const drawn = (at, colour) => comes(`rgb ${colour} in the stage`, (c) => near(c, colour), () => colourAt(at));
  // Every text the status has had since the viewer opened, how many times Loading was put in the stage, seen or not, and how many times
  // it was taken out while the picture there was still waited for.
  const log = () => ev(() => ({ said: [...window.__viewerLate.said], words: window.__viewerLate.words, early: window.__viewerLate.early }));
  // Whether the word can be read: whole inside the part of the stage that shows, over the picture's name, and drawn, its letters on the
  // page's ground and on no picture.
  const readable = async (v, ground) => {
    const w = v?.word?.box, s = v?.stage;
    if (!v?.word?.full || !(w[0] >= s[0] && w[1] >= s[1] && w[2] <= s[2] && w[3] <= Math.min(s[3], v.caption?.[1] ?? s[3]))) return { ok: false, word: v?.word ?? null, stage: s };
    const x = Math.floor(w[0]), y = Math.floor(w[1]);
    const of = decode(await shot({ x, y, width: Math.ceil(w[2]) - x, height: Math.ceil(w[3]) - y, scale: 1 })), all = of.width * of.height;
    let bare = 0;
    for (let i = 0; i < all; i++) if (near(of.at(i % of.width, Math.floor(i / of.width)), ground)) bare++;
    return { ok: all - bare >= 30 && bare >= all / 2, letters: all - bare, bare, word: v.word, stage: s };
  };
  // Picture `n`, still held: what is drawn and what is written, with the state read before the pixels and after them.
  const waiting = async (n, spot, ground) => {
    const v = await seen(), colour = await colourAt(spot), word = await readable(v, ground), then = await seen();
    const held = [v, then].every((s) => s?.line === line(n) && s.img?.waits && s.thumbs.length === 6 && s.thumbs[n - 1] === false);
    const failed = [v, then].some((s) => s?.broken !== null || s.said.trim() === NO_PICTURE);
    return { hidden: near(colour, ground), read: word.ok, held, failed, colour, ground, word, v, then };
  };
  const press = async (k, code, vk, more = {}) => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk, ...more, ...(type === 'keyUp' && { text: undefined }) }); };

  try {
    await open(`${base}/`);
    themeBefore = await ev(() => [localStorage.getItem('barkbot.theme'), document.documentElement.getAttribute('data-theme')]);
    for (const [theme, width, height] of [['dark', 1042, 760], ['light', 390, 800]]) {
      const at = `${theme}, ${width} wide`;
      const ids = PICS.map(([n]) => createHash('sha256').update(`viewer late ${n} ${theme} ${run}`).digest('hex'));
      const files = PICS.map(([, colour]) => ({ data: plain(colour).toString('base64'), media_type: 'image/png' }));
      const asked = {}, held = {};
      for (const n of [4, 6]) {
        asked[n] = 0; held[n] = Promise.withResolvers(); gates.push(held[n]);
        files[n - 1].late = async () => { asked[n]++; await held[n].promise; };
      }
      ids.forEach((id, i) => { made.push(id); stub.pictures.set(`${session}/${id}`, files[i]); });
      stub.rows = [{ seq: 1, role: 'user', source_markdown: 'six pictures, two of them slow', attachments: ids.map((id, i) => ({ id, media_type: 'image/png', byte_size: Buffer.from(files[i].data, 'base64').length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: PICS[i][0] })) }];
      await resize(width, height);
      await ev((t) => localStorage.setItem('barkbot.theme', t), theme);
      const openThird = async () => {
        await open(`${base}/`);
        const tiles = await comes('the three tiles', (t) => t.length === 3, () => ev(() => [...document.querySelectorAll('.turn-attached .picture-tiles .tile-open')].map((t) => { const r = t.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })));
        precondition(`${at}: the stored row with six pictures shows three tiles`, tiles.ok, tiles);
        await click(...tiles.last[2]);
      };
      await openThird();

      // The third open and drawn, the fifth in, the fourth and the sixth asked for and held.
      const third = await comes('the third picture', (v) => v.line === line(3) && v.img?.isIn && v.thumbs[4]);
      precondition(`${at}: the third tile opens the viewer at "${line(3)}", loaded, and the strip has the fifth`, third.ok, third);
      const [l, t, r] = third.last.img.box, spot = [(l + r) / 2, t + 40], beside = [(l + r) / 2, t - 30]; // in the picture, clear of its middle, where the word comes; and over it
      const asks = await comes('both slow pictures asked for', (a) => a[4] > 0 && a[6] > 0, async () => asked);
      const watch = () => ev(() => {
        const d = document.querySelector('[role=dialog].viewer'), st = d.querySelector('.viewer-stage'), status = d.querySelector('.viewer-said');
        const it = (window.__viewerLate = { said: [], words: 0, early: 0, pills: [], taken: [] });
        let last = status.textContent, was = st.textContent.includes('Loading');
        const look = new MutationObserver(() => {
          if (status.textContent !== last) it.said.push((last = status.textContent));
          const is = st.textContent.includes('Loading');
          if (is && !was) it.words++;
          if (was && !is && st.querySelector('img')?.complete === false) it.early++;
          was = is;
          // Remember even a pill that has already gone by the next read.
          const pill = d.querySelector('.viewer-zoom');
          if (pill && pill.checkVisibility({ opacityProperty: true, visibilityProperty: true })) it.pills.push(pill.textContent);
        });
        look.observe(d.querySelector('.viewer-media'), { childList: true, characterData: true, subtree: true });
        const events = new AbortController();
        const taken = (e) => {
          if (!e.defaultPrevented || st.querySelector('img')?.complete !== false) return;
          if (e.type === 'wheel' && e.metaKey && e.deltaY < 0) it.taken.push('wheel');
          if (e.type === 'keydown' && ['+', '0', 'Enter'].includes(e.key)) it.taken.push(e.key);
        };
        st.addEventListener('wheel', taken, { signal: events.signal });
        window.addEventListener('keydown', taken, { signal: events.signal });
        it.stop = () => { look.disconnect(); events.abort(); };
        st.querySelector('img').focus({ preventScroll: true });
      });
      await watch();
      const blue = await drawn(spot, THREE), ground = await colourAt(beside), before = await seen();
      precondition(`${at}: the third is drawn and has the focus, there is no Loading, and the fourth and the sixth are held`,
        asks.ok && blue.ok && !near(ground, THREE) && before.line === line(3) && before.img.focused && !before.word && before.said === '' && before.broken === null && !before.thumbs[3] && !before.thumbs[5], { asked, blue, ground, before });

      // Right, to the fourth, which has not come.
      await key('ArrowRight');
      const four = await comes('the line of the fourth', (v) => v.line === line(4));
      precondition(`${at}: Right goes to "${line(4)}"`, four.ok, four);
      const instead = await colourAt(spot), under = await colourAt(beside);
      check(`${at}: Right to a picture that has not come: under "${line(4)}" nothing of the third is drawn, only the page's ground (the third stood there before)`, !near(instead, THREE) && near(instead, under), { instead, under, third: THREE });
      const word = await comes('Loading in the stage', (v) => v.word?.full), w = word.last?.word?.box, st = word.last?.stage;
      check(`${at}: "Loading" is read in the stage meanwhile, inside it and over the picture's name (nothing said so before)`,
        word.ok && w[0] >= st[0] && w[1] >= st[1] && w[2] <= st[2] && w[3] <= word.last.caption[1], word);
      if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, `viewer-late-${theme}-${width}.png`), Buffer.from(await shot(), 'base64'));
      const spoken = await comes('Loading in the status', (v) => v.said === 'Loading');
      const waits = await seen();
      check(`control, ${at}: the focus is still on the stage's picture, and the fourth is still held`, waits.line === line(4) && waits.img?.focused === true && !waits.img.isIn && !waits.thumbs[3], { waits });

      // Looked at again, a second and more later, right before it is let go.
      const still = await waiting(4, spot, ground);
      check(`${at}: right before the fourth is let go: still nothing of the third, and "Loading" still to be read`, still.held && still.hidden && still.read, { still });
      check(`control, ${at}: the fourth is still held then, and no line says it cannot be shown`, still.held && !still.failed, { still });

      // The fourth comes.
      held[4].resolve();
      const orange = await drawn(spot, FOUR), here = await comes('the fourth in, and no Loading', (v) => v.img?.isIn && !v.word && v.said !== 'Loading');
      check(`control, ${at}: when it comes it is drawn, with no Loading left, and the focus is where it was`, orange.ok && here.ok && here.last.line === line(4) && here.last.img.focused, { orange, here });
      const first = await log();
      check(`${at}: the polite status said the name, then Loading once, and nothing more as the picture came`, spoken.ok && same(first.said, [told(4), 'Loading', '']), { spoken, first });

      check(`${at}: "Loading" was put in the stage once, and stayed till the fourth was in`, first.words === 1 && first.early === 0, { first });

      // To one the browser has, and back.
      const ready = await seen();
      precondition(`${at}: at the fourth, the browser has the fifth and there is no Loading`, ready.line === line(4) && ready.thumbs[4] && !ready.word, { ready });
      await key('ArrowRight');
      const violet = await drawn(spot, FIVE), five = await comes('the fifth', (v) => v.line === line(5) && v.said === told(5));
      precondition(`${at}: the fifth is open and drawn`, violet.ok && five.ok && !five.last.word, { violet, five });
      await key('ArrowLeft');
      const again = await drawn(spot, FOUR), back = await comes('the fourth again', (v) => v.line === line(4) && v.said === told(4));
      const quick = await log();
      check(`control, ${at}: to a picture the browser has, and back: each is drawn, Loading is never put in the stage, and the status says the names only, nothing between the fourth's coming and the first of them`,
        again.ok && back.ok && quick.words === first.words && same(quick.said, [...first.said, told(5), told(4)]), { again, back, first, quick });

      // To the sixth, late too, and then it is no picture.
      await key('ArrowRight');
      const violet2 = await drawn(spot, FIVE), from = await seen();
      precondition(`${at}: at the fifth, drawn, with no Loading, and the sixth held`, violet2.ok && from.line === line(5) && !from.word && from.said !== 'Loading' && from.broken === null && !from.thumbs[5], { violet2, from });
      await key('ArrowRight');
      const six = await comes('Loading for the sixth', (v) => v.line === line(6) && v.word?.full), stays = await colourAt(spot);
      check(`${at}: to the sixth, late too: Loading again, and nothing of the fifth`, six.ok && !near(stays, FIVE) && near(stays, ground), { six, stays, ground });

      // Keep the old dimensions through the wheel and +. The actual pan now follows a successful retry below.
      const oldSize = () => ev(([w, h]) => {
        const i = document.querySelector('[role=dialog].viewer .viewer-stage img');
        if (Object.hasOwn(i, 'naturalWidth') || Object.hasOwn(i, 'naturalHeight')) throw new Error('Already overridden');
        window.__viewerLate.pending = i;
        Object.defineProperties(i, { naturalWidth: { configurable: true, value: w }, naturalHeight: { configurable: true, value: h } });
      }, [W, H]);
      const ownSize = () => ev(() => {
        const i = window.__viewerLate.pending;
        delete i.naturalWidth; delete i.naturalHeight;
        return i === document.querySelector('.viewer-stage img') && !Object.hasOwn(i, 'naturalWidth') && !Object.hasOwn(i, 'naturalHeight');
      });
      await oldSize();
      const heldSix = (v) => v?.line === line(6) && v.img?.waits && v.thumbs.length === 6 && v.thumbs[5] === false;
      const quiet = (v) => heldSix(v) && v.how === 'fitted' && !v.pill && !v.pills.length && v.word?.full && centred(v.word.box, v);
      const start = await seen(), s0 = start.stage, mid = [Math.round((s0[0] + s0[2]) / 2), Math.round((s0[1] + s0[3]) / 2)];
      const wheel = async () => {
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: mid[0], y: mid[1] });
        await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: mid[0], y: mid[1], deltaX: 0, deltaY: -400, modifiers: 4 });
      };
      precondition(`${at}: the sixth is held and fitted before the wheel`, quiet(start) && !start.taken.length, { start });
      await wheel();
      await until(async () => same((await seen()).taken, ['wheel']), 5000, 'the held picture took Command+scroll');
      const afterWheel = await waiting(6, spot, ground);
      check(`${at}: Command+scroll while loading leaves the sixth fitted without a pill, Loading centred and readable, the fifth hidden`,
        afterWheel.held && afterWheel.hidden && afterWheel.read && quiet(afterWheel.v) && quiet(afterWheel.then), { afterWheel });

      // The strip can be below the stage or beside it. Use the visible stage in either case.
      try {
        await resize(320, 268);
        const low = await comes('the held sixth in the low window', (v) => heldSix(v) && same(v.viewport, [320, 268]));
        precondition(`${at}: no zoom before Plus at 320 x 268`, low.ok && quiet(low.last) && same(low.last.taken, ['wheel']), { low });
        await press('+', 'Equal', 187, { modifiers: 8, text: '+' });
        await until(async () => same((await seen()).taken, ['wheel', '+']), 5000, 'the held picture took +');
        const letters = await readable(await seen(), ground), afterPlus = await seen();
        check(`${at}: + at 320 x 268 leaves Loading centred above the caption without a pill or a zoom`,
          letters.ok && same(afterPlus.viewport, [320, 268]) && quiet(afterPlus), { letters, afterPlus });
        precondition(`${at}: still fitted before 0 in the low window`, quiet(afterPlus) && same(afterPlus.taken, ['wheel', '+']), { afterPlus });
        await press('0', 'Digit0', 48, { text: '0' });
        await until(async () => same((await seen()).taken, ['wheel', '+', '0']), 5000, 'the held picture took 0');
      } finally {
        await resize(width, height);
      }
      const restored = await comes('back at the original size', (v) => same(v.viewport, [width, height]) && heldSix(v) && same(v.stage, s0) && v.said === 'Loading');
      const own = await ownSize();
      precondition(`${at}: 0 leaves the sixth fitted, no pill, back at its own dimensions`, restored.ok && quiet(restored.last) && own, { restored, own });

      // Right before it is let go.
      const last = await waiting(6, spot, ground);
      check(`${at}: right before the sixth is let go: still nothing of the fifth, and "Loading" still to be read`, last.held && last.hidden && last.read, { last });
      check(`control, ${at}: the sixth is still held then, and "${NO_PICTURE}" neither stands there nor is said`, last.held && !last.failed, { last });
      files[5].data = Buffer.from('this is no picture').toString('base64');
      held[6].resolve();
      const retry = async (beforePress) => {
        const offered = await comes('Try again after the first 200', (v) => v.broken === LATER && v.said.trim() === LATER && v.ready && v.onThumb);
        precondition(`${at}: the first failure offers Try again and moves focus to the sixth thumb`, offered.ok && offered.last.line === line(6) &&
          !offered.last.img && !offered.last.word && same(offered.last.actions, [false, false, false]), { offered });
        await ev(() => document.querySelector('.viewer-retry').focus());
        const button = await seen();
        precondition(`${at}: the focused Try again is ready, with no image or final line`, button.onRetry && button.ready && button.retry === 'Try again' &&
          button.line === line(6) && button.broken === LATER && button.said.trim() === LATER && !button.img && !button.word, { button });
        beforePress?.();
        await key('Enter');
      };
      await retry();
      const lost = await comes('the final line after Try again', (v) => v.broken === NO_PICTURE && v.said.trim() === NO_PICTURE && v.inViewer);
      const failures = (await log()).said.map((s) => s.trim()).filter(Boolean).slice(quick.said.filter(Boolean).length);
      check(`${at}: after one retry "${NO_PICTURE}" stands there and is said once, with no Loading or button`,
        lost.ok && lost.last.line === line(6) && !lost.last.word && !lost.last.img && lost.last.retry === null &&
        same(failures, [told(5), told(6), 'Loading', LATER, NO_PICTURE]), { lost, failures });
      precondition(`${at}: focus is in the viewer after the button goes`, lost.ok && !lost.last.retry, { lost });
      await key('Escape');

      // A different sixth, so the browser cannot reuse either corrupt response. Its retry will succeed.
      const id = createHash('sha256').update(`recover ${theme} ${run}`).digest('hex'), slow = Promise.withResolvers();
      gates.push(slow); made.push(id);
      let requested = false, retried = false;
      stub.pictures.set(`${session}/${id}`, { data: files[5].data, media_type: 'image/png', late: () => { requested = true; return slow.promise; } });
      stub.rows[0].attachments[5] = { ...stub.rows[0].attachments[5], id, url: `/v1/chat/sessions/${session}/attachments/${id}` };
      await openThird();
      await until(async () => {
        const v = await seen();
        return requested && v?.img?.isIn && !v.word && v.said === '';
      }, 8000, 'the third is in and the new sixth held');
      await watch();
      const thirdAgain = await seen();
      precondition(`${at}: the third is focused before End, the new sixth still out`, thirdAgain.line === line(3) && thirdAgain.img.focused &&
        thirdAgain.img.isIn && !thirdAgain.word && !thirdAgain.thumbs[5] && !thirdAgain.pills.length, { thirdAgain });
      await key('End');
      const pending = await comes('the new sixth is late', (v) => heldSix(v) && v.said === 'Loading' && v.word?.full);
      precondition(`${at}: the late sixth has its new address and no failure yet`, pending.ok && pending.last.img.src.includes(id) &&
        !pending.last.broken && !pending.last.retry && quiet(pending.last), { pending });
      // At this height the old 200 square would open at its own size via Enter, bypassing the wheel's guard.
      await oldSize();
      try {
        await resize(320, 268);
        const short = await comes('the late sixth at 320 x 268', (v) => same(v.viewport, [320, 268]) && v.size[1] < H);
        precondition(`${at}: Enter starts fitted on the incomplete image`, short.ok && quiet(short.last) && short.last.img.focused && !short.last.taken.length, { short });
        await key('Enter');
        await until(async () => same((await seen()).taken, ['Enter']), 5000, 'Enter reached the pending picture');
        const ink = await readable(await seen(), ground), entered = await seen();
        check(`${at}: Enter cannot open the pending picture at the previous picture's size`, ink.ok && quiet(entered), { ink, entered });
      } finally {
        await resize(width, height);
      }
      const normal = await comes('the late sixth back at full height', (v) => heldSix(v) && same(v.stage, s0));
      precondition(`${at}: still loading before the failure, dimensions restored`, normal.ok && normal.last.img.focused && normal.last.said === 'Loading' && await ownSize(), { normal });
      slow.resolve();
      const good = plain(PICS[5][1]).toString('base64');
      await retry(() => {
        stub.pictures.set(`${session}/${id}`, { data: good, media_type: 'image/png', late: async () => { retried = true; } });
      });
      const whole = (v) => v?.line === line(6) && v.img?.isIn && v.img.src.includes(id) && /[?&]retry=1$/.test(v.img.src) &&
        v.thumbs[5] && !v.word && !v.broken && v.retry === null && v.inViewer && same(v.actions, [true, true, true]);
      const recovered = await comes('the retry loads the sixth', (v) => retried && whole(v) && v.said === 'six.png loaded');
      const teal = await drawn(spot, PICS[5][1]), fit = await seen();
      const wide = (v) => v.img.box[2] - v.img.box[0];
      precondition(`${at}: Try again drew the sixth fitted, with no previous pill or zoom and all actions back`, recovered.ok && teal.ok &&
        whole(fit) && fit.how === 'fitted' && Math.abs(wide(fit) - W) < 1 && fit.said === 'six.png loaded' && !fit.pill && !fit.pills.length, { recovered, teal, fit });
      await press('+', 'Equal', 187, { modifiers: 8, text: '+' });
      const plus = await comes('the first zoom after recovery', (v) => whole(v) && v.pills.length > 0);
      const said = (await log()).said.map((s) => s.trim()).filter(Boolean);
      check(`${at}: late, failed, Try again, whole, then + shows and says 125% and draws 250 px`, plus.ok && plus.last.how === 'scaled' &&
        plus.last.pills.at(-1) === '125%' && plus.last.said === '125%' && Math.abs(wide(plus.last) - W * 1.25) < 1 &&
        same(said, [told(6), 'Loading', LATER, 'six.png loaded', '125%']), { fit, plus, said });

      // The same pan and reset as before, now on the whole picture.
      precondition(`${at}: zoomed before 0`, plus.ok && plus.last.how === 'scaled', { plus });
      await press('0', 'Digit0', 48, { text: '0' });
      const reset = await comes('0 fits the sixth', (v) => whole(v) && v.how === 'fitted' && v.said === 'Fitted');
      precondition(`${at}: fitted before the wheel`, reset.ok && Math.abs(wide(reset.last) - W) < 1 && same(reset.last.stage, s0), { reset });
      await wheel();
      const grown = await comes('the stage at 400%', (v) => whole(v) && v.how === 'scaled' && Math.abs(wide(v) - 4 * W) < 1);
      precondition(`${at}: Command+scroll takes the sixth to 400%, taller than the stage`, grown.ok && grown.last.room[1] > 100, { grown });
      const pan = async (arrow, code, axis, sign = 1) => {
        const before = await seen(), edge = sign > 0 ? before.room[axis] : 0;
        precondition(`${at}: room for Shift+${arrow} on the sixth`, whole(before) && before.how === 'scaled' && sign * (edge - before.from[axis]) > 1, { before });
        await press(arrow, arrow, code, { modifiers: 8 });
        const moved = await comes(`Shift+${arrow} pans the sixth`, (v) => whole(v) && v.how === 'scaled' && sign * (v.from[axis] - before.from[axis]) > 1);
        precondition(`${at}: Shift+${arrow} moved the stage`, moved.ok, { before, moved });
      };
      await pan('ArrowDown', 40, 1);
      if (width === 390) {
        await pan('ArrowLeft', 37, 0, -1);
        await pan('ArrowRight', 39, 0);
        await pan('ArrowRight', 39, 0);
      }
      const far = (v) => whole(v) && v.how === 'scaled' && v.from[1] > 100 && v.from.every((f, i) => f >= v.room[i] - 1);
      const corner = await comes('the far corner', far);
      precondition(`${at}: panned to the far corner before 0`, corner.ok && far(await seen()), { grown, corner });
      await press('0', 'Digit0', 48, { text: '0' });
      const fitted = await comes('fitted again', (v) => whole(v) && v.how === 'fitted');
      precondition(`${at}: 0 fits the panned picture again`, fitted.ok && Math.abs(wide(fitted.last) - W) < 1, { fitted });
      await key('Escape');
    }
  } finally {
    gates.forEach((g) => g.resolve());
    stub.rows = rowsBefore;
    made.forEach((id) => stub.pictures.delete(`${session}/${id}`));
    try {
      await ev((before) => {
        const i = window.__viewerLate?.pending;
        if (i) { delete i.naturalWidth; delete i.naturalHeight; }
        window.__viewerLate?.stop?.(); delete window.__viewerLate;
        if (!before) return;
        const [theme, attribute] = before, root = document.documentElement;
        if (attribute === null) root.removeAttribute('data-theme'); else root.setAttribute('data-theme', attribute);
        if (theme === null) localStorage.removeItem('barkbot.theme'); else localStorage.setItem('barkbot.theme', theme);
      }, themeBefore ?? null);
    } finally {
      await page.send('Emulation.clearDeviceMetricsOverride');
    }
  }
}
