// Activity's Open work rows (Details.tsx, parts.tsx Row with href) are links: each an <a> with its
// https://github.com/ address and target _blank, named by its label, so Copy link works and a
// screen reader hears a link. A middle click opens the page in a new tab by itself (the browser's,
// not window.open); a plain click still goes through window.open (open-work.mjs).
// Control: Show N more, which opens nothing, stays a button.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function openWorkLinks({ check, precondition, ev, open, base, until, wait, stub, page }) {
  const look = () => ev(() => {
    const titles = [...document.querySelectorAll('aside.details .tabpanel .section')];
    const card = titles.find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    return {
      reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      card: !!card,
      rows: card ? [...card.querySelectorAll('.row')].filter((r) => !r.classList.contains('work-more')).map((r) => ({
        tag: r.tagName.toLowerCase(),
        href: r.getAttribute('href'),
        target: r.getAttribute('target'),
        label: r.querySelector('.row-label')?.textContent ?? '',
        name: r.getAttribute('aria-label') ?? r.textContent.trim(),
      })) : [],
      more: (() => { const m = card?.querySelector('.work-more'); return m ? { tag: m.tagName.toLowerCase(), text: m.textContent.trim() } : null; })(),
    };
  });

  // Six pull requests: five rows and Show 1 more.
  const six = Array.from({ length: 6 }, (_, i) => `https://github.com/acme/app/pull/${i + 1}`).join(', ');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'what did you open?' },
    { seq: 2, role: 'assistant', source_markdown: `Opened ${six}.` },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the six-link reply').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
  await until(async () => (await look()).card, 5000, 'the Open work card').catch(() => {});
  const seen = await look();
  precondition('the six-link reply is on the page with Activity open and five Open work rows', seen.reply && seen.tab === 'Activity' && seen.rows.length === 5, seen);
  check('each Open work row is an a with an https://github.com/ href and target _blank whose name holds its label',
    seen.rows.length === 5 && seen.rows.every((r) => r.tag === 'a' && r.href?.startsWith('https://github.com/') && r.target === '_blank' && r.label && r.name.includes(r.label)), seen);
  check('the first row, acme/app #6, links https://github.com/acme/app/pull/6', seen.rows[0]?.label === 'acme/app #6' && seen.rows[0]?.href === 'https://github.com/acme/app/pull/6', seen);
  check('control: Show 1 more stays a button', seen.more?.tag === 'button' && seen.more?.text === 'Show 1 more', seen);

  // A middle click on the first row: the browser opens a new tab itself, window.open is not called.
  const made = new Map(), before = new Set([page.target.id]);
  const note = (info) => { if (info.type === 'page' && !before.has(info.targetId)) made.set(info.targetId, info.url); };
  page.on('Target.targetCreated', ({ targetInfo }) => note(targetInfo));
  page.on('Target.targetInfoChanged', ({ targetInfo }) => { if (made.has(targetInfo.targetId)) note(targetInfo); });
  await page.send('Target.setDiscoverTargets', { discover: true });
  await wait(300);
  for (const id of made.keys()) before.add(id);
  made.clear();
  await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
  const at = await ev(() => {
    const card = [...document.querySelectorAll('aside.details .tabpanel .section')].find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    const r = card?.querySelector('a.row');
    if (!r) return null;
    r.scrollIntoView({ block: 'nearest' });
    const b = r.getBoundingClientRect();
    return [b.x + b.width / 2, b.y + b.height / 2];
  });
  if (at) {
    const m = { x: at[0], y: at[1], button: 'middle', clickCount: 1 };
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...m });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...m });
  }
  await until(async () => made.size > 0, 5000, 'a middle click to open a tab').catch(() => {});
  await wait(500);
  const tabs = [...made.values()], opened = await ev(() => window.__opened);
  check('a middle click on acme/app #6 opens one new target, and calls no window.open', !!at && tabs.length === 1 && opened.length === 0, { at, tabs, opened });
  for (const id of made.keys()) await page.send('Target.closeTarget', { targetId: id }).catch(() => {});
  await page.send('Target.setDiscoverTargets', { discover: false }).catch(() => {});

  stub.rows = [];
}
