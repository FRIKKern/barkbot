// Details.tsx: hold the attachment requests to observe focus, progress and the live region before
// the download can complete. Two temporary failures with identical wording each announce once.
import { createHash } from 'node:crypto';

export async function libraryZipFocus({ check, precondition, ev, open, base, until, key, stub, session }) {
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

  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('aside.details [role=tab]'))), 30000, 'the panel').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => { const l = await look(); return l.tab === 'Library' && l.items === 2 && l.button; }, 30000, 'the Library items').catch(() => {});
  // Hold the fetches open until the test has inspected the pending state and pressed Enter again.
  await ev(() => {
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

  stub.rows = [];
  for (const p of ids) stub.pictures.delete(`${session}/${p}`);
}
