// A long text file opens at once in the reader (components/TextFile.tsx): it draws only the lines in view
// and a margin, inside a spacer as tall as every line, so a 50,000-line file holds a few hundred lines in
// the page, not 50,000. Scrolled to the bottom, line 50000 is drawn and in view with its text. All of it chosen
// with Command+A and copied is the whole file, one line chosen is that line. A part marked by hand is every line of it, also those out of view
// (partCopied, below). Control: a 30-line file draws all 30. Run inside the stand-in's open conversation (behaviour.mjs, after textReader).
import { createHash } from 'node:crypto';

const sha = (b) => createHash('sha256').update(b).digest('hex');
const file = (n) => Buffer.from(Array.from({ length: n }, (_, i) => `row ${i + 1}\n`).join(''));

export async function readerLong({ check, precondition, ev, open, base, until, stub, page, click, session }) {
  const LONG = file(50000);
  const SHORT = file(30);
  const [longId, shortId] = [LONG, SHORT].map(sha);
  for (const [id, bytes] of [[longId, LONG], [shortId, SHORT]]) stub.pictures.set(`${session}/${id}`, { data: bytes.toString('base64'), media_type: 'text/plain' });
  const ref = (id, bytes, name) => ({ id, media_type: 'text/plain', byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read these', attachments: [ref(longId, LONG, 'long.txt'), ref(shortId, SHORT, 'short.txt')] }];
  await open(`${base}/`);
  const cards = () => ev(() => [...document.querySelectorAll('.turn-attached .file-card')].map((x) => x.getAttribute('aria-label')));
  await until(async () => (await cards()).length === 2, 30000, 'the two file cards').catch(() => {});
  precondition('the stored row shows long.txt and short.txt as cards', JSON.stringify(await cards()) === '["Open long.txt","Open short.txt"]', { cards: await cards() });

  const press = async (i) => {
    const at = await ev((n) => { const r = document.querySelectorAll('.turn-attached .file-card')[n]?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, i);
    if (at) await click(...at);
  };
  // The drawn lines, and the last one: its number, text, and whether it sits inside the scroll's view.
  const reader = () => ev(() => {
    const box = document.querySelector('.text-reader .reader-text');
    if (!box) return null;
    const lines = box.querySelectorAll('.reader-line');
    const end = lines[lines.length - 1];
    const v = box.getBoundingClientRect(), r = end?.getBoundingClientRect();
    return {
      drawn: lines.length,
      num: end?.querySelector('.reader-num')?.textContent ?? null,
      text: end?.querySelector('.reader-code')?.textContent ?? null,
      inView: !!r && r.top >= v.top && r.bottom <= v.bottom + 1,
      nums: [...lines].map((l) => l.querySelector('.reader-num')?.textContent),
    };
  });
  const escape = async () => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); };
  const closed = () => until(async () => !(await ev(() => !!document.querySelector('.text-reader'))), 5000, 'the reader to close').catch(() => {});

  await press(0);
  await until(async () => ((await reader())?.drawn ?? 0) > 0, 15000, 'the reader to show long.txt').catch(() => {});
  const top = await reader();
  // Everything chosen by the keys here at the top, and copied from the far end, where none of the lines first drawn are left.
  const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers });
  await ev(() => { const b = document.querySelector('.text-reader .reader-text'); if (b) b.scrollTop = b.scrollHeight; });
  await until(async () => (await reader())?.num === '50000', 5000, 'line 50000 to be drawn').catch(() => {});
  const bottom = await reader();
  // What a copy of the chosen text gives: the reader's own answer to the copy, else what the browser would take. Nothing goes to the machine's clipboard.
  const copied = () => ev((n) => {
    const chosen = getSelection(), at = chosen.anchorNode, clipboardData = new DataTransfer();
    const e = new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData });
    (at instanceof Element ? at : at?.parentElement ?? document.body).dispatchEvent(e);
    const text = e.defaultPrevented ? clipboardData.getData('text/plain') : String(chosen);
    return { length: text.length, start: text.slice(0, 12), end: text.slice(-12), file: text === Array.from({ length: n }, (_, i) => `row ${i + 1}\n`).join('') };
  }, 50000);
  const all = await copied();
  await ev(() => { const last = [...document.querySelectorAll('.text-reader .reader-code')].at(-1); if (last) getSelection().selectAllChildren(last); });
  const part = await copied();
  await escape();
  await closed();
  check('a stored 50,000-line text file: the reader holds fewer than 1,000 .reader-line elements and scrolling to the bottom shows line 50000 with its text',
    top?.drawn > 0 && top.drawn < 1000 && top.nums[0] === '1' && bottom?.drawn > 0 && bottom.drawn < 1000 && bottom.num === '50000' && bottom.text === 'row 50000' && bottom.inView,
    { top: top && { ...top, nums: top.nums.slice(0, 3) }, bottom: bottom && { ...bottom, nums: bottom.nums.slice(-3) } });
  check('Command+A (Ctrl+A off a Mac) in it, scrolled to its end and copied: all 50,000 lines are in the copy, not the few that are drawn; one line chosen is copied alone',
    all.file && all.length === LONG.length && part.length === 9 && part.start === 'row 50000', { all, part, whole: LONG.length });

  await press(1);
  await until(async () => ((await reader())?.drawn ?? 0) > 0, 8000, 'the reader to show short.txt').catch(() => {});
  const short = await reader();
  await escape();
  await closed();
  check('control: a stored 30-line text file draws all 30 lines, numbered 1 to 30',
    short?.drawn === 30 && JSON.stringify(short.nums) === JSON.stringify(Array.from({ length: 30 }, (_, i) => String(i + 1))) && short.text === 'row 30', { short: short && { ...short, nums: short.nums.slice(-3) } });
  stub.rows = [];
  for (const id of [longId, shortId]) stub.pictures.delete(`${session}/${id}`);
  await partCopied({ check, precondition, ev, open, base, until, stub, page, session });
  for (const [name, end] of [['lf.txt', '\n'], ['crlf.txt', '\r\n'], ['cr.txt', '\r']]) {
    await lineEnds({ check, precondition, ev, open, base, until, stub, page, session }, name, end);
  }
  await tabWidth({ check, precondition, ev, open, base, until, stub, session });
}

