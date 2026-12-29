// A sent text file opens in a reader inside BarkBot (components/TextFile.tsx), read from our attachment
// route, never as a download in a new tab: its name and size at the top, its lines numbered, Copy,
// Download and Close; Escape closes it and the focus goes back to the card. A file that is not UTF-8
// says so, with Download only. A temporary Barkpark failure can be retried in the same dialog.
// Run inside the stand-in's open conversation (behaviour.mjs, after openFiles).
import { createHash } from 'node:crypto';

const sha = (b) => createHash('sha256').update(b).digest('hex');

/** In an open reader: press Download, then Close (file-numbers*.mjs read the tab Download opens). */
export const downloadAndClose = (ev) => ev(() => {
  const d = document.querySelector('.text-reader');
  [...(d?.querySelectorAll('button') ?? [])].find((b) => b.textContent.trim() === 'Download')?.click();
  d?.querySelector('[aria-label="Close"]')?.click();
});

export async function textReader({ check, precondition, ev, open, base, until, stub, page, key, click, session }) {
  const NOTE = Buffer.from('first line\nsecond line\n');
  const ODD = Buffer.from([0xff, 0xfe, 0x00, 0x41]);
  const RECOVERED = Buffer.from('This preview recovered.');
  const [noteId, oddId, retryId] = [NOTE, ODD, RECOVERED].map(sha);
  for (const [id, bytes] of [[noteId, NOTE], [oddId, ODD]]) stub.pictures.set(`${session}/${id}`, { data: bytes.toString('base64'), media_type: 'text/plain' });
  const ref = (id, bytes, name) => ({ id, media_type: 'text/plain', byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read these', attachments: [ref(noteId, NOTE, 'note.txt'), ref(oddId, ODD, 'odd.txt'), ref(retryId, RECOVERED, 'retry.txt')] }];
  await open(`${base}/`);
  const cards = () => ev(() => [...document.querySelectorAll('.turn-attached .file-card')].map((x) => x.getAttribute('aria-label')));
  await until(async () => (await cards()).length === 3, 30000, 'the three file cards').catch(() => {});
  precondition('the stored row shows the three text files as cards', JSON.stringify(await cards()) === '["Open note.txt","Open odd.txt","Open retry.txt"]', { cards: await cards() });

  await ev(() => { window.__readerOpen = window.open; window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
  const reader = () => ev(() => {
    const d = document.querySelector('[role="dialog"].text-reader');
    if (!d) return null;
    const label = document.getElementById(d.getAttribute('aria-labelledby'))?.textContent ?? null;
    const nums = [...d.querySelectorAll('.reader-num')].map((n) => n.textContent);
    const lines = [...d.querySelectorAll('.reader-code')].map((n) => n.textContent);
    const buttons = [...d.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent.trim());
    const active = document.activeElement;
    return {
      label, nums, lines, buttons, why: d.querySelector('.reader-why')?.textContent ?? null,
      focusIn: d.contains(active), closeFocused: active === d.querySelector('[aria-label="Close"]'),
      sameDialog: d === window.__retryReader,
    };
  });
  const press = async (i) => {
    const at = await ev((n) => { const r = document.querySelectorAll('.turn-attached .file-card')[n]?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, i);
    if (at) await click(...at);
  };
  const escape = () => key('Escape');
  const focused = () => ev(() => document.activeElement?.getAttribute('aria-label') ?? null);
  const openRetryFile = async () => {
    await ev(() => document.querySelector('.file-card[aria-label="Open retry.txt"]').focus());
    await key('Enter');
  };

  await press(0);
  await until(async () => ((await reader())?.lines.length ?? 0) > 0, 8000, 'the reader to show the text').catch(() => {});
  const shown = await reader();
  const opened = await ev(() => window.__opened);
  await escape();
  await until(async () => (await reader()) === null, 5000, 'the reader to close').catch(() => {});
  const after = await reader();
  const back = await focused();
  check('pressing a stored note.txt card opens a dialog named note.txt whose lines read the file with numbers 1 and 2, with Copy, Download and Close, nothing downloads, and Escape closes it with the focus back on the card',
    shown?.label === 'note.txt' && JSON.stringify(shown.nums) === '["1","2"]' && JSON.stringify(shown.lines) === '["first line","second line"]' && JSON.stringify(shown.buttons) === '["Copy","Download","Close"]' && shown.focusIn && opened.length === 0 && after === null && back === 'Open note.txt', { shown, opened, after, back });

  // A file that is not UTF-8: a line says so, no lines and no Copy; Download opens it at our route.
  await press(1);
  await until(async () => (await reader())?.why?.includes('UTF-8'), 8000, 'the reader to say it is not UTF-8').catch(() => {});
  const odd = await reader();
  await ev(() => [...document.querySelectorAll('.text-reader button')].find((b) => b.textContent.trim() === 'Download')?.click());
  const saved = await ev(() => window.__opened);
  await escape();
  check('a sent file that is not UTF-8 opens the reader saying so, with Download and Close only and no lines; its Download opens the file at our route in a new tab',
    odd?.label === 'odd.txt' && /not UTF-8/.test(odd.why ?? '') && odd.lines.length === 0 && JSON.stringify(odd.buttons) === '["Download","Close"]' && saved.length === 1 && saved[0][0] === `/api/chat/${session}/attachments/${oddId}?name=odd.txt` && saved[0][2] === 'noopener,noreferrer', { odd, saved });
  const themeBefore = await ev(() => document.documentElement.getAttribute('data-theme'));
  const retryPath = `${session}/${retryId}`;
  try {
    // The first keydown lands on the card. The repeat and release land on the reader's Close button.
    await until(async () => (await reader()) === null && await focused() === 'Open odd.txt', 5000, 'Escape back to odd.txt');
    try {
      await ev(() => {
        const events = [], record = (e) => events.push(e);
        window.__readerHold = { events, record };
        window.addEventListener('keydown', record, true);
        window.addEventListener('keyup', record, true);
        document.querySelector('.turn-attached .file-card[aria-label="Open note.txt"]').focus();
      });
      const onCard = () => ev(() => !document.querySelector('.text-reader') && document.activeElement.matches('.turn-attached .file-card[aria-label="Open note.txt"]'));
      for (const [code, key, windowsVirtualKeyCode, text] of [['Enter', 'Enter', 13, '\r'], ['Space', ' ', 32, ' ']]) {
        const down = (autoRepeat = false) => page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode, text, autoRepeat });
        const up = () => page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode });
        for (const held of [false, true]) {
          precondition(`${code} starts on the note.txt card with no reader`, await onCard(), { held });
          try {
            await down();
            await until(async () => {
              const r = await reader();
              return r?.label === 'note.txt' && r.closeFocused && r.lines[0] === 'first line';
            }, 15000, `${code} to open note.txt and focus Close`);
            if (held) {
              const ready = await ev(() => {
                const hold = window.__readerHold;
                hold.events.length = 0;
                hold.close = document.querySelector('.text-reader button[aria-label="Close"]');
                return !!hold.close && hold.close === document.activeElement;
              });
              precondition(`${code} repeats on Close`, ready, {});
              await down(true);
            }
          } finally {
            await up();
          }
          if (held) {
            const seen = await ev(() => {
              const { close, events } = window.__readerHold;
              return {
                same: close.isConnected && document.activeElement === close,
                prevented: events[0]?.defaultPrevented,
                keys: events.map((e) => [e.type, e.code, e.repeat, e.target === close]),
              };
            });
            check(`holding ${code} on note.txt keeps the same reader open through release`,
              seen.same && seen.prevented && JSON.stringify(seen.keys) === JSON.stringify([['keydown', code, true, true], ['keyup', code, false, true]]), seen);
            if (!seen.same) continue; // Already red. Never send a fresh press to the card in place of Close.
          }
          const before = await reader();
          precondition(`a fresh ${code} starts on Close in note.txt`, before?.label === 'note.txt' && before.closeFocused, { before });
          try { await down(); } finally { await up(); }
          await until(onCard, 5000, `a fresh ${code} to close note.txt and focus its card`);
          check(`a new ${code} after a ${held ? 'hold' : 'tap'} closes the reader and returns focus to note.txt`, await onCard(), { held });
        }
      }
    } finally {
      await ev(() => {
        const hold = window.__readerHold;
        if (hold) {
          window.removeEventListener('keydown', hold.record, true);
          window.removeEventListener('keyup', hold.record, true);
          delete window.__readerHold;
        }
        document.querySelector('.text-reader [aria-label="Close"]')?.click();
        document.querySelector('.turn-attached .file-card[aria-label="Open odd.txt"]').focus();
      });
    }
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 0, mobile: false });
    // The route keeps a file's bytes a year (immutable), so once retry.txt has loaded, the next round
    // would read it from the browser's cache and never meet the stand-in's failure. setCacheDisabled
    // has no effect until the Network domain is enabled.
    await page.send('Network.enable');
    await page.send('Network.setCacheDisabled', { cacheDisabled: true });
    for (const theme of ['dark', 'light']) {
      await ev((theme) => document.documentElement.setAttribute('data-theme', theme), theme);
      stub.pictures.set(retryPath, { status: 503 });
      await openRetryFile();
      await until(async () => /could not be loaded/.test((await reader())?.why ?? ''), 8000, 'the preview error').catch(() => {});
      const failed = await reader();
      await key('Tab');
      const action = await ev(() => {
        const button = document.activeElement;
        const r = button.getBoundingClientRect();
        const outline = getComputedStyle(button);
        return {
          retry: button.matches('.reader-retry') && button.textContent.trim() === 'Try again',
          fits: r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
          focus: outline.outlineStyle !== 'none' && parseFloat(outline.outlineWidth) >= 2,
        };
      });
      check(`at 390px in ${theme} mode the preview error offers a visible, keyboard-focused Try again button`,
        failed?.label === 'retry.txt' && failed.lines.length === 0 && failed.buttons.includes('Try again') && action.retry && action.fits && action.focus, { failed, action });

      await ev(() => { window.__retryReader = document.querySelector('[role="dialog"].text-reader'); });
      const response = Promise.withResolvers();
      let requested = false;
      stub.pictures.set(retryPath, {
        data: RECOVERED.toString('base64'),
        media_type: 'text/plain',
        wait: () => { requested = true; return response.promise; },
      });
      let during;
      try {
        await key('Enter');
        await until(async () => requested && (await reader())?.why === 'Loading', 8000, 'the retry to start loading').catch(() => {});
        during = await reader();
        check(`in ${theme} mode pressing Enter on Try again starts a request and keeps focus on Close in the same dialog while loading`,
          requested && during?.sameDialog && during.why === 'Loading' && during.lines.length === 0 && !during.buttons.includes('Try again') && during.closeFocused, { requested, during });
      } finally {
        response.resolve();
      }
      await until(async () => (await reader())?.lines[0] === RECOVERED.toString(), 8000, 'the recovered preview').catch(() => {});
      const recovered = await reader();
      await escape();
      const back = await focused();
      check(`in ${theme} mode the retry reads the file in the same dialog with focus still on Close, and Escape returns it to the card`,
        recovered?.sameDialog && recovered.label === 'retry.txt' && recovered.lines[0] === RECOVERED.toString() && recovered.why === null && recovered.closeFocused && back === 'Open retry.txt', { recovered, back });
    }
    for (const status of [401, 403]) {
      stub.pictures.set(retryPath, { status });
      await openRetryFile();
      await until(async () => {
        const state = await reader();
        return state?.why && state.why !== 'Loading';
      }, 8000, 'the refused preview').catch(() => {});
      const denied = await reader();
      check(`when Barkpark answers ${status}, the reader says you don’t have access to the file and offers no retry`,
        denied?.label === 'retry.txt' && denied.why === 'You don’t have access to this file' && denied.lines.length === 0 && !denied.buttons.includes('Try again'), { denied });
      await escape();
    }
  } finally {
    await ev(() => { window.open = window.__readerOpen; delete window.__readerOpen; delete window.__opened; delete window.__retryReader; });
    await ev((theme) => theme === null ? document.documentElement.removeAttribute('data-theme') : document.documentElement.setAttribute('data-theme', theme), themeBefore);
    await page.send('Emulation.clearDeviceMetricsOverride');
    await page.send('Network.setCacheDisabled', { cacheDisabled: false });
    await page.send('Network.disable');
    stub.rows = [];
    for (const id of [noteId, oddId, retryId]) stub.pictures.delete(`${session}/${id}`);
  }

  // With no suffix the card opens the reader. Both PDFs must stop there, even one made entirely of ASCII.
  const pdf = (comment = '') => Buffer.from(`%PDF-1.4\n${comment}1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n`, 'latin1');
  const { rows, pictures } = stub;
  try {
    stub.pictures = new Map(pictures);
    const attachments = [['invoice', pdf('%\xff\n')], ['plain', pdf()], ['notes', NOTE]].map(([name, bytes]) => {
      const id = sha(bytes), media_type = name === 'notes' ? 'text/plain' : 'application/pdf';
      stub.pictures.set(`${session}/${id}`, { data: bytes.toString('base64'), media_type });
      return { ...ref(id, bytes, name), media_type };
    });
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'files without suffixes', attachments }];
    await open(`${base}/`);
    await until(async () => (await cards()).length === 3, 30000, 'three cards without suffixes');
    for (const { name, id } of attachments) {
      await ev((name) => document.querySelector(`.turn-attached .file-card[aria-label="Open ${name}"]`).click(), name);
      let state;
      await until(async () => {
        state = await reader();
        return state?.label === name && (state.lines.length || (state.why && state.why !== 'Loading'));
      }, 15000, `the reader to finish loading ${name}`);
      if (name === 'notes') {
        check('notes without a suffix still shows both numbered lines of text',
          JSON.stringify(state.lines) === '["first line","second line"]' && JSON.stringify(state.nums) === '["1","2"]', { state });
      } else {
        check(`${name} is identified as a PDF, with no lines and only Download and Close`,
          state.why === 'This is a PDF, so it cannot be shown here' && !state.lines.length && !state.nums.length &&
          JSON.stringify(state.buttons) === '["Download","Close"]', { state });
        const tabs = await ev(() => {
          const original = window.open, tabs = [];
          try {
            window.open = (...args) => { tabs.push(args); return null; };
            [...document.querySelectorAll('.text-reader button')].find((b) => b.textContent.trim() === 'Download')?.click();
            return tabs;
          } finally {
            window.open = original;
          }
        });
        check(`Download opens ${name} once at its own attachment route`,
          tabs.length === 1 && tabs[0][0] === `/api/chat/${session}/attachments/${id}?name=${name}` &&
          tabs[0][1] === '_blank' && tabs[0][2] === 'noopener,noreferrer', { tabs });
      }
      await ev(() => document.querySelector('.text-reader [aria-label="Close"]').click());
      await until(async () => (await reader()) === null, 5000, `the reader to close ${name}`);
    }
  } finally {
    stub.rows = rows;
    stub.pictures = pictures;
    await ev(() => document.querySelector('.text-reader [aria-label="Close"]')?.click());
  }
}
