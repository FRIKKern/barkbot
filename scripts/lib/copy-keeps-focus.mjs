// Two copies on a page without the clipboard API (a phone at a plain http address), where chat/share.ts
// copyText falls back to a hidden textarea and the copy command, and the textarea takes the focus:
// a code block's Copy (CodeBlock.tsx, through overlays/copied.ts useCopy) keeps the focus on itself and
// its status reads Copied, or Could not copy when the copy command refuses too. The rail tile menu's
// Copy link to this bot (TileMenu.tsx) leaves the focus on the tile and says Copied. Before, the focus fell to the
// page and a refused code copy said nothing. Control: with the clipboard API both copy and say Copied.
// A clipboard that answers late, after the focus moved to Prompt, leaves the focus in Prompt (before: useCopy pulled it back to Copy).
// Run on the live page with `first` open (its `session`) and `second` on the rail (behaviour.mjs, after tile-menu).
const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';
const COPY = '.bubble[data-role="assistant"] button[aria-label="Copy code"]';
const CODE = 'npm run host';

export async function copyKeepsFocus({ check, precondition, ev, open, base, until, wait, page, key, stub, first, second }) {
  const rows = stub.rowsBy.get(first.session);
  stub.rowsBy.set(first.session, [
    { seq: 1, role: 'user', source_markdown: 'how do I start it' },
    { seq: 2, role: 'assistant', source_markdown: ['Run:', '', '```', CODE, '```'].join('\n') },
  ]);
  // mode 'none': no clipboard API; 'ok': writeText records. The copy command records the textarea's text and answers ok.
  const clip = (mode, ok) => ev(([mode, ok]) => {
    window.__copied = [];
    window.__exec = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: mode === 'none' ? undefined : { writeText: async (t) => { window.__copied.push(t); } },
    });
    document.execCommand = (cmd) => {
      if (cmd !== 'copy') return false;
      window.__exec.push([...document.querySelectorAll('body > textarea[readonly]')].pop()?.value ?? null);
      return ok;
    };
  }, [mode, ok]);
  const read = () => ev(([c, sel]) => {
    const b = document.querySelector(c);
    const status = b?.closest('.code-box')?.querySelector('.code-status[role="status"][aria-live="polite"]');
    const f = document.activeElement;
    const tiles = [...document.querySelectorAll(sel)];
    return {
      word: status?.textContent ?? null,
      label: b?.textContent ?? null,
      focusRing: !!b && b.matches(':focus-visible') && getComputedStyle(b).outlineStyle === 'solid' && parseFloat(getComputedStyle(b).outlineWidth) >= 2,
      onCopy: !!b && f === b,
      tile: tiles.includes(f) ? f.getAttribute('aria-label')?.split(', ')[0] ?? null : null,
      at: f?.getAttribute('aria-label') ?? f?.tagName ?? null,
      menus: document.querySelectorAll('[role=menu]').length,
      said: [...document.querySelectorAll('.rail [role=status]')].map((s) => s.textContent).filter(Boolean),
      copied: window.__copied,
      exec: window.__exec,
      left: document.querySelectorAll('body > textarea[readonly]').length,
      clipboard: typeof navigator.clipboard,
      origin: location.origin,
    };
  }, [COPY, TILES]);

  await open(`${base}/?bot=${first.id}`);
  const shown = () => ev((c) => !!document.querySelector(c), COPY);
  await until(shown, 30000, 'the stored reply and its code Copy').catch(() => {});
  precondition(`the live page shows ${first.name}'s reply with a code block and its Copy`, await shown(), {});

  // A code block's Copy, by Enter.
  const press = async (word) => {
    await ev((c) => document.querySelector(c)?.focus(), COPY);
    await key('Enter');
    await until(async () => (await read()).word === word, 3000, word).catch(() => {});
    await wait(100);
    return read();
  };
  await clip('none', true);
  const code = await press('Copied');
  check("with navigator.clipboard removed, Enter on a code block's Copy copies its text through the copy command, leaves the focus on that button and it reads Copied",
    code.clipboard === 'undefined' && JSON.stringify(code.exec) === JSON.stringify([CODE]) && code.onCopy && code.focusRing && code.label === 'Copy' && code.word === 'Copied' && code.left === 0, code);
  await wait(2200);
  await clip('none', false);
  const codeNo = await press('Could not copy');
  check("with execCommand('copy') refusing too, the code block's Copy reads Could not copy, the focus still on it",
    JSON.stringify(codeNo.exec) === JSON.stringify([CODE]) && codeNo.word === 'Could not copy' && codeNo.label === 'Copy' && codeNo.onCopy && codeNo.left === 0, codeNo);
  await wait(2200);
  await clip('ok', true);
  const codeYes = await press('Copied');
  check("control: with the clipboard API, the code block's Copy puts its text on the clipboard (not through the copy command) and reads Copied, the focus on it",
    JSON.stringify(codeYes.copied) === JSON.stringify([CODE]) && codeYes.exec.length === 0 && codeYes.word === 'Copied' && codeYes.label === 'Copy' && codeYes.onCopy, codeYes);

  // The rail tile menu's Copy link to this bot: a right-click on the second bot's tile, Down twice, Enter.
  const tileAt = () => ev(([sel, n]) => {
    const t = [...document.querySelectorAll(sel)].find((x) => x.getAttribute('aria-label').split(', ')[0] === n);
    if (!t) return null;
    t.scrollIntoView({ block: 'nearest' });
    const r = t.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  }, [TILES, second.name]);
  const link = async (mode) => {
    await clip(mode, true);
    const at = await tileAt();
    if (at) {
      const m = { x: at[0], y: at[1], button: 'right', clickCount: 1 };
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] });
      await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...m });
      await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...m });
    }
    await until(async () => (await read()).menus === 1, 3000, 'the tile menu').catch(() => {});
    const row = await ev(() => document.activeElement?.getAttribute('role') === 'menuitem');
    await key('ArrowDown'); await key('ArrowDown'); await wait(100);
    const on = await ev(() => document.activeElement?.textContent.trim() ?? null);
    await key('Enter');
    await until(async () => { const r = await read(); return r.copied.length + r.exec.length > 0 && r.said.includes('Copied'); }, 3000, 'the copied link').catch(() => {});
    await wait(200);
    return { ...(await read()), row, on };
  };
  const want = await ev((id) => `${location.origin}/?bot=${id}`, second.id);
  const bare = await link('none');
  check(`with navigator.clipboard removed, the rail menu's Copy link to this bot copies ${second.name}'s address through the copy command, says Copied and leaves the focus on ${second.name}'s tile`,
    bare.row && bare.on === 'Copy link to this bot' && JSON.stringify(bare.exec) === JSON.stringify([want]) && bare.said.includes('Copied') && bare.menus === 0 && bare.tile === second.name && bare.left === 0, { bare, want });
  await wait(1700);
  const api = await link('ok');
  check(`control: with the clipboard API, Copy link to this bot puts ${second.name}'s address on the clipboard (not through the copy command), says Copied and leaves the focus on the tile`,
    JSON.stringify(api.copied) === JSON.stringify([want]) && api.exec.length === 0 && api.said.includes('Copied') && api.tile === second.name, { api, want });

  // A late clipboard: writeText waits until the test lets it go, then refuses, so the copy command copies. In
  // between the focus moves to Prompt, as a Tab or a click would; when the answer comes it stays there.
  await ev(() => {
    window.__copied = [];
    window.__exec = [];
    window.__refuse = undefined;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => new Promise((_, no) => { window.__refuse = () => no(new DOMException('Document is not focused.', 'NotAllowedError')); }) },
    });
    document.execCommand = (cmd) => {
      if (cmd !== 'copy') return false;
      window.__exec.push([...document.querySelectorAll('body > textarea[readonly]')].pop()?.value ?? null);
      return true;
    };
  });
  await ev((c) => document.querySelector(c)?.focus(), COPY);
  await key('Enter');
  await until(() => ev(() => typeof window.__refuse === 'function'), 3000, 'the clipboard asked').catch(() => {});
  const asked = await ev(() => typeof window.__refuse === 'function' && document.querySelector('.prompt') !== null);
  precondition('the code block\'s Copy asked the slow clipboard, and Prompt is on the page', asked, {});
  await ev(() => document.querySelector('.prompt')?.focus());
  await ev(() => window.__refuse?.());
  await until(async () => (await read()).word === 'Copied', 3000, 'Copied').catch(() => {});
  await wait(100);
  const late = { ...(await read()), inPrompt: await ev(() => document.activeElement?.matches('.prompt') ?? false) };
  check("a clipboard that refuses late, after the focus moved to Prompt: the copy command copies the code, Copy's status reads Copied, and the focus stays in Prompt (before: it was pulled back to Copy)",
    JSON.stringify(late.exec) === JSON.stringify([CODE]) && late.word === 'Copied' && late.inPrompt && !late.onCopy && late.left === 0, late);
  await ev(() => { delete window.__refuse; });

  await ev(() => document.activeElement?.blur?.());
  stub.rowsBy.set(first.session, rows);
}