// Line 1 is 67 characters but 259 columns. Only its tabs carry END past the right edge.
async function tabWidth({ check, precondition, ev, open, base, until, stub, session }) {
  const first = 'x\t'.repeat(32) + 'END';
  const bytes = Buffer.from(first + '\nx'.repeat(999)), id = sha(bytes), path = `${session}/${id}`;
  const before = stub.rows, saved = stub.pictures.get(path);
  try {
    stub.pictures.set(path, { data: bytes.toString('base64'), media_type: 'text/plain' });
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read these columns', attachments: [
      { id, media_type: 'text/plain', byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'tabs.txt' },
    ] }];
    await open(`${base}/`);
    const card = '.turn-attached .file-card[aria-label="Open tabs.txt"]';
    await until(() => ev((card) => !!document.querySelector(card) && !document.querySelector('.text-reader'), card), 30000, 'tabs.txt before opening');
    await ev((card) => document.querySelector(card).click(), card);
    await until(() => ev((first) => document.querySelector('.text-reader .reader-name')?.textContent === 'tabs.txt'
      && document.querySelector('.text-reader .reader-code')?.textContent === first, first), 15000, 'the tabbed line in tabs.txt');
    await ev(() => { document.querySelector('.text-reader .reader-text').style.width = 'calc(100ch + 76px)'; });

    // Measure only after the two rows have traded places in the DOM. A Range leaves no selection to pin line 1.
    const at = async (n, gone, text) => {
      let sample;
      await until(async () => {
        sample = await ev((n, gone, text) => {
          const box = document.querySelector('.text-reader .reader-text');
          const nums = [...box.querySelectorAll('.reader-num')];
          const code = nums.find((x) => x.textContent === String(n))?.nextElementSibling;
          if (code?.textContent !== text || nums.some((x) => x.textContent === String(gone))) return null;
          const v = box.getBoundingClientRect(), row = code.getBoundingClientRect();
          if (row.top < v.top || row.bottom > v.top + box.clientHeight || !row.height) return null;
          const words = document.createRange();
          words.selectNodeContents(code);
          if (n === 1) words.setStart(code.firstChild, text.length - 3);
          const r = words.getBoundingClientRect();
          return { left: box.scrollLeft, width: box.scrollWidth, visible: r.width > 0 && r.left >= v.left && r.right <= v.left + box.clientWidth };
        }, n, gone, text);
        return !!sample;
      }, 10000, `line ${n} in view and line ${gone} absent in tabs.txt`);
      return sample;
    };
    const start = await at(1, 300, first);
    precondition('tabs.txt starts at the left with END out of view and no selection', start.left === 0 && !start.visible
      && await ev(() => getSelection().rangeCount === 0), start);
    await ev(() => { const box = document.querySelector('.text-reader .reader-text'); box.scrollLeft = box.scrollWidth; });
    const top = await at(1, 300, first);
    await ev(() => { document.querySelector('.text-reader .reader-text').scrollTop = 299 * 20; });
    const down = await at(300, 1, 'x');
    await ev(() => { document.querySelector('.text-reader .reader-text').scrollTop = 0; });
    const back = await at(1, 300, first);
    check('scroll right to END on tabbed line 1, down to line 300 and back with the same horizontal position and width',
      top.visible && back.visible && top.left > 0 && [down, back].every((s) => s.left === top.left && s.width === top.width),
      { start, top, down, back });
  } finally {
    stub.rows = before;
    if (saved === undefined) stub.pictures.delete(path);
    else stub.pictures.set(path, saved);
    await ev(() => document.querySelector('.text-reader [aria-label="Close"]')?.click());
  }
}

