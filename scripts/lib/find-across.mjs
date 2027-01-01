// Find in the conversation (app/src/components/FindBar.tsx) finds words that cross formatting: a
// reply with **Oak** floor and a ```ts fence holding const a = 1 (const in its own keyword span,
// highlight.ts): finding 'oak floor' and 'const a' each shows '1 of 1', the mark holding the whole
// phrase. Control (passes before and after): 'oak' alone still finds its one match. Run on the live
// page against the stand-in.
// And it goes across: a match far to the right in a long line of code, or in a wide table, is scrolled into
// sight in its own box. Before, only the conversation moved, up and down: '1 of 1', and the word nowhere.
export async function findAcross(given) {
  const before = given.stub.rows, rule = findWaits(given);
  try {
    await formatted(rule);
    for (const marks of [false, true]) await phrases(rule, marks);
  } catch (error) {
    if (rule.primary && rule.primary !== error) rule.failed(rule.primary);
    rule.failed(error);
  } finally {
    given.stub.rows = before;
  }
}

// A wait belongs to this attempt. Keep its last read even if cleanup polls again.
// CDP also says "timed out waiting for", so match only the wait we actually made.
export function findWaits(given) {
  const expired = new Map();
  let last;
  const watch = async (what, run) => {
    last = null;
    try { return await run(); } catch (error) {
      if (error instanceof Error && error.message === `timed out waiting for ${what}`) expired.set(error, last ?? null);
      throw error;
    }
  };
  return {
    ...given,
    ev: async (...args) => (last = await given.ev(...args)),
    open: (url) => watch(url, () => given.open(url)),
    until: (fn, ms, what) => watch(what, () => given.until(fn, ms, what)),
    failed(error) {
      if (!expired.has(error)) throw error;
      given.check(error.message, false, { last: expired.get(error) });
    },
  };
}

