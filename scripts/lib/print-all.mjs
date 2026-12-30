import { ratio } from './drawn.mjs';

// The second of five pictures, open over its own message. A press grows it from 256 to 640 (viewer-1111.mjs).
async function printWithViewer({ check, precondition, ev, open, base, until, media }) {
  await open(`${base}/gate/oracle-picture-viewer`);
  const read = () => ev(() => {
    const viewer = document.querySelector('.viewer[role=dialog]');
    const image = viewer?.querySelector('.viewer-media[aria-label="Media 2 of 5"] .viewer-stage > img');
    const log = document.querySelector('.convo > .transcript');
    const tile = log?.querySelector('.tile-open[aria-description="green.png, 2 of 5"] img');
    if (!image?.naturalWidth || image.alt !== 'green.png' || !tile?.naturalWidth || !image.currentSrc || image.currentSrc !== tile.currentSrc) return null;
    const drawn = (el) => el.clientWidth > 0 && el.clientHeight > 0 && getComputedStyle(el).visibility === 'visible';
    return {
      screen: matchMedia('screen').matches, print: matchMedia('print').matches,
      display: getComputedStyle(viewer).display, boxes: viewer.getClientRects().length,
      shown: drawn(image), width: image.clientWidth, height: image.clientHeight, zoom: image.getAttribute('aria-label'),
      tile: drawn(tile), words: [...log.querySelectorAll('.bubble-text')].filter((b) => drawn(b) && b.textContent.trim()).length,
    };
  });
  const onScreen = (s, size, label) => s?.screen && s.boxes === 1 && s.shown && s.width === size && s.height === size && s.zoom === label;
  await until(async () => onScreen(await read(), 256, 'Zoom in'), 15000, 'green.png fitted on screen');
  const fitted = await read();
  precondition('the second picture is fitted over its tile and conversation', onScreen(fitted, 256, 'Zoom in') && fitted.tile && fitted.words > 0, fitted);
  await ev(() => document.querySelector('.viewer-stage > img').click());
  await until(async () => onScreen(await read(), 640, 'Zoom out'), 10000, 'green.png enlarged before printing');
  const before = await read();
  precondition('green.png is enlarged before print', onScreen(before, 640, 'Zoom out') && before.tile && before.words === fitted.words, before);
  try {
    await media('print');
    const paper = await read();
    precondition('the same picture is still mounted in print', paper?.print, paper);
    check('control: the conversation and its picture tile print', paper.tile && paper.words === before.words, paper);
    check('the open picture viewer has no box on paper', paper.display === 'none' && paper.boxes === 0 && !paper.shown, paper);
  } finally {
    await media('');
  }
  const back = await read();
  check('control: green.png is still open at the same zoom after print', onScreen(back, before.width, before.zoom), { before, back });
}

// Printing the conversation (convo.css @media print): thirty stored rows print whole. Emulating print
// media, the transcript is as tall as its scroll height (no scroll box), the rail, the composer and
// the header are display none, and a bubble's words are dark on a light background.
// Control: on screen the transcript is a scroll box within the window's height.
// Then what waits for an answer (waitingWhole, at the end of this file), and what is wider than its bubble (widerThanTheBubble, below).
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside Share).

