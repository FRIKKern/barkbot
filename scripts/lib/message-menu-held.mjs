// app/src/components/TileMenu.tsx: the first Enter belongs to More even after focus moves to Copy or Download.
// Count the calls at their synchronous boundary, before the clipboard promise or a download can finish.
import { conversation, REPLY } from './message-actions.mjs';

const keys = {
  Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 },
  Space: { key: ' ', code: 'Space', windowsVirtualKeyCode: 32 },
  Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 },
};

export async function messageMenuHeld({ check, precondition, ev, open, base, until, stub, page, session }) {
  const down = (code, autoRepeat = false) => page.send('Input.dispatchKeyEvent', {
    type: 'keyDown', ...keys[code], autoRepeat, text: code === 'Enter' ? '\r' : code === 'Space' ? ' ' : '',
  });
  const press = async (code, whileDown) => {
    try {
      await down(code);
      if (whileDown) await whileDown();
    } finally {
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...keys[code] });
    }
  };
  const read = () => ev(() => window.__menuHeld.read());
  const close = async () => {
    if (await ev(() => !!document.querySelector('.msg-menu'))) await press('Escape');
    await until(() => ev(() => !document.querySelector('.msg-menu, .msg-action[aria-expanded=true]')), 10000, 'More to close');
  };
  const run = async (selector, label, expected, code, hold) => {
    await close();
    await ev((q) => window.__menuHeld.start(q), selector);
    const before = await read();
    precondition('More has focus with no menu, actions or repeats', before.back && !before.picks.length && !before.repeats.length, before);
    const ready = () => until(async () => (await read()).first === label, 10000, label + ' focused in More');
    const repeat = async () => {
      const from = await read();
      precondition('no repeats yet and only the intended pick so far', !from.repeats.length
        && (hold === 'open' ? from.first === label && !from.picks.length : from.back && from.picks.length === 1 && from.picks[0] === expected), from);
      await down(code, true);
      await down(code, true);
    };
    if (hold === 'open') {
      let held;
      await press(code, async () => {
        // Space alone opens on release. For a Space already down when focus moves, open with Enter.
        if (code === 'Space') await press('Enter');
        await ready();
        await repeat();
        held = await read();
      });
      const up = await read();
      const kept = held.first === label && up.first === label && !held.picks.length && !up.picks.length && held.released !== code && up.released === code
        && held.repeats.length === 2 && held.repeats.every(r => r.code === code && r.first && r.prevented && !r.escaped);
      check('held ' + code + ' leaves ' + label + ' focused, takes both repeats and picks nothing', kept, { held, up });
      if (!kept) return; // On a red, never send a fresh press to a different target.
    } else {
      await press('Enter');
      await ready();
    }
    const start = await read();
    precondition('no action before the fresh ' + code + ' on ' + label, start.first === label && !start.picks.length, start);
    await press(code, async () => {
      await until(async () => { const s = await read(); return s.back && s.picks.length; }, 10000, label + ' to act and return focus to More');
      if (hold === 'pick') await repeat();
    });
    const end = await read();
    const once = end.picks.length === 1 && end.picks[0] === expected;
    if (hold === 'pick') {
      // More can open again on a native Enter repeat. The next repeat must never pick again.
      check('holding Enter on ' + label + ' acts just once', once && end.repeats.length === 2 && end.repeats[0].more
        && end.repeats.every(r => r.code === code && (r.more || r.first)), end);
    } else {
      check((hold ? 'after release, a new ' : 'control: a single ') + code + ' picks ' + label + ' once and returns to More', once && end.back, end);
    }
  };

  const { rows, pictures } = stub;
  try {
    stub.pictures = new Map(pictures);
    conversation(stub, session);
    stub.rows = stub.rows.filter(r => r.seq === 3 || r.seq === 4);
    await open(`${base}/`);
    const message = '[data-key="seq-3"] .msg-action[data-act=more]';
    const picture = '[data-key="seq-4"] [data-picture="0"] .msg-action[data-act=more]';
    await until(() => ev((m, p) => !!document.querySelector(m) && !!document.querySelector(p)?.closest('.tile').querySelector('img')?.naturalWidth, message, picture), 30000, 'the reply and the loaded red picture');
    precondition('no previous menu observer', await ev(() => !('__menuHeld' in window)), {});
    try {
      const src = await ev((q) => {
        const prior = document.activeElement, proto = HTMLAnchorElement.prototype;
        const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard'), click = Object.getOwnPropertyDescriptor(proto, 'click');
        const events = new AbortController(), escaped = new Set(), repeats = [], picks = [];
        let more, released;
        const first = () => document.querySelector('.msg-menu [role=menuitem]');
        window.__menuHeld = {
          start(selector) {
            picks.length = repeats.length = 0;
            escaped.clear();
            released = null;
            more = document.querySelector(selector);
            more.focus({ preventScroll: true });
          },
          read: () => ({
            first: more.getAttribute('aria-expanded') === 'true' && document.activeElement === first() ? first().textContent.trim() : null,
            back: document.activeElement === more && !more.hasAttribute('aria-expanded') && !document.querySelector('.msg-menu'),
            picks, released, repeats: repeats.map(({ e, first }) => ({ code: e.code, first, more: e.target === more, prevented: e.defaultPrevented, escaped: escaped.has(e) })),
          }),
          restore() {
            events.abort();
            if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard); else delete navigator.clipboard;
            if (click) Object.defineProperty(proto, 'click', click); else delete proto.click;
            delete window.__menuHeld;
            if (prior === document.body) document.activeElement?.blur(); else prior?.focus({ preventScroll: true });
          },
        };
        window.addEventListener('keydown', e => { if (e.repeat) repeats.push({ e, first: e.target === first() }); }, { capture: true, signal: events.signal });
        window.addEventListener('keydown', e => { if (e.repeat) escaped.add(e); }, { signal: events.signal });
        window.addEventListener('keyup', e => { released = e.code; }, { capture: true, signal: events.signal });
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { picks.push(text); } } });
        proto.click = function () { picks.push(this.download + ' ' + this.href); };
        return document.querySelector(q).closest('.tile').querySelector('img').src;
      }, picture);
      for (const [selector, label, expected] of [[message, 'Copy', REPLY], [picture, 'Download', 'red.png ' + src]]) {
        await run(selector, label, expected, 'Enter');
        await run(selector, label, expected, 'Enter', 'open');
        await run(selector, label, expected, 'Enter', 'pick');
      }
      await run(message, 'Copy', REPLY, 'Space');
      await run(message, 'Copy', REPLY, 'Space', 'open');
    } finally {
      try { await close(); } finally { await ev(() => window.__menuHeld?.restore()); }
    }
  } finally {
    stub.rows = rows;
    stub.pictures = pictures;
  }
}
