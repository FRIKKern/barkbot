// Command+F (Ctrl+F off a Mac) opens the find bar over the conversation (app/src/components/FindBar.tsx):
// typing marks every match in the bubbles, case-insensitive, with '1 of 3' beside the field; Enter
// steps to the next match and brings it into view, Shift+Enter to the one before, wrapping; Escape
// closes the bar, clears the marks and is taken, so the details panel stays open. Control: with no
// bar, Escape closes the panel as before (Shell.tsx). Run on the live page against the stand-in.
export async function findBar(given) {
  const { stub, page } = given;
  const before = stub.rows;
  try {
    await conversation(given);
  } finally {
    stub.rows = before;
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}

async function conversation({ check, precondition, ev, open, base, until, stub, key, page }) {
  const filler = Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of the long answer.`).join('\n\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'Is Oak hard?' },
    { seq: 2, role: 'assistant', source_markdown: `${filler}\n\nSo yes, an oak floor lasts.` },
    { seq: 3, role: 'user', source_markdown: 'and OAK stairs?' },
  ];
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 3, 30000, 'the three stored rows').catch(() => {});
  await ev(() => { if (document.querySelector('.app')?.getAttribute('data-panel') !== 'open') document.querySelector('button.bot-pill')?.click(); });
  await until(async () => (await ev(() => document.querySelector('.app')?.getAttribute('data-panel'))) === 'open', 3000, 'the details panel open').catch(() => {});
  precondition('the live page shows the three stored rows with the details panel open, and no find bar',
    await ev(() => document.querySelectorAll('.bubble').length === 3 && document.querySelector('.app')?.getAttribute('data-panel') === 'open' && !document.querySelector('.find-bar')), {});

  const mac = await ev(() => /Mac|iPhone|iPad/.test(navigator.platform));
  const modifiers = mac ? 4 : 2;
  const find = async () => {
    await ev(() => { window.__findTaken = []; addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'f') window.__findTaken.push(e.defaultPrevented); }); });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
  };
  const shiftEnter = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 8, text: '\r' });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 8 });
  };
  // The bar, its count, how many matches are marked, and the current one: which bubble holds it and
  // whether it is inside the transcript's visible box.
  const read = () => ev(() => {
    const reg = globalThis.CSS?.highlights;
    const all = reg ? [...(reg.get('find') ?? [])] : [...document.querySelectorAll('.find-mark')];
    const cur = reg ? [...(reg.get('find-current') ?? [])][0] : document.querySelector('.find-current');
    const host = cur ? (cur instanceof Range ? cur.startContainer.parentElement : cur).closest('.bubble') : null;
    const box = cur?.getBoundingClientRect();
    const view = document.querySelector('.transcript')?.getBoundingClientRect();
    return {
      bar: !!document.querySelector('.find-bar'),
      focused: document.activeElement?.classList.contains('find-field') ?? false,
      count: document.querySelector('.find-count')?.textContent ?? null,
      marked: all.length,
      bubble: host ? [...document.querySelectorAll('.bubble')].indexOf(host) : -1,
      inView: !!box && !!view && box.height > 0 && box.top >= view.top && box.bottom <= view.bottom,
      panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
    };
  });

  await ev(() => document.querySelector('.transcript')?.focus());
  await find();
  await until(async () => (await read()).focused, 3000, 'the find field').catch(() => {});
  const opened = await read();
  const taken = await ev(() => window.__findTaken);
  check('Command+F (Ctrl+F off a Mac) opens the find bar with its field focused, and the key is taken from the browser',
    opened.bar && opened.focused && taken?.[0] === true, { opened, taken });

  await page.send('Input.insertText', { text: 'oak' });
  await until(async () => (await read()).count === '1 of 3', 3000, '1 of 3').catch(() => {});
  const first = await read();
  check("typing oak marks its 3 matches (Oak, oak, OAK: any case) and shows '1 of 3', the first in the first bubble and in view",
    first.count === '1 of 3' && first.marked === 3 && first.bubble === 0 && first.inView, { first });

  await key('Enter');
  await until(async () => (await read()).count === '2 of 3', 3000, '2 of 3').catch(() => {});
  await until(async () => (await read()).inView, 2000, 'the second match in view').catch(() => {});
  const second = await read();
  check("Enter moves to '2 of 3', the match at the end of the long reply, scrolled into view",
    second.count === '2 of 3' && second.bubble === 1 && second.inView, { second });

  await shiftEnter();
  await shiftEnter();
  await until(async () => (await read()).count === '3 of 3', 3000, '3 of 3').catch(() => {});
  const wrapped = await read();
  check("Shift+Enter steps back, wrapping from the first match to '3 of 3', the last bubble's",
    wrapped.count === '3 of 3' && wrapped.bubble === 2 && wrapped.inView, { wrapped });

  await key('Escape');
  await until(async () => !(await read()).bar, 3000, 'the bar closed').catch(() => {});
  const closed = await read();
  check('Escape closes the bar and clears every mark, and is taken: the details panel stays open',
    !closed.bar && closed.marked === 0 && closed.panel === 'open', { closed });

  await key('Escape');
  await until(async () => (await read()).panel === 'closed', 3000, 'the panel closed').catch(() => {});
  const control = await read();
  check('control: with the bar closed, Escape closes the details panel as before', control.panel === 'closed', { control });
  const long = 'The annual figures from each department for the last five years ledger.pdf';
  const pdf = (digit, name) => ({ id: digit.repeat(64), name, media_type: 'application/pdf', byte_size: 4096 });
  const word = 'goldfinch', detail = 'Along the garden path '.repeat(12) + word;
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'Here you go', attachments: [pdf('a', 'report.pdf')] },
    { seq: 2, role: 'assistant', source_markdown: filler },
    { seq: 3, role: 'user', source_markdown: '', attachments: [pdf('b', long), pdf('c', long)] },
    { seq: 4, role: 'approval', source_markdown: 'Write', metadata: { request_id: 'find-denied', tool_name: 'Write',
      input: { file_path: '/bot/home/notes.md', content: detail + '\nsecond line' }, approval_status: 'denied' } },
  ];
  const size = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 680, deviceScaleFactor: 0, mobile: false });
  const names = ['report.pdf', `${long}\u00a0(1)`, `${long}\u00a0(2)`];
  const cards = () => ev(() => [...document.querySelectorAll('.transcript .file-card')].map((c) => {
    const label = c.querySelector('.file-label'), stem = c.querySelector('.file-base');
    const range = document.createRange();
    range.selectNodeContents(label);
    return {
      name: range.toString(), open: c.getAttribute('aria-label'), key: c.closest('[data-key]')?.dataset.key,
      width: label.clientWidth, height: c.offsetHeight, left: label.scrollLeft,
      layout: { viewport: innerWidth, column: c.closest('.column')?.clientWidth, stack: c.parentElement.clientWidth,
        card: c.clientWidth, label: label.clientWidth, scroll: label.scrollWidth, active: label.hasAttribute('data-find') },
      cut: !!stem.style.maxWidth && stem.scrollWidth > stem.clientWidth && getComputedStyle(stem).textOverflow === 'ellipsis',
      rest: getComputedStyle(label).overflowX === 'hidden' && getComputedStyle(stem).overflowX === 'hidden',
    };
  }));
  const marked = () => ev(() => {
    const reg = window.Highlight && CSS.highlights;
    const labels = [...document.querySelectorAll('.transcript .file-card .file-label')];
    const pieces = (name) => [...(reg ? reg.get(name) ?? [] : document.querySelectorAll(`.transcript .${name === 'find' ? 'find-mark' : name}`))].map((part) => {
      const el = part instanceof Range ? part.startContainer.parentElement : part;
      const label = el.closest('.file-label'), stem = label?.querySelector('.file-base');
      const rects = [...part.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      const inside = (r, box) => r.left >= box.left - 1 && r.right <= box.right + 1 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
      // Check the part in the stem against its own clip, even when a Range continues into the extension.
      const box = label?.getBoundingClientRect(), view = label?.closest('.transcript').getBoundingClientRect();
      let inner = true;
      if (stem?.contains(el) && getComputedStyle(stem).overflowX !== 'visible') {
        const base = part instanceof Range ? part.cloneRange() : part;
        if (base instanceof Range && !stem.contains(base.endContainer)) base.setEnd(stem, stem.childNodes.length);
        inner = inside(base.getBoundingClientRect(), stem.getBoundingClientRect());
      }
      const shown = !!box && inner && rects.length > 0 && rects.every((r) => inside(r, box) && inside(r, view));
      const start = !!box && inner && rects.length > 0 && rects[0].width > box.width && Math.abs(rects[0].left - box.left) <= 1;
      return { card: labels.indexOf(label), text: part instanceof Range ? part.toString() : part.textContent, shown, start };
    });
    return { count: document.querySelector('.find-count')?.textContent, all: pieces('find'), current: pieces('find-current'),
      mode: reg ? 'highlights' : 'marks', focus: document.activeElement?.dataset.key, opened: window.__fileFind.opened };
  });
  const type = async (text) => {
    await ev(() => { const f = document.querySelector('.find-field'); f.focus(); f.select(); });
    await page.send('Input.insertText', { text });
    await until(() => ev((q) => document.querySelector('.find-field')?.value === q && !!document.querySelector('.find-count')?.textContent, text), 3000, `the count for ${text}`);
  };
  for (const mode of ['highlights', 'marks']) {
    // Keep the marked card clear of the transcript's own scroll to the end.
    if (mode === 'marks') stub.rows.push({ seq: 5, role: 'assistant', source_markdown: filler });
    await size(390);
    await open(`${base}/`);
    await until(async () => (await cards()).length === 3, 10000, 'the three stored file cards');
    const ready = await ev((fallback) => {
      if (!window.Highlight || !CSS.highlights) return false;
      const saved = window.__fileFind = { open: window.open, highlight: window.Highlight, opened: [] };
      window.open = (url) => { saved.opened.push(url); return null; };
      if (fallback) window.Highlight = undefined;
      return true;
    }, mode === 'marks');
    precondition('the browser supports custom highlights for the two paths', ready, { mode });
    try {
      await until(async () => (await cards()).slice(1).every((c) => c.cut), 5000, 'two cut stems');
      const before = await cards();
      const intact = (rows) => rows.length === 3 && rows.every((c, i) => c.name === names[i] && c.open === 'Open ' + names[i].replace('\u00a0', ' ')
        && c.key && c.key === before[i].key && c.height === 72);
      precondition('one captioned file and two numbered files on a different message, both stems cut',
        intact(before) && before[0].key !== before[1].key && before[1].key === before[2].key && before[1].cut && before[2].cut, before);
      const expect = async (count, indices, card, text, parts) => {
        const fits = (v) => v.mode === mode && v.count === count && v.current.length === (mode === 'marks' ? parts : 1)
          && v.current.every((p) => p.card === card && p.shown) && v.current.map((p) => p.text).join('') === text
          && v.all.length === indices.length * v.current.length
          && indices.every((i) => v.all.filter((p) => p.card === i).map((p) => p.text).join('') === text);
        await until(async () => fits(await marked()), 2500, `${count} on card ${card}`).catch(() => {});
        const got = await marked();
        check(`${mode}: ${count}, all pieces of "${text}" visible on card ${card + 1}`, fits(got), got);
      };
      const miss = async (query) => {
        await type(query);
        const got = await marked();
        check(`${mode}: no match for "${query}"`, got.count === 'No matches' && !got.all.length && !got.current.length, got);
      };
      const closeOn = async (index) => {
        await key('Escape');
        await until(async () => !(await read()).bar, 3000, 'Find closed');
        const v = await marked(), rows = await cards();
        check(`${mode}: Escape focuses the containing message without opening anything and restores the cards`,
          v.focus === before[index].key && !v.opened.length && !v.all.length && !v.current.length && intact(rows)
            && rows.every((c, i) => c.rest && !c.left && (!i || c.cut)), { v, rows });
      };
      await find();
      await until(async () => (await read()).focused, 3000, 'Find on the cards');
      await type('report.pdf');
      await expect('1 of 1', [0], 0, 'report.pdf', 2);
      await closeOn(0);
      await find();
      await until(async () => (await read()).focused, 3000, 'Find reopened');
      await type('ledger.pdf');
      await expect('1 of 2', [1, 2], 1, 'ledger.pdf', 2);
      await key('Enter');
      await expect('2 of 2', [1, 2], 2, 'ledger.pdf', 2);
      await size(320);
      let last;
      try {
        await until(async () => {
          const rows = await cards();
          last = rows.map((c) => c.layout);
          return rows[2].width < before[2].width;
        }, 3000, 'the narrower card');
      } catch (error) {
        console.error('find-bar resize', JSON.stringify({ mode, before: before.map((c) => c.layout), last }));
        throw error;
      }
      await expect('2 of 2', [1, 2], 2, 'ledger.pdf', 2);
      const stepped = await cards();
      check(`${mode}: only the active name scrolls and the original names stay intact`, intact(stepped)
        && stepped[1].rest && !stepped[1].left && stepped[2].left > 0, stepped);
      await shiftEnter();
      await expect('1 of 2', [1, 2], 1, 'ledger.pdf', 2);
      const wide = 'each department for the last five years';
      await type(wide);
      const firstLetters = await marked();
      check(`${mode}: a hit wider than the card shows its start`, firstLetters.count === '1 of 2' && firstLetters.current.length === 1
        && firstLetters.current[0].card === 1 && firstLetters.current[0].text === wide && firstLetters.current[0].start, firstLetters);
      await type('.pdf (2)');
      await expect('1 of 1', [2], 2, '.pdf\u00a0(2)', 2);
      // Take just that card out and put it back. Neither its caption nor any other bubble changes.
      await ev(() => {
        const c = document.querySelectorAll('.transcript .file-card')[2];
        window.__fileFind.restore = () => document.querySelectorAll('.transcript .file-card')[1].after(c);
        c.remove();
      });
      await until(async () => (await marked()).count === 'No matches', 3000, 'the removed card gone from Find');
      const gone = await marked();
      check(`${mode}: no stale marks after removal`, !gone.all.length && !gone.current.length, gone);
      await ev(() => { window.__fileFind.restore(); window.__fileFind.restore = null; });
      await expect('1 of 1', [2], 2, '.pdf\u00a0(2)', 2);
      await miss('Copy');
      const reset = await cards();
      check(`${mode}: a miss restores both clips and the scroll`, intact(reset) && reset.every((c) => c.rest && !c.left), reset);
      await miss('Open');
      await miss(await ev(() => document.querySelector('.transcript .file-size').textContent));
      await miss('report.pdfHere');
      await miss('(1)The annual');
      if (mode === 'marks') {
        await type('report.pdf');
        await expect('1 of 1', [0], 0, 'report.pdf', 2);
        await ev(() => {
          const box = document.querySelector('.transcript'), from = box.scrollTop;
          const stem = box.querySelectorAll('.file-card .file-base')[1];
          const current = () => stem.querySelector('mark.find-current');
          const text = document.createTreeWalker(box.querySelector('.bubble-text'), NodeFilter.SHOW_TEXT).nextNode();
          const before = text.data, jump = window.__fileFind.jump = {};
          // centerInTranscript aborts its scrollend listener on both completion and cancellation.
          const add = box.addEventListener;
          let centering;
          box.addEventListener = function (type, listener, options) {
            if (type === 'scrollend') centering = options?.signal;
            return add.call(this, type, listener, options);
          };
          const arrive = ({ detail }) => {
            const old = current(), signal = centering;
            if (!detail || old?.textContent !== 'ledger' || !signal || signal.aborted) return;
            jump.distance = (box.scrollTop - from) / box.clientHeight;
            const visible = () => {
              const r = current()?.getBoundingClientRect(), view = box.getBoundingClientRect();
              const label = stem.closest('.file-label').getBoundingClientRect();
              return !!r && r.height > 0 && r.top >= view.top + 100 && r.bottom <= view.bottom - 80
                && r.left >= label.left - 1 && r.right <= label.right + 1;
            };
            signal.addEventListener('abort', () => {
              jump.replaced = !old.isConnected && current()?.textContent === 'ledger' && text.data === before + '!';
              jump.end = visible();
              requestAnimationFrame(() => { jump.after = visible(); });
            }, { once: true });
            text.appendData('!');
            jump.stayed = true;
            const watch = () => {
              jump.stayed &&= visible();
              if (!signal.aborted) requestAnimationFrame(watch);
            };
            watch();
          };
          window.addEventListener('barkbot:match', arrive, { once: true });
          window.__fileFind.restore = () => {
            window.removeEventListener('barkbot:match', arrive);
            delete box.addEventListener;
            text.data = before;
          };
        });
      }
      await type('ledger');
      if (mode === 'marks') {
        await until(() => ev(() => window.__fileFind.jump.after !== undefined), 3000, 'the file jump to finish').catch(() => {});
        const jump = await ev(() => window.__fileFind.jump);
        precondition('new bubble text replaced the stem mark during a jump of more than a screen',
          jump.distance > 1 && jump.replaced && jump.after !== undefined, jump);
        check('the stem stays in view through the text change and after the jump', jump.stayed && jump.end && jump.after, jump);
      }
      await expect('1 of 2', [1, 2], 1, 'ledger', 1);
      await closeOn(1);
      const urls = await ev(() => { document.querySelectorAll('.transcript .file-card')[2].click(); return window.__fileFind.opened; });
      check(`${mode}: only an explicit press opens copy two, with its unnumbered download name`,
        urls.length === 1 && urls[0].endsWith(`/attachments/${'c'.repeat(64)}?name=${encodeURIComponent(long)}`), urls);

      // Measure the last word itself at rest, then the actual current highlight or mark.
      const decision = () => ev((detail, word) => {
        const line = document.querySelector('.transcript .decided-detail');
        if (!line || line.textContent !== detail || line.previousElementSibling?.textContent !== 'You denied: write notes.md') return null;
        const box = line.getBoundingClientRect(), css = getComputedStyle(line);
        const current = window.Highlight && CSS.highlights ? [...(CSS.highlights.get('find-current') ?? [])] : [...document.querySelectorAll('.find-current')];
        const part = current[0], range = document.createRange();
        if (!part) {
          range.selectNodeContents(line);
          range.setStart(line.firstChild, detail.length - word.length);
        }
        const r = (part ?? range).getBoundingClientRect();
        const hit = current.length === 1 && line.contains(part instanceof Range ? part.startContainer : part) &&
          (part instanceof Range ? part.toString() : part.textContent) === word;
        return { hit, left: r.left - box.left, right: r.right - box.right, width: box.width, height: line.closest('.qcard').offsetHeight,
          measured: box.width > 0 && r.width > 0 && r.height > 0,
          rest: !current.length && !line.hasAttribute('data-find') && !line.scrollLeft && line.scrollWidth > line.clientWidth &&
            css.textOverflow === 'ellipsis' && css.overflowX === 'hidden' && range.toString() === word,
          shown: line.hasAttribute('data-find') && css.textOverflow === 'clip' && line.scrollLeft > 0 };
      }, detail, word);
      const cut = await decision();
      precondition('Find is closed and the last word of the denied Write is beyond the dots',
        !(await read()).bar && cut?.rest && cut.measured && cut.left > cut.width, cut);
      await find();
      await until(async () => (await read()).focused, 3000, 'Find focused for the denied Write');
      await type(word);
      const found = await decision(), state = await read();
      precondition('Find has the one match on the denied card before Escape', state.focused && state.count === '1 of 1' && found?.hit && found.measured, { state, found });
      await key('Escape');
      await until(async () => !(await read()).bar && (await decision())?.rest, 3000, 'Find closed and the detail back at its start');
      const back = await decision();
      check(`${mode}: Find shows the last word of a denied Write inside its line and Escape restores the dots`,
        found.shown && found.left >= -1 && found.right <= 1 && found.height === cut.height &&
        back?.rest && back.measured && back.left > back.width && back.height === cut.height, { cut, found, back });
    } finally {
      await ev(() => {
        const saved = window.__fileFind;
        saved.restore?.();
        window.open = saved.open;
        window.Highlight = saved.highlight;
        delete window.__fileFind;
      });
    }
  }
}
