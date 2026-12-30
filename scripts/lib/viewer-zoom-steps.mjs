// Any picture in the viewer zooms in steps, not only one larger than the stage: a 64 px picture, + twice
// shows it 1.5 times as wide (96) with a '150%' pill; 0 fits it back to its 64. Control: with words in
// the viewer's Prompt, + types into the Prompt and the picture stays 64. (A picture that fit the stage
// could not be enlarged at all before.) Run on the live page against the stand-in Barkpark
// (behaviour.mjs, right after zoomMiddle). After it, a picture more than four times its fitted size (ownSizeInReach, below).
import { createHash, randomUUID } from 'node:crypto';
import { png } from './zoom-middle.mjs';

const KEY = { '+': ['Equal', 187, 8], '0': ['Digit0', 48, 0] };

export async function viewerZoomSteps({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const pic = png(64, 64);
  const id = createHash('sha256').update('viewer zoom steps small.png').digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: pic.toString('base64'), media_type: 'image/png' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a small picture', attachments: [{ id, media_type: 'image/png', byte_size: pic.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'small.png' }] }];
  const press = async (k) => {
    const [code, vk, modifiers] = KEY[k];
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers, text: k });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers });
  };
  try {
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile').catch(() => {});
    const at = await tile();
    if (at) await click(...at);
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      const img = d?.querySelector('.viewer-stage img');
      if (!img || !img.complete || !img.naturalWidth) return null;
      return {
        width: Math.round(img.getBoundingClientRect().width), pill: d.querySelector('.viewer-zoom')?.textContent ?? null,
        focus: document.activeElement?.getAttribute('aria-label') ?? null, words: d.querySelector('.prompt')?.innerText.trim() ?? null,
      };
    });
    const settle = (want, what) => until(async () => { const v = await seen(); return v && want(v); }, 5000, what).catch(() => {}).then(seen);
    const fitted = await settle((v) => v.width === 64, 'the fitted picture');
    precondition('the viewer opens at the 64 px picture, fitted at 64, the Prompt focused and empty', fitted?.width === 64 && fitted.focus === 'Prompt' && fitted.words === '', { fitted });
    await press('+');
    await press('+');
    const up = await settle((v) => v.width === 96, '150%');
    await press('0');
    const back = await settle((v) => v.width === 64 && v.pill === '100%', 'fitted again');
    check('in the viewer of a 64 px picture, + twice shows it 1.5 times as wide (96) with a 150% pill, and 0 brings it back to its fitted 64 (it could not be enlarged before)',
      up?.width === 96 && up.pill === '150%' && up.words === '' && back?.width === 64, { up, back });
    await ev(() => document.querySelector('[role=dialog].viewer .prompt')?.focus());
    await page.send('Input.insertText', { text: 'words' });
    await press('+');
    const typed = await settle((v) => v.words === 'words+', 'the typed plus');
    check('control: + while the viewer\'s Prompt holds words types into the Prompt, and the picture stays 64', typed?.words === 'words+' && typed.width === 64, { typed });
    await ev(() => { const b = document.querySelector('[role=dialog].viewer .prompt'); if (b) { b.replaceChildren(); b.dispatchEvent(new Event('input', { bubbles: true })); } });
    await key('Escape');
  } finally {
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
  await ownSizeInReach({ check, precondition, ev, open, base, until, key, stub, click, session, page });
}