// A retry may start on the previous attempt's page.
let run = 0;
export async function printAll({ check, precondition, ev, open, base, until, stub, page }) {
  const media = async (m) => {
    await page.send('Emulation.setEmulatedMedia', { media: m, features: [] });
    await until(() => ev((mode) => matchMedia(mode).matches, m || 'screen'), 5000, m || 'screen');
  };
  const load = async (next, mark) => {
    precondition(`the current page does not already contain ${mark}`, await ev((mark) => !document.body.textContent.includes(mark), mark));
    stub.rows = next;
    await open(`${base}/`);
  };
  const prefix = `Printed row set ${++run} number `;
  const stored = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `${prefix}${i + 1}: words enough to wrap the column at least once, so thirty of them overflow the transcript by far.` }));
  const read = () => ev((words) => {
    const el = document.querySelector('.convo > .transcript');
    const b = el?.querySelector('.bubble');
    if (!el || !b) return null;
    const shown = el.querySelectorAll('.bubble > .bubble-text');
    if (words.length !== 30 || !words.every((text, i) => shown[i]?.clientHeight && shown[i].textContent === text)) return null;
    const none = (sel) => { const e = document.querySelector(sel); return !e || getComputedStyle(e).display === 'none'; };
    // Each colour as [r, g, b, a]; the bubble's background laid over the page's.
    const rgba = (c) => { const n = (c.match(/[\d.]+/g) ?? []).map(Number); return [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, n.length > 3 ? n[3] : 1]; };
    const lum = ([r, g, bl]) => (0.2126 * r + 0.7152 * g + 0.0722 * bl) / 255;
    const page = rgba(getComputedStyle(document.body).backgroundColor);
    const fill = rgba(getComputedStyle(b).backgroundColor);
    const under = page.slice(0, 3).map((v, i) => fill[i] * fill[3] + v * (1 - fill[3]));
    return {
      print: matchMedia('print').matches, bubbles: document.querySelectorAll('.bubble').length,
      height: el.clientHeight, scroll: el.scrollHeight, window: innerHeight,
      rail: none('.rail'), composer: none('.convo > .composer-wrap'), header: none('.convo-head'),
      ink: lum(rgba(getComputedStyle(b).color)), paper: lum(page), behind: lum(under),
    };
  }, stored.map((row) => row.source_markdown));

  const { rows, fleet } = stub;
  try {
    await media('');
    try {
      await printWithViewer({ check, precondition, ev, open, base, until, media });
    } finally {
      await load(stored, prefix);
    }
    await until(read, 30000, 'all thirty stored rows in order');
    const screen = await read();
    precondition('thirty stored rows are on the page', !!screen && screen.bubbles >= 30 && !screen.print, screen);
    check('control: on screen the transcript is a scroll box within the window, its rows overflowing it',
      !!screen && screen.height <= screen.window && screen.scroll > screen.height + 400 && !screen.rail && !screen.composer && !screen.header, screen);

    await media('print');
    const printed = await read();
    precondition('print media is emulated', !!printed && printed.print, printed);
    check("printing thirty stored rows: the transcript is its full scroll height, the rail, composer and header are display none, and a bubble's words are dark on a light background",
      !!printed && printed.bubbles >= 30 && printed.height > printed.window && printed.height >= printed.scroll - 1
        && printed.rail && printed.composer && printed.header
        && printed.ink < 0.3 && printed.paper > 0.8 && printed.behind > 0.8, printed);

    // First, so that its checks are read also where nothing measures a reply's tables and the next part stops.
    await waitingWhole({ check, precondition, ev, until, stub, media, load });
    stub.fleet = fleet;
    await widerThanTheBubble({ check, precondition, ev, open, base, until, stub, page, media });
  } finally {
    stub.rows = rows;
    stub.fleet = fleet;
    await media('');
  }
}

