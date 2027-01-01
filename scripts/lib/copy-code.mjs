// A reply's code block has a Copy code button (app/src/components/Transcript.tsx CodeBlock): a press
// puts the block's inner text on the clipboard (no fences, newlines kept) and its status reads Copied.
// The fence's language word (```ts) is a .code-lang caption on its box and never copied; a bare fence
// has no caption. Control: a paragraph has none. Run inside the stand-in's open conversation (behaviour.mjs, after replyMarkdown).
export async function copyCode(ctx) {
  const { check, precondition, ev, open, base, until, stub, key } = ctx;
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'show me' },
    { seq: 2, role: 'assistant', source_markdown: ['Here it is:', '', '```ts', 'const a = 1', '  return a', '```', '', 'And a `chip` too.', '', '```', 'plain', '```'].join('\n') },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const a = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    return {
      shown: !!a?.querySelector('pre'),
      buttons: a ? [...a.querySelectorAll('button[aria-label="Copy code"]')].map((b) => ({ text: b.textContent, inPre: !!b.closest('.code-box')?.querySelector('pre'), inP: !!b.closest('p') })) : [],
      langs: a ? [...a.querySelectorAll('.code-box')].map((b) => [...b.querySelectorAll('.code-lang')].map((c) => c.textContent)) : [],
      paraButtons: a ? [...a.querySelectorAll('p')].filter((p) => p.querySelector('button')).length : -1,
      paras: a ? a.querySelectorAll('p').length : 0,
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply with a code block').catch(() => {});
  const before = await read();
  precondition('the live page shows the stored reply with a code block', before.shown, { before });
  // A stub clipboard: the page's own writeText, recorded.
  await ev(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); } } });
  });
  await ev(() => document.querySelector('.bubble[data-role="assistant"] button[aria-label="Copy code"]')?.click());
  const readCopy = () => ev(() => {
    const blocks = document.querySelectorAll('.bubble[data-role="assistant"] .code-box');
    return {
      copied: window.__copied,
      label: blocks[0]?.querySelector('.code-copy')?.textContent,
      status: blocks[0]?.querySelector('.code-status[role="status"][aria-live="polite"]')?.textContent,
      otherStatus: blocks[1]?.querySelector('.code-status')?.textContent,
    };
  });
  await until(async () => (await readCopy()).status === 'Copied', 3000, 'Copied').catch(() => {});
  const after = await readCopy();
  check('a stand-in reply with a fenced block: Copy code writes its inner text to a stub clipboard and only that block announces Copied',
    before.buttons.length === 2 && before.buttons[0].text === 'Copy' && before.buttons[0].inPre
      && JSON.stringify(after.copied) === JSON.stringify(['const a = 1\n  return a']) && after.label === 'Copy' && after.status === 'Copied' && after.otherStatus === '', { before, after });
  check("a fence's language word: a ```ts block shows a 'ts' caption, a bare fence none, and Copy leaves the word out",
    JSON.stringify(before.langs) === JSON.stringify([['ts'], []]) && after.copied.length === 1 && !after.copied[0].includes('ts'), { before, after });
  check('control: a paragraph has no Copy code (nor an inline code chip)', before.paras === 2 && before.paraButtons === 0 && before.buttons.every((b) => !b.inP), { before });
  // A block wider than the bubble takes the keyboard focus and scrolls with the arrow keys; one that fits stays out of the tab order.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'a long one' },
    { seq: 2, role: 'assistant', source_markdown: ['```', `const line = '${'x'.repeat(300)}'`, '```', '', '```', 'short', '```'].join('\n') },
  ];
  await open(`${base}/`);
  const pres = () => ev(() => [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text pre')].map((p) => ({ tab: p.getAttribute('tabindex'), label: p.getAttribute('aria-label'), wide: p.scrollWidth > p.clientWidth })));
  await until(async () => { const p = await pres(); return p.length === 2 && p[0].tab === '0'; }, 30000, 'the wide code block').catch(() => {});
  const wide = await pres();
  precondition('the live page shows the stored reply with a wide and a short code block', wide.length === 2 && wide[0].wide && !wide[1].wide, { wide });
  await ev(() => { const p = document.querySelector('.bubble[data-role="assistant"] .bubble-text pre'); p.scrollLeft = 0; p.focus(); });
  await key('ArrowRight');
  await until(async () => (await ev(() => document.querySelector('.bubble[data-role="assistant"] .bubble-text pre').scrollLeft)) > 0, 2000, 'scrolled').catch(() => {});
  const moved = await ev(() => { const p = document.querySelector('.bubble[data-role="assistant"] .bubble-text pre'); return { focused: document.activeElement === p, left: p.scrollLeft }; });
  check("a 300-character code line: its pre takes the focus (tabindex 0, labelled 'Code') and ArrowRight scrolls it sideways",
    wide[0].tab === '0' && wide[0].label === 'Code' && moved.focused && moved.left > 0, { wide, moved });
  check('control: a code block that fits has no tabindex and no label', wide[1].tab === null && wide[1].label === null, { wide });
  await longCopy(ctx);
  const script = ['P = """', '    ```json', '    {}', '    ```', 'https://example.com/inside', '"""'].join('\n');
  const reply = ['```py', script, '```', 'Done. https://example.com/out'].join('\n');
  const html = await landedReplies({ check, precondition, ev, open, base, until, stub }, reply, '```py\nx\n    ```\n<b>&');
  const template = await ev(async () => {
    const box = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    let copied = null;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { copied = t; } } });
    box.querySelector('.code-copy')?.click();
    await Promise.resolve();
    return { copied, blocks: box.querySelectorAll('pre').length, code: box.querySelector('pre')?.textContent,
      lang: box.querySelector('.code-lang')?.textContent, links: [...box.querySelectorAll('a')].map((a) => a.href),
      paragraphs: [...box.querySelectorAll('p')].map((p) => p.textContent) };
  });
  check('Copy code keeps the entire Python template and only the following paragraph links',
    template.blocks === 1 && template.lang === 'py' && template.copied === script && template.code === script
      && template.links.join() === 'https://example.com/out' && template.paragraphs.join() === 'Done. https://example.com/out'
      && html === '<pre><code>' + script.replaceAll('"', '&quot;') + '</code></pre><p>Done. <a href="https://example.com/out">https://example.com/out</a></p>', { template, html });
}

