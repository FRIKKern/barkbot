// A shape or colour picked in the avatar editor is saved to the bot and kept after a reload. Before,
// the editor opened on square and Gray whatever the bot was, and a pick wrote nothing. `id`/`name`
// is a made bot with no looks in its record; `writes()` is every pref write the stand-in Barkpark
// took. Control first: opening the editor and closing it again writes nothing. Then a press on Blue
// writes one PATCH set colour Blue on that bot's record, the avatar turns Blue at once, and a
// reload opens the editor on Blue. The avatar's colour is its face's (svg.face-looks or span.face),
// never the pencil icon's path beside it.
// With `stub` (the stand-in Barkpark) failing the bot's writes: a pick of Red whose save fails
// stays on the face (Barkpark may hold it), the editor's line says it may not have been saved and to
// reload to see what was kept, with Try again; with the writes working again, Try again saves Red,
// takes the line away and gives the focus to the pressed shape (chat/look-again.ts). Before, the face
// went back to Blue and the line said "The new look was not saved, so the old one is back", with no
// next step.
// The five pale colours are then picked in light, each a save: they have the edge they have in Create new Bot (new-bot-layout.mjs), and Red comes back.
import { PALE, allRead, edgesOff, faint, looksSeen } from './new-bot-layout.mjs';

const BLUE = 'rgb(24, 132, 252)';
const RED = 'rgb(252, 44, 62)', GREEN = 'rgb(20, 195, 112)';

export async function avatarSave(o) {
  const { id, stub, precondition } = o, key = `barkbot.bot.${id}`;
  const before = stub.prefs.get(key), other = stub.prefs.get('barkbot.bots').ids.find((b) => b !== id && stub.prefs.get(`barkbot.bot.${b}`)?.name === 'Ada');
  precondition('two saved bots and no outstanding avatar or list hold', before && other && !stub.failHeld && !stub.pauseRead && !stub.fail.has(`PATCH ${key}`), { id, other });
  const otherKey = `barkbot.bot.${other}`, untouched = stub.prefs.get(otherKey);
  try { await rule(o, other); }
  finally { stub.prefs.set(key, before); stub.prefs.set(otherKey, untouched); }
}