async function formatted({ check, precondition, ev, open, base, until, stub, key, page }) {
  const cell = 'a_very_long_cell_that_will_not_wrap_'.repeat(4);
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'What should I lay?' },
    { seq: 2, role: 'assistant', source_markdown: ['**Oak** floor, it lasts.', '', '```ts', 'const a = 1', '```'].join('\n') },
    { seq: 3, role: 'user', source_markdown: 'And something wide?' },
    { seq: 4, role: 'assistant', source_markdown: ['```', `linnet ${'. '.repeat(120)}heron`, '```', '', '| One | Two | Three |', '|---|---|---|', `| ${cell} | ${cell} | plover |`].join('\n') },
  ];
  await open(`${base}/`);
  const shaped = () => ev(() => {
    const reply = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    return !!reply?.querySelector('strong') && !!reply.querySelector('pre code .tok-kw') && !document.querySelector('.find-bar');
  });
  await until(shaped, 30000, 'the stored reply with its bold word and coloured code');
  precondition('the live page shows the stored reply with **Oak** in bold, a coloured ```ts block, and no find bar', await shaped(), {});
  const boxes = () => ev(() => { const reply = [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text')].at(-1); return [reply?.querySelector('pre'), reply?.querySelector('.table-box')].map((b) => b && { over: b.scrollWidth - b.clientWidth, at: b.scrollLeft }); });
  const wide = await boxes();
  precondition('the last reply has a line of code and a table each more than 200 wider than its box, both at their start', wide.every((b) => b && b.over > 200 && b.at === 0), { wide });

  const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  await ev(() => document.querySelector('.transcript')?.focus());
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
  await until(async () => await ev(() => document.activeElement?.classList.contains('find-field') ?? false), 10000, 'the find field');

  // The count, and each marked match's text (the highlight's Ranges; without them, the <mark>s).
  const read = () => ev(() => {
    const reg = globalThis.CSS?.highlights;
    return {
      count: document.querySelector('.find-count')?.textContent ?? null,
      marks: reg ? [...(reg.get('find') ?? [])].map((r) => r.toString()) : [[...document.querySelectorAll('.find-mark')].map((m) => m.textContent).join('')],
    };
  });
  // Replace the field's words with these and wait for '1 of 1' with that one mark (each search
  // before this one also showed '1 of 1', so the count alone could be the last search's).
  const holds = (r, mark) => r.count === '1 of 1' && JSON.stringify(r.marks) === JSON.stringify([mark]);
  const search = async (words, mark) => {
    await ev(() => document.querySelector('.find-field')?.select());
    await page.send('Input.insertText', { text: words });
    await until(async () => holds(await read(), mark), 10000, `1 of 1 for ${words}`);
    return read();
  };

  const bold = await search('oak floor', 'Oak floor');
  check("finding 'oak floor' across the bold Oak shows '1 of 1', the mark holding Oak floor", holds(bold, 'Oak floor'), { bold });

  const code = await search('const a', 'const a');
  check("finding 'const a' across the keyword span in the ```ts block shows '1 of 1', the mark holding const a", holds(code, 'const a'), { code });

  const alone = await search('oak', 'Oak');
  check("control: 'oak' alone still finds its one match, '1 of 1'", holds(alone, 'Oak'), { alone });

  // How far the word stands inside its own box's edges, from the text itself and not from the mark: below 0 it is cut or out of sight.
  const where = (word) => ev((w) => {
    const reply = [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text')].at(-1), walk = document.createTreeWalker(reply, NodeFilter.SHOW_TEXT);
    let n = walk.nextNode();
    while (n && !n.data.includes(w)) n = walk.nextNode();
    const box = n?.parentElement.closest('pre, .table-box');
    if (!box) return null;
    const r = document.createRange();
    r.setStart(n, n.data.indexOf(w)); r.setEnd(n, n.data.indexOf(w) + w.length);
    const m = r.getBoundingClientRect(), v = box.getBoundingClientRect();
    return { left: Math.round(m.left - v.left), right: Math.round(v.right - m.right), wide: Math.round(m.width), at: Math.round(box.scrollLeft) };
  }, word);
  const sees = (p) => !!p && p.wide > 5 && p.left >= 0 && p.right >= 0;
  const comes = (word) => until(async () => sees(await where(word)), 10000, `${word} in sight in its box`);

  const hid = await where('heron');
  const heron = await search('heron', 'heron');
  await comes('heron');
  const far = await where('heron');
  check("finding 'heron', far to the right in a long line of code, scrolls the code to it, so the whole word is in sight (control: it was out of sight before)", !!hid && !sees(hid) && hid.at === 0 && holds(heron, 'heron') && sees(far) && far.at > 200, { hid, heron, far });

  // The code put back at its start by hand stays there; Enter, with the one match, goes to it again.
  await ev(() => { [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text')].at(-1).querySelector('pre').scrollLeft = 0; });
  await ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
  const back = await where('heron');
  await key('Enter');
  await comes('heron');
  const again = await where('heron');
  check('the code scrolled back by hand stays where it was put, and Enter goes to the word once more', !!back && back.at === 0 && !sees(back) && sees(again), { back, again });

  const linnet = await search('linnet', 'linnet');
  await comes('linnet');
  const home = await where('linnet');
  check("then finding 'linnet', at the start of that line, scrolls the code back to it", holds(linnet, 'linnet') && sees(home) && home.at < far?.at, { linnet, home });

  const out = await where('plover');
  const plover = await search('plover', 'plover');
  await comes('plover');
  const last = await where('plover');
  check("finding 'plover', in the last column of a wide table, scrolls the table to it (control: it was out of sight before)", !!out && !sees(out) && holds(plover, 'plover') && sees(last), { out, plover, last });

  await key('Escape');
  await until(() => ev(() => !document.querySelector('.find-bar')), 10000, 'the bar closed');
}

async function phrases(rule, marks) {
  const { check, precondition, ev, open, base, until, stub, key, page } = rule;
  const files = ['first.pdf', 'last.pdf'].map((name, i) => ({ id: String(i + 1).repeat(64), name, media_type: 'application/pdf', byte_size: 100 }));
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'Choose', attachments: files },
    { seq: 2, role: 'assistant', source_markdown: '**Oak**\nfloor\n\n**Cafe**\u0301 and İx\n\n**Wi**\u2011Fi and Wi-Fi\n\n| A | B |\n|---|---|\n| ash<br>beam | post |' },
    { seq: 3, role: 'assistant', source_markdown: 'Pine' },
    { seq: 4, role: 'assistant', source_markdown: ['const boardThickness', '', '```ts', 'noop(); '.repeat(60) + 'const boardThickness = 32;', '```'].join('\n') },
  ];
  await open(`${base}/`);
  await until(() => ev(() => document.querySelector('[data-key="seq-3"] .bubble-text p')?.textContent === 'Pine'
    && document.querySelector('[data-key="seq-4"] pre .tok-kw')?.textContent === 'const'
    && [...document.querySelectorAll('.transcript .file-label')].map((e) => e.textContent).join(' ') === 'first.pdf last.pdf'
    && document.querySelector('.bubble-text td + td')?.textContent === 'post' && !!document.querySelector('.bubble-text td br')), 30000, 'both cards, the table and the last reply');
  const mode = marks ? 'marks' : 'highlights';
  const read = () => ev(() => {
    const reg = window.Highlight && CSS.highlights;
    const values = (name) => reg ? [...(reg.get(name) ?? [])].map((r) => r.toString())
      : [...document.querySelectorAll('.transcript .' + (name === 'find' ? 'find-mark' : name))].map((m) => m.textContent);
    return { query: document.querySelector('.find-field')?.value, count: document.querySelector('.find-count')?.textContent,
      all: values('find'), current: values('find-current'), focus: document.activeElement?.dataset.key };
  });
  const type = async (query) => {
    await ev(() => document.querySelector('.find-field').select());
    await page.send('Input.insertText', { text: query });
    await until(async () => { const s = await read(); return s.query === query && !!s.count; }, 10000, `results for ${query}`);
  };
  const oak = marks ? ['Oak', '\nfloor'] : ['Oak\nfloor'], second = ['OÅK\u00a0floor'];
  const expect = async (count, current, all = current) => {
    const s = await read();
    check(`${mode}: ${s.query} shows ${count} with the exact source text`, s.count === count
      && JSON.stringify([s.current, s.all]) === JSON.stringify([current, all]), s);
  };
  try {
    const ready = await ev((fallback) => {
      const p = document.querySelector('[data-key="seq-3"] .bubble-text p'), first = document.querySelector('[data-key="seq-2"] .bubble-text');
      if (!window.Highlight || !CSS.highlights || first.querySelector('strong')?.textContent !== 'Oak'
        || first.querySelector('p')?.textContent !== 'Oak\nfloor' || !(p.firstChild instanceof Text)) return false;
      const save = window.__phrase = { highlight: window.Highlight, node: p.firstChild, text: p.firstChild.data, first, original: first.textContent };
      if (fallback) window.Highlight = undefined;
      window.dispatchEvent(new Event('barkbot:find'));
      return !!save.original;
    }, marks);
    precondition('the bold word, soft break, editable reply and both mark paths exist', ready, { mode });
    await until(() => ev(() => document.activeElement?.matches('.find-field')), 10000, 'Find open');
    await type('x'); await expect('1 of 1', ['x']);
    await type('cafe'); await expect('1 of 1', marks ? ['Cafe', '\u0301'] : ['Cafe\u0301']);
    const wifi = marks ? ['Wi', '\u2011Fi'] : ['Wi\u2011Fi'];
    await type('wi-fi'); await expect('1 of 2', wifi, [...wifi, 'Wi-Fi']);
    await type('ash beam'); await expect('1 of 1', marks ? ['ash', 'beam'] : ['ashbeam']);
    for (const q of ['floor cafe', 'beam post', 'first.pdf last.pdf']) { await type(q); await expect('No matches', []); }
    const phrase = 'const boardThickness';
    const bounds = () => ev(() => {
      const code = document.querySelector('[data-key="seq-4"] pre'), keyword = code?.querySelector('.tok-kw');
      if (!keyword || keyword.textContent !== 'const') return null;
      const r = document.createRange();
      r.setStartBefore(keyword);
      const walk = document.createTreeWalker(code, NodeFilter.SHOW_TEXT), name = 'boardThickness';
      let end = walk.nextNode();
      while (end && !end.data.includes(name)) end = walk.nextNode();
      if (!end) return null;
      r.setEnd(end, end.data.indexOf(name) + name.length);
      const view = code.getBoundingClientRect(), hit = r.getBoundingClientRect();
      return { left: hit.left - view.left, right: view.right - hit.right, width: hit.width, room: code.clientWidth };
    });
    await type(phrase);
    const far = await bounds();
    precondition('the second phrase fits but stands beyond the code box', far && far.left > far.room && far.width < far.room, far);
    await ev(() => document.querySelector('.find-bar [aria-label="Next match"]').click());
    await until(async () => (await read()).count === '2 of 2', 10000, 'second code phrase');
    const hit = await bounds(), next = await read();
    check(`${mode}: Next shows both the coloured keyword and its name inside the code box`,
      next.current.join('') === phrase && hit && hit.left >= 0 && hit.right >= 0, { far, hit, next });
    await type('oak floor'); await expect('1 of 1', oak);
    await ev((text) => { window.__phrase.node.data = text; }, second[0]);
    const two = async (n) => {
      const count = n + ' of 2';
      await until(async () => {
        const s = await read();
        return s.query === 'oak floor' && s.count === count && s.current.join('') === (n === 1 ? oak : second).join('');
      }, 10000, `after the edit or step: ${count}`);
      await expect(count, n === 1 ? oak : second, [...oak, ...second]);
    };
    await two(1);
    await key('Enter'); await two(2);
    await key('Enter'); await two(1);
    await ev(() => document.querySelector('.find-bar [aria-label="Previous match"]').click()); await two(2);
    await ev(() => { window.__phrase.node.data = 'Birch'; });
    await until(async () => (await read()).count === '1 of 1', 10000, 'the second hit gone');
    await expect('1 of 1', oak);
    const intact = () => ev(() => window.__phrase.first.textContent === window.__phrase.original);
    const marked = await intact();
    await key('Escape');
    await until(async () => { const s = await read(); return s.query === undefined && !s.all.length && !s.current.length && s.focus === 'seq-2'; }, 10000, 'marks cleared and the first reply focused');
    check(`${mode}: the marked and restored reply both keep the original letters`, marked && await intact(), await read());
  } catch (error) { rule.primary = error; throw error; } finally {
    try {
      await ev(() => document.querySelector('.find-close')?.click());
      await until(() => ev(() => !document.querySelector('.find-bar, .transcript .find-mark')), 10000, 'Find closed and unwrapped');
    } finally {
      await ev(() => {
        const saved = window.__phrase;
        if (!saved) return;
        window.Highlight = saved.highlight;
        saved.node.data = saved.text;
        delete window.__phrase;
      });
    }
  }
  const clear = await ev(() => !document.querySelector('.find-bar, .transcript .find-mark') && !!window.Highlight && !window.__phrase);
  check(`${mode}: Find closed, marks removed and Highlight restored`, clear, { clear });
}