// What is wider than its bubble, on paper (transcript.css @media print): code lines and tables scroll sideways on screen, and paper
// does not. Under print media every word of them, each piece of a parted one too, lies inside its own box and inside the bubble.
// Then one table on two papers (the last part): the paper decides how it is printed, not the window it was read in.
// Controls: on screen both still scroll, by a real scroll, before and after, with Copy there; a table that fits is printed with its
// words whole; the language bar and the colours are print's own; and what is printed stands still.
// Print media is emulated: no PDF is made, and no sheet of a named size (A4, Letter, A5) is tried.
async function widerThanTheBubble({ check, precondition, ev, open, base, until, stub, page, media }) {
  const line = `curl -H 'X-Id: ${'0123456789'.repeat(18)}' https://example.com/the-end`;
  const digest = 'f00dbabe'.repeat(16);
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const row = (cells) => `| ${cells.join(' | ')} |`;
  const table = (head, ...rows) => [row(head), row(head.map(() => '---')), ...rows.map(row)].join('\n');
  const own = `echo first\n${line}\necho last`, theirs = `npm test\n${line}\nnpm start`;
  const tables = {
    digest: [['Name', 'Digest', 'State'], ['build', digest, 'Ready']],
    months: [months, months.map((m) => `${m}Total`)],
    fits: [['State', 'Owner', 'What is left'], ['Waiting', 'Robin', 'The words of this cell are many and all of them short, so the cell takes several lines on screen and the table still fits its bubble.']],
    // One word to a cell, so its columns are as wide as their words and no narrower: wider than a bubble's 286 in a window of 800 and
    // the 302 of a paper of 440, narrower than the 456 of a window of 1040 and the 536 of a paper as wide.
    between: [['Step', 'Package', 'Dependency'], ['Build', 'notificationmanagers', 'internationalization']],
  };
  // Everything read in one go: each code box and table, its words, and which of their pieces lie outside.
  const read = (withoutCqi = false) => ev((withoutCqi) => {
    // Each run of letters as the pieces it is drawn in: one, or one for each line it is parted over.
    const pieces = (el) => {
      const out = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) for (const m of n.data.matchAll(/\S+/g)) {
        const r = document.createRange();
        r.setStart(n, m.index);
        r.setEnd(n, m.index + m[0].length);
        out.push([...r.getClientRects()].map((c) => ({ word: m[0].slice(0, 12), left: c.left, right: c.right, top: c.top, bottom: c.bottom })));
      }
      return out;
    };
    const sheet = { left: 0, right: innerWidth, top: -Infinity, bottom: Infinity };
    const within = (p, b) => p.left >= b.left - 1 && p.right <= b.right + 1 && p.top >= b.top - 1 && p.bottom <= b.bottom + 1;
    // `holder`: the box the words belong in, the code's own or the table's cell.
    const drawn = (holder) => {
      const words = pieces(holder), box = holder.getBoundingClientRect(), bubble = holder.closest('.bubble').getBoundingClientRect();
      return { words: words.length, unseen: words.filter((w) => !w.length).length, parted: words.filter((w) => w.length > 1).length, out: words.flat().filter((p) => !within(p, box) || !within(p, bubble) || !within(p, sheet)).length };
    };
    // null: there is none, which is not the same as one that is hidden.
    const shown = (el) => el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
    const snapshot = () => ({
      print: matchMedia('print').matches, window: innerWidth, fonts: document.fonts.status,
      code: [...document.querySelectorAll('.transcript .bubble-text pre')].map((pre) => {
        const box = pre.closest('.code-box'), lang = box.querySelector('.code-lang'), str = pre.querySelector('.tok-str');
        return { role: pre.closest('.bubble').dataset.role, text: pre.textContent, wide: pre.scrollWidth > pre.clientWidth + 100, named: pre.hasAttribute('aria-label'), space: getComputedStyle(pre).whiteSpace,
          high: pre.offsetHeight, across: [pre.clientWidth, pre.scrollWidth], ...drawn(pre), copy: shown(box.querySelector('.code-copy')), string: str && getComputedStyle(str).color,
          lang: shown(lang) ? { word: lang.textContent, above: lang.getBoundingClientRect().bottom <= pre.getBoundingClientRect().top + 1 } : null };
      }),
      tables: [...document.querySelectorAll('.transcript .bubble-text .table-box')].map((box) => {
        const cells = [...box.querySelectorAll('th, td')], each = cells.map(drawn), sum = (k) => each.reduce((n, c) => n + c[k], 0);
        const table = box.querySelector('table'), rect = table.getBoundingClientRect();
        let depth = 0;
        for (let p = box.parentElement; p?.matches('blockquote'); p = p.parentElement) depth++;
        return { text: cells.map((c) => c.textContent), wide: box.scrollWidth > box.clientWidth + 100, role: box.getAttribute('role'), across: [box.clientWidth, box.scrollWidth, box.offsetHeight],
          depth, least: box.style.getPropertyValue('--least'), right: cells.at(-1)?.style.textAlign, layout: getComputedStyle(table).tableLayout,
          inside: rect.width > 0 && within(rect, box.getBoundingClientRect()) && within(rect, sheet),
          columns: cells.map((c) => c.offsetWidth), words: sum('words'), unseen: sum('unseen'), parted: sum('parted'), out: sum('out') };
      }),
    });
    if (!withoutCqi) return snapshot();
    // Read once with an unknown unit in place of cqi, including in @supports. Keep the original rule and its place.
    const rules = [...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r) => r instanceof CSSMediaRule && r.media.mediaText === 'print' && /\dcqi\b/.test(r.cssText));
    if (rules.length !== 1 || CSS.supports('width', '1unknown')) throw Error('expected one print rule using cqi and an unknown replacement unit');
    const [rule] = rules, sheetCss = rule.parentStyleSheet, i = [...sheetCss.cssRules].indexOf(rule);
    try {
      sheetCss.insertRule(rule.cssText.replaceAll('cqi', 'unknown'), i);
      rule.media.mediaText = 'not all';
      return snapshot();
    } finally {
      rule.media.mediaText = 'print';
      if (sheetCss.cssRules[i] !== rule) sheetCss.deleteRule(i);
    }
  }, withoutCqi);
  // A real scroll of each code box and table, to its end and back to where it was: how far it went, and how far there was to go.
  const scrolled = () => ev(() => [...document.querySelectorAll('.transcript .bubble-text :is(pre, .table-box)')].map((el) => {
    const from = el.scrollLeft;
    let went;
    try {
      el.scrollTo({ left: 1e6, behavior: 'instant' });
      went = el.scrollLeft - from;
    } finally {
      el.scrollTo({ left: from, behavior: 'instant' });
    }
    return { box: el.tagName, went, all: el.scrollWidth - el.clientWidth, back: el.scrollLeft === from };
  }));
  // In the page's order: your code, the reply's code, the two wide tables, the one that fits.
  const scrolls = (s) => s.length === 5 && s.every((b) => b.back) && s.slice(0, 4).every((b) => b.went > 100 && Math.abs(b.went - b.all) <= 1) && s[4].went === 0;
  // What a browser does as a print begins: the event first, on the page as the screen has it, then print's styles.
  const toPaper = async () => { await ev(() => { dispatchEvent(new Event('beforeprint')); }); await media('print'); };
  // All of it is there: the very words sent, each one drawn, none of it outside. Never true of nothing.
  const whole = (part, text) => !!part && JSON.stringify(part.text) === JSON.stringify(text) && part.words > 0 && part.unseen === 0 && part.out === 0;

  stub.rows = [
    { seq: 1, role: 'user', source_markdown: ['Print this:', '```sh', own, '```'].join('\n') },
    { seq: 2, role: 'assistant', source_markdown: ['It is this one:', '', '```sh', theirs, '```', '', table(...tables.digest), '', 'By month:', '', table(...tables.months), '', 'And what is left:', '', table(...tables.fits)].join('\n') },
  ];
  try {
    await media('');
    await open(`${base}/`);
    // On screen and at rest: the wide ones are measured as wide (named, or with a role), and the page is not print's.
    const rested = (s) => !s.print && s.fonts === 'loaded' && s.code.length === 2 && s.code.every((c) => c.wide && c.named) && s.tables.length === 3 && s.tables.map((t) => !!t.role).join() === 'true,true,false';
    let screen = null;
    const ready = await until(async () => rested(screen = await read()), 30000, 'the code and the tables').then(() => true, () => false);
    precondition('two code lines and two tables wider than their bubble, and one table that fits, are on the page', ready, screen);
    check('control: on screen a long code line is one line in a box that scrolls, a wide table scrolls too, and a table that fits does not',
      screen.code.every((c) => c.space === 'pre' && c.wide && c.out > 0) && screen.tables[0].wide && screen.tables[1].wide && !screen.tables[2].wide && screen.tables[2].out === 0, screen);
    const before = await scrolled();
    check('control: on screen each long code line and wide table is scrolled to its end, and a table that fits does not move', scrolls(before), before);
    check("control: on screen code has its Copy and its language, and the dark page's own colour for a string",
      screen.code.every((c) => c.copy === true && c.lang?.word === 'sh' && c.string && c.string !== 'rgb(30, 110, 45)'), screen.code);

    await toPaper();
    const printed = await read();
    precondition('print media is emulated, over the same code and tables', printed.print && printed.code.length === 2 && printed.tables.length === 3, printed);
    const [mine, reply] = printed.code, [digests, year, fits] = printed.tables;
    check('printed, a code line wider than your own message is there to its end', mine.role === 'user' && whole(mine, own), mine);
    check('printed, a code line wider than the reply is there to its end', reply.role === 'assistant' && whole(reply, theirs), reply);
    check('printed, a table with a word wider than the bubble has every cell whole, inside its own column and the bubble', whole(digests, tables.digest.flat()), digests);
    check('printed, a table of twelve columns has every cell whole, inside its own column and the bubble', whole(year, tables.months.flat()), year);
    check('control: printed, a table that fits has every word whole on one line, and columns as wide as their words ask for',
      whole(fits, tables.fits.flat()) && fits.parted === 0 && fits.columns[2] > 2 * fits.columns[0], fits);
    check("control: printed, code has its language above it, print's own dark colour for a string, and no Copy",
      printed.code.every((c) => c.lang?.word === 'sh' && c.lang.above && c.string === 'rgb(30, 110, 45)' && c.copy === false), printed.code);
    // The page measures the boxes again whenever their size changes: the answer must not change what is drawn. A table that has its place
    // on this paper gives up its role, which is for the keyboard on screen and which no print rule reads.
    const drawnAs = (tables) => JSON.stringify(tables.map(({ role, ...t }) => t));
    const frames = await ev(async () => {
      const seen = [];
      for (let i = 0; i < 12; i++) {
        await new Promise((done) => requestAnimationFrame(() => done()));
        seen.push(JSON.stringify([...document.querySelectorAll('.transcript .bubble-text :is(pre, table)')].map((e) => [e.offsetWidth, e.offsetHeight])));
      }
      return seen;
    });
    const later = await read();
    check('control: what is printed stands still, frame after frame', frames.length === 12 && frames[0] !== '[]' && new Set(frames).size === 1 && drawnAs(later.tables) === drawnAs(printed.tables), { frames: [...new Set(frames)], later: later.tables });

    await media('');
    let back = null;
    const asBefore = (s) => rested(s) && s.code.every((c, i) => c.space === 'pre' && c.high === screen.code[i].high && c.copy === true && c.string === screen.code[i].string)
      && [0, 1, 2].every((i) => JSON.stringify(s.tables[i].columns) === JSON.stringify(screen.tables[i].columns));
    const same = await until(async () => asBefore(back = await read()), 10000, 'the screen as it was').then(() => true, () => false);
    check('control: after the print the screen is as it was, with Copy', same, { screen, back });
    const after = await scrolled();
    check('control: after the print each long code line and wide table is scrolled to its end again', scrolls(after), after);
  } finally {
    await media('');
    stub.rows = [];
  }

  // The paper decides, not the window. Paper measures nothing: from the moment a print begins no box is told of its new size (the page's
  // ResizeObservers are held), so what the page knew on screen is all it has. Else the page, live under print media, would measure itself
  // on the narrow paper, which a printed one can not be counted on to do.
  const hold = `{
    const state = window.__printObserver = { Real: window.ResizeObserver, held: false };
    window.ResizeObserver = class extends state.Real { constructor(told) { super((...a) => { if (!state.held) told(...a); }); } };
  }`;
  const size = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 0, mobile: false });
  // Read in a window of one width, printed on a paper of another. `wide`: whether the first table is wider than its bubble on screen.
  const onPaper = async (width, wide, paper) => {
    await media('');
    await size(width);
    try {
      await open(`${base}/`);
      let screen = null, sheet = null;
      const ready = await until(async () => { screen = await read(); return !screen.print && screen.window === width && screen.fonts === 'loaded' && screen.tables.length === 2 && screen.tables.map((t) => !!t.role).join() === `${wide},false`; }, 30000, 'the two tables').then(() => true, () => false);
      precondition(`in a window of ${width} the first table is ${wide ? 'wider than' : 'inside'} its bubble, and the second inside it`, ready && (screen.tables[0].out > 0) === wide && screen.tables[1].out === 0 && screen.tables.every((t) => !t.least), screen);
      await ev(() => { dispatchEvent(new Event('beforeprint')); window.__printObserver.held = true; });
      await media('print');
      await size(paper);
      const there = await until(async () => { sheet = await read(); return sheet.print && sheet.window === paper && sheet.fonts === 'loaded'; }, 10000, 'the paper').then(() => true, () => false);
      precondition(`print media is emulated on a paper of ${paper}, and the page has not measured its tables again`, there && sheet.tables.length === 2 && sheet.tables.map((t) => !!t.role).join() === `${wide},false` && sheet.tables.every((t) => parseFloat(t.least) > 0), sheet);
      return { screen: screen.tables, sheet: sheet.tables };
    } finally {
      const restored = await ev(() => {
        const state = window.__printObserver;
        if (!state) return false;
        const replaced = state.held && window.ResizeObserver !== state.Real;
        state.held = false;
        window.ResizeObserver = state.Real;
        delete window.__printObserver;
        return replaced && window.ResizeObserver === state.Real;
      });
      check(`control: the original ResizeObserver is back in the document printed at ${paper}`, restored, { width, paper });
    }
  };
  const words = tables.between.flat(), alike = (a, b) => a.length === b.length && a.every((w, i) => Math.abs(w - b[i]) <= 1);
  const prose = (t) => whole(t, tables.fits.flat()) && t.parted === 0 && t.columns[2] > 1.4 * t.columns[0]; // columns of one width would be 1
  let identifier;
  try {
    // Twelve indents leave 158 of the bubble's 302. The first table fits, the second would fit after one indent,
    // and the last has a word wider than the sheet. Read the unmeasured print first, before any beforeprint.
    const endings = ['ok', 'W'.repeat(12), digest];
    const quoted = endings.map((word) => ['| A | B |', '| --- | ---: |', `| a | ${word} |`].map((s) => '> '.repeat(12) + s).join('\n')).join('\n\n');
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'Print these quotes' }, { seq: 2, role: 'assistant', source_markdown: quoted }];
    await media('');
    await size(1040);
    await open(`${base}/`);
    const nested = (s) => s.fonts === 'loaded' && s.tables.length === 3 && s.tables.every((t, i) => t.depth === 12 && t.right === 'right'
      && t.text.join('|') === `A|B|a|${endings[i]}` && t.words === 4 && !t.unseen && t.across[0] > 0);
    const screenReady = async () => {
      const s = await read();
      return !s.print && s.window === 1040 && nested(s) && s.tables.every((t) => !t.least) && s.tables[2].wide && s.tables[2].role === 'region';
    };
    const narrow = async () => {
      await size(440);
      let s;
      await until(async () => { s = await read(); return s.print && s.window === 440 && nested(s); }, 10000, 'the three quoted tables on the narrow paper');
      return s.tables;
    };
    const kept = (t, i) => t.inside && whole(t, ['A', 'B', 'a', endings[i]]);
    await until(screenReady, 30000, 'three tables twelve quotes deep before print');
    await media('print');
    const plain = await narrow();
    precondition('no print measurement has reached the three tables', plain.every((t) => !t.least), plain);
    check('without beforeprint even the right edge of a small table stays inside twelve quotes', kept(plain[0], 0) && !plain[0].parted, plain[0]);
    check('without beforeprint the long word wraps inside twelve quotes', kept(plain[2], 2) && plain[2].parted > 0, plain[2]);

    await media('');
    await size(1040);
    await until(screenReady, 10000, 'the same unmeasured tables back on screen');
    await toPaper();
    const measured = await narrow(), middle = measured[1];
    precondition('beforeprint measured all three tables and the middle one would fit after only one indent',
      measured.every((t) => parseFloat(t.least) > 0) && parseFloat(middle.least) > middle.across[0] && parseFloat(middle.least) < 290, measured);
    check('a word that fits after one indent wraps inside twelve', kept(middle, 1) && middle.parted > 0, middle);
    check('control: the small measured table still fits without splitting a word', kept(measured[0], 0) && !measured[0].parted, measured[0]);
    const fallback = await read(true);
    precondition('the same three tables are printed without cqi', fallback.print && fallback.window === 440 && nested(fallback), fallback);
    check('without cqi the long word wraps inside the quoted table',
      kept(fallback.tables[2], 2) && fallback.tables[2].parted > 0 && measured[2].layout === 'auto' && fallback.tables[2].layout === 'fixed', fallback.tables[2]);

    stub.rows = [
      { seq: 1, role: 'user', source_markdown: 'Two tables, please' },
      { seq: 2, role: 'assistant', source_markdown: ['Here:', '', table(...tables.between), '', 'And what is left:', '', table(...tables.fits)].join('\n') },
    ];
    ({ identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: hold }));
    const roomy = await onPaper(800, true, 1040), needs = roomy.screen[0].across[1];
    check('a table wider than its bubble on screen, on a paper it fits: every word whole on one line, and the column widths it has on screen',
      whole(roomy.sheet[0], words) && roomy.sheet[0].parted === 0 && alike(roomy.sheet[0].columns, roomy.screen[0].columns) && roomy.sheet[0].columns[1] > 2 * roomy.sheet[0].columns[0], roomy);
    check('control: a table of many short words is whole on that paper, its columns as wide as their words ask for', prose(roomy.sheet[1]), roomy.sheet[1]);

    const tight = await onPaper(1040, false, 440);
    precondition('the paper has less room than the words of the first table need side by side', tight.sheet[0].across[0] > 0 && tight.sheet[0].across[0] < needs - 10, { needs, tight });
    check('a table that fits on screen, on a paper it does not fit: every word is there, inside its own column, the bubble and the paper', whole(tight.sheet[0], words), tight);
    check('control: a table of many short words is whole on the narrow paper too, no word parted', prose(tight.sheet[1]), tight.sheet[1]);
  } finally {
    try {
      if (identifier !== undefined) await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    } finally {
      await page.send('Emulation.clearDeviceMetricsOverride');
    }
  }
}

