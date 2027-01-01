// Printing with background graphics keeps the file card's own fill behind its name and size.
async function printFile({ check, precondition, ev, open, base, until, media }) {
  await open(`${base}/gate/oracle-file-sent`);
  await until(() => ev(() => !!document.querySelector('.transcript .file-box')), 15000, 'the sent file');
  const read = (theme) => ev((theme) => {
    document.documentElement.dataset.theme = theme;
    const box = document.querySelector('.transcript .file-box');
    const name = box.querySelector('.file-name'), size = box.querySelector('.file-size');
    return {
      name: name.textContent, size: size.textContent, drawn: name.clientWidth > 0 && size.clientWidth > 0,
      fill: getComputedStyle(box).backgroundColor, ink: getComputedStyle(name).color, muted: getComputedStyle(size).color,
    };
  }, theme);
  const screen = await read('dark');
  precondition('a named file with its size on a dark card', screen.drawn && screen.name === 'oracle-note.txt' && !!screen.size && screen.fill === 'rgb(37, 37, 37)', screen);
  try {
    await media('print');
    for (const theme of ['dark', 'light']) {
      const file = await read(theme);
      check(`from ${theme}, the file name and size print in dark ink on a light card`,
        file.drawn && file.name === screen.name && file.size === screen.size && file.ink === 'rgb(17, 17, 17)' &&
        file.muted === 'rgba(17, 17, 17, 0.66)' && ['rgb(255, 255, 255)', 'rgb(250, 250, 250)'].includes(file.fill), file);
    }
  } finally {
    await media('');
  }
}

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
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside Share).
export async function printAll({ check, precondition, ev, open, base, until, stub, page }) {
  const media = async (m) => {
    await page.send('Emulation.setEmulatedMedia', { media: m, features: [] });
    await until(() => ev((mode) => matchMedia(mode).matches, m || 'screen'), 5000, m || 'screen');
  };
  const read = () => ev(() => {
    const el = document.querySelector('.convo > .transcript');
    const b = document.querySelector('.bubble');
    if (!el || !b) return null;
    const none = (sel) => { const e = document.querySelector(sel); return !e || getComputedStyle(e).display === 'none'; };
    // Each colour as [r, g, b, a]; the bubble's background laid over the page's.
    const rgba = (c) => { const n = (c.match(/[\d.]+/g) ?? []).map(Number); return [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, n.length > 3 ? n[3] : 1]; };
    const lum = ([r, g, bl]) => (0.2126 * r + 0.7152 * g + 0.0722 * bl) / 255;
    const page = rgba(getComputedStyle(document.body).backgroundColor);
    const fill = rgba(getComputedStyle(b).backgroundColor);
    // An open task has no tick or bullet. Its outline alone must stand out on paper.
    const tasks = [...el.querySelectorAll('.bubble-assistant .task-box')].map((box) => {
      const edge = getComputedStyle(box), colour = rgba(edge.borderTopColor);
      return { label: box.getAttribute('aria-label'), width: parseFloat(edge.borderTopWidth),
        onWhite: lum(colour) * colour[3] + 1 - colour[3] };
    });
    const under = page.slice(0, 3).map((v, i) => fill[i] * fill[3] + v * (1 - fill[3]));
    return {
      tasks, print: matchMedia('print').matches, bubbles: document.querySelectorAll('.bubble').length,
      height: el.clientHeight, scroll: el.scrollHeight, window: innerHeight,
      rail: none('.rail'), composer: none('.convo > .composer-wrap'), header: none('.convo-head'),
      ink: lum(rgba(getComputedStyle(b).color)), paper: lum(page), behind: lum(under),
    };
  });

  const rows = stub.rows;
  try {
    await media('');
    stub.rows = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Printed row ${i + 1}: words enough to wrap the column at least once, so thirty of them overflow the transcript by far.` }));
    stub.rows.at(-1).source_markdown += '\n\n- [ ] Pack\n- [x] Book tickets';
    try {
      await printFile({ check, precondition, ev, open, base, until, media });
      await printWithViewer({ check, precondition, ev, open, base, until, media });
    } finally {
      await open(`${base}/`);
    }
    await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 30, 30000, 'the stored rows');
    const screen = await read();
    precondition('thirty stored rows are on the page', !!screen && screen.bubbles >= 30 && !screen.print, screen);
    check('control: on screen the transcript is a scroll box within the window, its rows overflowing it',
      !!screen && screen.height <= screen.window && screen.scroll > screen.height + 400 && !screen.rail && !screen.composer, screen);

    precondition('Dark shows one unfinished task and one finished task before printing',
      screen.paper < 0.2 && screen.tasks.length === 2 && screen.tasks[0].label === 'Not done' && screen.tasks[1].label === 'Done', screen);
    await media('print');
    const printed = await read();
    precondition('print media is emulated', !!printed && printed.print, printed);
    check("printing thirty stored rows: the transcript is its full scroll height, the rail, composer and header are display none, and a bubble's words are dark on a light background",
      !!printed && printed.bubbles >= 30 && printed.height > printed.window && printed.height >= printed.scroll - 1
        && printed.rail && printed.composer && printed.header
        && printed.ink < 0.3 && printed.paper > 0.8 && printed.behind > 0.8, printed);
    check('printing from Dark keeps both task outlines dark against white paper',
      printed.tasks.length === 2 && printed.tasks.every((t) => t.width >= 1 && t.onWhite < 0.6), printed.tasks);
  } finally {
    stub.rows = rows;
    await media('');
  }
}
