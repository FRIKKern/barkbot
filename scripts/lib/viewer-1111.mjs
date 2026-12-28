// The picture viewer as Grok 1.11.1 draws it, read from two pictures of the real app on 23 December 2026 (1042 x 760, dark,
// a 256 square picture fitted and after one press on it; decision 0014): the page's own ground, a line at y 60, the name at the
// left and three bare buttons 36 apart, the picture from 194 to 450, its name's middle at 558, the strip from 598, and the
// panel round the message box from 285 to 845 and 660 to 752 with the bot's face, its last words and an arrow.
//   One press on the picture draws it 640 wide, scrolled to the place pressed, its top cut at the line, its corners grown with it; a second
//   fits it back; Enter on it does both; Escape from the large one closes the viewer at once. Before, a picture that fits took no press.
//   The arrow opens the bot's whole last message over its line and shuts it. (What the real one does was not recorded.)
//   A right-click opens the picture's menu, Download and Copy image, over the viewer; a press outside only closes it.
//   A long press on a touch screen keeps the browser's own menu, and once the window's change has shut ours the next press counts.
//   Low windows: no line of words, and the picture keeps its room; at 390 everything stands inside the window.
// Controls: the message box stands where it did, and + still steps by 25 %.
// The page is the oracle scene (/gate/oracle-picture-viewer), its picture the second of five.
// BARKBOT_SHOTS=<folder> also saves picture-viewer.png there (evidence for a person, no check reads it).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decode } from './pixels.mjs';
import { viewerMenu } from './viewer-menu.mjs';

