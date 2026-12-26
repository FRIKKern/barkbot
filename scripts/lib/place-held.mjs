// One who reads further up keeps the line they read when the words run into other lines (app/src/components/holdPlace.ts, Transcript.tsx):
// the panel opens and closes, the text size changes, the window gets narrower, down to where the bot list goes away, and wide again.
// Safari before 27 holds no place by itself, so Chrome's own holding (scroll anchoring) is switched off here first (overflow-anchor: none), as
// far-transcript-jump does it. Then it is on, as people have it in Chrome and in Safari from 27: by the standard both hold the top of the
// paragraph, and the line read far down in it moves with the lines over it. That a real Safari then does right is not shown.
// The line is found here, not asked of the app: the first word in full sight under the header. It is read at each frame in which the
// conversation changes size, by a ResizeObserver made after the page's own: it hears of the frame when the page has done its part,
// and before the frame is drawn. A requestAnimationFrame would read the new lines before the page had been told of them.
// Last a person's own hand: a real wheel (made by Chrome, over the messages) while the panel moves, with the browser's own hold on. The page
// goes as far as the wheel took it, and no frame goes backwards. Which comes first in a frame, the word of the scroll or the next step of the
// panel, is the browser's to say, and a machine's pace says which wheel meets which step. So first the panel's own motion is stopped, and taken one
// step on at each wheel, as the word of that scroll comes and before the page hears it: the lines then always break anew under the hand.
// The panel at its own pace is played after it, and there less is asked: the word followed is no longer the one read. One paragraph is so long
// that the line read is in it all the way, far down, where the browser's own hold is lines off.
// Control: at the end the conversation follows its end through the same motion.
// At 900 x 760 the column is 460 wide with the panel open and 768 without it, so each frame of the panel's motion breaks the lines anew.
// BARKBOT_SHOTS=<folder> saves place-held-<start|closed|open|large|820|560|back|hand>.png.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROWS = 40; // under 100: none of them has a guessed height (transcript.css .far)
const ROW = 'seq-20';
const HEAD = 60; // oneMessage.ts
const OFF = 2; // px: the scroll stands on whole pixels, the lines need not
const PILL = 'button[aria-label="View conversation details"]';
const WORDS = 'the boats lie still in the harbour and the garden by the old library is green all the way down to the water where three children count the gulls'.split(' ');
const rows = Array.from({ length: ROWS }, (_, i) => ({
  seq: i + 1, role: i % 2 ? 'assistant' : 'user',
  source_markdown: i % 2
    ? [0, 1].map((p) => Array.from({ length: 70 }, (_, n) => (n % 9 ? WORDS[(n + i + p * 5) % WORDS.length] : `${i + 1}-${p + 1}-${n}`)).join(' ')).join('\n\n')
    : `Question ${i + 1}: how do the boats lie, and what is green by the old library this morning?`,
}));

const LONG = rows.map((r) => (r.seq % 2 ? r : { ...r, source_markdown: Array.from({ length: 500 }, (_, n) => (n % 9 ? WORDS[(n + r.seq) % WORDS.length] : `${r.seq}-${n}`)).join(' ') }));
const NOTCH = 40; // px a wheel
const STEPS = [30, 50, 70, 90, 110, 140, 170, 210]; // ms into the panel's 300: it is fast at first

