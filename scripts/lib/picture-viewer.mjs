// The picture viewer (A2, task-a58919378f43975d): a press on a message's picture tile opens our
// viewer at that picture, never a new tab; the +3 tile opens the third (oracle-picture-viewer-rest:
// "3 / 5"); the strip reaches the fourth and fifth; Download saves the picture by our route under
// its name; Escape and Back to chat close it and give focus back to the tile.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after openFiles): a stored row
// with five pictures, each named as it was sent.
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { drawingRow } from './markup-full.mjs';

const NAMES = ['one.png', 'two.png', 'three.png', 'four.png', 'five.png'];

// Both bots have the same picture. Only Ada has been sent words from its viewer.
export async function pictureHistory({ check, precondition, ev, open, base, until, key, stub, click, page, setUpPair, tileOf, ADA, BEA, SA, SB }) {
  const saved = { prefs: stub.prefs, sessions: stub.sessions, rows: stub.rows, rowsBy: stub.rowsBy, fleet: stub.fleet, stateBy: stub.stateBy, pictures: stub.pictures, sent: stub.sent, to: stub.to };
  const words = 'Crop the map for Ada';
  const closed = () => until(() => ev(() => !document.querySelector('.viewer')), 10000, 'back in the conversation');
  const box = () => ev(() => document.querySelector('.viewer .prompt:focus')?.innerText ?? null);
  const show = async (bot, session) => {
    await until(() => ev((id) => document.querySelector('.convo > .composer-wrap:not(.composer-opening) .prompt')?.dataset.bot === id &&
      !!document.querySelector('.turn-attached .picture-tiles .tile-open'), bot), 30000, 'the selected bot and its picture');
    await ev(() => document.querySelector('.turn-attached .picture-tiles .tile-open').click());
    const src = `/api/chat/${session}/attachments/${stub.rowsBy.get(session)[0].attachments[0].id}`;
    await until(() => ev((url) => {
      const img = document.querySelector('.viewer-stage img');
      return img?.getAttribute('src') === url && img.naturalWidth > 0 && !!document.querySelector('.viewer .prompt:focus');
    }, src), 10000, 'the selected conversation’s picture and focused box');
    const before = await box();
    precondition('the focused picture box starts empty', before === '', { bot, before });
  };
  const pick = async (name) => {
    const at = await tileOf(name);
    precondition(`${name} is in the rail`, !!at, { at });
    await click(...at);
  };
  try {
    Object.assign(stub, { prefs: new Map(), rowsBy: new Map(), stateBy: new Map(), pictures: new Map(), sent: [], to: [] });
    setUpPair();
    stub.rowsBy.set(SA, [await drawingRow(ev, stub, SA)]);
    stub.rowsBy.set(SB, [await drawingRow(ev, stub, SB)]);
    await open(`${base}/?bot=${ADA}`);
    const origin = await ev(() => performance.timeOrigin);
    await show(ADA, SA);
    await page.send('Input.insertText', { text: words });
    precondition('Ada’s picture box holds the words and nothing has gone yet', await box() === words && !stub.sent.length && !stub.to.length, { sent: stub.sent });
    await key('Enter');
    await until(() => stub.sent.length > 0, 15000, 'the viewer send');
    await closed();
    const sent = stub.sent[0];
    precondition('the words went once with Ada’s picture to Ada', stub.sent.length === 1 && stub.to[0] === SA && sent.content === words &&
      sent.attachments?.length === 1 && sent.attachments[0].id === stub.rowsBy.get(SA)[0].attachments[0].id && sent.attachments[0].name === 'plan.png', { sent, to: stub.to });

    const recall = async (bot, session) => {
      await show(bot, session);
      precondition('still on the page where Ada was sent the picture', await ev(() => performance.timeOrigin) === origin, { bot });
      // Read at keyup, after Composer handles keydown. A missed press cannot count as an empty box.
      await ev(() => {
        const b = document.querySelector('.viewer .prompt:focus');
        b.addEventListener('keyup', (e) => { if (e.key === 'ArrowUp') b.__afterUp = b.innerText; }, { once: true });
      });
      await key('ArrowUp');
      const text = await ev(() => document.querySelector('.viewer .prompt:focus')?.__afterUp ?? null);
      // Walk past the newest so closing does not move a recalled draft to the ordinary box.
      await key('ArrowDown');
      precondition('Down leaves the focused box empty', await box() === '', { bot, text });
      await key('Escape');
      await closed();
      return text;
    };
    const first = await recall(ADA, SA);
    check('Up in Ada’s picture box brings back the words just sent', first === words, { first });
    await pick('Bea');
    const bea = await recall(BEA, SB);
    check('Up in Bea’s empty picture box leaves it empty', bea === '', { bea });
    await pick('Ada');
    const back = await recall(ADA, SA);
    check('back at Ada, Up still brings back her words', back === words, { back });
  } finally {
    Object.assign(stub, saved);
    await ev(() => document.querySelector('.viewer [aria-label="Back to chat"]')?.click());
  }
}

