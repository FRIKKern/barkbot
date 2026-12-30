// Command+S saves the open conversation as a Markdown file (Shell.tsx saveMarkdown, chat/share.ts
// shareMarkdown): one download named '<bot> <YYYY-MM-DD>.md' whose text opens each message with a
// '**You**, <time>' or '**<bot>**, <time>' line and keeps the reply's markdown as the bot sent it,
// and the key is taken, so the browser never saves the page. The download is caught in the page:
// each <a download> click is recorded with its name and the Blob behind it, and goes no further.
// Control: an empty conversation downloads nothing and Share's line says 'Nothing to save yet'.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside Share).
import { waitForStored } from './share-status.mjs';

export async function saveMarkdown({ check, precondition, ev, open, base, until, stub, page, flip }) {
  const REPLY = '## Plan\n\n- read the file\n- **then** answer\n\n```js\nconst x = 1\n```';
  const catchDownloads = () => ev(() => {
    window.__saved = [];
    window.__taken = [];
    HTMLAnchorElement.prototype.click = function () {
      if (!this.download) return;
      const got = { name: this.download, text: null };
      window.__saved.push(got);
      fetch(this.href).then((r) => r.text()).then((t) => { got.text = t; }, () => {});
    };
    addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 's') window.__taken.push(e.defaultPrevented); });
  });
  const save = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 's', code: 'KeyS', windowsVirtualKeyCode: 83, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 's', code: 'KeyS', windowsVirtualKeyCode: 83, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
  };
  const look = () => ev(() => ({
    saved: window.__saved ?? null,
    taken: window.__taken ?? null,
    tip: document.querySelector('.tip[role=tooltip]')?.textContent ?? null,
    bot: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
  }));

  // Control: no stored rows, Command+S downloads nothing and says so.
  stub.rows = [];
  await open(`${base}/`);
  await waitForStored(ev, until);
  await catchDownloads();
  await save();
  await until(async () => (await look()).tip !== null, 3000, 'the save note').catch(() => {});
  const bare = await look();
  check('control: an empty conversation: Command+S downloads nothing, the key is taken, and Share says Nothing to save yet',
    Array.isArray(bare.saved) && bare.saved.length === 0 && bare.taken?.[0] === true && bare.tip === 'Nothing to save yet', bare);

  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'please plan it', inserted_at: '2026-11-30T10:00:00Z' },
    { seq: 2, role: 'assistant', source_markdown: REPLY, inserted_at: '2026-11-30T10:01:00Z' },
  ];
  await open(`${base}/`);
  await until(async () => /then/.test(await ev(() => document.querySelector('.convo')?.innerText ?? '')), 30000, 'the stored rows').catch(() => {});
  precondition('the two stored rows are on the page', /please plan it/.test(await ev(() => document.querySelector('.convo')?.innerText ?? '')), {});
  await waitForStored(ev, until);
  await catchDownloads();
  await save();
  await until(async () => (await look()).saved?.[0]?.text != null, 3000, 'the saved text').catch(() => {});
  const done = await look();
  const file = done.saved?.[0] ?? { name: '', text: '' };
  const text = file.text ?? '';
  const safe = (done.bot ?? '').replace(/[/\\:]/g, '-');
  check("with two stored rows, Command+S starts one download named '<bot> <YYYY-MM-DD>.md' whose text holds **You** over your words and the reply's markdown as sent, and the browser's own save is stopped",
    done.saved?.length === 1 && done.taken?.[0] === true && !!done.bot
      && file.name.startsWith(`${safe} `) && /\d{4}-\d{2}-\d{2}\.md$/.test(file.name)
      && /^\*\*You\*\*, .+\n\nplease plan it\n\n/.test(text)
      && text.includes(`**${done.bot}**, `) && text.includes(REPLY),
    { done, text });
  stub.rows = [];
  await initialRead({ check, precondition, ev, open, base, until, stub, page, flip, catchDownloads, save });
}

