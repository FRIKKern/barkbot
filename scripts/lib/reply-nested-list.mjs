// A reply's nested lists (app/src/components/Transcript.tsx blocks/ListView): an item indented under another
// shows as a list inside that item, so "1. step", "   - detail", "2. next" is one ol of 2 whose first li holds a ul of 1.
// Then the marks: each item of a bulleted list has a bullet, drawn whole inside the bubble at 390 and 1042 wide, on the side its
// words begin; a ring in a list inside another; a number and a task's box as they were (styles/transcript.css).
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
import { drawn } from './drawn.mjs';
import { NO_TURN } from '../../app/src/chat/run-failure.ts';

export const MARKS = ['Bring:', '- Tea', '  - With sugar', '- قفازات', '- [ ] Pack', '', 'Then:', '1. Walk', '   - Slowly', '2. Rest'].join('\n');
const WANTED = { Tea: 'disc', 'With sugar': 'circle', 'قفازات': 'disc', Pack: 'none', Walk: 'decimal', Slowly: 'circle', Rest: 'decimal' };

export async function replyNestedList(ctx) {
  const { rows, fleet } = ctx.stub;
  try {
    await storedLists(ctx);
    ctx.stub.fleet = null;
    await indentedReplies(ctx);
  } finally {
    ctx.stub.rows = rows;
    ctx.stub.fleet = fleet;
  }
}

async function storedLists({ check, precondition, ev, open, base, until, stub, page }) {
  const reply = ['Steps:', '1. Open the **file**', '   - check the name', '2. Save it'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'how?' },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const a = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    const tops = a ? [...a.children].filter((e) => e.matches('ul, ol')) : [];
    const ol = tops[0];
    const lis = ol ? [...ol.children].filter((e) => e.tagName === 'LI') : [];
    const inner = lis[0] ? [...lis[0].children].filter((e) => e.matches('ul, ol')) : [];
    return {
      shown: !!a,
      tops: tops.map((e) => e.tagName.toLowerCase()),
      items: lis.length,
      inner: inner.map((e) => [e.tagName.toLowerCase(), e.querySelectorAll(':scope > li').length, e.textContent]),
      bold: lis[0]?.querySelector(':scope > strong')?.textContent ?? null,
      second: lis[1]?.textContent ?? '',
      text: a?.textContent ?? '',
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply');
  const r = await read();
  precondition('the live page shows the stored reply', r.shown, { r });
  check('a stored reply with 1. / 2. steps and an indented - bullet under step 1 shows one ol of 2 items whose first li holds a ul of 1',
    JSON.stringify(r.tops) === '["ol"]' && r.items === 2
      && JSON.stringify(r.inner) === '[["ul",1,"check the name"]]' && r.bold === 'file'
      && r.second === 'Save it' && !r.text.includes('- check'), { r });

  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'what do I bring?' },
    { seq: 2, role: 'assistant', source_markdown: MARKS },
  ];
  try {
    for (const width of [390, 1042]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 1, mobile: false });
      await open(`${base}/`);
      const items = () => ev(() => {
        const bubble = document.querySelector('.bubble[data-role="assistant"]'), b = bubble?.getBoundingClientRect();
        return [...(bubble?.querySelectorAll('.bubble-text li') ?? [])].map((li) => {
          const s = getComputedStyle(li), r = li.getBoundingClientRect(), rtl = s.direction === 'rtl';
          const words = [...li.childNodes].filter((n) => !(n instanceof Element && n.matches('ul, ol'))).map((n) => n.textContent).join('').trim();
          return { words, type: s.listStyleType, rtl, sameInk: getComputedStyle(li, '::marker').color === s.color, x: Math.round(rtl ? r.right : r.left - 22), y: Math.round(r.top), left: b.left, right: b.right };
        });
      });
      await until(async () => (await items()).length === 7, 30000, 'the reply with its lists');
      await until(() => ev((w) => innerWidth === w && document.fonts.status === 'loaded' &&
        document.querySelector('.bubble-assistant')?.getAnimations().length === 0, width), 10000, 'the bubble at ' + width + ' to settle');
      const list = await items();
      precondition(`the reply shows its seven items at ${width}`, list.length === 7 &&
        Object.keys(WANTED).every((word) => list.some((i) => i.words === word)), { list });
      check(`at ${width}: a bullet to each item, a ring in a list inside another, a number in a numbered one, none beside a task's box, each in the words' own ink`,
        list.every((i) => i.type === WANTED[i.words] && i.sameInk), { list });
      const look = drawn(page, ev), seen = [];
      for (const i of list.filter((x) => ['disc', 'circle'].includes(WANTED[x.words]))) {
        // The 22 beside the item's first line: what stands out from the bubble there is its mark.
        const rows = await look(i.x, i.y, 22, 22), ground = rows[0][0];
        const columns = rows.flatMap((row) => row.flatMap((c, n) => (Math.abs(c[0] - ground[0]) > 40 ? [n] : [])));
        seen.push({ words: i.words, rtl: i.rtl, bubble: [i.left, i.right], mark: columns.length ? [i.x + Math.min(...columns), i.x + Math.max(...columns) + 1] : null });
      }
      check(`at ${width}: each bullet is drawn, whole and inside the bubble, also beside an Arabic item, whose words begin at the right`,
        seen.length === 4 && seen.filter((s) => s.rtl).length === 1 && seen.every((s) => s.rtl === (s.words === 'قفازات')
          && s.mark && s.mark[0] >= s.bubble[0] + 4 && s.mark[1] <= s.bubble[1] - 4), { seen });
    }
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}