// Only the post can supply a name. An older message with the very same bytes has none.
export async function replayPicture({ check, stub, ev, reload, until, page }, post, session, name) {
  const requireState = (ok, what) => { if (!ok) throw new Error(what); };
  requireState(post?.attachments?.length === 1 && post.content && name, 'Expected one posted picture with words');
  const ref = post.attachments[0], id = typeof ref === 'string' ? ref : ref.id;
  const file = stub.pictures.get(`${session}/${id}`), route = `/api/chat/${session}/attachments/${id}`;
  requireState(file?.media_type === 'image/png' && file.data && !stub.rowsBy.has(session), 'Expected this conversation to hold the posted PNG');
  const old = { id, media_type: file.media_type, byte_size: Buffer.from(file.data, 'base64').length };
  const before = stub.rows, origin = await ev(() => performance.timeOrigin);
  const names = () => ev(() => [...document.querySelectorAll('aside.details .library-name')].map((e) => e.textContent));
  await until(() => ev(() => !document.querySelector('.viewer, .bubble[data-sending]')), 15000, 'the live send to finish');
  try {
    stub.rows = [
      { seq: 1, role: 'user', source_markdown: 'before names', attachments: [old] },
      { seq: 2, role: 'user', source_markdown: post.content, attachments: [typeof ref === 'string' ? old : { ...old, name: ref.name }] },
    ];
    await reload();
    await until(() => ev((was, words) => performance.timeOrigin !== was && !!document.querySelector('.share[data-stored=known]') &&
      [...document.querySelectorAll('.bubble-user .bubble-text')].map((e) => e.textContent).join('|') === 'before names|' + words, origin, post.content), 30000, 'both stored rows on a fresh page');
    const shared = await ev(async () => {
      const button = document.querySelector('.share[data-stored=known]');
      if (!button || button.disabled || typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches) throw new Error('Expected desktop Share');
      const was = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
      let timer;
      try {
        return await new Promise((resolve, reject) => {
          Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => resolve(text) } });
          timer = setTimeout(() => reject(new Error('Share did not copy')), 10000);
          button.click();
        });
      } finally {
        clearTimeout(timer);
        if (was) Object.defineProperty(navigator, 'clipboard', was); else delete navigator.clipboard;
      }
    });
    check('an older picture without a name still shares as picture (control)', shared.includes('[picture]\nbefore names'), { shared });
    check('Share keeps the sent name after reload', shared.includes(`[${name}]\n${post.content}`), { shared });
    await ev(() => {
      const tab = [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library');
      if (!tab || tab.closest('[inert]')) throw new Error('Expected the Library tab');
      if (tab.getAttribute('aria-selected') !== 'true') tab.click();
    });
    await until(async () => (await names()).length === 2, 10000, 'both pictures in the Library');
    const listed = await names();
    check('the older copy is still image in Library (control)', listed.length === 2 && listed[1] === 'image', { listed });
    check('Library lists the posted name first', listed[0] === name, { listed });
    await ev(() => {
      const search = document.querySelector('aside.details button[aria-label="Search"]');
      if (!search || document.querySelector('.lib-search-field')) throw new Error('Expected a closed search');
      search.click();
    });
    await until(() => ev(() => document.activeElement.matches('.lib-search-field') && !document.activeElement.value), 10000, 'empty Library search with focus');
    await page.send('Input.insertText', { text: name });
    await until(() => ev((n) => document.querySelector('.lib-search-field')?.value === n &&
      (document.querySelectorAll('.library-item').length === 1 || document.querySelector('.library-empty p')?.textContent === `No matches for “${n}”`), name), 10000, 'the result of searching for the full name');
    const matches = await names();
    check('only the named picture matches its full name', matches.length === 1 && matches[0] === name, { matches, name });
    requireState(matches.length === 1 && matches[0] === name, 'Expected the one posted picture to open');
    await ev(() => {
      const item = document.querySelector('.library-item:enabled');
      if (!item || document.querySelectorAll('.library-item').length !== 1 || document.querySelector('.viewer')) throw new Error('Expected a picture to open from search');
      item.click();
    });
    await until(() => ev((url) => {
      const img = document.querySelector('.viewer-stage img');
      return img?.getAttribute('src') === url && img.naturalWidth > 0;
    }, route), 10000, 'the stored picture in the viewer');
    const viewed = await ev(() => {
      const button = document.querySelector('.viewer [aria-label="Download media"]'), title = document.querySelector('#viewer-name')?.textContent;
      if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true' || !title) throw new Error('Expected a picture ready to download');
      const proto = HTMLAnchorElement.prototype, was = Object.getOwnPropertyDescriptor(proto, 'click'), saved = [];
      try {
        proto.click = function () { saved.push([this.getAttribute('href'), this.download]); };
        button.click();
        return { title, saved };
      } finally { if (was) Object.defineProperty(proto, 'click', was); else delete proto.click; }
    });
    check('the Library search result opens and downloads under its posted name after reload',
      viewed.title === name && JSON.stringify(viewed.saved) === JSON.stringify([[route, name]]), viewed);

    // Leave words under each copy. The two pictures have the same id but only one has a name.
    const removeDraft = async (label) => {
      const words = `draft about ${label}`, sent = stub.sent.length;
      await until(() => ev((title, url) => document.querySelector('#viewer-name')?.textContent === title &&
        document.querySelector('.viewer-stage img')?.alt === title && document.querySelector('.viewer-stage img').getAttribute('src') === url &&
        document.activeElement.matches('.viewer .prompt') && !document.activeElement.innerText.trim(), label, route), 10000, 'a fresh viewer prompt for ' + label);
      requireState(await ev(() => !document.querySelector('.composer-undo, .composer-attachments') &&
        document.querySelector('.convo > .composer-wrap .prompt').innerText.trim() === ''), 'Expected an empty main box before the draft');
      try {
        await page.send('Input.insertText', { text: words });
        await ev((text) => {
          if (document.querySelector('.viewer .prompt').innerText.trim() !== text || document.querySelector('.attach-pic')) throw new Error('Expected only the new viewer draft');
          document.querySelector('.viewer [aria-label="Back to chat"]').click();
        }, words);
        await until(() => ev((text) => !document.querySelector('.viewer') && document.querySelector('.convo > .composer-wrap .prompt').innerText.trim() === text &&
          document.querySelectorAll('.attach-pic').length === 1, words), 10000, 'the draft and its picture in the main box');
        const status = await ev(async (title) => {
          const tile = document.querySelector('.attach-pic'), remove = tile.querySelector('.attach-pic-remove');
          if (document.querySelector('.composer-undo') || tile.getAttribute('aria-label') !== title ||
              tile.querySelector('.attach-pic-open').getAttribute('aria-description') !== title ||
              remove.getAttribute('aria-label') !== 'Remove ' + title) throw new Error('Expected one labelled picture and no previous Undo');
          let observer, timer;
          try {
            return await new Promise((resolve, reject) => {
              observer = new MutationObserver(() => {
                const line = document.querySelector('.composer-undo [role=status]');
                if (line && !document.querySelector('.attach-pic')) resolve({ text: line.textContent, visible: line.querySelector('span')?.textContent });
              });
              observer.observe(tile.closest('.composer-wrap'), { childList: true, subtree: true });
              timer = setTimeout(() => reject(new Error('No new Remove notice')), 10000);
              remove.click();
            });
          } finally { observer?.disconnect(); clearTimeout(timer); }
        }, label);
        check(`Remove says Removed ${label} with Undo after closing the viewer`, status.visible === label &&
          status.text === `Removed ${label} Undo` && stub.sent.length === sent, status);
      } finally {
        await ev((text) => {
          for (const p of document.querySelectorAll('.prompt')) if (p.innerText.trim() === text) {
            p.replaceChildren();
            p.dispatchEvent(new InputEvent('input', { bubbles: true }));
          }
          document.querySelector('.convo .attach-pic-remove')?.click();
        }, words);
      }
    };
    await removeDraft(name);
    const was = await ev(() => performance.timeOrigin);
    await reload();
    await until(() => ev((oldPage) => performance.timeOrigin !== oldPage && !!document.querySelector('.share[data-stored=known]') &&
      document.querySelectorAll('.turn-attached .tile-open').length === 2 && !document.querySelector('.viewer, .composer-undo'), was), 30000, 'both copies again without an old notice');
    await ev(() => {
      const tile = document.querySelector('.turn-attached .tile-open');
      if (tile.closest('.turn').nextElementSibling.querySelector('.bubble-text').textContent !== 'before names') throw new Error('Expected the older row first');
      tile.click();
    });
    await removeDraft('image');
  } finally {
    stub.rows = before;
    await reload();
  }
}

