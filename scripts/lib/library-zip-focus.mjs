// Details.tsx: hold the attachment requests to observe focus, progress and the live region before
// the download can complete. Two temporary failures with identical wording each announce once.
// Then another bot is picked while the files are on their way: how it ended is heard on that bot's page and stands in
// the first one's Library. Before, the panel that asked had gone with its page, and nobody was told.
import { createHash } from 'node:crypto';

export async function libraryZipFocus({ check, precondition, ev, open, base, until, wait, key, stub, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = (s) => createHash('sha256').update(`library zip focus ${s}`).digest('hex');
  const names = ['first.png', 'second.png'];
  const ids = names.map(id);
  for (const p of ids) stub.pictures.set(`${session}/${p}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  const ref = (aid, name) => ({ id: aid, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${aid}`, name });
  stub.rows = names.map((n, i) => ({ seq: i + 1, role: 'user', source_markdown: n, attachments: [ref(ids[i], n)] }));

  const look = () => ev(() => {
    const b = document.querySelector('aside.details .details-head button[aria-label="Download all"]');
    const status = document.querySelector('.library-download-status');
    const progress = document.querySelector('.library-getting');
    const note = document.querySelector('.library-note');
    return {
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      items: document.querySelectorAll('aside.details .library-items .library-name').length,
      button: !!b,
      busy: b?.getAttribute('aria-busy') === 'true',
      blocked: b?.getAttribute('aria-disabled') === 'true',
      focus: !!b && document.activeElement === b,
      status: status?.textContent ?? null,
      progress: progress?.textContent ?? null,
      note: note?.textContent ?? null,
      sameRegion: status === window.__libraryStatus,
      accessibleRegion: !!status && !status.closest('aside.details, [inert], [hidden], [aria-hidden=true]'),
      panelInert: document.querySelector('aside.details')?.inert,
      regions: document.querySelectorAll('.library-download-status[role=status][aria-live=polite][aria-atomic=true]').length,
      duplicateRegions: Number(progress?.matches('[role=status], [aria-live]') ?? false) + Number(note?.matches('[role=status], [aria-live]') ?? false),
      announcements: window.__libraryAnnouncements ?? [],
      reads: window.__reads ?? 0,
      saved: (window.__saved ?? []).length,
    };
  });
  const contrast = () => ev(() => {
    const root = document.documentElement;
    const button = document.querySelector('.lib-download');
    const text = document.querySelector('.library-getting, .library-note');
    const original = root.getAttribute('data-theme');
    const channels = (css) => css.match(/[\d.]+/g).map(Number);
    const luminance = (rgb) => rgb.reduce((sum, value, i) => {
      const c = value / 255;
      return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    }, 0);
    const ratio = (ink, background) => {
      const [r, g, b, alpha = 1] = channels(ink);
      const ground = channels(background).slice(0, 3);
      const painted = [r, g, b].map((c, i) => c * alpha + ground[i] * (1 - alpha));
      const levels = [luminance(painted), luminance(ground)];
      return (Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05);
    };
    try {
      if (!button || !text) return [];
      return ['light', 'dark'].map((theme) => {
        root.dataset.theme = theme;
        const backdrop = getComputedStyle(document.querySelector('.details-body')).backgroundColor;
        const style = getComputedStyle(button);
        return {
          theme,
          message: ratio(getComputedStyle(text).color, backdrop),
          icon: ratio(style.color, style.backgroundColor),
          focusRing: style.outlineStyle === 'solid' && parseFloat(style.outlineWidth) >= 2 ? ratio(style.outlineColor, backdrop) : 0,
        };
      });
    } finally {
      if (original === null) root.removeAttribute('data-theme');
      else root.setAttribute('data-theme', original);
    }
  });

  const library = async () => {
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await until(async () => { const l = await look(); return l.tab === 'Library' && l.items === 2 && l.button; }, 30000, 'the Library items').catch(() => {});
  };
  // Hold the fetches open until the test has inspected the pending state and pressed Enter again.
  const holdFetches = () => ev(() => {
    window.__reads = 0;
    window.__saved = [];
    window.__libraryHeld = [];
    window.__libraryAnnouncements = [];
    window.__libraryStatus = document.querySelector('.library-download-status');
    if (window.__libraryStatus) {
      new MutationObserver((changes) => {
        for (const change of changes) {
          for (const node of change.addedNodes) {
            if (node.textContent) window.__libraryAnnouncements.push(node.textContent);
          }
        }
      }).observe(window.__libraryStatus, { childList: true });
    }
    const real = window.__realFetch ?? (window.__realFetch = window.fetch);
    window.fetch = (input, init) => {
      if (!String(input?.url ?? input).includes('/attachments/')) return real(input, init);
      window.__reads++;
      return new Promise((resolve) => window.__libraryHeld.push((status) => resolve(status === 200 ? real(input, init) : new Response(null, { status }))));
    };
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) window.__saved.push(this.download);
    };
    document.querySelector('aside.details .details-head button[aria-label="Download all"]')?.focus();
  });
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('aside.details [role=tab]'))), 30000, 'the panel').catch(() => {});
  await library();
  await holdFetches();
  const ready = await look();
  precondition('two pictures in the Library, the focus on Download all, nothing read or saved yet', ready.tab === 'Library' && ready.items === 2 && ready.focus && ready.reads === 0 && ready.saved === 0, ready);
  check('one empty, polite live region is already mounted before the press', ready.regions === 1 && ready.status === '', ready);

  const started = 'Preparing download for 2 files.';
  const partial = 'Download started for 1 of 2 files. “second.png” could not be fetched right now. Try Download all again. See MISSING.txt in the ZIP for details.';
  const complete = 'Download started for 2 files.';
  for (const [i, http] of [429, 503, 200].entries()) {
    await key('Enter');
    await until(async () => (await look()).reads >= (i + 1) * 2, 10000, 'the held attachment fetches').catch(() => {});
    const first = await look();
    await key('Enter');
    const second = await look();
    check('while both fetches are held, Enter keeps focus and shows progress in the same region; a second Enter starts no additional fetch',
      [first, second].every((l) => l.busy && l.blocked && l.focus && l.reads === (i + 1) * 2 && l.saved === i && l.sameRegion
        && l.regions === 1 && l.duplicateRegions === 0 && l.status === started && l.progress === 'Getting 1 of 2' && l.note === null),
      { http, first, second });
    const pendingContrast = i === 0 ? await contrast() : null;

    await ev((http) => {
      window.__libraryHeld.splice(0).forEach((release, i) => release(i === 0 ? http : 200));
    }, http);
    await until(async () => !(await look()).busy, 10000, 'the finished download').catch(() => {});
    const done = await look();
    const outcome = http === 200 ? complete : partial;
    check('each attempt saves one zip, keeps keyboard focus and reports its outcome once, including when the outcome text repeats',
      done.focus && !done.busy && !done.blocked && done.saved === i + 1 && done.progress === null && done.sameRegion
        && done.regions === 1 && done.duplicateRegions === 0 && done.status === outcome && done.note === (http === 200 ? null : partial)
        && JSON.stringify(done.announcements) === JSON.stringify([[started, partial], [started, partial], [started, complete]].slice(0, i + 1).flat()),
      { http, done });
    if (pendingContrast) {
      const failedContrast = await contrast();
      check('the progress and failure text meet 4.5:1, and the download icon and focus ring meet 3:1, in light and dark',
        pendingContrast.length === 2 && failedContrast.length === 2
          && [...pendingContrast, ...failedContrast].every((theme) => theme.message >= 4.5 && theme.icon >= 3 && theme.focusRing >= 3),
        { pendingContrast, failedContrast });
    }
  }

  await key('Enter');
  await until(async () => (await look()).reads === 8, 10000, 'the fourth pair of held fetches').catch(() => {});
  await ev(() => document.querySelector('aside.details button[aria-label="Close"]')?.click());
  const closed = await look();
  await ev(() => window.__libraryHeld.splice(0).forEach((release, i) => release(i === 0 ? 503 : 200)));
  await until(async () => !(await look()).busy, 10000, 'the download to finish with the panel closed').catch(() => {});
  const finishedClosed = await look();
  check('closing the panel during a download leaves the live region accessible and announces the partial result',
    closed.panelInert && closed.busy && closed.sameRegion && closed.accessibleRegion && closed.status === started
      && finishedClosed.panelInert && finishedClosed.sameRegion && finishedClosed.accessibleRegion
      && finishedClosed.status === partial && finishedClosed.saved === 4
      && JSON.stringify(finishedClosed.announcements.slice(-2)) === JSON.stringify([started, partial]),
    { closed, finishedClosed });

  // Another bot, with a conversation of its own and no files in it. Its page is made anew by a pick, and so is the first one's by the pick back.
  const OTHER = '3f0c9d52-7a18-4b6e-8d21-5e4f6a7b8c9d', TALK = '00000000-0000-4000-8000-0000000000d1', SAYS = 'The nets are mended.';
  const kept = { sessions: stub.sessions, prefs: new Map(stub.prefs) };
  const pick = async (name, has) => {
    await ev((n) => [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), name);
    await until(() => ev((n, has) => document.querySelector('.convo-head [role=heading]')?.textContent.trim() === n && !!document.querySelector('.transcript')?.textContent.includes(has), name, has), 10000, `${name}'s conversation`).catch(() => {});
    await wait(100);
  };
  const page = async () => ({ ...(await look()), bot: await ev(() => document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null) });
  try {
    stub.sessions = [...kept.sessions, { ...kept.sessions.find((s) => s.id === session), id: TALK }];
    stub.prefs.set('barkbot.bots', { ids: [...(kept.prefs.get('barkbot.bots')?.ids ?? []), OTHER] });
    stub.prefs.set(`barkbot.bot.${OTHER}`, { name: 'Mira', host_id: stub.hosts[0].id, session_id: TALK, created_at: '2026-11-15T09:00:00Z' });
    stub.rowsBy.set(TALK, [{ seq: 1, role: 'user', source_markdown: SAYS }]);
    await open(`${base}/`);
    await until(async () => (await ev(() => !!document.querySelector('aside.details [role=tab]'))), 30000, 'the panel').catch(() => {});
    await library();
    await holdFetches();
    const first = await page();
    await key('Enter');
    await until(async () => (await look()).reads >= 2, 10000, 'the held fetches').catch(() => {});
    const asked = await page();
    await pick('Mira', SAYS);
    const away = await page();
    precondition('Download all pressed on the first bot, its two files held, and Mira opened with her own words and nothing in her Library', !!first.bot && first.bot !== 'Mira' && first.items === 2 && first.focus && asked.reads === 2 && asked.busy && away.bot === 'Mira' && away.reads === 2 && away.saved === 0, { first, asked, away });
    check('on the bot opened meanwhile nothing already said is said again: her status is one, there and empty', away.regions === 1 && !away.sameRegion && away.status === '', away);
    await pick(first.bot, names[0]);
    await library();
    const back = await page();
    await ev(() => document.querySelector('aside.details .details-head button[aria-label="Download all"]')?.click());
    await wait(100);
    const again = await page();
    check('back on the first bot while it works: the line says how far it is, Download all is busy, and a press fetches nothing twice',
      back.bot === first.bot && back.progress === 'Getting 1 of 2' && back.busy && back.blocked && back.status === '' && again.reads === 2, { back, again });
    await pick('Mira', SAYS);
    // Her Library is open, where a line under the wrong bot would be seen.
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await wait(60);
    const before = await page();
    await ev(() => window.__libraryHeld.splice(0).forEach((release) => release(503)));
    const lost = 'No files downloaded. “second.png”, “first.png” could not be fetched right now. Try Download all again.';
    await until(async () => (await look()).status, 5000, 'how it ended').catch(() => {});
    const ended = await page();
    check('it ends with nothing downloaded while Mira is open: a screen reader hears so there, in a status that was there and empty, and her panel has no line of it',
      before.bot === 'Mira' && before.tab === 'Library' && ended.tab === 'Library' && before.status === '' && before.accessibleRegion && ended.bot === 'Mira' && ended.status === lost && ended.regions === 1 && ended.note === null && ended.progress === null && ended.saved === 0, { before, ended });
    await pick(first.bot, names[0]);
    await library();
    const told = await page();
    check('and the first bot\'s Library has the line when it is opened, not said twice, with Download all free for another try',
      told.bot === first.bot && told.note === lost && told.status === '' && told.progress === null && !told.busy && !told.blocked, told);
  } finally {
    stub.sessions = kept.sessions;
    stub.prefs.clear(); for (const [k, v] of kept.prefs) stub.prefs.set(k, v);
    stub.rowsBy.delete(TALK);
  }

  stub.rows = [];
  for (const p of ids) stub.pictures.delete(`${session}/${p}`);
}