// Use the last message's own More > Copy. Only that click can write to this clipboard.
async function copyLast(ev, until, expected) {
  await until(() => ev(() => [...document.querySelectorAll('.turn-assistant')].at(-1)?.getAnimations({ subtree: true })
    .every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity)), 10000, 'the reply to settle');
  const key = await ev((words) => {
    const last = [...document.querySelectorAll('.turn-assistant')].at(-1);
    if (!last?.dataset.key || !words || last.querySelector('.bubble-text')?.textContent !== words) throw Error('expected the same last reply');
    const more = last.querySelector('.msg-action[data-act="more"]');
    if (!more || more.disabled || more.hasAttribute('aria-expanded') || document.querySelector('.msg-menu')) throw Error('expected a closed More');
    more.click();
    return last.dataset.key;
  }, expected);
  try {
    await until(() => ev(() => !!document.querySelector('.msg-menu [role=menuitem]') &&
      !!document.querySelector('.turn-assistant [data-act="more"][aria-expanded=true]')), 10000, 'message menu');
    return await ev((id) => {
      const copy = [...document.querySelectorAll('.msg-menu [role=menuitem]')].filter((e) => e.textContent.trim() === 'Copy');
      const last = [...document.querySelectorAll('.turn-assistant')].at(-1);
      if (copy.length !== 1 || last?.dataset.key !== id || !last.querySelector('[data-act="more"][aria-expanded=true]')) throw Error('expected Copy on the last reply');
      const was = Object.getOwnPropertyDescriptor(navigator, 'clipboard'), writes = [];
      try {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (s) => { writes.push(s); } } });
        copy[0].click();
        return writes;
      } finally {
        if (was) Object.defineProperty(navigator, 'clipboard', was);
        else delete navigator.clipboard;
      }
    }, key);
  } finally {
    await ev(() => document.querySelector('.msg-menu')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    await until(() => ev(() => !document.querySelector('.msg-menu, .turn-assistant [data-act="more"][aria-expanded=true]')), 10000, 'message menu to close');
  }
}

async function indentedReplies({ check, precondition, ev, open, base, until, stub }) {
  const list = '  - Tea\n  - Coffee\n    - Milk';
  const code = '    ~~~sh\n    echo ok\n    ~~~\nDone.';
  const replies = () => ev(() => [...document.querySelectorAll('.bubble-assistant .bubble-text')].map((b) => b.textContent));
  for (const body of [list, code]) for (const way of ['runtime', 'chat', 'drop', 'reload']) {
    const name = way + (body === list ? ' list' : ' code'), stored = way === 'reload';
    const row = { seq: 2, role: 'assistant', source_markdown: 'Options\n\n' + body };
    stub.rows = [{ seq: 1, role: 'user', source_markdown: name }];
    if (stored) stub.rows.push(row);
    const old = new Set(stub.streams);
    await open(base + '/');
    const fresh = () => stub.streams.filter((s) => !old.has(s) && !s.destroyed);
    await until(() => fresh().length === 1 && ev((q) => document.querySelector('.bubble-user .bubble-text')?.textContent === q, name), 30000, name);
    const streams = fresh(), [stream] = streams;
    precondition(name + ' has one fresh stream', streams.length === 1, { count: streams.length });
    const chat = way === 'chat';
    const send = (data) => stream.write('event: ' + (chat ? 'chat' : 'runtime') + '\ndata: ' + JSON.stringify(data) + '\n\n');
    const event = (type, more) => send({ type: 'stream_event', event: { type, ...more } });
    const block = (delta) => {
      const item = { type: 'text' }, native = { params: { item } };
      if (chat) {
        event('content_block_start', { content_block: item });
        event('content_block_delta', { delta: { type: 'text_delta', text: delta } });
        event('content_block_stop');
      } else {
        send({ kind: 'item_started', native });
        send({ kind: 'text_delta', native: { params: { delta } } });
        send({ kind: 'item_completed', native });
      }
    };
    if (!stored) {
      precondition(name + ' starts without an answer', (await replies()).length === 0, {});
      send(chat ? { type: 'system', subtype: 'init' } : { kind: 'turn_started' });
      block(' \n\t ');
      block('Options');
      if (!chat) send({ kind: 'item_started', native: { params: { item: { type: 'tool_use', name: 'Read', input: {} } } } });
      await until(async () => (await replies()).includes('Options'), 10000, 'first block');
      const first = await replies();
      precondition(name + ' has only Options before the next block', first.length === 1 && first[0] === 'Options', { first });
      if (way === 'drop') {
        precondition(name + ' drops the stream that sent Options', fresh().includes(stream), {});
        const before = stub.lastIds.length, opened = stub.opened.length;
        stream.destroy();
        stub.rows.push(row);
        await until(() => stub.opened.slice(opened).some((sid, i) => sid === stream.sid && stub.lastIds[before + i] === '1'),
          30000, 'reconnect after the question');
      } else block(chat ? body : '\n\n' + body);
    }
    await until(async () => (await replies()).at(-1)?.includes(body === list ? 'Milk' : 'echo ok'), 30000, name + ' lands');
    const seen = await replies();
    check(name + ' shows Options once and no empty bubble', stored ? seen.length === 1 && seen[0].startsWith('Options')
      : seen.length === 2 && seen[0] === 'Options' && !seen[1].includes('Options'), { seen });
    const shape = await ev(() => {
      const b = [...document.querySelectorAll('.bubble-assistant .bubble-text')].at(-1);
      return {
        items: [...b.querySelectorAll(':scope > ul:only-of-type > li')].map((li) => li.textContent),
        child: [...b.querySelectorAll('li')].find((li) => li.textContent === 'CoffeeMilk')?.querySelector(':scope > ul > li:only-child')?.textContent,
        code: b.querySelector(':scope > .code-box pre')?.textContent,
        end: b.querySelector(':scope > p:last-child')?.textContent,
      };
    });
    if (body === list) {
      check(name + ' keeps Milk under Coffee', shape.child === 'Milk', shape);
      check(name + ' shows Tea and Coffee at the same level',
        shape.items.length === 2 && shape.items[0] === 'Tea' && shape.items[1] === 'CoffeeMilk', shape);
    } else check(name + ' keeps the code indent and ends the fence before Done.', shape.code === '    echo ok' && shape.end === 'Done.', shape);
    const copied = await copyLast(ev, until, seen.at(-1));
    check(name + ' copies the exact Markdown of this bubble', copied.length === 1 && copied[0] === (stored ? row.source_markdown : body), { copied });
    if (way === 'runtime') await cutReplies({ check, precondition, ev, until, replies, send }, body === list);
    if (way === 'runtime' || chat) send(chat ? { type: 'result', is_error: false } : { kind: 'turn_completed' });
  }
}

