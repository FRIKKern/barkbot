// The picture viewer over an iPhone's keyboard (chat/above-keyboard.ts, styles/phone.css, components/keepMiddle.ts). The keyboard lies over the
// page, so the viewer's message box, at the window's foot, was behind it. The keyboard is played by hand, as in lib/dialogs-phone.mjs: at
// 390 x 844 only 120 to 460 is seen, at 844 x 390 (held sideways) only 60 to 230. In that part the message box stands 8 over the keys with its
// words and Send in reach, and the whole picture over it, in its own shape, under the bar or, sideways, between the name and the buttons.
//   With more words than fit the box grows, the picture gives way, and neither lies on the other.
//   Zoomed, the point in the stage's middle stays in the middle at the same size, and is where it was with the keyboard gone.
//   An arrow key steps to the next picture, Back to chat closes, and Mark up's drawing lies on its picture, also one that is only moved.
// Controls: in another browser with a part of the page out of sight nothing moves; with the keyboard gone all is as it was.
// The page is the oracle scene (/gate/oracle-picture-viewer), its picture a made-up square of 256, the second of five.
// BARKBOT_SHOTS=<folder> also saves viewer-keyboard-<size>-<theme>-<what>.png there, only the part that is seen: this browser, never an iPhone.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SIZES = [
  { name: '390', width: 390, height: 844, seen: { top: 120, height: 340 }, least: 180, few: 60 },
  { name: '844x390', width: 844, height: 390, seen: { top: 60, height: 170 }, least: 80, few: 24, sideways: true },
];
const WORDS = 'What is this made of?';
const MANY = 'Could you tell me what this is made of, who made it and when, and whether there are more like it somewhere? '.repeat(6).trim();