// A real pointer at the last line. Enough prose follows to scroll the whole box out of sight.
async function longCopy({ check, precondition, ev, open, base, until, stub, page, mouse, click }) {
  const code = Array.from({ length: 80 }, (_, i) => `line ${i + 1}`).join('\n');
  const reply = ['```', code, '```', '', 'Below the long block.', '', '```', 'short', '```',
    ...Array.from({ length: 32 }, (_, i) => `\nParagraph ${i + 1}.`)].join('\n');
  const rows = stub.rows;
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 760, deviceScaleFactor: 0, mobile: false });
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'show both' }, { seq: 2, role: 'assistant', source_markdown: reply }];
    await open(`${base}/`);
    const ready = () => ev((text) => {
      const blocks = document.querySelectorAll('.convo > .transcript .bubble-assistant .code-box pre code');
      return blocks.length === 2 && blocks[0].textContent === text && blocks[1].textContent === 'short';
    }, code);
    await until(ready, 30000, 'both fences at desktop size').catch(() => {});
    const screen = await ev(() => ({ width: innerWidth, height: innerHeight, hover: matchMedia('(hover: hover)').matches }));
    precondition('a mouse and the two stored blocks at 1040 × 760', await ready() && screen.width === 1040 && screen.height === 760 && screen.hover, screen);
    await ev(async () => {
      window.__copied = [];
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (s) => { window.__copied.push(s); } } });
      await document.fonts.ready;
      await Promise.allSettled(document.querySelector('.bubble-assistant').getAnimations().map((a) => a.finished));
    });
    const place = (i, offset) => ev(async (index, dy) => {
      const t = document.querySelector('.convo > .transcript');
      const box = t.querySelectorAll('.bubble-assistant .code-box')[index];
      const r = box.getBoundingClientRect();
      t.scrollTop += (dy === null ? r.bottom - t.getBoundingClientRect().bottom + 160 : r.top - document.querySelector('.convo-head').getBoundingClientRect().bottom - dy);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, i, offset);
    const read = () => ev(() => {
      const t = document.querySelector('.convo > .transcript');
      const [box, short] = t.querySelectorAll('.bubble-assistant .code-box');
      const head = document.querySelector('.convo-head').getBoundingClientRect().bottom;
      const foot = t.getBoundingClientRect().bottom;
      const range = document.createRange();
      range.selectNodeContents(box.querySelector('pre code'));
      const lines = [...range.getClientRects()];
      const first = lines[0], last = lines.at(-1);
      const button = box.querySelector('.code-copy');
      const b = button.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
      const toolbar = box.querySelector('.code-toolbar');
      const bar = toolbar.getBoundingClientRect();
      const style = getComputedStyle(toolbar);
      const status = box.querySelector('.code-status');
      const s = status.getBoundingClientRect();
      const small = short.getBoundingClientRect(), smallBar = short.querySelector('.code-toolbar').getBoundingClientRect();
      return {
        head, foot, scroll: t.scrollTop, top: bar.top, bottom: bar.bottom, end: box.getBoundingClientRect().bottom,
        corners: [style.borderTopLeftRadius, style.borderTopRightRadius],
        first: first.top, firstEnd: first.bottom, last: last.top, lastEnd: last.bottom,
        over: [last.left + last.width / 2, last.top + last.height / 2], x, y,
        hit: document.elementFromPoint(x, y) === button && getComputedStyle(button).opacity === '1',
        copied: window.__copied, said: status.textContent === 'Copied' && s.top >= head && s.bottom <= foot
          && document.elementFromPoint(s.left + s.width / 2, s.top + s.height / 2) === status,
        shortTop: small.top, shortEnd: small.bottom, shortBar: smallBar.top, shortBottom: smallBar.bottom,
        shortPre: short.querySelector('pre').getBoundingClientRect().top,
        shortRadius: getComputedStyle(short.querySelector('.code-toolbar')).borderTopLeftRadius,
      };
    });
    await place(0, 24);
    const start = await read();
    check('the first line is clear below its own bar', start.top >= start.head && start.first >= start.bottom && start.firstEnd <= start.foot, start);
    await place(0, null);
    const end = await read();
    precondition('line 80 is in view and line 1 is above the window', end.last >= end.head && end.lastEnd <= end.foot && end.firstEnd < 0, end);
    await mouse('mouseMoved', ...end.over);
    const before = await read();
    precondition('the pointer is over the last code line', await ev(() => !!document.querySelector('.bubble-assistant pre:hover')), before);
    const reachable = Math.abs(before.top - before.head) <= 1 && before.y > before.head && before.bottom <= before.last && before.hit;
    check('pointing at line 80 exposes Copy just below the header, hittable at its centre', reachable, before);
    if (reachable) {
      await click(before.x, before.y);
      const after = await read();
      check('one press copies all 80 lines once, shows Copied and keeps the reading position',
        after.copied.length === 1 && after.copied[0] === code && after.said && after.scroll === before.scroll, after);
    }
    await place(1, 20);
    const past = await read();
    precondition('the long block has passed the header and the short block fits', past.end <= past.head && past.shortTop >= past.head && past.shortEnd <= past.foot, past);
    await place(1, -42);
    const leaving = await read();
    precondition('the whole long block has scrolled out of the window', leaving.end < 0, leaving);
    check('the long bar leaves with its block', past.bottom <= past.end + 1 && leaving.bottom < 0, { past, leaving });
    check('control: the bar of a short block in view stays flush with its box and its code',
      [before, past].every((r) => r.shortBar === r.shortTop && r.shortBottom === r.shortPre && r.shortRadius === '8px'), { before, past });
  } finally {
    stub.rows = rows;
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}