// Split a text item, first between words, then either side of a line break.
async function cutReplies({ check, precondition, ev, until, replies, send }, list) {
  const native = { params: { item: { type: 'text' } } };
  const words = (delta) => send({ kind: 'text_delta', native: { delta } });
  const cut = () => send({ kind: 'error', native: { kind: 'terminal', terminal_state: 'error', error: { message: NO_TURN } } });
  const split = async (first, start, rest, end, want, repeat = false) => {
    const before = await replies();
    precondition(start + ' and ' + end + ' are new', before.length >= 2 && !before.some((s) => s.includes(start) || s.includes(end)), { before });
    send({ kind: 'item_started', native });
    words(first);
    cut();
    await until(async () => (await replies()).at(-1)?.includes(start), 10000, start + ' at the cut');
    const half = await replies();
    precondition(start + ' landed alone', half.length === before.length + 1 && before.every((s, i) => half[i] === s)
      && half.at(-1).includes(start) && !half.some((s) => s.includes(end)), { half });
    const prefix = await copyLast(ev, until, half.at(-1));
    check(start + ' keeps the first half intact', prefix.length === 1 && prefix[0] === first, { prefix, first });
    if (repeat) cut(); // the empty flush must leave the split in force
    words(rest);
    send({ kind: 'item_completed', native });
    await until(async () => (await replies()).at(-1)?.includes(end), 10000, end + ' after the cut');
    const after = await replies(), last = after.at(-1);
    check(start + ' and ' + end + ' each land once, with no empty bubble',
      after.length === half.length + 1 && half.every((s, i) => after[i] === s) && last.includes(end) && !last.includes(start), { after });
    const copied = await copyLast(ev, until, last);
    check(end + ' keeps exactly the spacing of the continuation', copied.length === 1 && copied[0] === want, { copied, want });
    return last;
  };
  if (list) {
    const second = await split('First half.', 'First half.', ' Second half.  \n', 'Second half.', 'Second half.  \n', true);
    check('no loose space before the rest of a line', second.trimEnd() === 'Second half.', { second });
    await split('  - Water', 'Water', '\n  - Juice\n  - Cocoa', 'Cocoa', '  - Juice\n  - Cocoa');
    const items = await ev(() => {
      const b = [...document.querySelectorAll('.bubble-assistant .bubble-text')].at(-1);
      return [...b.querySelectorAll(':scope > ul:only-of-type > li')].map((li) => li.textContent);
    });
    check('the two choices after the cut are peers', items.length === 2 && items[0] === 'Juice' && items[1] === 'Cocoa', { items });
  } else {
    const code = await split('    ~~~sh\n    echo first\n', 'echo first', '    echo last\n    ~~~', 'echo last', '    echo last\n    ~~~');
    check('the new line of code starts four spaces in', code.startsWith('    echo last'), { code });
  }
}