export async function placeHeld({ check, precondition, ev, open, base, until, wait, stub, page }) {
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  const size = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 1, mobile: false });
  const picture = async (name) => {
    if (!process.env.BARKBOT_SHOTS) return;
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(process.env.BARKBOT_SHOTS, `place-held-${name}.png`), Buffer.from(data, 'base64'));
  };
  const look = () => ev(() => {
    const box = document.querySelector('.transcript');
    return box && { rows: box.querySelectorAll('[data-key]').length, panel: document.querySelector('.app').dataset.panel, column: box.querySelector('.column').getBoundingClientRect().width, gap: box.scrollHeight - box.scrollTop - box.clientHeight };
  });
  /** The first word in full sight under the header: kept in the page, and followed from here on. */
  const word = () => ev(() => window.__pick());
  const teach = () => ev((head) => {
    window.__pick = () => {
      const box = document.querySelector('.transcript'), line = box.getBoundingClientRect().top + head;
      window.__held = null;
      for (const words of box.querySelectorAll('.bubble-text')) {
        const walk = document.createTreeWalker(words, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) for (const m of walk.currentNode.data.matchAll(/\S+/g)) {
          const word = document.createRange();
          word.setStart(walk.currentNode, m.index); word.setEnd(walk.currentNode, m.index + 1);
          const top = word.getBoundingClientRect().top;
          if (top < line) continue;
          const all = document.createRange(); // the paragraph's words, from its first line
          all.selectNodeContents(walk.currentNode);
          window.__held = { word, top: () => word.getBoundingClientRect().top, deep: () => word.getBoundingClientRect().top - all.getBoundingClientRect().top };
          return { word: m[0], top, row: words.closest('[data-key]')?.dataset.key ?? null, over: box.scrollTop, gap: box.scrollHeight - box.scrollTop - box.clientHeight };
        }
      }
      return null;
    };
  }, HEAD);
  /** ROW's top `up` px over the box's top; the word then read is kept in the page. */
  const readAt = async (up) => {
    await ev(([key, up]) => {
      const box = document.querySelector('.transcript');
      box.scrollTop += box.querySelector(`[data-key="${key}"]`).getBoundingClientRect().top - box.getBoundingClientRect().top + up;
    }, [ROW, up]);
    await wait(300); // the page hears of the scroll a frame later
    return word();
  };
  /** What stands where, frame by frame, while `act` is done and for `ms` after it. */
  const through = async (act, ms) => {
    await ev(() => {
      const box = document.querySelector('.transcript'), column = box.querySelector('.column');
      const seen = (window.__frames = []);
      const read = () => seen.push({ top: window.__held?.top() ?? null, deep: window.__held?.deep() ?? null, gap: box.scrollHeight - box.scrollTop - box.clientHeight, column: column.getBoundingClientRect().width });
      window.__watch = new ResizeObserver(read);
      window.__watch.observe(box); window.__watch.observe(column);
    });
    await act();
    await wait(ms);
    return ev(() => {
      window.__watch.disconnect();
      const box = document.querySelector('.transcript');
      return [...window.__frames, { top: window.__held?.top() ?? null, deep: window.__held?.deep() ?? null, gap: box.scrollHeight - box.scrollTop - box.clientHeight, column: box.querySelector('.column').getBoundingClientRect().width }];
    });
  };
  const press = () => ev((p) => document.querySelector(p)?.click(), PILL);
  const letters = (to) => ev((to) => (to ? document.documentElement.setAttribute('data-text', to) : document.documentElement.removeAttribute('data-text')), to);
  const furthest = (frames, top) => Math.max(...frames.map((f) => (f.top === null ? Infinity : Math.abs(f.top - top))));
  const widths = (frames) => new Set(frames.map((f) => Math.round(f.column))).size;
  const told = (at, frames) => ({ at, off: furthest(frames, at.top), frames: frames.length, widths: widths(frames), some: frames.slice(0, 12) });
  const fresh = async (anchor) => {
    await open(`${base}/`);
    await until(async () => (await look())?.rows === ROWS, 15000, 'the stored rows').catch(() => {});
    await wait(500);
    const start = await look();
    precondition('forty long messages, at their end, at 900 wide with the panel open', start?.rows === ROWS && start.panel === 'open' && start.gap < 2 && start.column < 500, start);
    await ev((anchor) => { document.querySelector('.transcript').style.overflowAnchor = anchor; }, anchor);
    await teach();
  };

  const wheel = async (deltaY) => {
    const [x, y] = await ev(() => { const r = document.querySelector('.transcript').getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });
  };
  /** The panel sets off and is stopped at its start. From then on it goes to `__next` ms, once, as the word of a scroll comes. */
  const setOff = () => ev(async (pill) => {
    document.querySelector(pill).click();
    await new Promise((ok) => requestAnimationFrame(ok));
    const moves = document.getAnimations().filter((a) => a instanceof CSSTransition && a.effect.target.matches('.details'));
    for (const a of moves) a.pause(), (a.currentTime = 0);
    window.__next = null;
    const step = (e) => {
      if (window.__next === null || !e.target.matches?.('.transcript')) return;
      for (const a of moves) a.currentTime = window.__next;
      window.__next = null;
    };
    window.addEventListener('scroll', step, true); // on the window, on the way down: before the page's own
    window.__goOn = () => { window.__goOn = null; window.removeEventListener('scroll', step, true); for (const a of moves) a.play(); };
    return moves.map((a) => a.transitionProperty);
  }, PILL);
  /** One wheel at each step of the panel. `went`: how far the line read went, `back`: the furthest any frame had it the wrong way. */
  const turned = async (deltaY) => {
    const all = [];
    for (const ms of STEPS) {
      const from = await word();
      const frames = await through(async () => { await ev((ms) => { window.__next = ms; }, ms); await wheel(deltaY); }, 120);
      const last = frames.at(-1), way = -Math.sign(deltaY), gone = frames.map((f) => (f.top === null ? -Infinity : (f.top - from.top) * way));
      all.push({ ms, row: from.row, went: gone.at(-1), back: Math.max(0, ...gone.map((g, i) => Math.max(...gone.slice(0, i + 1)) - g)), column: last.column, deep: last.deep, from: frames[0].deep, stepped: await ev(() => window.__next === null) });
    }
    return all;
  };

  stub.fleet = null;
  stub.rows = rows;
  try {
    await motion('no-preference');
    await size(900);
    await letters(null);
    await fresh('none');

    // Control first: at the end.
    const endShut = await through(press, 700), endOpen = await through(press, 700);
    precondition('the panel moves over several frames, each with a column of its own', widths(endShut) >= 4 && widths(endOpen) >= 4, { shut: widths(endShut), open: widths(endOpen) });
    check('control: at its end the conversation stays at its end in every frame while the panel closes and opens',
      [...endShut, ...endOpen].every((f) => f.gap < 2), { shut: endShut.slice(0, 12), open: endOpen.slice(0, 12) });

    // Further up, in the middle of a long reply.
    const at = await readAt(100);
    precondition('further up a word of the long reply stands first under the header, with much over and under it', at?.row === ROW && at.over > 1000 && at.gap > 1000, at);
    await picture('start');
    const shut = await through(press, 700);
    await picture('closed');
    const back = await through(press, 700);
    await picture('open');
    precondition('the panel moves over several frames here too', widths(shut) >= 4 && widths(back) >= 4, { shut: widths(shut), open: widths(back) });
    check(`read further up, the line stays where it is, within ${OFF}, in every frame while the panel closes`, furthest(shut, at.top) <= OFF, told(at, shut));
    check('and in every frame while it opens again', furthest(back, at.top) <= OFF, told(at, back));

    const large = await through(() => letters('large'), 300);
    await picture('large');
    const small = await through(() => letters('small'), 300), usual = await through(() => letters(null), 300);
    check('the text made larger, smaller, and as it was: the line stays where it is', furthest([...large, ...small, ...usual], at.top) <= OFF, { large: told(at, large), small: told(at, small), usual: told(at, usual) });

    const narrower = await through(() => size(820), 700);
    await picture('820');
    const noList = await through(() => size(560), 700);
    const list = await ev(() => document.querySelector('.convo')?.getBoundingClientRect().left);
    await picture('560');
    const wide = await through(() => size(900), 700);
    await picture('back');
    precondition('at 560 wide the bot list is away', list === 0, { list });
    check('a narrower window: the line stays where it is', furthest(narrower, at.top) <= OFF, told(at, narrower));
    check('narrower still, where the bot list goes away: the line stays where it is', furthest(noList, at.top) <= OFF, told(at, noList));
    check('and wide again, the line is where it was before all this', furthest(wide, at.top) <= OFF, told(at, wide));

    // The person reads on: the line they come to is the one held, not the first.
    const next = await readAt(-240);
    const again = await through(press, 700);
    check('scrolled to another place, that is the place held', !!next && Math.abs(next.over - at.over) > 200 && furthest(again, next?.top) <= OFF, { next, ...told(next, again) });

    // Chrome's own anchoring on, as people have it.
    await press(); await wait(500);
    await fresh('auto');
    const its = await readAt(100);
    const itsShut = await through(press, 700), itsOpen = await through(press, 700);
    const itsLarge = await through(() => letters('large'), 300), itsUsual = await through(() => letters(null), 300);
    const itsNarrow = await through(() => size(820), 700), itsWide = await through(() => size(900), 700);
    const deep = (frames) => { const all = frames.map((f) => f.deep); return Math.max(...all) - Math.min(...all); };
    precondition('with the browser\'s own hold on: a word far down in a paragraph, and the lines over it break anew as the panel moves and the letters grow',
      its?.row === ROW && widths(itsShut) >= 4 && deep(itsShut) >= 20 && deep([...itsOpen.slice(-1), ...itsLarge]) >= 15, { its, shut: deep(itsShut), large: deep(itsLarge) });
    check('the line stays where it is there too, in every frame, while the panel closes and opens', furthest([...itsShut, ...itsOpen], its?.top) <= OFF, { shut: told(its, itsShut), open: told(its, itsOpen) });
    check('with larger text, and as it was', furthest([...itsLarge, ...itsUsual], its?.top) <= OFF, { large: told(its, itsLarge), usual: told(its, itsUsual) });
    check('and in a narrower window, and wide again', furthest([...itsNarrow, ...itsWide], its?.top) <= OFF, { narrow: told(its, itsNarrow), wide: told(its, itsWide) });
    const on = await readAt(-240);
    const itsAgain = await through(press, 700);
    check('scrolled to another place, that is the one held there', !!on && Math.abs(on.over - its.over) > 200 && furthest(itsAgain, on?.top) <= OFF, { on, ...told(on, itsAgain) });

    // A hand on it.
    await press(); await wait(500);
    stub.rows = LONG;
    await fresh('auto');
    const { x, y } = await ev(() => { const r = document.querySelector('.transcript').getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    const long = await readAt(800);
    const offShut = await setOff(), upShut = await turned(-NOTCH);
    await picture('hand');
    await ev(() => window.__goOn()); await wait(600);
    const offOpen = await setOff(), downOpen = await turned(NOTCH);
    await ev(() => window.__goOn()); await wait(600);
    const both = [...upShut, ...downOpen];
    precondition('a wheel at each step of the panel, each step with a column of its own, all in one long paragraph whose lines over the one read break anew',
      long?.row === ROW && offShut.includes('width') && offOpen.includes('width') && both.every((s) => s.row === ROW && s.stepped) && [upShut, downOpen].every((l) => new Set(l.map((s) => Math.round(s.column))).size === STEPS.length) && both.filter((s) => Math.abs(s.deep - s.from) >= 15).length >= 3, { long, offShut, offOpen, upShut, downOpen });
    check(`a wheel turned while the panel moves takes the page all its ${NOTCH}, within ${OFF}, at every step, up as it closes and down as it opens`, both.every((s) => Math.abs(s.went - NOTCH) <= OFF), { upShut, downOpen });
    check('and no frame goes backwards', both.every((s) => s.back <= OFF), both.map((s) => [s.ms, s.back]));

    // The panel moved right after a scroll, while the hand still counts: nobody scrolls, so the line stays.
    let last = null;
    const rightAfter = await through(async () => {
      const pressed = ev((pill) => new Promise((ok) => {
        const box = document.querySelector('.transcript');
        box.addEventListener('scroll', () => requestAnimationFrame(() => requestAnimationFrame(() => {
          const at = window.__pick();
          window.__frames.length = 0;
          document.querySelector(pill).click();
          ok(at);
        })), { once: true });
      }), PILL);
      await wait(50);
      await wheel(-NOTCH);
      last = await pressed;
    }, 700);
    precondition('the panel closes right after a wheel, over several frames', last?.row === ROW && widths(rightAfter) >= 4, { last, widths: widths(rightAfter) });
    check('the panel moved right after a scroll: the line come to stays where it is in every frame', furthest(rightAfter, last.top) <= OFF, told(last, rightAfter));
    await press(); await wait(600);

    // At its own pace. The words between the line read and the one followed get fewer lines as the panel closes: up to 40 in 100 less.
    const own = await readAt(800);
    await press();
    for (let n = 0; n < 6; n++) { await wheel(-NOTCH); await wait(20); }
    await wait(700);
    const ownWent = await ev(() => window.__held.top()) - own.top, sent = 6 * NOTCH;
    check('and with the panel at its own pace the page ends about where the wheel took it', ownWent >= sent * 0.5 && ownWent <= sent + 24, { ownWent, sent, own });
  } finally {
    await ev(() => { window.__watch?.disconnect(); window.__goOn?.(); document.documentElement.removeAttribute('data-text'); }).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride');
    await motion('').catch(() => {});
    stub.rows = [];
  }
}