export async function pictureViewer(rule) {
  const {stub, ev, session} = rule, rows = stub.rows;
  const ids = NAMES.map((n) => createHash('sha256').update(`viewer ${n}`).digest('hex'));
  const previous = ids.map((id) => stub.pictures.get(`${session}/${id}`));
  try {
    await viewerChecks(rule, ids);
  } finally {
    stub.rows = rows;
    ids.forEach((id, i) => {
      const key = `${session}/${id}`;
      if (previous[i]) stub.pictures.set(key, previous[i]); else stub.pictures.delete(key);
    });
    await ev(() => window.__restoreViewer?.());
  }
}

async function viewerChecks({ check, precondition, ev, open, reload, base, until, key, stub, click, session, page }, ids) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  // Five ids for one picture's bytes: the stand-in serves by id, and the viewer tells them apart by id.
  ids.forEach((id) => stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' }));
  const route = (id) => `/api/chat/${session}/attachments/${id}`;
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'five pictures', attachments: ids.map((id, i) => ({ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAMES[i] })) }];
  await open(`${base}/`);
  const tiles = () => ev(() => [...document.querySelectorAll('.turn-attached .picture-tiles .tile-open')].map((t) => { const r = t.getBoundingClientRect(); return { label: t.getAttribute('aria-label'), at: [r.x + r.width / 2, r.y + r.height / 2] }; }));
  await until(async () => (await tiles()).length === 3, 30000, 'the three tiles');
  const t = await tiles();
  precondition('the stored row shows three tiles, the third standing for three more', t.length === 3 && t[2].label === 'Open the remaining 3 images full screen', { t });

  // What is open: the dialog's name (`pill`), line, picture and strip, where focus is, and the main composer.
  const seen = () => ev(() => {
    const d = document.querySelector('[role=dialog].viewer');
    const tile = [...document.querySelectorAll('.turn-attached .picture-tiles .tile-open')].indexOf(document.activeElement);
    const main = document.querySelector('.convo > .composer-wrap');
    if (!d) return { open: false, tile, main: main && getComputedStyle(main).opacity };
    return {
      open: true,
      pill: d.querySelector('#viewer-name')?.textContent,
      line: d.querySelector('.viewer-caption')?.textContent,
      group: d.querySelector('[role=group].viewer-media')?.getAttribute('aria-label'),
      img: d.querySelector('.viewer-stage img')?.getAttribute('src'),
      strip: [...d.querySelectorAll('.viewer-thumb')].map((b) => [b.getAttribute('aria-label'), b.getAttribute('aria-current')]),
      about: d.querySelector('.viewer-compose')?.getAttribute('aria-label'),
      focus: d.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null,
      main: main && getComputedStyle(main).opacity,
      tile,
    };
  });
  const press = async (label) => { const at = await ev((l) => { const b = [...document.querySelectorAll('[role=dialog] button')].find((x) => x.getAttribute('aria-label') === l)?.getBoundingClientRect(); return b ? [b.x + b.width / 2, b.y + b.height / 2] : null; }, label); if (at) await click(...at); return !!at; };
  await ev(() => {
    const open = window.open, proto = HTMLAnchorElement.prototype, click = proto.click;
    const anchor = Object.getOwnPropertyDescriptor(proto, 'click'), input = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'click');
    window.__restoreViewer = () => {
      window.open = open;
      if (anchor) Object.defineProperty(proto, 'click', anchor); else delete proto.click;
      if (input) Object.defineProperty(HTMLInputElement.prototype, 'click', input); else delete HTMLInputElement.prototype.click;
      delete window.__opened; delete window.__saved; delete window.__mainPrompt;
      delete window.__chosen; delete window.__inputClick; delete window.__restoreViewer;
    };
    window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; };
    window.__saved = []; proto.click = function () { window.__saved.push([this.getAttribute('href'), this.download]); if (!this.download) click.call(this); };
  });

  await ev(() => {
    window.__mainPrompt = document.querySelector('.convo > .composer-wrap .prompt');
    window.__mainPrompt.focus();
  });
  await page.send('Input.insertText', { text: 'hidden probe' });
  const probe = () => ev(() => {
    const p = window.__mainPrompt;
    return [p.isConnected, p.getClientRects().length, getComputedStyle(p).visibility, p.textContent, p.innerText];
  });
  const before = await probe();
  const position = () => ev(() => document.querySelector('.convo [role=log]').scrollTop);
  const top = await position();
  await click(...(await tiles())[1].at);
  await until(async () => (await seen()).open, 10000, 'the viewer');
  let v = await seen();
  const opened = await ev(() => window.__opened);
  check('a press on the second tile opens our viewer at the second picture, never a new tab: its name in the bar, "two.png · 2 / 5", our route\'s picture, five in the strip with the second current, the composer about it focused, the main composer hidden (a new tab before)',
    v.open && opened.length === 0 && v.pill === 'two.png' && v.line === 'two.png · 2 / 5' && v.group === 'Media 2 of 5' && v.img === route(ids[1]) && v.strip.length === 5 && v.strip.every(([l, c], i) => l === `View media ${i + 1} of 5` && c === (i === 1 ? 'true' : null)) && v.about === 'Message about “two.png”' && v.focus === 'Prompt' && v.main === '0', { v, opened });
  const behindPicture = await probe();
  const blocked = await ev(() => {
    const p = window.__mainPrompt, r = p.getBoundingClientRect();
    p.focus();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !!p.closest('[inert]') && document.activeElement !== p && !!hit && !hit.closest('.convo');
  });
  precondition('the covered Prompt cannot take focus or a click', blocked, { behindPicture });
  const wasOpen = v.open;
  await press('Download media');
  const saved = await ev(() => window.__saved);
  check('Download saves the picture shown by our route, under its name', saved.length === 1 && saved[0][0] === route(ids[1]) && saved[0][1] === 'two.png', { saved });
  // Modal (task-6d4a57e47671881c): Tab and Shift+Tab never leave it, and the page behind is inert.
  const tab = async (shift) => {
    const m = shift ? 8 : 0;
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: m });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: m });
    await new Promise((ok) => setTimeout(ok, 20));
  };
  const where = () => ev(() => { const a = document.activeElement; return { inside: !!document.querySelector('[role=dialog].viewer')?.contains(a), at: a?.getAttribute('aria-label') ?? a?.className ?? a?.tagName }; });
  const behind = () => ev(() => ['.rail', '.convo', '.details'].map((q) => !!document.querySelector(q)?.closest('[inert]')));
  const walk = [];
  for (const shift of [false, true]) for (let i = 0; i < 20; i++) { await tab(shift); walk.push({ shift, ...(await where()) }); }
  const inertOpen = await behind();
  const reached = new Set(walk.map((w) => w.at));
  check('Tab and Shift+Tab never leave the open viewer: 20 presses each way stay on its own controls and go round them (Back to chat and the strip reached), and the rail, the conversation and the panel behind are inert', walk.every((w) => w.inside) && reached.has('Back to chat') && reached.has('View media 1 of 5') && reached.has('View media 5 of 5') && inertOpen.every(Boolean), { walk, inertOpen });
  // The viewer's composer menu: Escape closes the menu alone.
  const menu = () => ev(() => !!document.querySelector('[role=menu][aria-label="Composer actions"]'));
  await press('Composer actions');
  await until(menu, 10000, 'the composer menu');
  const menuUp = await menu();
  await key('Escape');
  const afterMenu = { menu: await menu(), ...(await seen()) };
  check('Escape with the viewer\'s composer menu open closes only the menu: the viewer stays open with focus in it (control: the menu was up)', menuUp && !afterMenu.menu && afterMenu.open && afterMenu.focus !== null, { menuUp, afterMenu });
  // Attach files with the viewer open opens only the main composer's chooser: the viewer's box
  // cannot send (both file inputs were clicked before). Clicks are counted, the chooser never opens.
  await ev(() => { window.__chosen = []; window.__inputClick = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type === 'file') window.__chosen.push(!this.closest('.viewer')); else window.__inputClick.call(this); }; });
  await press('Composer actions');
  await until(menu, 10000, 'the composer menu');
  const attachAt = await ev(() => { const r = [...document.querySelectorAll('[role=menu][aria-label="Composer actions"] [role=menuitem]')].find((x) => x.textContent.trim() === 'Attach files')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (attachAt) await click(...attachAt);
  await new Promise((ok) => setTimeout(ok, 50));
  const chosen = await ev(() => { HTMLInputElement.prototype.click = window.__inputClick; return window.__chosen; });
  const afterAttach = await seen();
  check('Attach files with the viewer open clicks one file input, the main composer\'s, never the viewer\'s (both were clicked before), and the viewer stays open',
    !!attachAt && chosen.length === 1 && chosen[0] === true && afterAttach.open, { attachAt, chosen, afterAttach });
  // A PNG dropped on the viewer's box and one pasted in its prompt are taken by neither box: the
  // viewer's cannot send (it showed a chip before), and the main composer gains no chip either. The
  // viewer's box says why in its alert line (the picture went silently before); a keystroke clears it.
  const WORDS_ONLY = 'This box sends words about the open picture only';
  const chips = () => ev(() => ({
    viewer: document.querySelectorAll('[role=dialog].viewer .composer-attachments').length,
    alert: document.querySelector('[role=dialog].viewer .composer-refused [role=alert]')?.textContent ?? null,
    main: document.querySelectorAll('.convo > .composer-wrap .composer-attachments > *').length,
  }));
  const chips0 = await chips();
  const given = await ev((b64) => {
    const comp = document.querySelector('[role=dialog].viewer .composer');
    const prompt = document.querySelector('[role=dialog].viewer .prompt');
    if (!comp || !prompt) return null;
    const png = () => { const dt = new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'dropped.png', { type: 'image/png' })); return dt; };
    comp.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: png() }));
    const drop = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: png() });
    comp.dispatchEvent(drop);
    prompt.focus();
    const paste = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: png() });
    prompt.dispatchEvent(paste);
    return { drop: drop.defaultPrevented, files: paste.clipboardData?.files.length };
  }, PNG.toString('base64'));
  await new Promise((ok) => setTimeout(ok, 300));
  const chips1 = await chips();
  check('a PNG dropped on the viewer\'s box and one pasted in its prompt add no chip there and raise the words-only alert line, and the main composer gains no chip (the viewer\'s box showed a chip before; then the picture went silently)',
    !!given && given.files === 1 && chips0.alert === null && chips1.viewer === 0 && chips1.alert === WORDS_ONLY && chips1.main === chips0.main && (await seen()).open, { chips0, given, chips1 });
  await ev(() => document.querySelector('[role=dialog].viewer .prompt')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', bubbles: true, cancelable: true })));
  await new Promise((ok) => setTimeout(ok, 100));
  const chips2 = await chips();
  check('one keystroke in the viewer\'s prompt clears the words-only alert line',
    chips1.alert === WORDS_ONLY && chips2.alert === null && chips2.viewer === 0 && (await seen()).open, { chips1, chips2 });
  // An Escape that ends an input method's word in the viewer's box drops the word only; the plain
  // Escape below closing the viewer is the control.
  const composed = await ev(() => {
    const box = document.querySelector('[role=dialog].viewer .prompt');
    if (!box) return null;
    box.focus();
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', isComposing: true, bubbles: true, cancelable: true }));
    return document.activeElement === box;
  });
  await new Promise((ok) => setTimeout(ok, 50));
  const afterComposing = await seen();
  check('an Escape that ends an input method\'s word in the viewer\'s box (isComposing) leaves the viewer open (it closed before)', composed === true && afterComposing.open, { composed, afterComposing });
  // Left and Right step through the pictures (opened at the second), stopping at the ends, focus
  // kept; with words in the viewer's box they move the caret only (the control: nothing moved before).
  const steps = [];
  for (const k of ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft']) { await key(k); steps.push(await seen()); }
  const shows = (s, n) => s.open && s.pill === NAMES[n - 1] && s.line === `${NAMES[n - 1]} · ${n} / 5` && s.img === route(ids[n - 1]) && s.strip[n - 1]?.[1] === 'true' && s.strip.filter(([, c]) => c === 'true').length === 1 && s.focus === 'Prompt';
  check('Right twice from the second picture shows "four.png · 4 / 5" (name, picture and strip follow, focus kept in the Prompt); Left from there reaches 1 / 5 and stays at 1 / 5 (no wrap)',
    [3, 4, 3, 2, 1, 1].every((n, j) => shows(steps[j], n)), { steps });
  await ev(() => document.querySelector('[role=dialog].viewer .prompt')?.focus());
  await page.send('Input.insertText', { text: 'words' });
  await key('ArrowRight');
  const typed = await seen();
  const boxWords = await ev(() => document.querySelector('[role=dialog].viewer .prompt')?.innerText.trim());
  check('control: Right with words in the viewer\'s box keeps the picture at 1 / 5 (the caret moves, not the picture)', boxWords === 'words' && shows(typed, 1), { boxWords, typed });
  await ev(() => { const b = document.querySelector('[role=dialog].viewer .prompt'); if (b) { b.replaceChildren(); b.dispatchEvent(new Event('input', { bubbles: true })); } });
  await key('Escape');
  v = await seen();
  check('Escape closes the viewer: focus is back on the tile pressed and the main composer shows again', wasOpen && !v.open && v.tile === 1 && v.main === '1', { v });
  const inertShut = await behind();
  const after = await probe();
  const end = await position();
  console.log('  Prompt before, behind and after the picture', { before, behindPicture, after });
  check('the same Prompt keeps its layout and readable words behind the picture, with the transcript in place',
    [before, behindPicture, after].every(([here, boxes, , text, read]) => here && boxes > 0 && text === 'hidden probe' && read === text) && top === end, { before, behindPicture, after, top, end });
  await ev(() => { const p = window.__mainPrompt; p.replaceChildren(); p.dispatchEvent(new Event('input', { bubbles: true })); });
  check('once the viewer is closed the rail and the conversation are not inert (the closed panel stays inert on its own)', !inertShut[0] && !inertShut[1], { inertShut });

  await click(...t[2].at);
  await until(async () => (await seen()).open, 10000, 'the viewer');
  v = await seen();
  check('the +3 tile opens the viewer at the third picture, the first it stands for ("three.png · 3 / 5")', v.open && v.pill === 'three.png' && v.line === 'three.png · 3 / 5' && v.img === route(ids[2]) && v.strip[2]?.[1] === 'true', { v });
  const strip = [];
  for (const n of [4, 5]) { await press(`View media ${n} of 5`); strip.push(await seen()); }
  check('the strip reaches the fourth and the fifth picture: each press shows that picture, its name and place, and makes it the current one', strip.every((s, j) => s.open && s.pill === NAMES[3 + j] && s.line === `${NAMES[3 + j]} · ${4 + j} / 5` && s.img === route(ids[3 + j]) && s.strip.filter(([, c]) => c === 'true').length === 1 && s.strip[3 + j][1] === 'true'), { strip });
  const pressed = await press('Back to chat');
  v = await seen();
  check('Back to chat closes the viewer, and focus is back on the +3 tile', pressed && !v.open && v.tile === 2 && v.main === '1', { v });

  // The viewer's box sends (A2; it was drawn only before): Enter posts one message naming the open
  // picture by id and name, nothing stored again, and the viewer closes; its tile shows above the bubble.
  // Control: Enter in the empty box sends nothing and the viewer stays open.
  const current = await tiles();
  precondition('three tiles and the viewer closed before opening the second again', current.length === 3 && !(await seen()).open, current);
  await click(...current[1].at);
  await until(async () => (await seen()).pill === NAMES[1], 10000, 'the second picture');
  const sent0 = stub.sent.length, up0 = stub.uploads.length;
  await ev(() => document.querySelector('[role=dialog].viewer .prompt')?.focus());
  const ready = (text) => ev((w) => document.activeElement.matches('.viewer .prompt') && document.activeElement.innerText.trim() === w, text);
  const noQuestion = () => ev(() => ![...document.querySelectorAll('.bubble-user .bubble-text')].some((b) => b.textContent === 'about this one'));
  precondition('the viewer box is empty and focused', await ready('') && await noQuestion(), await seen());
  await key('Enter');
  precondition('empty Enter leaves the same box ready to type', await ready('') && stub.sent.length === sent0, await seen());
  await page.send('Input.insertText', { text: 'about this one' });
  await until(() => ready('about this one'), 10000, 'the words in the open viewer');
  const empty = { sent: stub.sent.length - sent0, ...(await seen()) };
  precondition('only the second picture is open and no send has started', empty.sent === 0 && empty.img === route(ids[1]) && stub.uploads.length === up0 && await noQuestion(), empty);
  await key('Enter');
  await until(() => stub.sent.length > sent0, 15000, 'the message about the picture');
  await until(async () => !(await seen()).open && await ev(() => [...document.querySelectorAll('.bubble-user:not([data-sending]) .bubble-text')].at(-1)?.textContent === 'about this one'), 10000, 'the viewer to close over the new message');
  const about = { sent: stub.sent.slice(sent0), uploads: stub.uploads.length - up0, ...(await seen()), last: await ev(() => ({ tiles: [...([...document.querySelectorAll('.turn-attached')].at(-1)?.querySelectorAll('.picture-tiles img') ?? [])].map((i) => i.getAttribute('src')), text: [...document.querySelectorAll('.bubble-user .bubble-text')].at(-1)?.textContent })) };
  check('Enter in the viewer box posts one message whose attachments name the open picture\'s id (stored once already: no upload) and closes the viewer, its tile above the new bubble; control: an empty box sends nothing and the viewer stays open (the box was drawn only before)',
    empty.sent === 0 && empty.open && about.sent.length === 1 && about.sent[0].content === 'about this one' && JSON.stringify(about.sent[0].attachments) === JSON.stringify([{ id: ids[1], name: NAMES[1] }]) && about.uploads === 0 && !about.open && about.last.tiles.length === 1 && about.last.tiles[0] === route(ids[1]) && about.last.text === 'about this one', { empty, about });

  // A turn of the phone takes the sheet away, but the picture still covers the conversation.
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  try {
    await size(390, 844);
    await until(() => ev(() => !!document.querySelector('.app[data-panel=closed] .convo:not([inert])')), 3000, 'the phone layout');
    await ev(() => document.querySelector('.convo .bot-pill').click());
    await until(() => ev(() => !!document.querySelector('.app[data-narrow-open] .convo[inert]')), 3000, 'the sheet covering the conversation');
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library').click());
    await until(() => ev(() => !!document.querySelector('aside.details .library-item[aria-label*="one.png"]')), 3000, 'the Library picture');
    await ev(() => document.querySelector('aside.details .library-item[aria-label*="one.png"]').click());
    await until(async () => (await seen()).pill === 'one.png' && (await where()).inside, 3000, 'the viewer over the sheet');
    await size(844, 390);
    await until(() => ev(() => !!document.querySelector('.app:not([data-narrow-open])[data-viewing]')), 3000, 'the viewer without the sheet');
    const turned = await ev(() => {
      const p = document.querySelector('.convo > .composer-wrap .prompt');
      p.focus();
      return { inert: p.closest('.convo').inert, focused: document.activeElement === p, inside: document.activeElement.closest('.viewer') !== null };
    });
    check('turning the phone with a Library picture open keeps focus in the viewer and the covered Prompt inert', turned.inert && !turned.focused && turned.inside, turned);
    await press('Back to chat');
    const back = await ev(() => {
      const p = document.querySelector('.convo > .composer-wrap .prompt');
      p.focus();
      return document.activeElement === p;
    });
    check('after closing the picture the same conversation takes focus again', back && !(await seen()).open, { back });
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }

  await ev(() => window.__restoreViewer());
  await replayPicture({ check, stub, ev, reload, until, page }, about.sent[0], session, NAMES[1]);

  // Wait for the returned paragraph in the DOM, even when the bug makes innerText
  // empty and the warning disappears. A fresh navigation would wipe the draft.
  const draft = () => ev(() => ({
    text: document.querySelector('.convo > .composer-wrap .prompt').innerText.trim(),
    line: document.querySelector('.convo > .composer-wrap .composer-refused')?.textContent,
  }));
  const focusMain = () => ev(() => document.querySelector('.convo > .composer-wrap .prompt').focus());
  for (const later of ['', 'second line\n\nlast line']) {
    await open(`${base}/`);
    await until(async () => (await tiles()).length === 3, 15000, 'the older picture');
    const first = 'first words', expected = later ? first + '\n' + later : first;
    const h = stub.heldSends.length, k = stub.keyed.length, sent = stub.sent.length;
    stub.holdDrop = true;
    try {
      await focusMain();
      await page.send('Input.insertText', { text: first });
      await key('Enter');
      await until(() => stub.heldSends.length === h + 1, 8000, 'one held message');
      if (later) {
        await page.send('Input.insertText', { text: 'second line' });
        for (let i = 0; i < 2; i++) {
          for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 8, ...(type === 'keyDown' && { text: '\r' }) });
        }
        await page.send('Input.insertText', { text: 'last line' });
      }
      const typed = await draft();
      precondition('only later lines stand in the main box before opening the picture', typed.text === later, { typed });
      await click(...(await tiles())[0].at);
      await until(async () => (await seen()).open, 3000, 'the older picture open');
    } finally {
      stub.holdDrop = false;
      stub.heldSends.splice(h).forEach((drop) => drop());
    }
    await until(() => ev((w) => document.querySelector('.convo > .composer-wrap .prompt').textContent.startsWith(w), first), 10000, 'the returned paragraph');
    const covered = await draft(), stillOpen = (await seen()).open;
    await press('Back to chat');
    await until(async () => !(await seen()).open, 3000, 'back to chat');
    const returned = await draft();
    const origin = await ev(() => performance.timeOrigin);
    await reload();
    await until(async () => await ev((before) => performance.timeOrigin !== before, origin) && !!(await draft()).text, 15000, 'the restored draft');
    const restored = await draft();
    const samples = { covered, returned, restored, stillOpen };
    console.log('  Draft while covered, back in chat and after reload', samples);
    check('a returned send stands once before the later lines while the picture is open and after close',
      stillOpen && covered.text === expected && returned.text === expected, samples);
    check('the warning stays with the returned words', [covered, returned, restored].every((d) => /may have been sent/.test(d.line)), samples);
    check('the same words and line breaks survive reload', restored.text === expected, samples);
    if (restored.text !== expected) continue;
    await focusMain();
    precondition('one held post before the explicit retry', stub.keyed.length === k + 1 && stub.sent.length === sent + 1 && (await draft()).text === expected, restored);
    await key('Enter');
    await until(() => stub.keyed.length >= k + 2, 15000, 'the explicit retry');
    await until(() => ev(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))), 5000, 'the retry answered');
    const tries = stub.keyed.slice(k), sameKey = !!tries[0]?.key && tries[0].key === tries[1]?.key;
    const turns = stub.sent.slice(sent).map((m) => m.content);
    check('only the unchanged message reuses its key and runs once', tries.length === 2 && !!tries[1].key && sameKey === !later &&
      tries[1].content === expected && JSON.stringify(turns) === JSON.stringify(later ? [first, expected] : [first]), { sameKey, turns });
  }
}

