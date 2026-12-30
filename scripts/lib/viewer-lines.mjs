// The panel round the picture viewer's message box holds two things over the box: the bot's last words, and the lines that say
// why something was not taken (Composer.tsx .composer-lines). While a line with something in it stands there, it has the words'
// place, beside the arrow, which still shuts and opens the whole message, and the panel grows upwards for what needs more; nothing lies over anything. Before, the red line was printed over the words.
// At 1042 by 760, 390 by 844 and 390 by 420, with the whole message shut and open: a red line of one row, the same as two rows,
// and with a quiet line over it. The box never moves. When the line goes, the words are back.
// And in the whole message: Right inside a wide code block scrolls the block, and the picture stays.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after viewerCopyKey).
import { createHash } from 'node:crypto';

const B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const OLD = `const wide = '${'all on one line '.repeat(20)}'`, NEXT = 'const next = 42';
const SAID = `Here is the line you asked for:\n\n\`\`\`\n${OLD}\n\`\`\`\n\nIt is long on purpose.`;

export async function viewerLines({ check, precondition, ev, open, base, until, wait, key, stub, click, session, page }) {
  const names = ['one.png', 'two.png'], ids = names.map((n) => createHash('sha256').update(`viewer lines ${n}`).digest('hex'));
  ids.forEach((id) => stub.pictures.set(`${session}/${id}`, { data: B64, media_type: 'image/png' }));
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'two pictures', attachments: ids.map((id, i) => ({ id, media_type: 'image/png', byte_size: 68, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: names[i] })) }, { seq: 2, role: 'assistant', source_markdown: SAID }];
  // Every box of the panel that is drawn, in page order: what stands over what.
  const look = () => ev(() => {
    const d = document.querySelector('[role=dialog].viewer'); if (!d) return null;
    const box = (e) => { const r = e?.getBoundingClientRect(); return r && r.width && r.height ? [r.left, r.top, r.right, r.bottom].map((v) => Math.round(v * 10) / 10) : null; };
    const parts = { whole: '.viewer-all', words: '.viewer-line', quiet: '.composer-quiet', red: '.composer-refused', field: '.composer' };
    return { ...Object.fromEntries(Object.entries(parts).map(([k, q]) => [k, box(d.querySelector(q))])), arrow: box(d.querySelector('.viewer-more')), panel: box(d.querySelector('.viewer-compose')), line: d.querySelector('.viewer-caption').textContent, high: innerHeight, wide: innerWidth };
  });
  const apart = (s) => {
    const all = ['whole', 'words', 'quiet', 'red', 'field'].map((k) => s[k]).filter(Boolean);
    return all.every((b, i) => b[0] >= s.panel[0] && b[2] <= s.panel[2] && b[1] >= s.panel[1] - 0.1 && b[3] <= s.panel[3] && all.every((c, j) => j <= i || b[3] <= c[1] + 0.1)) && s.panel[1] >= 60
      && (!s.arrow || all.every((b) => b === s.whole || b[2] <= s.arrow[0] + 0.1 || b[0] >= s.arrow[2] - 0.1 || b[3] <= s.arrow[1] + 0.1 || b[1] >= s.arrow[3] - 0.1));
  };
  // A picture dropped on the viewer's box: it sends words alone, and says so in red.
  const refuse = async () => {
    await ev((b64) => { const dt = new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'no.png', { type: 'image/png' })); document.querySelector('[role=dialog].viewer .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); }, B64);
    await until(async () => !!(await look())?.red, 3000, 'the red line').catch(() => {});
  };
  // Keep the code in the same place in both replies. Only the reply changes while Copy waits.
  const copyCode = async (replace) => {
    try {
      const held = await ev(() => {
        const box = document.querySelector('.viewer-all .code-box'), button = box.querySelector('.code-copy');
        const before = box.querySelector('.code-status').textContent, code = box.querySelector('pre code').textContent;
        const saved = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
        let copied;
        try {
          Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
            writeText: (text) => new Promise((resolve) => { copied = text; window.__viewerCopied = resolve; }),
          } });
          button.focus();
          button.click();
          return { before, code, copied, focused: document.activeElement === button };
        } finally {
          if (saved) Object.defineProperty(navigator, 'clipboard', saved);
          else delete navigator.clipboard;
        }
      });
      precondition('Copy code is focused and waiting for the old code, its status empty', held.focused && held.before === '' && held.code === OLD && held.copied === OLD, held);
      if (replace) {
        const reply = SAID.replace(OLD, NEXT);
        const events = [{ kind: 'turn_started' }, { kind: 'text_delta', native: { delta: reply } }, { kind: 'turn_completed' }];
        stub.streams.filter((s) => s.sid === session).forEach((s) => s.write(events.map((e) => `event: runtime\ndata: ${JSON.stringify(e)}\n\n`).join('')));
        await until(() => ev((code) => document.querySelector('.viewer-all pre code')?.textContent === code, NEXT), 10000, 'the new code before the clipboard answers');
      }
      return await ev(async () => {
        const region = document.querySelector('.viewer-all'), status = region.querySelector('.code-status');
        // Remember even a status that expires before a slow frame. useCopy draws synchronously in the promise callbacks.
        let said = status.textContent;
        const watch = new MutationObserver(() => { said ||= status.textContent; });
        watch.observe(status, { childList: true, characterData: true, subtree: true });
        try {
          window.__viewerCopied();
          await new Promise(requestAnimationFrame);
          const box = document.querySelector('.viewer-all .code-box');
          return { code: box.querySelector('pre code').textContent, status: box.querySelector('.code-status').textContent, said,
            region: document.activeElement === region, button: document.activeElement === box.querySelector('.code-copy') };
        } finally { watch.disconnect(); }
      });
    } finally {
      await ev(() => { window.__viewerCopied?.(); delete window.__viewerCopied; });
    }
  };
  let late, same;
  try {
    for (const [w, h] of [[1042, 760], [390, 844], [390, 420]]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: false });
      for (const whole of h < 500 ? [false] : [false, true]) {
        await open(`${base}/`);
        const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r?.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
        await until(tile, 30000, 'the tile').catch(() => {});
        await ev(() => document.querySelector('.turn-attached .picture-tiles .tile-open')?.click());
        await until(look, 3000, 'the viewer').catch(() => {});
        if (whole) { await ev(() => document.querySelector('.viewer-more')?.click()); await wait(100); }
        const before = await look();
        precondition(`${w} x ${h}: the viewer is open${h < 500 ? '' : ", the bot's words in its panel"}${whole ? ' and its whole message' : ''}, with no line`, !!before && !before.red && !before.quiet && (h < 500 || !!before.words) && !!before.whole === whole, before);
        await refuse(); const one = await look();
        // Put in the page itself: two rows of red, and a quiet line, as when the bot works.
        await ev(() => { const t = document.querySelector('.viewer .picture-refused').firstChild; t.data = `${t.data}. `.repeat(3); }); const two = await look();
        await ev(() => document.querySelector('.viewer .composer-quiet').append('Ada is still answering. Send this after.')); const three = await look();
        await ev(() => document.querySelector('.viewer .composer-quiet').replaceChildren());
        check(`${w} x ${h}${whole ? ', the whole message open' : ''}: a red line, one of more rows and one with a quiet line over it stand in the panel over the box, none over another, the bot's words gone meanwhile, and the box does not move`,
          [one, two, three].every((s) => !!s?.red && !s.words && !!s.whole === whole && apart(s) && JSON.stringify(s.field) === JSON.stringify(before.field)) && !!three.quiet && two.red[3] - two.red[1] > one.red[3] - one.red[1] && (h < 500 || Math.abs(one.panel[1] - before.panel[1]) <= 0.6), { before, one, two, three });
        if (h >= 500) {
          const press = async () => { const a = (await look()).arrow; if (a) await click((a[0] + a[2]) / 2, (a[1] + a[3]) / 2); await wait(100); return look(); };
          const first = await press(), second = await press();
          check(`${w} x ${h}${whole ? ', the whole message open' : ''}: with the red line there, a press on the arrow ${whole ? 'shuts the whole message and the next opens' : 'opens the whole message and the next shuts'} it, and the line stays`, !!first.whole === !whole && !!second.whole === whole && [first, second].every((s) => !!s.red && !s.words && apart(s)), { first, second });
        }
        if (w === 1042) {
          await ev(() => document.querySelector('.viewer .composer [role=textbox]').dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', bubbles: true, cancelable: true })));
          await until(async () => !(await look()).red, 3000, 'the line to go').catch(() => {});
          const after = await look();
          check('and once the line has gone the words are back in their place', !after.red && JSON.stringify([after.words, after.panel]) === JSON.stringify([before.words, before.panel]), { before, after });
        }
        if (w === 1042 && whole) {
          const block = () => ev(() => { const p = document.querySelector('.viewer-all pre'); return p && { left: Math.round(p.scrollLeft), room: p.scrollWidth - p.clientWidth, stop: p.tabIndex }; });
          await ev(() => document.querySelector('.viewer-all pre')?.focus());
          const at = await block(); await key('ArrowRight'); await until(async () => (await block())?.left > 0, 2000, 'the block to scroll').catch(() => {});
          const moved = { at, now: await block(), line: (await look()).line };
          await ev(() => document.querySelector('.viewer-all').focus()); await key('ArrowRight'); await wait(100);
          const step = (await look()).line;
          check('Right inside a wide code block of the whole message scrolls the block and the picture stays; beside it, Right shows the next picture (control)', at?.room > 0 && at.left === 0 && moved.now.left > 0 && moved.line === 'one.png · 1 / 2' && step === 'two.png · 2 / 2', { moved, step });
        }
        if (whole && w === 1042) late = await copyCode(true);
        if (whole && w === 390) same = await copyCode(false);
        await key('Escape');
      }
    }
    check('the open message shows the new code when the old copy finishes', late?.code === NEXT, late);
    check('the new code has no copy status from the old reply', late?.status === '' && late.said === '', late);
    check('focus stays in the open message when the old button goes', late?.region, late);
    check('without a new reply the copied code says Copied and keeps focus on Copy', same?.code === OLD && same.said === 'Copied' && same.button, same);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    stub.rows = [];
    ids.forEach((id) => stub.pictures.delete(`${session}/${id}`));
  }
}