// What waits for an answer, on paper (transcript.css .ask-detail in print): the card's own scroll box opens to its whole height, and a
// plan's wide code and tables stay inside it. The reply above it holds the same wide code, and that stays on the paper too.
async function waitingWhole({ check, precondition, ev, until, stub, media, load }) {
  // A pending card has its own scroll box. Give the reply above it the same wide code as the plan.
  const wide = 'M'.repeat(180), fence = ['```', wide, '```'].join('\n');
  const prose = 'Read the draft and leave a note for the next person to review it. '.repeat(12).trim();
  // `unwrapped`: read once with the reply's code held on one line, and put back before anything is drawn.
  const measure = (selector, end, unwrapped = false) => ev((selector, end, wide, prose, unwrapped) => {
    const d = document.querySelector('.ask-leave .ask-detail'), reply = document.querySelector('.bubble pre');
    if (!d?.matches(selector) || !d.textContent.endsWith(end) || !d.textContent.includes(wide) || !reply?.textContent.includes(wide)) return null;
    const excess = (box, text = wide) => box?.clientWidth && box.clientHeight && box.textContent.includes(text) && box.innerText.includes(text)
      ? box.scrollWidth - box.clientWidth : null;
    if (unwrapped) {
      const was = reply.style.whiteSpace;
      try {
        reply.style.whiteSpace = 'pre';
        return { print: matchMedia('print').matches, reply: excess(reply) };
      } finally { reply.style.whiteSpace = was; }
    }
    const visible = d.innerText;
    const [table, status] = d.querySelectorAll('.table-box');
    // Cells in the same row have the same height even when one wraps. Count the text fragments.
    const fragments = (cell, text) => {
      if (!cell?.clientWidth || !cell.clientHeight || cell.innerText !== text) return 0;
      const range = document.createRange();
      range.selectNodeContents(cell);
      return [...range.getClientRects()].filter((r) => r.width && r.height).length;
    };
    const cells = status?.querySelectorAll('th, td');
    return {
      print: matchMedia('print').matches, height: d.clientHeight, scroll: d.scrollHeight, overflow: getComputedStyle(d).overflowY,
      complete: visible.endsWith(end) && visible.split('Check the next line.').length - 1 === 24,
      across: excess(d), code: excess(d.querySelector('pre')), table: excess(table), reply: excess(reply),
      status: excess(status, prose), prose: fragments(cells?.[5], prose),
      words: ['State', 'Owner', 'Notes', 'Waiting', 'Robin'].map((word, i) => fragments(cells?.[i], word)),
      // Each table against its box, the columns of the last one, and the room round its words.
      fills: [table, status].map((box) => (box?.clientWidth ? box.querySelector('table').offsetWidth - box.clientWidth : null)),
      columns: [...(cells ?? [])].slice(0, 3).map((cell) => cell.offsetWidth), room: cells?.[0] ? getComputedStyle(cells[0]).paddingInline : null,
    };
  }, selector, end, wide, prose, unwrapped);
  const pending = async (tool, input, selector, end) => {
    await media('');
    stub.fleet = 'blocked';
    await load([
      { seq: 1, role: 'assistant', source_markdown: fence },
      { seq: 2, role: tool === 'ExitPlanMode' ? 'plan' : 'approval', source_markdown: tool,
        metadata: { request_id: `print-${tool}`, tool_name: tool, input, approval_status: 'pending' } },
    ], end);
    await until(() => measure(selector, end), 30000, `the pending ${tool} through its last line and the reply`);
    const before = await measure(selector, end);
    precondition(`${tool} is on screen before printing`, before && !before.print && before.complete, before);
    check(`control: ${tool} scrolls within 228px on screen`, before.height === 228 && before.scroll > 228 && before.overflow === 'auto', before);
    await media('print');
    // Before the paper is read: it also shows that the code wraps again.
    const unwrapped = await measure(selector, end, true);
    const paper = await measure(selector, end);
    precondition(`${tool} and its last line are present in print`, paper?.print && paper.complete, paper);
    check(`control: printing ${tool}, the reply's code held on one line is measured as running over its edge`, unwrapped?.print && unwrapped.reply > 0, unwrapped);
    check(`printing ${tool} keeps the reply's wide code, which scrolls on screen, inside its box`, before.reply > 0 && paper.reply === 0, { before, paper });
    check(`${tool} prints through the last line without a scroll box or sideways overflow`,
      paper.height > 228 && paper.height >= paper.scroll - 1 && paper.overflow === 'visible' && paper.across === 0, paper);
    if (tool === 'ExitPlanMode') {
      check('control: the plan has wide code and a wide table on screen', before.code > 0 && before.table > 0, before);
      check('both the code and table fit the printed plan', paper.code === 0 && paper.table === 0, paper);
      const whole = (m) => m.words.length === 5 && m.words.every((n) => n === 1);
      check('control: short words stay whole beside wrapping notes on screen', before.status === 0 && before.prose > 1 && whole(before), before);
      check('the printed table fits and its short words stay whole beside wrapping notes', paper.status === 0 && paper.prose > 1 && whole(paper), paper);
      // A plan is a .bubble-text too: a reply's print rules for tables (natural columns, less room round the words) must not reach it.
      check('both printed plan tables fill the plan, in columns of one width with the room round their words that they have on screen',
        paper.fills.every((n) => n !== null && Math.abs(n) <= 1) && paper.columns.length === 3 && paper.columns[0] > 0
          && Math.max(...paper.columns) - Math.min(...paper.columns) <= 1 && before.room === '10px' && paper.room === before.room, { before, paper });
    }
  };
  const lines = 'Check the next line.\n'.repeat(24);
  const tables = `| Item | Value |\n|---|---|\n| A | ${wide} |\n\n| State | Owner | Notes |\n|---|---|---|\n| Waiting | Robin | ${prose} |`;
  await pending('ExitPlanMode', { plan: `${fence}\n\n${tables}\n\n${lines}\nPlan end` }, '.ask-plan', 'Plan end');
  await pending('Write', { file_path: '/bot/home/list.txt', content: `${wide}\n${lines}File end` }, 'pre', 'File end');
  await pending('Edit', { file_path: '/bot/home/list.txt', old_string: wide, new_string: `${lines}Edit end` }, '.ask-diff', 'Edit end');

  // Even a conversation opened in Dark prints on white. Read both marked lines with that theme.
  const [del, add] = await ev(() => {
    const root = document.documentElement, theme = root.getAttribute('data-theme');
    try {
      root.removeAttribute('data-theme');
      return ['.diff-del', '.diff-add'].map((sel) => {
        const line = document.querySelector('.ask-diff ' + sel);
        const rgb = line?.clientHeight && /^rgb\((\d+), (\d+), (\d+)\)$/.exec(getComputedStyle(line).color);
        return rgb ? rgb.slice(1).map(Number) : null;
      });
    } finally { if (theme !== null) root.setAttribute('data-theme', theme); }
  });
  check('removed and added lines print red and green with at least 4.5:1 contrast on white',
    del && add && del[0] > del[1] && add[1] > add[0] && [del, add].every((ink) => ratio(ink, [255, 255, 255]) >= 4.5), { del, add });
}