// The same read guards both Share buttons and Save. Hold the stream through its headers, then
// deliver a row at a time. Repeat on a desktop after Listen again, and hold a pick in the rail.
async function initialRead({ check, precondition, ev, open, base, until, stub, page, flip, catchDownloads, save }) {
  const first = { seq: 1, role: 'user', source_markdown: 'first stored words', inserted_at: '2026-11-30T10:00:00Z' };
  const last = { seq: 2, role: 'assistant', source_markdown: 'last stored words', inserted_at: '2026-11-30T10:01:00Z' };
  const watch = async () => {
    await catchDownloads();
    await ev(() => {
      const copies = window.__copies = [], sheets = window.__sheets = [];
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async (text) => { copies.push(text); },
        write: async ([item]) => {
          const i = copies.push(null) - 1;
          copies[i] = await (await item.getType('text/plain')).text();
        },
      } });
      document.execCommand = (command) => { if (command === 'copy') copies.push('copy command'); return false; };
      navigator.share = async ({ text }) => { sheets.push(text); };
      // With no attachments the Library independently shows whether this read is still in progress.
      [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim().startsWith('Library')).click();
    });
  };
  const output = () => ev(() => ({
    copies: window.__copies, sheets: window.__sheets, files: window.__saved.map((s) => s.text),
    coarse: matchMedia('(pointer: coarse)').matches, stored: document.querySelector('button.share')?.dataset.stored,
  }));

  // Stay inside the first row's quiet period. Alternate pages so every press starts with a fresh
  // status, and read the live region on the visible page, never the one underneath it.
  const noExport = async (phase) => {
    const expected = phase === 'failed' ? 'Could not load the conversation' : 'Conversation still loading';
    const line = ({ key, page }) => phase !== 'empty' ? expected : key ? 'Nothing to save yet' : page ? 'No conversation to share yet' : 'Nothing to share yet';
    const presses = await ev(async (phase) => {
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const seen = [];
      for (const [page, key] of [[false, ''], [true, ''], [false, 'ctrlKey'], [true, 'metaKey']]) {
        if (page || key) {
          document.querySelector(page ? '.bot-gear' : '.bot-page-close').click();
          await frame();
          await frame();
        }
        const button = document.querySelector(page ? '.bot-page-share' : 'header.convo-head button.share');
        const status = document.querySelector(page ? '.bot-page-acts [role=status]' : 'header.convo-head .share-status');
        const bubbles = document.querySelectorAll('.transcript .bubble');
        const busy = !!document.querySelector('.tabpanel.library[aria-busy=true]');
        const listen = [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Listen again');
        const picking = document.querySelector('.who-name')?.readOnly;
        const stored = document.querySelector('button.share')?.dataset.stored;
        const state = phase === 'empty' ? 'known' : phase === 'failed' ? 'failed' : 'waiting';
        const ready = button?.offsetWidth > 0 && button.checkVisibility({ visibilityProperty: true, opacityProperty: true })
          && !button.closest('[inert]') && status?.textContent === '' && !status.closest('[inert]')
          && (stored === undefined || stored === state)
          && (phase === 'pick' ? picking : phase === 'failed' ? listen && !busy : phase === 'empty' ? !!document.querySelector('.library-empty p') : busy)
          && (phase === 'prefix' ? bubbles.length === 1 && bubbles[0].textContent.includes('first stored words') : bubbles.length === 0);
        const read = { page, key, ready: !!ready, stored: stored ?? null, busy, rows: bubbles.length, said: status?.textContent ?? null, listen, picking };
        seen.push(read);
        if (!ready) break;
        if (key) {
          const event = new KeyboardEvent('keydown', { key: 's', [key]: true, bubbles: true, cancelable: true });
          button.dispatchEvent(event);
          read.taken = event.defaultPrevented;
        } else button.click();
        await frame();
        await frame();
        read.live = status.getAttribute('aria-live');
        read.said = status.textContent;
        const box = button.getBoundingClientRect(), x = box.left + box.width / 2;
        read.tips = [...document.querySelectorAll('.tip[role=tooltip]')].filter((tip) => {
          const r = tip.getBoundingClientRect();
          return getComputedStyle(tip).visibility === 'visible' && r.left <= x && x <= r.right && r.top >= box.bottom && r.top < box.bottom + 20;
        }).map((tip) => tip.textContent);
      }
      document.querySelector('.bot-page-close')?.click();
      await frame();
      await frame();
      return seen;
    }, phase);
    precondition(`${phase}: the read and active controls were in place before every press`,
      presses.length === 4 && presses.every((p) => p.ready), { last: presses.at(-1), presses });
    const out = await output();
    check(`${phase}: both Share buttons and both Save keys explain the result under the visible button and in its polite status, without exporting`,
      presses.every((p) => (!p.key || p.taken) && p.live === 'polite' && p.said === line(p) && p.tips.includes(line(p)))
        && !out.copies.length && !out.sheets.length && !out.files.length, { presses, out });
  };

  const complete = async (where, touch, previous = 0) => {
    await until(() => ev(() => document.querySelector('.transcript')?.textContent.includes('last stored words')), 15000, 'the last stored row');
    await waitForStored(ev, until);
    const before = await output();
    precondition(`${where}: the intended Share surface is available`, before.coarse === touch, before);
    check(`${where}: no earlier press was queued for later`,
      before.files.length === previous && before.copies.length + before.sheets.length === previous * 2, before);
    await ev(() => document.querySelector('header.convo-head button.share').click());
    await save();
    await ev(() => document.querySelector('.bot-gear').click());
    await until(() => ev(() => !!document.querySelector('.bot-page-share')), 3000, 'the bot page');
    await ev(() => document.querySelector('.bot-page-share').click());
    const since = async () => {
      const { copies, sheets, files } = await output();
      return { copies: copies.slice(before.copies.length), sheets: sheets.slice(before.sheets.length), files: files.slice(before.files.length) };
    };
    await until(async () => {
      const out = await since();
      return out.files.at(-1) != null && (touch ? out.sheets : out.copies).filter(Boolean).length >= 2;
    }, 3000, 'both shares and the saved Markdown');
    const out = await since();
    const both = (text) => text?.split(first.source_markdown).length === 2 && text.split(last.source_markdown).length === 2
      && text.indexOf(first.source_markdown) < text.indexOf(last.source_markdown);
    check(`${where}: once known, both shares and the Markdown file each hold both rows once, in order`,
      out.copies.length === (touch ? 0 : 2) && out.sheets.length === (touch ? 2 : 0)
        && out.files.length === 1 && [...out.copies, ...out.sheets, ...out.files].every(both), out);
  };
  const finish = async (where, touch) => {
    await until(() => ev(() => document.querySelectorAll('.transcript .bubble').length === 1), 15000, 'the first row alone');
    const opened = stub.opened.length;
    const stream = stub.streams.findLast((s) => s.sid === stub.opened.at(-1));
    const current = () => !!stream && stub.opened.length === opened && stub.streams.includes(stream)
      && !stream.destroyed && !stream.closed && !stream.writableEnded && stream.socket?.writable;
    precondition('the conversation stream is open for the first row', current(), { where });
    // Each message restarts the quiet second, even when its sequence number is already drawn.
    const replay = () => {
      if (current()) stream.write(`id: 1\nevent: message\ndata: ${JSON.stringify(first)}\n\n`);
    };
    replay();
    const timer = setInterval(replay, 200);
    try {
      await noExport('prefix');
    } finally {
      clearInterval(timer);
    }
    precondition('the same conversation stream is open for the last row', current(), { where });
    stream.write(`id: 2\nevent: message\ndata: ${JSON.stringify(last)}\n\n`);
    await complete(where, touch);
    if (!touch) {
      await ev(() => document.querySelector('.bot-page-close').click());
      // The conversation announces the start. The visible row waits for Working
      // on the fleet stream. Wait for the first so the second cannot stand in for it.
      const { sid } = stream, prior = stub.stateBy.get(sid);
      const announced = () => ev(() => document.querySelector('.transcript .sr-status')?.textContent.endsWith(' is working'));
      const visible = () => ev(() => !!document.querySelector('.transcript .working:not(.leaving)'));
      precondition('the same stream is open and no reply is in progress',
        stub.streams.includes(stream) && (prior ?? stub.fleet) === 'idle' && !(await announced()) && !(await visible()), { where, prior, fleet: stub.fleet });
      try {
        stream.write('event: runtime\ndata: {"kind":"turn_started"}\n\n');
        await until(announced, 5000, 'the conversation to announce the new turn');
        flip(sid, 'working');
        await until(visible, 5000, 'a reply in progress');
        await complete('while the next reply is in progress', false, 1);
      } finally {
        stream.write('event: runtime\ndata: {"kind":"turn_completed"}\n\n');
        flip(sid, prior ?? stub.fleet);
        if (prior === undefined) stub.stateBy.delete(sid);
      }
    }
  };

  const touch = (enabled) => page.send('Emulation.setTouchEmulationEnabled', { enabled, maxTouchPoints: enabled ? 5 : 1 });
  const prefs = stub.prefs;
  let script, release;
  try {
    await touch(true);
    const held = stub.headersHeld, opened = stub.opened.length;
    stub.rows = [first];
    stub.holdHeaders = 1;
    stub.holdMs = 3000;
    await open(`${base}/`);
    await watch();
    await until(() => stub.headersHeld > held, 10000, 'the held stream');
    precondition('the initial headers are still held', stub.opened.length === opened, { held, opened });
    await noExport('headers');
    await finish('after the headers arrive', true);
    await touch(false);

    // As in library-still, shorten only the six attempts' backoff. Restore it before retrying.
    const refused = stub.streamRefusals;
    script = (await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__later = window.setTimeout; window.setTimeout = (f, ms, ...a) => window.__later(f, ms >= 1000 && ms <= 16000 && Number.isInteger(Math.log2(ms / 1000)) ? ms / 10 : ms, ...a);' })).identifier;
    stub.refuseStreams = 6;
    await open(`${base}/`);
    await watch();
    await until(() => ev(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Listen again')), 20000, 'Listen again');
    precondition('six stream opens were refused', stub.streamRefusals === refused + 6, { tries: stub.streamRefusals - refused });
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script });
    script = null;
    await ev(() => { window.setTimeout = window.__later; });
    await noExport('failed');
    await ev(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Listen again').click());
    await finish('after Listen again', false);

    // A new bot has nothing to read. Hold the pick of the Main Bot at the computer list.
    const fresh = '72be44bd-a2fb-4409-892e-229388ce2ee2';
    stub.prefs = new Map(prefs);
    stub.prefs.set('barkbot.bots', { ids: [...prefs.get('barkbot.bots').ids, fresh] });
    stub.prefs.set(`barkbot.bot.${fresh}`, { name: 'Fresh', host_id: stub.sessions[0].execution_host_id, session_id: null, created_at: first.inserted_at });
    stub.rows = [first, last];
    await open(`${base}/?bot=${fresh}`);
    await watch();
    const empty = await ev(() => ({ name: document.querySelector('.who-name')?.value, stored: document.querySelector('button.share')?.dataset.stored }));
    precondition('the new bot is open', empty.name === 'Fresh', empty);
    await noExport('empty');
    const reads = stub.hostReads;
    stub.holdHosts = new Promise((resolve) => { release = resolve; });
    await ev(() => document.querySelector('.rail-main .rail-tile').click());
    await until(() => stub.hostReads > reads && ev(() => document.querySelector('.who-name')?.readOnly), 5000, 'the held bot pick');
    await noExport('pick');
    stub.holdHosts = null;
    release();
    await complete('after the bot pick', false);
  } finally {
    release?.();
    stub.holdHosts = null;
    stub.prefs = prefs;
    stub.rows = [];
    stub.holdHeaders = stub.refuseStreams = 0;
    delete stub.holdMs;
    if (script) await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script });
    await touch(false);
  }
}
