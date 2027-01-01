// Command+F (Ctrl+F off a Mac) in the text reader (components/TextFile.tsx) opens the reader's own find,
// which searches the whole file, not only the lines the reader draws: in a 50,000-line file whose line
// 40000 holds needle, typing needle and Enter draws line 40000, in view, its needle marked, 1 of 1.
// Escape closes the find and leaves the reader open. Control: a word on line 3 finds 1 of 1 and the
// text does not scroll. Run inside the stand-in's open conversation (behaviour.mjs, after readerLong).
import { createHash } from 'node:crypto';
import { findWaits } from './find-across.mjs';
import { readerFindNext } from './reader-find-next.mjs';

const special = { 1: 'row 1 ' + 'log '.repeat(150) + 'finished loading', 3: 'row 3 acorn', 40000: 'row 40000 needle İx Oak\r', 40001: 'floor!', 48000: 'OÅK\u00a0floor.' };
const FILE = Buffer.from(Array.from({ length: 50000 }, (_, i) => (special[i + 1] ?? `row ${i + 1}`) + '\n').join(''));

export async function readerFind(given) {
  const rule = findWaits(given);
  const { stub, session, ev } = given, before = stub.rows;
  const id = createHash('sha256').update(FILE).digest('hex');
  const path = `${session}/${id}`, saved = stub.pictures.get(path);
  try {
    await inReader(rule, id);
  } catch (error) {
    rule.failed(error);
  } finally {
    stub.rows = before;
    if (saved === undefined) stub.pictures.delete(path);
    else stub.pictures.set(path, saved);
    await ev(() => {
      if (window.__readerFolds) {
        String.prototype.toLowerCase = window.__readerFolds.lower;
        delete window.__readerFolds;
      }
      document.querySelector('.text-reader [aria-label="Close"]')?.click();
    });
  }
}