// One picture sent twice in one message: an attachment id is the bytes' hash, so the row names one
// id twice. Two tiles draw and the viewer's strip holds two thumbs, with no React same-key warning
// (tiles and thumbs were keyed by id before: the warning was logged).
export async function pictureTwice({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = createHash('sha256').update('viewer twice').digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  const one = { id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'same.png' };
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'the same picture twice', attachments: [one, { ...one }] }];
  const said = [];
  let listening = false;
  page.on('Runtime.consoleAPICalled', ({ args }) => { if (listening) said.push(args.map((a) => a.value ?? a.description ?? '').join(' ')); });
  await page.send('Runtime.enable');
  listening = true;
  await open(`${base}/`);
  const tiles = () => ev(() => [...document.querySelectorAll('.turn-attached .picture-tiles .tile-open')].map((t) => { const r = t.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
  await until(async () => (await tiles()).length >= 2, 30000, 'the two tiles').catch(() => {});
  const t = await tiles();
  precondition('the stored row naming one picture twice shows tiles', t.length > 0, { t });
  if (t[1]) await click(...t[1]);
  await until(async () => (await ev(() => !!document.querySelector('[role=dialog].viewer'))), 3000, 'the viewer').catch(() => {});
  const v = await ev(() => { const d = document.querySelector('[role=dialog].viewer'); return d && { line: d.querySelector('.viewer-caption')?.textContent, strip: [...d.querySelectorAll('.viewer-thumb')].map((b) => [b.getAttribute('aria-label'), b.getAttribute('aria-current')]) }; });
  listening = false;
  const same = said.filter((s) => /same key/i.test(s));
  check('one picture sent twice in a message: two tiles, the viewer at the second reads "same.png · 2 / 2" with two strip thumbs, "View media 2 of 2" current, and no same-key warning in the console (keyed by id before)', t.length === 2 && v?.line === 'same.png · 2 / 2' && v.strip.length === 2 && v.strip[1][0] === 'View media 2 of 2' && v.strip[1][1] === 'true' && same.length === 0, { t: t.length, v, same });
  await key('Escape');
  stub.rows = [];
  stub.pictures.delete(`${session}/${id}`);
}

// A picture sent under a 200-character name: the viewer's name ends in an ellipsis left of Mark up,
// and in the caption, inside the viewer, it ends in one before its place, which is whole (both grew with the name before: the name ran under
// the three buttons, the caption past the viewer's edges).
export async function pictureLongName({ check, precondition, ev, open, base, until, key, stub, click, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = createHash('sha256').update('viewer long name').digest('hex');
  const name = `${'Screenshot 2026-11-30 at 10.42.17 '.repeat(6)}`.slice(0, 196) + '.png';
  stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a long name', attachments: [{ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name }] }];
  await open(`${base}/`);
  const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  await until(tile, 30000, 'the tile').catch(() => {});
  const at = await tile();
  precondition('the stored row with a 200-character picture name shows its tile', !!at && name.length === 200, { at, length: name.length });
  if (at) await click(...at);
  await until(async () => (await ev(() => !!document.querySelector('[role=dialog].viewer'))), 3000, 'the viewer').catch(() => {});
  const v = await ev(() => {
    const d = document.querySelector('[role=dialog].viewer');
    if (!d) return null;
    const box = (q) => { const r = d.querySelector(q)?.getBoundingClientRect(); return r && { left: r.left, right: r.right }; };
    const span = d.querySelector('#viewer-name');
    const cap = d.querySelector('.viewer-caption > bdi'), place = d.querySelector('.viewer-caption > bdi + span');
    return {
      place: box('.viewer-caption > bdi + span'), says: place?.textContent, whole: !!place && place.scrollWidth <= place.clientWidth,
      name: box('#viewer-name'), mark: box('[aria-label="Mark up image"]'), viewer: { left: d.getBoundingClientRect().left, right: d.getBoundingClientRect().right }, caption: box('.viewer-caption'),
      text: span?.textContent, cut: !!span && span.scrollWidth > span.clientWidth && getComputedStyle(span).textOverflow === 'ellipsis',
      capCut: !!cap && cap.scrollWidth > cap.clientWidth && getComputedStyle(cap).textOverflow === 'ellipsis',
    };
  });
  check('a 200-character picture name: the viewer\'s bar keeps the whole name, ends it in an ellipsis, and its right edge is left of Mark up; in the caption, inside the viewer, it ends in one too, and its place "1 / 1" stands whole after it (both ran on before)',
    !!v && !!v.name && !!v.mark && !!v.viewer && !!v.caption && v.says === ' · 1 / 1' && v.whole && v.place.right <= v.caption.right + 0.5 &&v.text === name && v.cut && v.name.right <= v.mark.left && v.capCut && v.caption.left >= v.viewer.left && v.caption.right <= v.viewer.right, { v });
  await key('Escape');
  stub.rows = [];
  stub.pictures.delete(`${session}/${id}`);
}

// A picture stored with no name (A2): the bar says "image", and Download saves it as image.jpg by its
// media type, not as "image" with no extension (it saved as "image" before).
export async function pictureNoName({ check, precondition, ev, open, base, until, click, key, stub, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = createHash('sha256').update('viewer no name').digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/jpeg' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'no name', attachments: [{ id, media_type: 'image/jpeg', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}` }] }];
  await open(`${base}/`);
  const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  await until(tile, 30000, 'the tile').catch(() => {});
  const at = await tile();
  precondition('the stored row with a nameless jpeg shows its tile', !!at, { at });
  if (at) await click(...at);
  await until(async () => (await ev(() => !!document.querySelector('[role=dialog].viewer'))), 3000, 'the viewer').catch(() => {});
  await ev(() => { window.__saved = []; HTMLAnchorElement.prototype.click = function () { window.__saved.push([this.getAttribute('href'), this.download]); }; });
  const pill = await ev(() => document.querySelector('[role=dialog].viewer #viewer-name')?.textContent ?? null);
  const b = await ev(() => { const r = document.querySelector('[role=dialog].viewer [aria-label="Download media"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (b) await click(...b);
  const saved = await ev(() => window.__saved);
  check('a nameless stored jpeg: the bar says "image" and Download saves it by our route as image.jpg (it saved as "image", no extension, before)',
    pill === 'image' && saved.length === 1 && saved[0][0] === `/api/chat/${session}/attachments/${id}` && saved[0][1] === 'image.jpg', { pill, saved });
  await key('Escape');
  stub.rows = [];
  stub.pictures.delete(`${session}/${id}`);
}

// A press on a picture larger than the stage zooms it (A2): a 2000x1500 picture shows at its own
// pixel size in a stage that scrolls, a second press fits it again, and moving to another picture
// lets go of the zoom. A 100x100 picture, which fits, is drawn 2.5 times as large by a press, as on 1.11.1
// (viewer-1111.mjs has the rest of it), and fitted again by a second. (It was no button before 23 December 2026.)
export async function pictureZoom({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const png = (w, h) => {
    const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
    const rows = Buffer.alloc((w * 3 + 1) * h, 0x80); for (let y = 0; y < h; y++) rows[y * (w * 3 + 1)] = 0;
    return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
  };
  const pics = [['large.png', png(2000, 1500)], ['small.png', png(100, 100)]];
  const ids = pics.map(([n]) => createHash('sha256').update(`viewer zoom ${n}`).digest('hex'));
  pics.forEach(([, b], i) => stub.pictures.set(`${session}/${ids[i]}`, { data: b.toString('base64'), media_type: 'image/png' }));
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a large and a small picture', attachments: pics.map(([name, b], i) => ({ id: ids[i], media_type: 'image/png', byte_size: b.length, url: `/v1/chat/sessions/${session}/attachments/${ids[i]}`, name })) }];
  await open(`${base}/`);
  const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  await until(tile, 30000, 'the tiles').catch(() => {});
  const at = await tile();
  if (at) await click(...at);
  // The picture shown: its drawn and own size, its button, and whether the stage scrolls; the stage's middle to press.
  const seen = () => ev(() => {
    const st = document.querySelector('[role=dialog].viewer .viewer-stage');
    const img = st?.querySelector('img');
    if (!st || !img || !img.complete || !img.naturalWidth) return null;
    const s = st.getBoundingClientRect();
    const i = img.getBoundingClientRect();
    const box = { img: [i.left, i.top, i.right, i.bottom].map(Math.round), stage: [s.left, s.top, s.right, s.bottom].map(Math.round) };
    box.inside = i.left >= s.left - 0.5 && i.top >= s.top - 0.5 && i.right <= s.right + 0.5 && i.bottom <= s.bottom + 0.5;
    return { box, alt: img.alt, width: Math.round(img.getBoundingClientRect().width), natural: img.naturalWidth, role: img.getAttribute('role'), label: img.getAttribute('aria-label'), scrolls: st.scrollWidth > st.clientWidth || st.scrollHeight > st.clientHeight, mid: [s.x + s.width / 2, s.y + s.height / 2] };
  });
  const settle = (name) => until(async () => { const v = await seen(); return v && v.alt === name && (name === 'small.png' || v.role === 'button'); }, 5000, name).catch(() => {});
  await settle('large.png');
  const fitted = await seen();
  precondition('the viewer opens at the 2000x1500 picture', !!fitted && fitted.alt === 'large.png' && fitted.natural === 2000, { fitted });
  // Narrower than 2000 alone held while it drew 952x714 in a 500-tall stage, over the caption and strip.
  check('the 2000x1500 picture opens fitted: smaller than its own size, its box inside .viewer-stage\'s on every side (taller than the stage before), the stage not scrolling',
    !!fitted && fitted.width < 2000 && fitted.box.inside && !fitted.scrolls, { fitted });
  if (fitted) await click(...fitted.mid);
  await new Promise((ok) => setTimeout(ok, 100));
  const zoomed = await seen();
  if (zoomed) await click(...zoomed.mid);
  await new Promise((ok) => setTimeout(ok, 100));
  const back = await seen();
  check('a 2000x1500 picture: "Zoom in" is a button; a press shows it at its own 2000 width in a stage that scrolls, labelled "Zoom out"; a second press fits it again (it stayed fitted before)',
    fitted?.role === 'button' && fitted.label === 'Zoom in' && zoomed?.width === 2000 && zoomed.scrolls && zoomed.label === 'Zoom out' && back?.width === fitted.width && !back.scrolls && back.label === 'Zoom in', { fitted, zoomed, back });
  // Zoomed, then the strip's second thumb: the small picture; back to the first: fitted again.
  if (back) await click(...back.mid);
  await new Promise((ok) => setTimeout(ok, 100));
  const left = await seen();
  const thumb = (n) => ev((l) => { const r = [...document.querySelectorAll('[role=dialog] .viewer-thumb')].find((x) => x.getAttribute('aria-label') === l)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, `View media ${n} of 2`);
  const t2 = await thumb(2);
  if (t2) await click(...t2);
  await settle('small.png');
  const small = await seen();
  if (small) await click(...small.mid);
  await new Promise((ok) => setTimeout(ok, 100));
  const smallAfter = await seen();
  if (smallAfter) await click(...smallAfter.mid);
  await new Promise((ok) => setTimeout(ok, 100));
  const smallBack = await seen();
  check('a 100x100 picture opens at its own 100, "Zoom in"; a press draws it 250 wide, not at its own size as the large one, "Zoom out", the stage not scrolling, and a second press fits it back to 100',
    small?.alt === 'small.png' && small.role === 'button' && small.label === 'Zoom in' && small.width === 100 && !small.scrolls && smallAfter?.width === 250 && !smallAfter.scrolls && smallAfter.label === 'Zoom out' && smallBack?.width === 100 && smallBack.label === 'Zoom in', { small, smallAfter, smallBack });
  // Grown and still all in sight, there is nothing to pan: Left steps to the picture before it.
  if (smallBack) await click(...smallBack.mid);
  await new Promise((ok) => setTimeout(ok, 100));
  const grown = await seen();
  await key('ArrowLeft');
  await settle('large.png');
  const stepped = await seen();
  check('the 100x100 picture drawn 250 wide, all of it in sight: Left shows the picture before it (it only panned a stage with nowhere to go before)', grown?.width === 250 && stepped?.alt === 'large.png', { grown, stepped });
  const t1 = await thumb(1);
  if (t1) await click(...t1);
  await settle('large.png');
  const again = await seen();
  check('the large picture, zoomed when the strip moved away, shows fitted on coming back to it', left?.width === 2000 && again?.alt === 'large.png' && again.width < 2000 && !again.scrolls && again.label === 'Zoom in', { left, again });
  // A resize asks again: at 1600 wide the 2000x1500 picture outgrows the stage, and a press shows its own 2000; at
  // 2400x2000 the stage holds it, so the press draws it larger than that; narrowed back it is fitted again.
  // (It was measured once, on load.)
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const resized = (want) => until(async () => { const v = await seen(); return v && want(v); }, 3000, 'the resize').catch(() => {}).then(seen);
  try {
    await size(1600, 900);
    const at1600 = await resized((v) => v.width < 2000);
    if (at1600) await click(...at1600.mid);
    const own = await resized((v) => v.label === 'Zoom out');
    if (own) await click(...own.mid);
    await size(2400, 2000);
    const wide = await resized((v) => v.width === 2000);
    if (wide) await click(...wide.mid);
    const more = await resized((v) => v.label === 'Zoom out');
    if (more) await click(...more.mid);
    await size(1600, 900);
    const narrow = await resized((v) => v.width < 2000);
    check('a resize: at 1600 wide the 2000x1500 picture is fitted and a press shows its own 2000; at 2400x2000, where it fits, a press draws it 5000 wide; and back at 1600 it is fitted again',
      at1600?.alt === 'large.png' && at1600.label === 'Zoom in' && at1600.width < 2000 && own?.width === 2000 && wide?.width === 2000 && wide.label === 'Zoom in' && more?.width === 5000 && narrow?.label === 'Zoom in' && narrow.width < 2000, { at1600, own, wide, more, narrow });
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
  await key('Escape');
  stub.rows = [];
  ids.forEach((id) => stub.pictures.delete(`${session}/${id}`));
}