// Zooming in never takes a picture under the size it has: a 400x3000 picture, over six times its fitted size, is pressed to its
// own 400, and + and a pinch keep it there; Command+scroll from fitted reaches it. The number said is the drawn width over the
// fitted one. (Every step in stopped at 400%, about 250 wide, so the first one after a press made it smaller.) Controls:
// 0, - and a press go back as before, the corners stay at 32 at most, and a 64 px picture still stops at 400%.
// Then the faintest pinch (deltaY 0.01) on a picture at its own size, about 150.4% of fitted: in, it does not get smaller, and
// out, on one at about 150.6%, not larger. (A step was rounded to the nearest whole per cent, whichever way it went.)
// Every wait is for a state that comes with the step whether or not the size is right, and one that runs out is a red.
async function ownSizeInReach({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const ids = [], rows = stub.rows, run = randomUUID();
  const KEYS = { ...KEY, '-': ['Minus', 189, 0] };
  const CTRL = 2, META = 4;
  // Every pill shown is noted in the page, so one that came and went between two looks still counts (it stands for a second).
  // The notes are emptied right before each key and wheel: what stands there after it came from it.
  const notePills = () => ev(() => {
    const shown = [];
    const watch = new MutationObserver((all) => {
      for (const m of all) {
        const of = m.type === 'characterData' ? m.target.parentElement : m.target;
        if (of?.matches('.viewer-zoom')) shown.push(of.textContent);
        else for (const n of m.addedNodes) if (n.nodeType === 1 && n.matches('.viewer-zoom')) shown.push(n.textContent);
      }
    });
    window.__zoomPills = { shown, watch };
    watch.observe(document.body, { childList: true, characterData: true, subtree: true });
  });
  const noPills = () => ev(() => { window.__zoomPills.shown.length = 0; });
  const press = async (k) => {
    await noPills();
    const [code, vk, modifiers] = KEYS[k];
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers, text: k });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers });
  };
  const wheel = async (x, y, deltaY, modifiers) => {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await noPills();
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY, modifiers });
  };
  // `how`: fitted, own (a press showed its own pixel size) or scaled (by a step). `said`: the polite status, which keeps the
  // number after the pill has gone. `pill`: the one there now; `pills`: those shown since the last key or wheel. `mid`: the
  // stage's middle, on a whole pixel, as a pointer's place is: a part lost there would grow with the picture.
  const seen = () => ev(() => {
    const d = document.querySelector('[role=dialog].viewer');
    const st = d?.querySelector('.viewer-stage');
    const img = st?.querySelector('img');
    if (!img || !img.complete || !img.naturalWidth) return null;
    const r = img.getBoundingClientRect(), s = st.getBoundingClientRect();
    const second = d.querySelectorAll('.viewer-thumb')[1]?.querySelector('img');
    return {
      secondReady: !!second?.complete && second.naturalWidth > 0, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight,
      loading: !!st.querySelector('.viewer-late'),
      name: img.alt, how: st.classList.contains('scaled') ? 'scaled' : st.classList.contains('zoomed') ? 'own' : 'fitted',
      x: r.x, y: r.y, w: r.width, h: r.height, top: s.y, high: s.height, wide: s.width, mid: [Math.round(s.x + s.width / 2), Math.round(s.y + s.height / 2)],
      said: d.querySelector('.viewer-said')?.textContent ?? null, pill: d.querySelector('.viewer-zoom')?.textContent ?? null,
      pills: [...window.__zoomPills.shown], corner: getComputedStyle(img).borderTopLeftRadius,
    };
  });
  // The state itself, once it is there; one that does not come ends the run of this rule as a red.
  const comes = async (what, want) => {
    let got = null, late = null;
    await until(async () => { const v = await seen(); if (!v || !want(v)) return false; got = v; return true; }, 10000, what).catch((e) => { late = e.message; });
    precondition(what, late === null && got !== null, { late, last: late === null ? got : await seen() });
    return got;
  };
  const near = (a, b, by) => Math.abs(a - b) <= by;
  // The number said, and in the pill this step showed (none is a red), against the picture as it is drawn.
  const numberTrue = (v, fitted) => /^\d+%$/.test(v.said ?? '') && near(parseInt(v.said, 10), (v.w / fitted.w) * 100, 1) && v.pills.at(-1) === v.said;
  // How far up or down (the way the stage scrolls) the point under the pointer has moved.
  const drift = (was, now, y) => Math.abs(now.y + ((y - was.y) / was.h) * now.h - y);
  // The page opened anew with these pictures in it, and the first one pressed.
  const openWith = async (words, pics) => {
    const attachments = pics.map(([name, b, wait]) => {
      const id = createHash('sha256').update(`viewer zoom own size ${name} ${run}`).digest('hex');
      ids.push(id);
      // The stand-in uses wait; with viewer-late it can send the headers first (late).
      stub.pictures.set(`${session}/${id}`, { data: b.toString('base64'), media_type: 'image/png', wait, late: wait });
      return { id, media_type: 'image/png', byte_size: b.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name };
    });
    stub.rows = [{ seq: 1, role: 'user', source_markdown: words, attachments }];
    await open(`${base}/`);
    await notePills();
    let tile = null, noTile = null;
    await until(async () => {
      tile = await ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
      return tile;
    }, 30000, 'the tile').catch((e) => { noTile = e.message; });
    precondition(`${pics[0][0]} has its tile`, noTile === null && !!tile, { noTile, tile });
    await click(...tile);
  };
  try {
    await openWith('a tall and a small picture', [['tall.png', png(400, 3000)], ['small.png', png(64, 64)]]);
    const fitted = await comes('the viewer opens at the 400x3000 picture, fitted', (v) => v.name === 'tall.png' && v.how === 'fitted');
    precondition('its own 400 is more than four times its fitted width', fitted.w > 0 && fitted.w * 4 < 380, { fitted });

    await click(...fitted.mid);
    const own = await comes('a press shows it 400 wide, its own size', (v) => v.name === 'tall.png' && v.how === 'own' && near(v.w, 400, 0.5) && v.said === '');
    await press('+');
    const plus = await comes('the step from + is taken', (v) => v.how === 'scaled');
    check('a 400x3000 picture pressed to its own size, then +: it is not under 400 wide, and the number said is its drawn width over its fitted one (it shrank to 400% of fitted before)',
      plus.w >= 399.5 && numberTrue(plus, fitted), { fitted, own, plus });
    check('control: its corners are 32 round then, no rounder than at 400%', plus.corner === '32px', { plus });
    await press('0');
    const zero = await comes('0 fits it', (v) => v.how === 'fitted');
    check('control: 0 fits it back to the width it opened at', near(zero.w, fitted.w, 0.5) && zero.said === 'Fitted', { fitted, zero });

    const y1 = Math.round(zero.y + zero.h / 4);
    await wheel(zero.mid[0], y1, -400, META);
    const scrolled = await comes('the step from Command+scroll is taken', (v) => v.how === 'scaled');
    check('Command+scroll up from fitted takes it to its own 400 wide and no further, the number true, the point under the pointer moving 2 px at most (it stopped at 400% of fitted before)',
      near(scrolled.w, 400, 0.5) && numberTrue(scrolled, fitted) && drift(zero, scrolled, y1) <= 2, { zero, scrolled, y1 });
    await click(...scrolled.mid);
    const pressed = await comes('a press on it fits it', (v) => v.how === 'fitted');
    check('control: a press on it then fits it back to the width it opened at', near(pressed.w, fitted.w, 0.5), { fitted, pressed });

    await press('0'); // the number said for the scroll is taken away, so it can not stand for the pinch's
    const cleared = await comes('0 on the fitted picture says Fitted', (v) => v.how === 'fitted' && v.said === 'Fitted' && v.pills.at(-1) === '100%');
    await click(...cleared.mid);
    const again = await comes('a press shows it 400 wide again', (v) => v.how === 'own' && near(v.w, 400, 0.5) && v.said === 'Fitted');
    const y2 = Math.round(again.top + again.high / 4);
    await wheel(again.mid[0], y2, -100, CTRL);
    const pinched = await comes('the step from the pinch is taken', (v) => v.how === 'scaled');
    check('pressed to its own size, then a pinch in: it is not under 400 wide, the number true, the point under the pointer moving 2 px at most (it shrank before)',
      pinched.w >= 399.5 && numberTrue(pinched, fitted) && drift(again, pinched, y2) <= 2, { again, pinched, y2 });
    await press('-');
    const minus = await comes('the step from - is taken', (v) => v.how === 'scaled' && v.said !== pinched.said && v.pills.length > 0);
    check('control: - then draws it smaller, by a quarter of its fitted width at most', minus.w < pinched.w && pinched.w - minus.w <= fitted.w / 4 + 0.5 && numberTrue(minus, fitted), { pinched, minus });

    await press('0');
    await comes('0 fits tall.png and the second thumb is loaded before Right', (v) => v.name === 'tall.png' && v.how === 'fitted' && v.secondReady);
    await key('ArrowRight');
    const small = await comes('Right shows the 64 px picture, fitted at 64', (v) => v.name === 'small.png' && v.how === 'fitted' && near(v.w, 64, 0.5) && v.said === 'small.png, 2 of 2');
    await wheel(...small.mid, -400, META);
    const most = await comes('the 64 px picture is stepped in', (v) => v.how === 'scaled');
    precondition('the wheel showed its own 400% pill at 256 wide before +', near(most.w, 256, 0.5) && most.said === '400%' && most.pills.at(-1) === '400%', { small, most });
    await comes('its 400% pill has gone, so the next one is the +\'s own', (v) => v.how === 'scaled' && v.pill === null);
    await press('+');
    const full = await comes('the + is taken: a new pill', (v) => v.pills.length > 0);
    await press('-');
    const less = await comes('the 64 px picture is stepped out', (v) => v.how === 'scaled' && v.w < most.w - 1 && v.pills.length > 0);
    check('control: a 64 px picture still stops at 400%, 256 wide: + there says 400% anew and changes nothing, and - goes to 375%, 240 wide',
      near(most.w, 256, 0.5) && most.said === '400%' && near(full.w, 256, 0.5) && full.pills.at(-1) === '400%' && full.said === '400%' && near(less.w, 240, 0.5) && less.said === '375%' && less.pills.at(-1) === '375%', { small, most, full, less });
    await key('Escape');

    // Two pictures half as wide again as the stage: one whose own size rounds down to a whole per cent and one whose rounds up,
    // by 0.4% of the stage's width, so some pixels. (The tall picture's rounding is a third of a pixel at most: too little to see.)
    const over = (part) => png(Math.round(fitted.wide * part), 100);
    await openWith('two pictures a little wider than the stage', [['down.png', over(1.504)], ['up.png', over(1.506)]]);
    const ownPart = (v, fit) => { const cent = (v.w / fit.w) * 100; return cent - Math.round(cent); };
    const downFit = await comes('the viewer opens at down.png, fitted', (v) => v.name === 'down.png' && v.how === 'fitted');
    await click(...downFit.mid);
    const down = await comes('a press shows it at its own size', (v) => v.name === 'down.png' && v.how === 'own' && v.said === '');
    precondition('its own size rounds down to a whole per cent, by over 1 px', ownPart(down, downFit) > 0.3 && (ownPart(down, downFit) * downFit.w) / 100 > 1, { downFit, down });
    await wheel(...down.mid, -0.01, CTRL);
    const faintIn = await comes('the step from the faint pinch in is taken', (v) => v.how === 'scaled');
    check('a picture at its own size, then the faintest pinch in (deltaY -0.01): it is not smaller, and the number is true (it was rounded down to the whole per cent before)',
      faintIn.w >= down.w - 0.1 && numberTrue(faintIn, downFit), { downFit, down, faintIn });

    await press('0');
    await comes('0 fits down.png and the second thumb is loaded before Right', (v) => v.name === 'down.png' && v.how === 'fitted' && v.said === 'Fitted' && v.secondReady);
    await key('ArrowRight');
    const upFit = await comes('Right shows up.png, fitted', (v) => v.name === 'up.png' && v.how === 'fitted' && v.said === 'up.png, 2 of 2');
    await click(...upFit.mid);
    const up = await comes('a press shows it at its own size', (v) => v.name === 'up.png' && v.how === 'own' && v.said === 'up.png, 2 of 2');
    precondition('its own size rounds up to a whole per cent, by over 1 px', ownPart(up, upFit) < -0.3 && (ownPart(up, upFit) * upFit.w) / 100 < -1, { upFit, up });
    await wheel(...up.mid, 0.01, CTRL);
    const faintOut = await comes('the step from the faint pinch out is taken', (v) => v.how === 'scaled');
    check('a picture at its own size, then the faintest pinch out (deltaY 0.01): it is not larger, and the number is true (it was rounded up to the whole per cent before)',
      faintOut.w <= up.w + 0.1 && numberTrue(faintOut, upFit), { upFit, up, faintOut });
    await key('Escape');

    // The fourth has no tile: only opening the viewer asks for it. Keep it back through the wheel.
    // A fresh address on each run keeps the browser from answering out of its cache.
    const held = Promise.withResolvers();
    let asked = false, first;
    try {
      await openWith('the last picture is slow', [
        ['first.png', png(400, 3000)], ['two.png', png(64, 64)], ['three.png', png(64, 64)],
        ['last.png', png(200, 1500), () => { asked = true; return held.promise; }],
      ]);
      first = await comes('the first is fitted and the last asked for', (v) =>
        asked && v.name === 'first.png' && v.naturalWidth === 400 && v.naturalHeight === 3000 && v.how === 'fitted' && v.pill === null);
      precondition('the first is over four times its fitted width', first.w > 0 && first.w * 4 < 380 && first.h < 1500, { first });
      await key('End');
      await until(() => ev(() => {
        const img = document.querySelector('.viewer-stage img'), said = document.querySelector('.viewer-said')?.textContent;
        return img?.alt === 'last.png' && !img.complete && (said === 'last.png, 4 of 4' || said === 'Loading');
      }), 5000, 'End has selected the last picture and it is still loading');

      // The stage cancels Command+scroll even when it cannot zoom. See it do so on the pending image before releasing the bytes.
      await ev(() => {
        const stage = document.querySelector('.viewer-stage'), log = window.__zoomPills;
        const img = stage.querySelector('img');
        // Model a browser that keeps the old dimensions while loading. Chrome can already report zero here.
        if (Object.hasOwn(img, 'naturalWidth') || Object.hasOwn(img, 'naturalHeight')) throw new Error('Stage image dimensions already overridden');
        log.pending = img;
        Object.defineProperties(img, {
          naturalWidth: { value: 400, configurable: true },
          naturalHeight: { value: 3000, configurable: true },
        });
        log.listener = new AbortController();
        stage.addEventListener('wheel', (e) => {
          log.taken = e.defaultPrevented && e.metaKey && e.deltaY < 0 && stage.querySelector('img') === img && img.alt === 'last.png' && !img.complete;
        }, { once: true, signal: log.listener.signal });
      });
      await wheel(...first.mid, -400, META);
      await until(() => ev(() => window.__zoomPills.taken === true), 5000, 'Command+scroll taken while the fourth is still held');
    } finally {
      try {
        await ev(() => {
          const log = window.__zoomPills;
          if (log?.pending) {
            delete log.pending.naturalWidth;
            delete log.pending.naturalHeight;
            delete log.pending;
          }
          log?.listener?.abort();
        });
      } finally {
        held.resolve();
      }
    }
    // With the old cap both the wheel and + can say 400%. Keep the wheel's history, but wait for its pill to go.
    const arrived = await comes('the last picture has loaded at 200 x 1500 with no pill left before +', (v) =>
      v.name === 'last.png' && v.naturalWidth === 200 && v.naturalHeight === 1500 && !v.loading && v.said !== 'Loading' && v.pill === null);
    await press('+');
    const next = await comes('the first + after loading shows a new pill', (v) => v.name === 'last.png' && v.pills.length > 0);
    check('Command+scroll during a change leaves the new picture fitted and + grows it to 125% (the wheel used the old dimensions while loading)',
      arrived.how === 'fitted' && arrived.pills.length === 0 && near(arrived.w, first.w, 0.5) && next.how === 'scaled' && next.w > arrived.w &&
      near(next.w, arrived.w * 1.25, 0.5) && next.said === '125%' && next.pills.at(-1) === '125%', { first, arrived, next });
    await key('Escape');
  } finally {
    stub.rows = rows;
    ids.forEach((id) => stub.pictures.delete(`${session}/${id}`));
    await ev(() => { window.__zoomPills?.watch.disconnect(); delete window.__zoomPills; });
  }
}