async function rule({ check, precondition, ev, open, base, until, click, writes, id, name, stub }, other) {
  const key = `barkbot.bot.${id}`;
  const changes = (from) => writes().slice(from).filter((w) => w.method === 'PATCH' && w.body?.op === 'set' && ['shape', 'colour'].includes(w.body?.field));
  const oneRed = (from) => {
    const a = changes(from);
    return a.length === 1 && a[0].key === key && a[0].body.field === 'colour' && a[0].body.item === 'Red';
  };
  const face = () => ev(() => { const e = document.querySelector('button[aria-label="Edit Bot avatar"]'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const editor = () => ev(() => {
    const ed = document.querySelector(".overlay[data-overlay='edit-avatar'] [role=dialog]");
    const on = (sel) => ed?.querySelector(`${sel}[aria-pressed=true]`)?.getAttribute('aria-label') ?? null;
    return { open: !!ed, editing: !!document.querySelector('.who-face[data-editing]'), colour: on('.swatch'), shape: on('.shape-btn') };
  });
  const avatarFill = () => ev(() => { const a = document.querySelector('.who-face'); const p = a?.querySelector('svg.face-looks path'), s = a?.querySelector('span.face'); return p ? getComputedStyle(p).fill : s ? getComputedStyle(s).backgroundColor : null; });
  const mounted = (bot) => ev((bot) => document.querySelector('.convo > .composer-wrap .prompt')?.dataset.bot === bot &&
    document.querySelector('.convo [role=log]')?.dataset.botId === bot && new URLSearchParams(location.search).get('bot') === bot, bot);
  const load = async () => {
    await open(`${base}/?bot=${id}`);
    await until(async () => await mounted(id) && !!(await face()), 15000, `${name}'s page`);
  };
  const visit = async (bot, hold = null) => {
    const start = await ev((bot, hold) => {
      const at = performance.timeOrigin;
      // Only streams created by this pick. Queue the real open and history together until released.
      if (hold) {
        const Source = window.EventSource, pending = [];
        let holding = true;
        window.__avatarStream = {
          pending, sent: 0,
          restore() {
            window.EventSource = Source;
            holding = false;
          },
          release(i) {
            const [s, e] = pending[i], size = pending.length;
            if (s.readyState === Source.CLOSED) return 'closed';
            s.dispatchEvent(e.type === 'message' ? new MessageEvent('message', { data: e.data, lastEventId: e.lastEventId }) : new Event('open'));
            if (pending.length !== size) throw new Error('the replay was held again');
            this.sent++;
            return 'dispatched';
          },
        };
        window.EventSource = class extends Source {
          constructor(...args) {
            super(...args);
            if (new URL(this.url).pathname !== `/api/chat/${hold}/events`) return;
            for (const type of ['open', 'message']) this.addEventListener(type, (e) => {
              // A flag, not an abort signal: a released event must reach the page, never come back here.
              if (!holding) return;
              e.stopImmediatePropagation(); pending.push([this, e]);
            });
          }
        };
      }
      document.querySelector(`.rail-list [data-bot="${bot}"] .rail-tile`).click();
      return at;
    }, bot, hold);
    await until(() => mounted(bot), 15000, `${bot}'s own prompt and log`);
    precondition('tile switch without a reload', await ev(() => performance.timeOrigin) === start, bot);
  };
  const toggle = async () => {
    const was = (await editor()).open;
    await click(...(await face()));
    await until(async () => { const e = await editor(); return e.open !== was && e.open === e.editing; }, 5000, was ? 'editor closed' : 'editor open');
  };
  const red = () => ev(() => document.querySelector('.avatar-editor [aria-label="Red character color"]').click());
  const faces = () => ev((id) => [`.rail-list [data-bot="${id}"] .rail-tile`, '.bot-pill', '.who-face'].map((s) => {
    const el = document.querySelector(s), p = el?.querySelector('svg.face-looks path, svg.face-picture rect'), f = el?.querySelector('span.face');
    return { shape: p?.parentElement.dataset.shape ?? null, fill: p ? getComputedStyle(p).fill : f ? getComputedStyle(f).backgroundColor : null };
  }), id);
  const all = (a, fill, shape = null) => a.length === 3 && a.every((x) => x.fill === fill && x.shape === shape);

  await load();
  const before = writes().length;
  precondition(`${name}'s page is open with the avatar, and the editor is closed`, !!(await face()) && !(await editor()).open, await editor());
  await toggle();
  const opened = await editor();
  await toggle();
  const closed = await editor();
  check('control: opening the avatar editor and closing it again writes nothing', opened.open && !closed.open && changes(before).length === 0, { opened, closed, writes: changes(before) });

  await toggle();
  const blueAt = writes().length;
  await ev(() => document.querySelector('.avatar-editor [aria-label="Blue character color"]').click());
  const now = await avatarFill();
  await until(() => changes(blueAt).length && stub.prefs.get(key)?.colour === 'Blue', 10000, 'the colour save');
  const made = changes(blueAt);
  check('picking Blue writes one PATCH set colour Blue on the bot and turns its avatar Blue at once', made.length === 1 && made[0].key === key && made[0].body.field === 'colour' && made[0].body.item === 'Blue' && now === BLUE, { made, now });

  await load();
  await toggle();
  const reloaded = await editor();
  check('a reload opens the editor on Blue', reloaded.open && reloaded.colour === 'Blue character color' && (await avatarFill()) === BLUE, reloaded);
  const blue = stub.prefs.get(key);

  const line = () => ev(() => { const p = document.querySelector('.avatar-editor .avatar-failed'); return p ? { text: p.firstChild?.textContent ?? '', again: !!p.querySelector('button.look-again'), busy: p.querySelector('button.look-again')?.getAttribute('aria-disabled') ?? null } : null; });
  precondition('control: before a save fails the editor shows no failure line', (await line()) === null, await line());
  const failFrom = writes().length;
  try {
    stub.fail.set(`PATCH ${key}`, 500);
    await red();
    await until(async () => oneRed(failFrom) && changes(failFrom)[0].failed && !!(await line()), 10000, 'the failed colour save in the editor');
  } finally { stub.fail.delete(`PATCH ${key}`); }
  const failed = { editor: await editor(), fill: await avatarFill(), line: await line() };
  check("a pick of Red whose save fails stays on the face and the editor says '“Red…” may not have been saved; reload to see what was kept' with Try again",
    failed.editor.colour === 'Red character color' && failed.fill === RED && /^“Red( \w+)?” may not have been saved; reload to see what was kept: /.test(failed.line?.text ?? '') && failed.line?.again === true, failed);
  const retryAt = writes().length;
  await ev(() => { const b = document.querySelector('.avatar-editor .avatar-failed button.look-again'); b.focus(); b.click(); });
  await until(async () => oneRed(retryAt) && stub.prefs.get(key)?.colour === 'Red' && !(await line()), 10000, 'the Try again save and retiring editor line');
  const again = { line: await line(), kept: stub.prefs.get(key)?.colour ?? null, focus: await ev(() => document.activeElement?.matches('.avatar-editor .shape-btn[aria-pressed=true]') ?? false) };
  check('Try again saves Red, takes the line away and gives the focus to the pressed shape', again.line === null && again.kept === 'Red' && again.focus, again);

  await toggle();
  const saved = stub.prefs.get(key);
  await visit(other);
  const oldPause = stub.pauseRead, held = { key };
  try {
    stub.prefs.set(key, { ...saved, shape: 'heart' });
    stub.pauseRead = held;
    await visit(id);
    await until(() => !!held.pass, 6000, 'the return read held over the cached Blue list');
    const cached = await faces();
    precondition('the cached conversation mounted before the new heart was read', await mounted(id) && cached[2].shape === null, cached);
    check('a known Red save beats cached Blue on the tile, pill and avatar before refresh', all(cached, RED), cached);
  } finally { stub.pauseRead = oldPause; held.pass?.(); }
  await until(async () => (await faces())[2].shape === 'heart', 10000, 'the held refresh applied');
  const fresh = await faces();
  check('the new shape follows the read beside saved Red', all(fresh, RED, 'heart'), fresh);
  stub.prefs.set(key, { ...saved, shape: 'star', colour: 'Green' });
  const readAt = stub.readKeys.length;
  await ev(() => history.replaceState(history.state, '', location.href));
  await until(async () => stub.readKeys.slice(readAt).includes(key) && (await faces())[2].shape === 'star', 15000, 'the later external read');
  const later = await faces();
  check('a later external Green replaces Red on all three faces', all(later, GREEN, 'star'), later);

  stub.prefs.set(key, saved);
  await load();
  await toggle();
  precondition('Red is selected before the light checks', (await editor()).colour === 'Red character color', await editor());
  const till = writes().length;
  const light = await looksSeen(ev, '.avatar-editor', 'light', PALE);
  // Red is the last of the six: once it is written no save of these picks is still on its way.
  const last = () => {
    const picked = changes(till).filter((w) => w.key === key && w.body.field === 'colour');
    return picked.some((w) => PALE.includes(w.body.item)) && picked.at(-1)?.body.item === 'Red' && stub.prefs.get(key)?.colour === 'Red';
  };
  await until(last, 15000, 'Red saved again');
  precondition('the five pale colours were picked in the avatar editor in light, on 240, and Red is back and saved', allRead(light, PALE) && light.ground === 240 && last(), { light, kept: stub.prefs.get(key)?.colour ?? null });
  check('the avatar editor in light: every dot, picked or not, all 13 shapes in each pale colour and the picked dot\'s ring read 3:1 or more, and only the five pale colours have an edge', !faint(light).length && !edgesOff(light, PALE).length, { faint: faint(light), edges: edgesOff(light, PALE) });
  await toggle();

  const escape = async () => {
    await ev(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
    await until(async () => { const e = await editor(); return !e.open && !e.editing; }, 5000, 'Escape closed the editor');
  };
  const chat = () => ev(() => {
    const alerts = [...document.querySelectorAll('.convo [role=log] .chat-error[role=alert]')];
    const lines = alerts.filter((a) => /“Red”/.test(a.textContent)), b = lines[0]?.querySelector('button.look-again');
    return { lines: lines.length, text: lines[0]?.textContent, retries: document.querySelectorAll('.look-again').length,
      bot: b?.dataset.bot, label: b?.innerText.trim(), visible: !!b?.getClientRects().length, busy: b?.getAttribute('aria-disabled'),
      prompt: document.activeElement?.matches('.convo > .composer-wrap .prompt'), pill: document.activeElement?.matches('.bot-pill') };
  });
  // While away the right UI is silence. Wait for the failed write to reach the committed Shell
  // (the DOM's React props identify the current side), before checking the other conversation.
  const received = () => ev((id) => {
    const app = document.querySelector('.app'), get = (p) => app[Object.keys(app).find((k) => k.startsWith(p))];
    const props = get('__reactProps$');
    let f = get('__reactFiber$');
    if (f?.memoizedProps !== props) f = f?.alternate;
    if (!props || f?.memoizedProps !== props) return null;
    while (f && !f.memoizedProps?.avatar?.notes) f = f.return;
    return f?.memoizedProps.avatar.notes[id]?.why ?? null;
  }, id);
  const returnWhileOpening = async () => {
    const sid = blue.session_id, reply = stub.rowsBy.get(sid)?.find((r) => r.role === 'assistant')?.source_markdown;
    precondition('Bea has a stored reply and Ada is open', sid && reply && await mounted(other), { sid, reply });
    const state = () => ev((id, reply) => {
      const log = document.querySelector(`.convo [role=log][data-bot-id="${id}"]`);
      const notes = log.querySelectorAll('.chat-note[role=status]'), note = notes[0];
      const alert = log.querySelector('.look-again')?.closest('[role=alert]');
      const box = document.querySelector('.convo > .composer-wrap .composer').getBoundingClientRect();
      const inside = (el) => {
        const r = el.getBoundingClientRect(), area = log.getBoundingClientRect();
        return el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && r.width > 0 && r.height > 0 &&
          r.left >= Math.max(0, area.left) && r.right <= Math.min(innerWidth, area.right) &&
          r.top >= Math.max(0, area.top) && r.bottom <= Math.min(innerHeight, area.bottom, box.top);
      };
      return { held: window.__avatarStream?.pending.some(([s, e]) => s.readyState === EventSource.OPEN && e.type === 'message' && e.data.includes(reply)),
        opening: note?.textContent, notes: notes.length, red: alert?.textContent.includes('“Red”'), top: box.top,
        apart: !!note && !!alert && inside(note) && inside(alert) && note.getBoundingClientRect().bottom <= alert.getBoundingClientRect().top,
        rows: log.querySelectorAll('.bubble').length, landed: [...log.querySelectorAll('.bubble')].some((b) => b.textContent.includes(reply)) };
    }, id, reply);
    // A second read needs no layout. It can report a completed dispatch even if the
    // first read never answers. Both keep the page deadline and both must succeed.
    const trace = async (what, read) => {
      console.log(`  · avatar-save: starting ${what}`);
      const [result] = await Promise.all([
        read().then((value) => {
          console.log(`  · avatar-save: ${what} returned ${value ?? ''}`);
          return value;
        }),
        ev(() => ({ sent: window.__avatarStream?.sent, rows: document.querySelectorAll('.convo [role=log] .bubble').length }))
          .then((seen) => console.log(`  · avatar-save: main thread answered during ${what} ${JSON.stringify(seen)}`)),
      ]);
      return result;
    };
    const released = [];
    let both;
    try {
      await visit(id, sid);
      await until(async () => { const s = await state(); return s.held && s.red && !s.rows; }, 15000, 'Bea’s held reply and Red alert');
      await until(async () => (both = await state()).opening === 'Opening the conversation…', 15000, 'Opening the conversation… beside Red');
    } finally {
      try {
        const events = await trace('restoring EventSource', () => ev(() => {
          const held = window.__avatarStream;
          if (!held) return [];
          held.restore();
          return held.pending.map(([, e]) => e.type === 'message' ? `message ${e.lastEventId}` : e.type);
        }));
        for (const [i, type] of events.entries()) {
          const result = await trace(`event ${i + 1} (${type})`, () => ev((i) => window.__avatarStream.release(i), i));
          if (result === 'dispatched') released.push(type);
        }
      } finally {
        await trace('clearing the hold', () => ev(() => { window.__avatarStream?.restore(); delete window.__avatarStream; }));
      }
    }
    precondition('the held open and history were dispatched', released[0] === 'open' && released.some((type) => type.startsWith('message ')), released);
    await trace('waiting for the reply', () => until(async () => (await state()).landed, 15000, 'Bea’s held reply'));
    const after = await state();
    check('opening and the Red alert fit separately, then only the alert stays and the composer holds its place',
      both.held && both.red && both.notes === 1 && !both.rows && both.apart && !after.notes && after.red && after.top === both.top, { both, after });
  };
  const closedSave = async (away) => {
    stub.prefs.set(key, blue);
    await load();
    await toggle();
    precondition('a clean Blue face before the held Red pick', all(await faces(), BLUE) && !(await line()) && !(await chat()).retries, await faces());
    const previous = stub.failHeld, hold = { key, field: 'colour' }, from = writes().length;
    try {
      stub.failHeld = hold;
      await red();
      await until(() => !!hold.fail && oneRed(from), 10000, 'this Red PATCH held');
      await escape();
      if (away) {
        await visit(other);
        await ev(() => document.querySelector('.convo > .composer-wrap .prompt').focus());
      }
      const prior = await chat();
      precondition('no failure before releasing the write', !prior.lines && !prior.retries && !(await received()) && stub.prefs.get(key).colour === 'Blue' && (!away || prior.prompt), prior);
    } finally { stub.failHeld = previous; hold.fail?.(); }
    if (away) {
      try {
        await until(received, 10000, 'the late failure kept for Bea while Ada is open');
        const there = await chat();
        check('Ada has neither the line nor its button and keeps focus after Bea’s answer', await mounted(other) && !there.lines && !there.retries && there.prompt, there);
      } catch (e) { errors.push(e.message); } // Still measure Bea on return. Every error fails the rule below.
      await returnWhileOpening();
    }
    const where = away ? 'after returning by tile' : 'after Escape';
    await until(async () => !!(await chat()).lines, 10000, 'Bea’s own failure ' + where);
    const missed = await chat(), picked = await faces();
    check('one uncertain Red alert and Try again on Bea alone ' + where,
      await mounted(id) && all(picked, RED) && missed.lines === 1 && missed.retries === 1 && missed.bot === id && missed.label === 'Try again' &&
      missed.visible && !missed.busy && /^“Red” may not have been saved; reload to see what was kept: .+/.test(missed.text), { missed, picked });
    await toggle();
    await until(async () => !!(await line()) && !(await chat()).lines, 5000, 'only the editor announcing');
    check('the editor owns the one retry ' + where, (await chat()).retries === 1 && await ev((id) => document.querySelector('.avatar-failed .look-again')?.dataset.bot === id, id), await line());
    await escape();
    await until(async () => (await chat()).bot === id, 5000, 'retry back in chat');
    const at = writes().length;
    await ev((stay) => {
      const b = document.querySelector('.convo .chat-error .look-again');
      b.focus(); b.click(); b.click();
      if (stay) document.querySelector('.bot-pill').focus();
    }, !away);
    await until(async () => oneRed(at) && stub.prefs.get(key).colour === 'Red' && !(await chat()).retries, 10000, 'one new Red save and the retiring retry');
    const done = await chat();
    await toggle();
    check('one retry PATCH for Bea, both lines gone and focus respected ' + where,
      oneRed(at) && !done.lines && (away ? done.prompt : done.pill) && !(await line()) && (await editor()).colour === 'Red character color',
      { done, writes: changes(at), editor: await editor() });
    await toggle();
  };
  // Both losses are measurable on the old build. Report every timeout as a failure.
  const errors = [];
  for (const away of [false, true]) {
    try { await closedSave(away); } catch (e) { errors.push(e.message); }
  }
  if (errors.length) throw new Error(errors.join(' / '));
}