async function inReader({ check, precondition, ev, open, base, until, stub, page, click, session }, id) {
  stub.pictures.set(`${session}/${id}`, { data: FILE.toString('base64'), media_type: 'text/plain' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read this', attachments: [{ id, media_type: 'text/plain', byte_size: FILE.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'big.txt' }] }];
  await open(`${base}/`);
  const card = () => ev(() => { const r = document.querySelector('.turn-attached .file-card')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  await until(async () => !!(await card()), 30000, 'the big.txt card');
  precondition('the stored row shows big.txt as a card', !!(await card()), {});

  const mods = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  const press = async (key, code, vk, modifiers = 0) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers });
  };
  // The reader, its find field and count, and the current mark: its line's number, text and whether it is in the scroll's view.
  const read = () => ev(() => {
    const box = document.querySelector('.text-reader .reader-text');
    const field = document.querySelector('.text-reader .reader-find input');
    const mark = box?.querySelector('mark.find-current');
    const line = mark?.closest('.reader-line');
    const v = box?.getBoundingClientRect(), r = mark?.getBoundingClientRect();
    return {
      reader: !!box,
      drawn: box?.querySelectorAll('.reader-line').length ?? 0,
      find: !!field,
      focused: !!field && document.activeElement === field,
      count: document.querySelector('.text-reader .reader-find .find-count')?.textContent ?? null,
      mark: mark?.textContent ?? null,
      num: line?.querySelector('.reader-num')?.textContent ?? null,
      text: line?.querySelector('.reader-code')?.textContent ?? null,
      inView: !!r && !!v && r.top >= v.top && r.bottom <= v.bottom + 1 && r.left >= v.left && r.right <= v.right + 1,
      top: box?.scrollTop ?? null,
      bar: !!document.querySelector('.find-bar'),
    };
  });
  const openReader = async () => {
    const at = await card();
    if (at) await click(...at);
    await until(async () => (await read()).drawn > 0, 15000, 'the reader to show big.txt');
  };
  const find = async (word) => {
    await press('f', 'KeyF', 70, mods);
    await until(async () => (await read()).focused, 10000, 'the reader find field');
    await page.send('Input.insertText', { text: word });
    await press('Enter', 'Enter', 13);
  };

  await openReader();
  await find('needle');
  await until(async () => { const s = await read(); return s.num === '40000' && s.inView; }, 15000, 'line 40000 marked and in view');
  const far = await read();
  await press('Escape', 'Escape', 27);
  await until(async () => !(await read()).find, 10000, 'the find to close');
  const shut = await read();
  check('a 50,000-line file whose line 40000 holds needle: Command+F, type needle, Enter: line 40000 is drawn, in view and marked, 1 of 1; Escape closes the find, not the reader',
    far.find && !far.bar && far.count === '1 of 1' && far.mark === 'needle' && far.num === '40000' && far.text === special[40000].slice(0, -1) && far.inView && far.drawn < 1000 && shut.reader && !shut.find,
    { far, shut });

  // The only match, asked for again after the text was scrolled away by hand, is gone back to: by Enter and by Next match.
  // A scroll by hand after that stays: only a press goes to it.
  const away = async () => {
    await ev(() => { const box = document.querySelector('.text-reader .reader-text'); if (box) box.scrollTop = 0; });
    await until(async () => { const s = await read(); return s.top === 0 && s.mark === null; }, 10000, 'the text back at its top, the match not drawn');
    return read();
  };
  const back = async () => { await until(async () => { const s = await read(); return s.num === '40000' && s.inView; }, 10000, 'line 40000 in view again'); return read(); };
  await press('f', 'KeyF', 70, mods);
  await until(async () => { const s = await read(); return s.focused && s.num === '40000'; }, 10000, 'the find open again on needle');
  const away1 = await away();
  await press('Enter', 'Enter', 13);
  const byEnter = await back();
  const away2 = await away();
  const next = await ev(() => { const r = document.querySelector('.text-reader [aria-label="Next match"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (next) await click(...next);
  const byNext = await back();
  await away();
  await ev(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
  const away3 = await read();
  check('the only match asked for again, the text scrolled to its top by hand: Enter goes back to it, and so does Next match, still 1 of 1; scrolled away once more it stays away',
    [away1, away2, away3].every((s) => s.find && s.count === '1 of 1' && s.top === 0 && s.mark === null)
      && [byEnter, byNext].every((s) => s.count === '1 of 1' && s.mark === 'needle' && s.num === '40000' && s.inView && s.top > 0),
    { away1, byEnter, away2, byNext, away3 });
  await ev(() => document.querySelector('.text-reader .reader-find input')?.focus());
  await press('Escape', 'Escape', 27);
  await until(async () => !(await read()).find, 10000, 'the find to close again');

  // Escape closes the find first from its buttons and from the reader's own too, not only from its field: then the reader.
  const at = () => ev(() => { const on = document.activeElement; return on?.getAttribute('aria-label') ?? on?.textContent?.trim() ?? null; });
  const reopen = async () => { await press('f', 'KeyF', 70, mods); await until(async () => (await read()).focused, 10000, 'the reader find field again'); };
  const escape = async () => { await press('Escape', 'Escape', 27); await until(async () => !(await read()).find, 10000, 'the find to close'); const s = await read(); return { reader: s.reader, find: s.find, top: s.top, at: await at() }; };
  await reopen();
  await press('Tab', 'Tab', 9);
  await press('Tab', 'Tab', 9);
  const onNext = { ...(await read()), at: await at() };
  const fromNext = await escape();
  await reopen();
  await ev(() => document.querySelector('.text-reader .reader-button')?.focus());
  const onCopy = { ...(await read()), at: await at() };
  const fromCopy = await escape();
  check('Escape with the focus on Next match closes the find, not the reader, and the text has the focus, where it was scrolled to; on Copy the same, and Copy keeps the focus',
    onNext.find && onNext.at === 'Next match' && fromNext.reader && !fromNext.find && fromNext.at === 'Text of big.txt' && fromNext.top === onNext.top && fromNext.top > 0
      && onCopy.find && onCopy.at === 'Copy' && fromCopy.reader && !fromCopy.find && fromCopy.at === 'Copy',
    { onNext, fromNext, onCopy, fromCopy });
  await press('Escape', 'Escape', 27);
  await until(async () => !(await read()).reader, 15000, 'the reader to close');
  check('control: with the find closed, Escape closes the reader', !(await read()).reader, await read());

  await openReader();
  await ev(() => {
    const work = window.__readerFolds = { lower: String.prototype.toLowerCase, calls: 0 };
    String.prototype.toLowerCase = function () {
      if (/^row 1(?:\s|$)/.test(this)) work.calls++;
      return work.lower.call(this);
    };
  });
  await find('acorn');
  await until(async () => (await read()).num === '3', 15000, 'line 3 marked');
  const near = await read();
  const cold = await ev(() => window.__readerFolds.calls);
  check('control: a word on line 3 finds 1 of 1, marked and in view, without scrolling',
    near.count === '1 of 1' && near.mark === 'acorn' && near.num === '3' && near.inView && near.top === 0, { near });
  // Command+A is the text's own (reader-long.mjs), but not in the find field: there it is left to the browser, for the words in the field.
  const left = await ev((mac) => { const f = document.querySelector('.text-reader .reader-find input'); return !!f && document.activeElement === f && f.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', metaKey: mac, ctrlKey: !mac, bubbles: true, cancelable: true })); }, mods === 4);
  check('control: Command+A in the find field is left to the field', left === true, { left });

  const expect = async (query, count, parts, step = 0) => {
    if (step) await press('Enter', 'Enter', 13, step < 0 ? 8 : 0);
    else {
      await ev(() => document.querySelector('.reader-find input').select());
      await page.send('Input.insertText', { text: query });
    }
    const state = () => ev(() => {
      const box = document.querySelector('.reader-text'), v = box.getBoundingClientRect();
      const current = [...box.querySelectorAll('.find-current')].map((m) => {
        const r = m.getBoundingClientRect();
        return [+m.closest('.reader-line').querySelector('.reader-num').textContent, m.textContent,
          r.width > 0 && r.height > 0 && r.top >= v.top && r.bottom <= v.bottom + 1 && r.left >= v.left && r.right <= v.right + 1];
      });
      return { query: document.querySelector('.reader-find input').value, count: document.querySelector('.reader-find .find-count').textContent, current };
    });
    const fits = (s) => s.query === query && s.count === count && JSON.stringify(s.current) === JSON.stringify(parts.map(([n, text]) => [n, text, true]));
    await until(async () => fits(await state()), 15000, `${query}, ${count} visible at ${parts[0][0]}`);
    const got = await state();
    check(`Find ${query}: ${count}, each piece current on its original line, starting on ${parts[0][0]}`, fits(got), got);
  };
  const first = [[40000, 'Oak'], [40001, 'floor']], last = [[48000, 'OÅK\u00a0floor']];
  await expect('x', '1 of 1', [[40000, 'x']]);
  await expect('oak floor!', '1 of 1', [[40000, 'Oak'], [40001, 'floor!']]);
  await expect('oak floor', '1 of 2', first);
  await expect('oak floor', '2 of 2', last, 1);
  await expect('oak floor', '1 of 2', first, 1);
  await expect('oak floor', '2 of 2', last, -1);
  const warm = await ev(() => window.__readerFolds.calls);
  check('the first line was folded on opening Find and never again while typing or stepping', cold > 0 && warm === cold, { cold, warm });
  await readerFindNext({ check, ev, until, press, mods });
  const copy = await ev(() => {
    const box = document.querySelector('.reader-text'), selection = getSelection(), clipboardData = new DataTransfer();
    try {
      box.focus();
      selection.selectAllChildren(box);
      const e = new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData });
      box.dispatchEvent(e);
      return e.defaultPrevented && clipboardData.getData('text/plain');
    } finally {
      selection.removeAllRanges();
      document.querySelector('.reader-find input').focus();
    }
  });
  check('copy with a phrase marked is the entire original including CRLF and NBSP', copy === FILE.toString(), { bytes: copy && Buffer.byteLength(copy) });
  const closed = await escape();
  check('Escape from the phrase leaves the reader text focused and unmarked', closed.reader && closed.at === 'Text of big.txt'
    && await ev(() => !document.querySelector('.reader-text mark')), closed);
  await press('Escape', 'Escape', 27);
  const backOnCard = () => ev(() => !document.querySelector('.text-reader') && document.activeElement?.matches('.turn-attached .file-card'));
  await until(backOnCard, 10000, 'the reader closed and its card focused');
  check('Escape closes the reader and returns focus to its card', await backOnCard(), { at: await at() });

  // The end of a long first line scrolls to the right edge, where Find used to cover the mark.
  await openReader();
  await reopen();
  await expect('finished loading', '1 of 1', [[1, 'finished loading']]);
  const clear = await ev(() => {
    const mark = document.querySelector('.reader-text .find-current'), r = mark.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { visible: mark.contains(hit), over: hit?.className, left: mark.closest('.reader-text').scrollLeft };
  });
  check('Find leaves the match at the end of line one uncovered after scrolling sideways', clear.left > 0 && clear.visible, clear);
}