// 1,000 lines ending in CRLF, line 200 empty. A part of it is copied with the line ends the browser gives a part: LF.
const PART = Array.from({ length: 1000 }, (_, i) => (i === 199 ? '' : `row ${i + 1}`));
const rows = (from, to) => PART.slice(from - 1, to).join('\n');

async function partCopied({ check, precondition, ev, open, base, until, stub, page, session }) {
  const bytes = Buffer.from(`${PART.join('\r\n')}\r\n`), id = sha(bytes), path = `${session}/${id}`;
  const before = stub.rows;
  try {
    stub.pictures.set(path, { data: bytes.toString('base64'), media_type: 'text/plain' });
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read this part', attachments: [{ id, media_type: 'text/plain', byte_size: bytes.length, url: `/v1/chat/sessions/${path.replace('/', '/attachments/')}`, name: 'part.txt' }] }];
    await open(`${base}/`);
    await until(() => ev(() => !!document.querySelector('.turn-attached .file-card[aria-label="Open part.txt"]')), 30000, 'the part.txt card');
    await ev(() => document.querySelector('.turn-attached .file-card[aria-label="Open part.txt"]').click());

    // Line n's words, if it is drawn: where they are in the window, and whether that is inside the scroll's view.
    const line = (n) => ev((n) => {
      const code = [...document.querySelectorAll('.text-reader .reader-line')].find((l) => l.querySelector('.reader-num').textContent === String(n))?.querySelector('.reader-code');
      if (!code) return null;
      const words = document.createRange();
      words.selectNodeContents(code);
      const r = words.getBoundingClientRect(), v = document.querySelector('.text-reader .reader-text').getBoundingClientRect();
      return { left: r.left, right: r.right, y: r.top + r.height / 2, inView: r.top >= v.top && r.bottom <= v.bottom };
    }, n);
    // Line n brought into view, and line `gone` out of the page. After a scroll `gone` is a line that was drawn before it, so its
    // going says the lines were drawn anew: line n alone may be a line the reader kept, in view before that. Answers whether `gone` was
    // in the page right before the scroll, read in the same page call: where line n is a kept one, that must hold.
    const go = async (n, gone) => {
      const was = await ev((n, gone) => {
        const b = document.querySelector('.text-reader .reader-text'), was = [...b.querySelectorAll('.reader-num')].some((x) => x.textContent === String(gone));
        b.scrollTop = Math.max(0, n * 20 - b.clientHeight / 2);
        return was;
      }, n, gone);
      await until(async () => (await line(n))?.inView && !(await line(gone)), 10000, `line ${n} in view and line ${gone} not drawn`);
      return was;
    };
    // One end of the selection put in line n at a column; `extend` moves the far end only, as a drag does.
    const mark = (n, col, extend = false) => ev((n, col, extend) => {
      const code = [...document.querySelectorAll('.text-reader .reader-line')].find((l) => l.querySelector('.reader-num').textContent === String(n)).querySelector('.reader-code');
      getSelection()[extend ? 'extend' : 'collapse'](code.firstChild, col);
    }, n, col, extend);
    // What is marked now. `ends`: both ends as [line, column], in the order they were made; a line of null is an end outside the text, a column of
    // null one in a line but not in its words. `ranges`: how many ranges the selection has; with none, `empty` is true as well.
    // `gone`: that line is not in the page. With `copy` it is copied in the same breath, so the ends are those
    // the copy had. `own`: the reader answered it itself. If not, the browser copies what is marked, as it always has. Nothing goes to the machine's clipboard.
    const chosen = (gone, copy) => ev((gone, copy) => {
      const s = getSelection(), at = s.anchorNode;
      const end = (node, offset) => {
        const row = (node instanceof Element ? node : node?.parentElement)?.closest('.reader-line'), code = row?.querySelector('.reader-code');
        if (!row) return [null, offset];
        const words = document.createRange();
        words.selectNodeContents(code);
        if (code.contains(node)) words.setEnd(node, offset);
        return [Number(row.querySelector('.reader-num').textContent), code.contains(node) ? words.toString().length : null];
      };
      const now = {
        ends: JSON.stringify([end(at, s.anchorOffset), end(s.focusNode, s.focusOffset)]),
        ranges: s.rangeCount,
        empty: s.isCollapsed,
        gone: ![...document.querySelectorAll('.text-reader .reader-num')].some((x) => x.textContent === String(gone)),
      };
      if (!copy) return now;
      const clipboardData = new DataTransfer(), e = new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData });
      (at instanceof Element ? at : at?.parentElement ?? document.body).dispatchEvent(e);
      return { ...now, own: e.defaultPrevented, text: e.defaultPrevented ? clipboardData.getData('text/plain') : String(s) };
    }, gone, copy);
    const ends = async () => (await chosen(0, false)).ends;
    const copied = (gone = 0) => chosen(gone, true);
    // The choice the copy had is the one the test made, and it is not empty.
    const stood = (c, places) => c.ends === places && !c.empty;
    // The reader's own answer, with a line of the part out of the page, and every word of it.
    const whole = (c, places, text) => stood(c, places) && c.gone && c.own && c.text === text;
    // String(selection) may hold the line numbers, which a copy leaves out: a line's number at its start is taken away.
    const words = (c) => c.text.replace(/\n\d+\s*/g, '\n');
    const brief = ({ text, ...rest }) => ({ ...rest, length: text.length, start: text.slice(0, 16), end: text.slice(-16) });
    const press = async (x, y, modifiers) => {
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, modifiers, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }) });
    };

    // The file comes after the reader has opened: nothing can be scrolled before its lines are there.
    await until(async () => (await line(3)) !== null, 15000, 'line 3 of part.txt to be drawn');
    await go(3, 400);

    // Controls: what the browser copies today it copies still.
    await mark(2, 1); await mark(2, 3, true);
    const one = await copied();
    check('control: a part of one line is left to the browser, and is that part', stood(one, '[[2,1],[2,3]]') && !one.own && one.text === 'ow', one);
    await mark(2, 2); await mark(6, 3, true);
    const down = await copied();
    await mark(6, 3); await mark(2, 2, true);
    const up = await copied();
    check('control: a part inside what is drawn is left to the browser, marked downward or upward',
      stood(down, '[[2,2],[6,3]]') && stood(up, '[[6,3],[2,2]]') && !down.own && !up.own && words(down) === 'w 2\nrow 3\nrow 4\nrow 5\nrow' && down.text === up.text, { down, up });
    await ev(() => getSelection().collapse(document.querySelector('.text-reader .reader-name').firstChild, 0));
    await mark(3, 5, true);
    const into = await copied();
    await ev(() => getSelection().selectAllChildren(document.querySelector('.text-reader .reader-name')));
    const outside = await copied();
    check('control: a part that begins outside the text, and one all outside it, are left to the browser',
      stood(into, '[[null,0],[3,5]]') && !into.own && into.text.startsWith('part.txt') && words(into).endsWith('\nrow 1\nrow 2\nrow 3')
        && stood(outside, '[[null,0],[null,1]]') && !outside.own && outside.text === 'part.txt', { into, outside });

    // As a person does it: a press before line 3, a scroll, a Shift-press after line 400.
    await ev(() => getSelection().removeAllRanges());
    const from = await line(3);
    precondition('nothing is marked and line 3 is in view before the press', from?.inView && await ev(() => getSelection().rangeCount === 0), { from });
    await press(from.left + 1, from.y, 0);
    await until(async () => (await ends()) === '[[3,0],[3,0]]', 5000, 'the press to stand before line 3');
    const caret = await copied();
    await go(400, 100);
    const far = await copied(100);
    check('control: with only a press and nothing marked, a copy is left to the browser, there and scrolled away from it',
      caret.ends === '[[3,0],[3,0]]' && far.gone && [caret, far].every((c) => c.ranges === 1 && c.empty && !c.own && c.text === ''), { caret, far });
    const to = await line(400);
    // Where the press stands now is judged in the check below, not here: without the mend it has moved, and that is a red of its own.
    const stands = await chosen(100, false);
    precondition('nothing is marked, line 400 is in view and line 100 is not drawn before the Shift-press', to?.inView && stands.empty && stands.gone, { to, stands });
    await press(to.right + 6, to.y, 8);
    await until(async () => JSON.parse(await ends())[1][0] === 400, 5000, 'the Shift-press to reach line 400');
    const long = await copied(100);
    check('a press at line 3 and a Shift-press at line 400 of a long text file, copied: all 398 lines, the empty one too',
      stands.ends === '[[3,0],[3,0]]' && whole(long, '[[3,0],[400,7]]', rows(3, 400)), { stands, ...brief(long) });

    // The same part upward: line 400 is out of view when line 3 is reached. Line 3 is still in the page, kept for the part above,
    // so what shows a new drawing is line 300: there right before the scroll, and then gone.
    await mark(400, 7);
    const was = await go(3, 300);
    precondition('line 300 was drawn right before the scroll back to line 3', was, { was });
    await mark(3, 2, true);
    const back = await copied(300);
    check('marked upward from line 400 into line 3, copied: every line, from the column it reached', whole(back, '[[400,7],[3,2]]', rows(3, 400).slice(2)), brief(back));

    // Marked, then scrolled past: neither end is in view any more. Scrolled back, the same words are marked.
    await mark(5, 1); await mark(9, 3, true);
    const five = '[[5,1],[9,3]]', marked = await ends();
    await go(900, 7);
    const away = await copied(7);
    check('five lines marked and scrolled out of view, copied: those five lines', marked === five && whole(away, five, 'ow 5\nrow 6\nrow 7\nrow 8\nrow'), { marked, ...away });
    await go(7, 900);
    const again = await copied(900);
    check('scrolled back to them, the same words are still marked', stood(again, five) && again.gone && !again.own && words(again) === 'ow 5\nrow 6\nrow 7\nrow 8\nrow', { marked, again });
  } finally {
    stub.rows = before;
    stub.pictures.delete(path);
    await ev(() => { getSelection().removeAllRanges(); document.querySelector('.text-reader [aria-label="Close"]')?.click(); });
  }
}