export async function viewer1111({ check, precondition, ev, open, base, until, wait, key, click, windowFocus, page }) {
  // At 2x, as this Chrome was started (behaviour.mjs): 1x inside it keeps edges of half a pixel but takes the styles for 1x, a mix no screen has.
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: false });
  const look = () => ev(() => {
    const d = document.querySelector('[role=dialog].viewer'); if (!d) return null;
    const box = (s) => { const r = d.querySelector(s)?.getBoundingClientRect(); return r && r.width ? [r.left, r.top, r.right, r.bottom].map((v) => Math.round(v * 10) / 10) : null; };
    const img = d.querySelector('.viewer-stage > img'), all = d.querySelector('.viewer-all');
    return {
      stage: box('.viewer-stage'), picture: box('.viewer-stage > img'), radius: img && parseFloat(getComputedStyle(img).borderTopLeftRadius), label: img?.getAttribute('aria-label'), about: img?.getAttribute('aria-description'), kind: box('.viewer-kind'), name: box('#viewer-name'),
      buttons: [...d.querySelectorAll('.viewer-actions button')].map((b) => { const r = b.getBoundingClientRect(), s = getComputedStyle(b); return { name: b.getAttribute('aria-label'), at: [r.x + r.width / 2, r.y + r.height / 2], bare: s.backgroundColor === 'rgba(0, 0, 0, 0)' && !parseFloat(s.borderTopWidth) }; }),
      caption: box('.viewer-caption'), thumbs: [...d.querySelectorAll('.viewer-thumb')].map((b) => { const r = b.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }), ring: getComputedStyle(d.querySelector('.viewer-thumb.on')).borderTopWidth,
      panel: box('.viewer-compose'), face: box('.viewer-words .face-picture'), line: box('.viewer-line'), arrow: box('.viewer-more'), expanded: d.querySelector('.viewer-more')?.getAttribute('aria-expanded') ?? null, whole: all && { box: box('.viewer-all'), words: all.textContent.trim().length },
      field: box('.composer'), says: d.querySelector('.prompt')?.dataset.placeholder ?? null, pill: d.querySelector('.viewer-zoom')?.textContent ?? null, wide: innerWidth, high: innerHeight,
    };
  });
  const near = (a, b, by = 1) => !!a && a.length === b.length && a.every((v, i) => b[i] === null || Math.abs(v - b[i]) <= by);
  const fresh = async () => {
    await open(`${base}/gate/oracle-picture-viewer`); await windowFocus(true);
    await until(() => ev(() => { const i = document.querySelector('.viewer .viewer-stage > img'); return !!i?.complete && i.naturalWidth === 256; }), 15000, "the viewer's picture").catch(() => {});
    await wait(200);
  };
  const menu = viewerMenu({ ev, page, until, click });
  const plus = async () => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: '+', code: 'Equal', windowsVirtualKeyCode: 187, modifiers: 8, ...(type === 'keyDown' && { text: '+' }) }); await wait(100); };
  const saved = () => ev(() => window.__saved);
  try {
    await size(1042, 760); await fresh();
    const v = await look();
    precondition('the viewer is up on the second of five pictures, 256 square, with its box and the bot\'s words', !!v?.picture && v.thumbs.length === 5 && !!v.field && !!v.line, v);
    check('at 1042 x 760 the picture stands from 194 to 450, the middle of a stage from 60 to 585, its name\'s middle is at 558 and the strip goes from 429 to 701 and 598 to 646, the shown one with a ring of 1',
      near(v.stage, [88, 60, 1042, 585]) && near(v.picture, [437, 194, 693, 450]) && Math.abs((v.caption[1] + v.caption[3]) / 2 - 558) <= 1 && near([v.thumbs[0][0], v.thumbs[0][1], v.thumbs[4][2], v.thumbs[4][3]], [429, 598, 701, 646]) && v.ring === '1px', v);
    check("the name stands at the left after its mark, and Mark up, Download and Back to chat, bare, have their middles at 940, 976 and 1012", near(v.kind, [108, 18, 132, 42]) && near(v.name, [140, 20, null, 40]) && v.buttons.map((b) => b.name).join() === 'Mark up image,Download media,Back to chat' && v.buttons.every((b, i) => b.bare && near(b.at, [940 + 36 * i, 30])), v);
    check('the panel goes from 285 to 845 and 660 to 752, the face, the words from 333 and the arrow\'s middle at 822 on one line in its top 43, and the message box stands where it did, 290 to 840 and 703 to 747, asking about the picture in quotation marks',
      near(v.panel, [285, 660, 845, 752]) && near(v.face, [301, 671, 323, 693]) && near(v.line, [333, null, null, null]) && Math.abs((v.arrow[0] + v.arrow[2]) / 2 - 822) <= 1 && [v.face, v.line, v.arrow].every((b) => Math.abs((b[1] + b[3]) / 2 - 682) <= 1) && near(v.field, [289.5, 703, 840.5, 747]) && v.says === 'Message about “green.png”', v);

    const mark = await ev(() => { const s = document.querySelector('.viewer-kind').getBoundingClientRect(), p = document.querySelector('.viewer-kind svg path').getBoundingClientRect(); return { square: s.top + s.height / 2, mark: p.top + p.height / 2 }; });
    check("the mark before the name has its middle at y 29, 1 over its square's (25 to 32 in the real picture; ours was 26 to 33)", Math.abs(mark.square - 30) <= 0.3 && Math.abs(mark.mark - 29) <= 0.3, mark);
    if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, 'picture-viewer.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));

    const colours = async () => { const img = decode((await page.send('Page.captureScreenshot', { format: 'png' })).data); return (x, y) => [...img.at(2 * x, 2 * y)].slice(0, 3); };
    const at = await colours(), is = (c, want, by = 2) => c.every((x) => Math.abs(x - want) <= by);
    const tones = { ground: at(200, 300), over: at(700, 58), line: at(700, 60), under: at(700, 62), panel: at(500, 665), edge: at(565, 660), foot: at(565, 751.5), round: [at(436, 300), at(693, 300)], beside: at(434, 300) };
    check("in dark the ground is the page's 18, the line at y 60 is 41, the panel is 31 and its edge 44 (42 at its foot, in the box's shade), and a line of 1 at the picture's sides is 30", is(tones.ground, 18) && is(tones.over, 18) && is(tones.line, 41) && is(tones.under, 18) && is(tones.panel, 31) && is(tones.edge, 44) && is(tones.foot, 42, 3) && tones.round.every((c) => is(c, 30)) && is(tones.beside, 18), tones);
    check('a screen reader hears what a press on the picture does, and which picture it is', v.label === 'Zoom in' && v.about === 'green.png', v);

    // One press at a quarter from the picture's left and three quarters down.
    const x = v.picture[0] + 64, y = v.picture[1] + 208;
    await click(x, y); await wait(100);
    const big = await look(), seen = await colours();
    check('one press on the picture, near its foot, draws it 640 wide, 245 to 885, scrolled to the place pressed as far as the stage goes: its foot at 585, its top cut at the line, its corners grown to 20, "Zoom out", and no pill (it took no press before)',
      near(big.picture, [245, -55, 885, 585]) && big.radius === 20 && big.label === 'Zoom out' && big.pill === null, big);
    const [r, g, b] = seen(700, 60), [r2, g2, b2] = seen(700, 70);
    check('the line lies over it, and it covers its name (control: under the bar it is itself)', r2 === 51 && g2 === 170 && b2 === 51 && r > r2 && b > b2 && g > g2 && seen(565, 558)[1] === 170 && seen(565, 50)[1] === 18, { line: [r, g, b], picture: [r2, g2, b2], name: seen(565, 558) });
    await click(x, y); await wait(100);
    const back = await look();
    check('a second press fits it back where it stood', JSON.stringify(back.picture) === JSON.stringify(v.picture) && back.label === 'Zoom in', back);
    await ev(() => document.querySelector('.viewer-stage > img').focus());
    await key('Enter'); await wait(100); const byKey = await look();
    await key('Enter'); await wait(100); const keyBack = await look();
    check('Enter on the picture does the same, about its middle, and Enter again fits it', Math.abs(byKey.picture[2] - byKey.picture[0] - 640) <= 1 && Math.abs((byKey.picture[0] + byKey.picture[2]) / 2 - 565) <= 1 && Math.abs((byKey.picture[1] + byKey.picture[3]) / 2 - 322.5) <= 1.5 && JSON.stringify(keyBack.picture) === JSON.stringify(v.picture), { byKey, keyBack });
    await plus(); const step = await look();
    check('control: + still steps by 25 %, with its pill', Math.abs(step.picture[2] - step.picture[0] - 320) <= 1 && step.pill === '125%', step);
    await fresh(); await click(x, y); await wait(100);
    const large = await look(); await key('Escape'); await wait(150);
    check('one Escape from the large picture closes the viewer at once', large?.label === 'Zoom out' && (await look()) === null, large);

    await fresh();
    const arrow = (await look()).arrow, press = () => click((arrow[0] + arrow[2]) / 2, (arrow[1] + arrow[3]) / 2);
    await press(); await wait(100); const opened = await look();
    await press(); await wait(100); const shut = await look();
    check("the arrow opens the bot's whole last message over its line, in the panel, which grows upwards; the arrow and the message box stay where they were, and it shuts it again",
      opened.expanded === 'true' && opened.whole?.words > 0 && opened.whole.box[3] <= opened.arrow[1] + 8 && opened.panel[1] < v.panel[1] && opened.panel[3] === v.panel[3] && JSON.stringify([opened.arrow, opened.field]) === JSON.stringify([v.arrow, v.field]) && shut.expanded === 'false' && !shut.whole && JSON.stringify(shut.panel) === JSON.stringify(v.panel), { opened, shut });

    await ev(() => { window.__saved = []; HTMLAnchorElement.prototype.click = function () { window.__saved.push([this.getAttribute('href')?.slice(0, 18), this.download]); }; document.querySelector('.viewer .prompt').focus(); });
    const m = await menu.ask();
    check("a right-click on the picture opens its menu over the viewer, where the pointer is: Download and Copy image, the focus in it", m?.rows?.map((i) => i.text).join() === 'Download,Copy image' && m.rows.every((i) => i.hit) && near(m.box, [m.at[0], m.at[1], 200, 78]) && m.focus, m);
    await click(v.picture[0] + 20, v.picture[1] + 20); await wait(100);
    const outside = { menu: await menu.rows(), ...(await look()), focus: await ev(() => document.activeElement?.getAttribute('aria-label')) };
    check('a press on the picture beside the menu only closes it: the picture is not drawn larger, and the focus is on it, not on the page', !outside.menu && JSON.stringify(outside.picture) === JSON.stringify(v.picture) && outside.focus === 'Zoom in', outside);
    await menu.ask(); await key('Escape'); await wait(60);
    const escaped = { menu: await menu.rows(), open: !!(await look()) };
    await menu.ask(); await menu.pick('Download'); await wait(60);
    check('Escape with it open closes it alone, and Download there saves the picture under its name', !escaped.menu && escaped.open && JSON.stringify(await saved()) === JSON.stringify([['data:image/svg+xml', 'green.png']]), { escaped, saved: await saved() });

    const touch = await ev(() => { const i = document.querySelector('.viewer-stage > img'), e = new PointerEvent('contextmenu', { pointerType: 'touch', bubbles: true, cancelable: true, clientX: 565, clientY: 322 }); i.dispatchEvent(e); return e.defaultPrevented; });
    await wait(60);
    check("a long press by touch is left to the browser: ours does not open", !touch && !(await menu.rows()), { touch });
    await menu.ask(); await ev(() => window.dispatchEvent(new Event('resize'))); await wait(100);
    const gone = !(await menu.rows()), focus = await ev(() => document.activeElement?.getAttribute('aria-label')); await click(x, y); await wait(100);
    const next = await look();
    check("the menu shut by the window's change, not by a press: the focus is back on the picture, and the next press on it draws it large", gone && focus === 'Zoom in' && next.label === 'Zoom out', { gone, focus, next });

    for (const [w, h] of [[390, 844], [1042, 420], [390, 400]]) {
      await size(w, h); await fresh();
      const s = await look(), left = w < 600 ? 0 : 88, inside = (q) => !!q && q[0] >= left - 0.1 && q[2] <= w + 0.1 && q[1] >= -0.1 && q[3] <= h + 0.1;
      check(`at ${w} x ${h} the name, the buttons, the picture, its name, the strip and the panel stand inside the window, none over another${h < 500 ? ', and no line of the bot\'s words takes the picture\'s room' : ''}`,
        [s.name, s.picture, s.caption, s.panel, s.field, ...s.thumbs].every(inside) && s.name[2] <= s.buttons[0].at[0] - 17.9 && s.picture[1] >= 60 && s.picture[3] <= s.caption[1] + 0.1 && s.caption[3] <= s.thumbs[0][1] && s.thumbs[0][3] <= s.panel[1] && s.panel[3] <= h && (h < 500 ? !s.line && s.picture[3] - s.picture[1] >= 100 : !!s.line), s);
    }
    // Start each turn from the last control's second picture. Use unrounded CSS pixels for the first +.
    const pressAt = async ([x, y]) => {
      const mouse = (type) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
      await mouse('mouseMoved');
      try { await mouse('mousePressed'); } finally { await mouse('mouseReleased'); }
    };
    const stroke = async (key, windowsVirtualKeyCode) => {
      const event = { key, code: key === '+' ? 'Equal' : key, windowsVirtualKeyCode, modifiers: key === '+' ? 8 : 0 };
      try { await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...event, text: key === '+' ? '+' : '' }); }
      finally { await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event }); }
    };
    const low = () => ev(() => {
      const d = document.querySelector('.viewer'), img = d?.querySelector('.viewer-stage > img');
      if (!img?.complete || img.naturalWidth !== 256 || img.naturalHeight !== 256) return null;
      const r = img.getBoundingClientRect(), stage = img.parentElement, s = stage.getBoundingClientRect();
      const x = r.left + r.width / 2, middle = (el) => {
        const b = el.getBoundingClientRect(), p = [b.left + b.width / 2, b.top + b.height / 2];
        return b.width && b.height && el.contains(document.elementFromPoint(...p)) ? p : null;
      };
      const strip = d.querySelector('.viewer-strip'), thumbs = [...strip.querySelectorAll('button')], current = strip.querySelector('[aria-current=true]');
      const bar = d.querySelector('#viewer-name').textContent, group = d.querySelector('.viewer-media').getAttribute('aria-label');
      const visible = Math.min(r.bottom, s.top + stage.clientHeight, innerHeight) - Math.max(r.top, s.top, 0);
      return {
        w: innerWidth, h: innerHeight, bar, group, label: img.getAttribute('aria-label'), width: r.width, height: r.height, visible,
        edges: [r.top + 2, r.bottom - 2].every((y) => document.elementFromPoint(x, y) === img),
        centre: middle(img), first: middle(thumbs[0]), count: thumbs.length, selected: thumbs.indexOf(current), hit: middle(current),
        focused: document.activeElement === current, top: stage.scrollTop, room: stage.scrollHeight - stage.clientHeight - stage.scrollTop,
        column: strip.getBoundingClientRect().left >= s.right && strip.clientHeight <= stage.clientHeight && !d.querySelector('.viewer-caption').getClientRects().length,
        box: ['Prompt', 'Start voice input', 'Start voice chat'].every((name) => middle(d.querySelector(`[aria-label="${name}"]`))),
      };
    });
    for (const [w, h, minimum] of [[844, 340, 150], [320, 190, 48]]) {
      const at = `${w} x ${h}`;
      try {
        await size(w, h);
        await until(async () => {
          const s = await low();
          return s?.w === w && s.h === h && s.bar === 'green.png' && s.count === 5 && s.selected === 1 && s.hit && s.label === 'Zoom in';
        }, 15000, `${at} with the second picture loaded and its thumb in view`);
        const fit = await low();
        check(`at ${at} the fitted picture is at least ${minimum} high and a press 2 inside either end reaches it`, fit.height >= minimum && fit.edges, fit);
        check(`at ${at} the column stands on the right, the group says the place and Prompt and both voice buttons take a press`,
          fit.column && fit.group === 'Media 2 of 5' && fit.box, fit);
        precondition(`at ${at} the stage shows enough of the picture to press its middle`, fit.visible >= 48 && fit.centre, fit);
        await pressAt(fit.centre);
        await until(async () => (await low())?.label === 'Zoom out', 5000, `a press grows the picture at ${at}`);
        const big = await low();
        check(`at ${at} the stage shows at least 48 of the enlarged picture`, big.visible >= 48 && big.width > fit.width, big);
        await pressAt(fit.centre);
        await until(async () => { const s = await low(); return s?.label === 'Zoom in' && s.width === fit.width; }, 5000, `fitted again at ${at}`);
        await stroke('+', 187);
        await until(async () => (await low())?.label === 'Zoom out', 5000, `the first + at ${at}`);
        const step = await low();
        check(`at ${at} + draws exactly 1.25 times the fitted width`, step.width === 1.25 * fit.width, { fit, step });

        // At 190 only one whole thumb fits. Bring the first into view without selecting it.
        await ev(() => document.querySelector('.viewer-strip button').focus());
        await until(async () => (await low())?.first, 5000, `the first thumb in reach at ${at}`);
        const before = await low();
        precondition(`at ${at} the first thumb takes a press while the second picture is still up`, before.first && before.bar === 'green.png' && before.selected === 1, before);
        await pressAt(before.first);
        await until(async () => (await low())?.bar === 'red.png', 5000, `the first name in the bar at ${at}`);
        const first = await low();
        check(`at ${at} a press on the first thumb shows red.png in the bar`, first.bar === 'red.png' && first.selected === 0 && first.group === 'Media 1 of 5', first);
        if (h === 340) {
          await until(async () => {
            const s = await low();
            return s?.bar === 'red.png' && s.selected === 0 && s.focused && s.label === 'Zoom in';
          }, 5000, 'the first thumb focused and its picture fitted');
          await stroke('+', 187);
          // Measure after + has centred the picture, so its own scroll cannot count as Down.
          await until(async () => {
            const s = await low();
            return s?.bar === 'red.png' && s.focused && s.label === 'Zoom out' && s.top > 0 && s.room > 0;
          }, 5000, 'red.png zoomed with room to pan down and its thumb still focused');
          const zoomed = await low();
          await stroke('ArrowDown', 40);
          await until(async () => {
            const s = await low();
            return s && (s.top > zoomed.top || s.bar !== zoomed.bar);
          }, 5000, 'Down pans the picture or changes it');
          const panned = await low();
          check('at 844 x 340 with the first thumb focused, Down pans red.png and keeps it zoomed',
            panned.top > zoomed.top && panned.bar === 'red.png' && panned.label === 'Zoom out' && panned.selected === 0 && panned.focused, { zoomed, panned });
        }
        if (h === 190) {
          for (const [arrow, code, index] of [['ArrowDown', 40, 1], ['ArrowRight', 39, 2], ['ArrowUp', 38, 1], ['ArrowLeft', 37, 0]]) {
            await stroke(arrow, code);
            const ring = () => ev(() => {
              const b = document.querySelector('.viewer-thumb.on'), r = b.getBoundingClientRect(), s = b.parentElement.getBoundingClientRect();
              return document.activeElement === b && r.top >= s.top + 4 && r.bottom <= s.bottom - 4 && r.left >= s.left + 4 && r.right <= s.right - 4;
            });
            await until(async () => { const s = await low(); return s?.selected === index && s.hit && await ring(); }, 5000, `${arrow} brings thumb ${index + 1} and its ring into view`);
            check(`${arrow} takes focus to picture ${index + 1} with room for its whole ring`, await ring(), await low());
          }
        }
      } finally {
        await size(390, 400);
        await open(`${base}/gate/oracle-picture-viewer`);
      }
    }
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