export async function viewerKeyboard({ check, precondition, ev, open, base, until, wait, key, click, windowFocus, page }) {
  const look = () => ev(() => {
    const d = document.querySelector('[role=dialog].viewer'); if (!d) return null;
    const all = (e) => { const r = e?.getBoundingClientRect(); return r && r.width ? [r.left, r.top, r.right, r.bottom].map((v) => Math.round(v * 10) / 10) : null; };
    const box = (s) => all(d.querySelector(s));
    // In reach: the top thing at its own middle.
    const hit = (e) => { const r = e?.getBoundingClientRect(); return !!r?.width && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); };
    const stage = d.querySelector('.viewer-stage'), img = stage.querySelector(':scope > img'), s = stage.getBoundingClientRect(), p = img?.getBoundingClientRect();
    return {
      on: document.documentElement.hasAttribute('data-keyboard'), writes: !!document.activeElement?.matches('.viewer .prompt'), says: d.querySelector('.prompt').innerText.trim().length,
      viewer: all(d), stage: all(stage), picture: all(img), pictureHit: hit(img), label: img?.getAttribute('aria-label') ?? null, scroll: [stage.scrollLeft, stage.scrollTop].map((v) => Math.round(v)),
      middle: p && [(s.left + s.width / 2 - p.left) / p.width, (s.top + s.height / 2 - p.top) / p.height].map((v) => Math.round(v * 1000) / 1000),
      named: d.querySelector('#viewer-name').textContent, name: box('#viewer-name'), first: box('.viewer-actions button'), close: box('[aria-label="Back to chat"]'), closeHit: hit(d.querySelector('[aria-label="Back to chat"]')),
      panel: box('.viewer-compose'), field: box('.prompt'), fieldHit: hit(d.querySelector('.prompt')), send: box('.round-send'), sendHit: hit(d.querySelector('.round-send')), sends: d.querySelector('.round-send')?.getAttribute('aria-label') ?? null,
      caption: box('.viewer-caption'), strip: box('.viewer-strip'), words: box('.viewer-words'), mark: box('[aria-label="Mark up image"]'), canvas: box('.markup-canvas'), tools: [...d.querySelectorAll('.markup-tools button')].map((b) => [...all(b), hit(b)]),
    };
  });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const near = (a, b, by) => !!a && !!b && a.every((v, i) => Math.abs(v - b[i]) <= by);
  const theme = (t) => ev((t) => { if (t === 'light') document.documentElement.setAttribute('data-theme', 'light'); else document.documentElement.removeAttribute('data-theme'); }, t);
  const keyboard = async (seen, iphone = true) => {
    await ev((seen, iphone) => {
      const view = window.visualViewport;
      if (iphone) { window.GestureEvent = class {}; Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 }); }
      if (seen) document.querySelector('.viewer .prompt')?.focus();
      for (const [k, value] of [['height', seen?.height], ['pageTop', seen?.top], ['offsetTop', seen?.top], ['scale', 1]]) { if (seen) Object.defineProperty(view, k, { configurable: true, value }); else delete view[k]; }
      view.dispatchEvent(new Event('resize'));
    }, seen, iphone);
    await wait(250);
  };
  const write = async (text) => { await ev(() => document.querySelector('.viewer .prompt').focus()); await page.send('Input.insertText', { text }); await wait(150); };

  try {
    for (const size of SIZES) {
      const { seen, width, height, sideways } = size, top = seen.top, foot = seen.top + seen.height;
      const at = `at ${width} x ${height}, ${top} to ${foot} of it in sight`;
      const inside = (b) => !!b && b[0] >= -0.1 && b[2] <= width + 0.1 && b[1] >= top - 0.1 && b[3] <= foot + 0.1;
      const fresh = async (t) => {
        await open(`${base}/gate/oracle-picture-viewer`); await windowFocus(true);
        await until(() => ev(() => { const i = document.querySelector('.viewer .viewer-stage > img'); return !!i?.complete && i.naturalWidth === 256; }), 15000, "the viewer's picture").catch(() => {});
        await theme(t); await wait(300);
      };
      const shot = async (name, clip) => {
        if (!process.env.BARKBOT_SHOTS) return;
        const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: clip ? top : 0, width, height: clip ? seen.height : height, scale: 1 } });
        writeFileSync(join(process.env.BARKBOT_SHOTS, `viewer-keyboard-${size.name}-${name}.png`), Buffer.from(data, 'base64'));
      };
      // The box over the keys, and the picture whole over the box, clear of the bar's name and buttons.
      const boxed = (v) => v.on && v.writes && inside(v.panel) && Math.abs(foot - v.panel[3] - 8) <= 0.6 && inside(v.field) && v.fieldHit && inside(v.send) && v.sendHit && v.sends === 'Send message';
      const clear = (v, least) => inside(v.picture) && v.pictureHit && v.picture[3] <= v.panel[1] - 7.4 && v.picture[3] - v.picture[1] >= least && Math.abs(v.picture[2] - v.picture[0] - (v.picture[3] - v.picture[1])) <= 1
        && (sideways ? v.picture[0] >= v.name[2] && v.picture[2] <= v.first[0] : v.picture[1] >= top + 61);
      await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 3, mobile: true });

      for (const t of ['dark', 'light']) {
        await fresh(t); await write(WORDS);
        const rest = await look();
        precondition(`the viewer is up at ${width} x ${height} in ${t} with a picture, its box, words in it and Send`, !!rest?.picture && !!rest.panel && !!rest.close && rest.says === WORDS.length && rest.sends === 'Send message' && rest.viewer[3] === height, rest);
        await shot(`${t}-rest`);
        await keyboard(seen, false);
        const other = await look();
        check(`control: ${at} in another browser, in ${t}: nothing moves`, !other.on && same(other, rest), { rest, other });
        await keyboard(null, false); await keyboard(seen);
        const over = await look();
        await shot(`${t}-words`, true);
        check(`an iPhone's keyboard played by hand, ${at}, in ${t}: the viewer is just that part, its message box 8 over the keys with the words and Send in reach (it was behind the keys)`, over.viewer[1] === top && over.viewer[3] === foot && boxed(over), over);
        check(`and the whole picture is in sight over the box, ${size.least} high at least, in its own shape and in the middle as before, ${sideways ? 'between the name and the buttons' : 'under the bar'}, with Back to chat in reach, in ${t}`,
          clear(over, size.least) && Math.abs(over.picture[0] + over.picture[2] - rest.picture[0] - rest.picture[2]) <= 1 && inside(over.name) && inside(over.close) && over.closeHit, over);
        await write(` ${MANY}`);
        const many = await look();
        await shot(`${t}-many-words`, true);
        check(`with more words than fit, the box is higher and still 8 over the keys, and the picture stands whole over it, ${at}, in ${t}`, many.panel[1] < over.panel[1] - 20 && boxed(many) && clear(many, size.few), many);
        await ev(() => { const p = document.querySelector('.viewer .prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
        await write(WORDS); await keyboard(null);
        const away = await look();
        check(`the keyboard gone at ${width} x ${height}, in ${t}: all is as it was`, same(away, rest), { rest, away });
      }

      // Zoomed: a press over the picture's middle, then the keyboard.
      await fresh('dark');
      const fitted = await look(), own = await ev(() => document.querySelector('.viewer .viewer-stage > img').naturalWidth);
      await click((fitted.picture[0] + fitted.picture[2]) / 2 + 20, fitted.picture[1] + 40); await wait(150);
      const big = await look();
      // How large, as Viewer.tsx's press has it: a picture the window made smaller comes in its own size (139 to 256 held sideways, less than
      // twice), one that stood in its own size more than twice that.
      const was = fitted.picture[2] - fitted.picture[0], is = big.picture[2] - big.picture[0], shrunk = was < own - 1;
      precondition(`a press draws the picture larger at ${width} x ${height}: ${shrunk ? `in its own size, ${own} wide` : 'more than twice as large'}`, big.label === 'Zoom out' && shrunk === !!sideways && (shrunk ? Math.abs(is - own) <= 0.5 : is > 2 * was), { own, was, is, fitted, big });
      await keyboard(seen);
      const held = await look();
      await shot('dark-zoomed', true);
      check(`zoomed, ${at}: the picture keeps its size, the point in the middle stays there, and it ends over the box`,
        held.on && inside(held.panel) && inside(held.stage) && held.stage[3] <= held.panel[1] && Math.abs(held.picture[2] - held.picture[0] - (big.picture[2] - big.picture[0])) <= 0.5 && near(held.middle, big.middle, 0.006), { big, held });
      await keyboard(null);
      const again = await look();
      check(`and with the keyboard gone the zoomed picture is where it was, at ${width} x ${height}`, same([again.picture, again.scroll, again.label], [big.picture, big.scroll, big.label]), { big, again });

      // The next picture, and out.
      await fresh('dark'); await keyboard(seen);
      const second = await look();
      await key('ArrowRight'); await wait(300);
      const third = await look();
      check(`an arrow key steps to the next picture over the keyboard, ${at}, and that one is whole over the box too`, third.named !== second.named && third.on && inside(third.panel) && inside(third.picture) && third.picture[3] <= third.panel[1], { second, third });
      await click((third.close[0] + third.close[2]) / 2, (third.close[1] + third.close[3]) / 2); await wait(200);
      const closed = await look();
      await keyboard(null);
      check(`Back to chat closes the viewer over the keyboard, ${at}`, closed === null && !(await ev(() => document.documentElement.hasAttribute('data-keyboard'))), closed);

      // Mark up, then the box: the drawing lies on its picture. Upright also with a low keyboard, where the picture keeps its size and is only moved.
      await fresh('dark');
      const plain = await look();
      await click((plain.mark[0] + plain.mark[2]) / 2, (plain.mark[1] + plain.mark[3]) / 2);
      await until(async () => !!(await look()).canvas, 3000, 'the mark-up canvas').catch(() => {});
      const marking = await look();
      precondition(`Mark up lies on the picture at ${width} x ${height}`, near(marking.canvas, marking.picture, 0.5) && marking.tools.length > 0, marking);
      await keyboard(seen);
      const drawn = await look();
      await shot('dark-mark-up', true);
      check(`marked up, ${at}: the drawing lies on its picture, and the pens, Undo and Done are in reach`, drawn.on && near(drawn.canvas, drawn.picture, 0.5) && drawn.picture[3] <= drawn.panel[1] && drawn.tools.every((b) => inside(b) && b[4]), drawn);
      if (!sideways) {
        await keyboard({ top, height: 560 });
        const low = await look();
        check('a picture that keeps its size over a low keyboard is only moved, and the drawing with it', near([low.picture[3] - low.picture[1]], [256], 0.5) && Math.abs(low.picture[1] - marking.picture[1]) > 5 && near(low.canvas, low.picture, 0.5), { marking, low });
      }
      await keyboard(null);
      const undrawn = await look();
      check(`the keyboard gone at ${width} x ${height}, the drawing and its picture are where they were`, same([undrawn.picture, undrawn.canvas], [marking.picture, marking.canvas]), { marking, undrawn });
    }
  } finally {
    await ev(() => document.documentElement.removeAttribute('data-theme')).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  }
}