// The same lines in three files. Keep the original ends for a whole copy, LF for a part, and count each break once in Find.
async function lineEnds({ check, precondition, ev, open, base, until, stub, page, session }, name, end) {
  const bytes = Buffer.from(PART.join(end) + end), id = sha(bytes), path = `${session}/${id}`;
  const before = stub.rows, saved = stub.pictures.get(path);
  try {
    stub.pictures.set(path, { data: bytes.toString('base64'), media_type: 'text/plain' });
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read this', attachments: [
      { id, media_type: 'text/plain', byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name },
    ] }];
    await open(`${base}/`);
    const card = `.turn-attached .file-card[aria-label="Open ${name}"]`;
    await until(() => ev((card) => !!document.querySelector(card) && !document.querySelector('.text-reader'), card), 30000, `${name} alone before opening`);
    await ev((card) => document.querySelector(card).click(), card);
    await until(() => ev((name) => document.querySelector('.reader-name')?.textContent === name && !!document.querySelector('.reader-line'), name), 15000, `${name} drawn`);
    const copy = (whole) => ev((whole) => {
      const box = document.querySelector('.reader-text'), s = getSelection();
      if (whole) s.selectAllChildren(box);
      else {
        const lines = [...box.querySelectorAll('.reader-line')];
        const row = (n) => lines.find((r) => r.querySelector('.reader-num').textContent === String(n))?.querySelector('.reader-code');
        const start = row(2), last = row(1000);
        if (start?.textContent !== 'row 2' || last?.textContent !== 'row 1000' || row(200) || row(500)) return null;
        if (!s.isCollapsed || s.anchorNode !== start.firstChild || s.anchorOffset !== 1) return null;
        s.extend(last.firstChild, 5);
        if (s.anchorNode !== start.firstChild || s.anchorOffset !== 1 || s.focusNode !== last.firstChild || s.focusOffset !== 5) return null;
      }
      if (s.rangeCount !== 1 || s.isCollapsed) return null;
      const data = new DataTransfer(), event = new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData: data });
      box.dispatchEvent(event);
      s.removeAllRanges();
      return event.defaultPrevented && data.getData('text/plain');
    }, whole);
    const all = await copy(true);
    check(`${name} copied whole keeps its original line ends`, all === bytes.toString(), { length: all?.length });
    const top = await ev(() => [...document.querySelectorAll('.reader-line')].slice(0, 3).map((r) =>
      [r.querySelector('.reader-num').textContent, r.querySelector('.reader-code').textContent.slice(0, 20)]));
    const numbered = JSON.stringify(top) === '[["1","row 1"],["2","row 2"],["3","row 3"]]';
    check(`${name} starts with three separate numbered rows`, numbered, { top });
    // On the old reader there is no second row to select. Find still has to answer.
    let text = null;
    if (numbered) {
      const scrolled = await ev(() => {
        const box = document.querySelector('.reader-text');
        if (getSelection().rangeCount || [...box.querySelectorAll('.reader-num')].some((n) => n.textContent === '1000')) return false;
        getSelection().collapse(box.querySelectorAll('.reader-code')[1].firstChild, 1);
        box.scrollTop = box.scrollHeight;
        return true;
      });
      precondition(`${name} had no selection and no row 1000 before scrolling`, scrolled, { scrolled });
      await until(() => ev(() => document.querySelector('.reader-line:last-child .reader-num')?.textContent === '1000'), 10000, `${name} ending on row 1000`);
      text = await copy(false);
    }
    check(`${name} copied from 2:1 to 1000:5 includes undrawn rows 200 (blank) and 500, joined with LF`,
      text === rows(2, 1000).slice(1, -3), { length: text?.length });

    await ev(() => getSelection().removeAllRanges());
    const ready = await ev(() => !!document.querySelector('.reader-text') && !document.querySelector('.reader-find, .reader-text mark'));
    precondition(`${name} open without Find or marks`, ready, { ready });
    const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
    await until(() => ev(() => document.activeElement.matches('.reader-find input') && document.activeElement.value === ''
      && document.querySelector('.reader-find .find-count').textContent === '' && !document.querySelector('.reader-text mark')), 10000, 'empty file Find focused');
    await page.send('Input.insertText', { text: 'row 999' });
    await until(() => ev(() => document.querySelector('.reader-find input').value === 'row 999'
      && !!document.querySelector('.reader-find .find-count').textContent && !!document.querySelector('.reader-text .find-current')), 10000, 'a new Find count and mark');
    const found = await ev(() => ({
      count: document.querySelector('.reader-find .find-count').textContent,
      marks: [...document.querySelectorAll('.reader-text .find-current')].map((m) => [m.closest('.reader-line').querySelector('.reader-num').textContent, m.textContent]),
    }));
    check(`${name} Find marks row 999 on line 999`, found.count === '1 of 1' && JSON.stringify(found.marks) === '[["999","row 999"]]', found);
  } finally {
    stub.rows = before;
    if (saved === undefined) stub.pictures.delete(path);
    else stub.pictures.set(path, saved);
    await ev(() => { getSelection().removeAllRanges(); document.querySelector('.text-reader [aria-label="Close"]')?.click(); });
  }
}
