// Hide on Activity's Suggested card (item N3) hides it for the account: the card goes, the cards
// below move up, and the barkbot.settings pref gets suggestedHidden: true in one write, so a reload
// keeps it hidden. Before this, Hide did nothing.
// The live page (/) against the stand-in Barkpark. Control: a fresh account shows the card.
const KEY = 'barkbot.settings';

export async function suggestedHide({ check, precondition, ev, open, base, click, wait, until, stub, host, freshStore }) {
  const look = () => ev(() => {
    const sections = [...document.querySelectorAll('aside.details .tabpanel .section')];
    const titles = sections.map((s) => s.querySelector('.section-title span')?.textContent ?? '');
    const top = (t) => { const s = sections[titles.indexOf(t)]; return s ? Math.round(s.getBoundingClientRect().top) : null; };
    return {
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      titles,
      suggestedTop: top('Suggested'),
      computerTop: top('Computer'),
      hide: !!document.querySelector('aside.details .section-hide'),
    };
  });
  const load = async () => {
    await open(`${base}/`);
    await until(async () => (await look()).titles.includes('Computer'), 30000, 'the live page with its Activity cards').catch(() => {});
    await wait(300);
    return look();
  };
  const hideWrites = () => stub.writes.filter((w) => w.key === KEY && w.body?.field === 'suggestedHidden');

  stub.hosts = host(true); stub.sessions = []; stub.rows = []; freshStore();

  // Control: a fresh account shows Suggested first, with Hide.
  const fresh = await load();
  precondition('the live page is up with Activity open and its Computer card', fresh.tab === 'Activity' && fresh.titles.includes('Computer'), fresh);
  check('control: a fresh account shows the Suggested card first on Activity, with Hide', fresh.titles[0] === 'Suggested' && fresh.hide, fresh);

  // Hide: the card goes, Computer moves up, and the pref is written once.
  const w0 = hideWrites().length;
  const at = await ev(() => { const b = document.querySelector('aside.details .section-hide'); if (!b) return null; const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  if (at) await click(...at);
  await until(async () => !(await look()).titles.includes('Suggested'), 5000, 'the Suggested card to go').catch(() => {});
  await until(() => stub.prefs.get(KEY)?.suggestedHidden === true, 5000, 'the hide to be saved').catch(() => {});
  await wait(300);
  const hidden = { ...(await look()), writes: hideWrites().slice(w0).map((w) => ({ method: w.method, body: w.body })), saved: stub.prefs.get(KEY) ?? null };
  check('Hide on the Suggested card removes it and the Computer card moves up into its place (control: Suggested was first above)', !hidden.titles.includes('Suggested') && hidden.titles[0] === 'Computer' && hidden.computerTop !== null && fresh.computerTop !== null && hidden.computerTop < fresh.computerTop, { fresh, hidden });
  check('Hide writes barkbot.settings suggestedHidden: true once (one PATCH set)', hidden.writes.length === 1 && hidden.writes[0].method === 'PATCH' && hidden.writes[0].body?.op === 'set' && hidden.writes[0].body?.item === true && hidden.saved?.suggestedHidden === true, hidden);

  // A reload reads the pref back: the card stays hidden.
  const reloaded = await load();
  check('after a reload the Suggested card stays hidden and Computer is first (the account keeps it)', reloaded.tab === 'Activity' && !reloaded.titles.includes('Suggested') && reloaded.titles[0] === 'Computer', reloaded);

  freshStore();
}