// The two live protocols in useConversation.ts. Give each punctuation mark its own delta,
// stop before a closer in the next message and follow it with an independent reply.
// Compare the very first DOM of each bubble with the stored replay, including its children.
export async function landedReplies(ctx, reply, cut, card) {
  // The stored-rows section announces idle, which holds the working line even
  // during deltas. Let the live events speak for themselves on each fresh page.
  const { fleet, rows } = ctx.stub;
  try {
    ctx.stub.fleet = null;
    return await compareReplies(ctx, reply, cut, card);
  } finally {
    ctx.stub.fleet = fleet;
    ctx.stub.rows = rows;
    await ctx.ev(() => window.__landed?.(true));
  }
}

async function compareReplies({ check, precondition, ev, open, base, until, stub }, reply, cut, card = ['**Run**', 'strong', 'Run']) {
  const messages = [reply, cut, 'Next **step**.'];
  const user = { seq: 1, role: 'user', source_markdown: 'show the example' };
  const read = () => ev(() => [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text')].map((e) => e.innerHTML));
  const live = [];
  for (const protocol of ['chat', 'runtime']) {
    stub.rows = [user];
    const old = new Set(stub.streams);
    await open(`${base}/`);
    const fresh = () => stub.streams.findLast((s) => !old.has(s));
    await until(async () => fresh() && await ev(() => !!document.querySelector('.bubble[data-role="user"]')), 30000, 'open conversation');
    const stream = fresh();
    const send = (data) => stream.write(`event: ${protocol}\ndata: ${JSON.stringify(data)}\n\n`);
    const chat = (type, more) => send({ type: 'stream_event', event: { type, ...more } });
    const item = { params: { item: { type: 'text' } } };
    await ev(() => {
      const first = [];
      let changed = false;
      // oneMessage parks these native controls when a newer reply lands. Undo only
      // that pair on a copy. The live vs stored check below still reads the real HTML.
      const content = (node, older) => {
        if (!older) return node.innerHTML;
        const copy = node.cloneNode(true);
        for (const el of copy.querySelectorAll(':is(a[href], button.code-copy)[data-parked=""][tabindex="-1"]')) {
          el.removeAttribute('data-parked');
          el.removeAttribute('tabindex');
        }
        return copy.innerHTML;
      };
      const track = (records) => {
        // Even replacing a child by its identical twin, or removing and putting
        // back the same bubble within one observer callback, is a redraw.
        for (const { node } of first) for (const r of records) {
          if (node.contains(r.target) && (r.type !== 'attributes' ||
            (!['tabindex', 'data-parked'].includes(r.attributeName) && r.oldValue !== r.target.getAttribute(r.attributeName)))) changed = true;
          if ([...r.removedNodes].some((gone) => gone.contains(node))) changed = true;
        }
        const nodes = document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text');
        if (nodes.length < first.length) changed = true;
        nodes.forEach((node, i) => {
          const bubble = node.closest('.bubble');
          if (!first[i]) first.push({ bubble, node, html: node.innerHTML });
          else if (first[i].bubble !== bubble || first[i].node !== node || first[i].html !== content(node, i < nodes.length - 1)) changed = true;
        });
      };
      const observer = new MutationObserver(track);
      observer.observe(document.querySelector('.transcript'), { subtree: true, childList: true, characterData: true, attributes: true, attributeOldValue: true });
      window.__landed = (stop) => {
        track(observer.takeRecords()); // also catch a replacement of the transcript itself
        if (stop) { observer.disconnect(); delete window.__landed; }
        return { count: first.length, changed };
      };
    });
    for (const [i, text] of messages.entries()) {
      const runtime = protocol === 'runtime';
      if (runtime) {
        send({ kind: 'turn_started' });
        send({ kind: 'item_started', native: item });
      } else {
        send({ type: 'system', subtype: 'init' });
        chat('content_block_start', { content_block: { type: 'text' } });
      }
      for (const delta of text.match(/\w+|[^\w]/g)) {
        if (runtime) send({ kind: 'text_delta', native: { delta } });
        else chat('content_block_delta', { delta: { type: 'text_delta', text: delta } });
      }
      await until(() => ev(() => !!document.querySelector('.working')), 5000, 'live turn');
      const before = await ev(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.__landed())))));
      check(`${protocol} shows no bubble between deltas of message ${i + 1}`, before.count === i && !before.changed, before);
      if (runtime && i === 1) send({ kind: 'turn_interrupted' });
      else if (runtime) {
        send({ kind: 'item_completed', native: item });
        send({ kind: 'turn_completed' });
      } else {
        chat('content_block_stop');
        send({ type: 'result', is_error: false });
      }
      await until(async () => (await read()).length >= i + 1 && await ev(() => !document.querySelector('.working')), 5000, 'message landed');
    }
    if (protocol === 'runtime') {
      const [question, selector, words, choice = question] = card;
      const input = { questions: [{ question, multiSelect: false, options: [{ label: choice }, { label: 'Other' }] }] };
      send({ kind: 'turn_started' });
      send({ kind: 'approval_requested', approval_id: 'marks', native: { kind: 'approval_requested', approval_id: 'marks', tool_name: 'AskUserQuestion', input } });
      await until(() => ev(() => !!document.querySelector('.ask .ask-label')), 5000, 'question with choices');
      const drawn = await ev((sel) => ['.qcard-q', '.ask-label'].map((s) => {
        const el = document.querySelector('.ask ' + s);
        return { text: el?.querySelector(sel)?.textContent, links: el?.querySelectorAll('a').length };
      }), selector);
      check('the question and first choice keep their marks and the choice has no link',
        drawn.every((d) => d.text === words) && drawn[1].links === 0, drawn);
    }
    const state = await ev(() => window.__landed(true));
    check(`${protocol} draws each landed message once and leaves it alone`, state.count === 3 && !state.changed, state);
    live.push(await read());
  }
  stub.rows = [user, ...messages.map((source_markdown, i) => ({ seq: i + 2, role: 'assistant', source_markdown }))];
  await open(`${base}/`);
  await until(async () => (await read()).length >= 3, 30000, 'the same stored replies');
  const stored = await read();
  precondition('three stored replies', stored.length === 3, stored);
  const stopped = await ev(() => {
    const [, a, b] = document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text');
    return { code: a.querySelector('pre')?.textContent, text: a.textContent, styled: !!a.querySelector('strong,em,p code,a,b'), next: b.querySelector('strong')?.textContent };
  });
  check('both streams and the reload agree, an unfinished mark stays in its own message',
    live.every((a) => JSON.stringify(a) === JSON.stringify(stored)) && !stopped.styled && stopped.next === 'step'
      && (cut.startsWith('```') ? stopped.code === cut.slice(6) : stopped.text === cut), { live, stored, stopped });
  return ev(async (text) => {
    const { shareHtml } = await import('/src/chat/share.ts');
    return shareHtml([{ key: 'a', role: 'assistant', text }], 'Rex').replace('<p><strong>Rex:</strong></p>', '');
  }, reply);
}
