// The avatar editor's Bot, Generate and Upload tabs answer the keys a tab row does: with the focus
// on Bot, Right selects and focuses Generate, Left brings Bot back, End selects Upload and Home Bot.
// Only the selected tab is a Tab stop. Before, each tab was its own Tab stop and the arrows did nothing.
// Control: the editor opens on Bot with its shape grid.
// The page is the oracle scene /gate/oracle-edit-avatar.
export async function avatarTabKeys({ check, precondition, ev, open, base, until, wait, key }) {
  const sel = ".overlay[data-overlay='edit-avatar']";
  const look = () => ev((s) => {
    const root = document.querySelector(s);
    const tabs = [...(root?.querySelectorAll('[role="tab"]') ?? [])];
    const f = document.activeElement;
    return {
      tab: tabs.find((t) => t.getAttribute('aria-selected') === 'true')?.textContent.trim() ?? null,
      focus: tabs.includes(f) ? f.textContent.trim() : null,
      stops: tabs.filter((t) => t.tabIndex === 0).map((t) => t.textContent.trim()),
      shapes: !!root?.querySelector('[aria-label="Character shape"]'),
    };
  }, sel);
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'the avatar tabs').catch(() => {}); await wait(100); return look(); };

  await open(`${base}/gate/oracle-edit-avatar`);
  await until(async () => (await ev((s) => !!document.querySelector(`${s} [role="tab"]`), sel)), 15000, 'the avatar editor').catch(() => {});
  const first = await look();
  precondition('the avatar editor is up with its tabs', first.tab !== null, first);
  check('control: the avatar editor opens on Bot with its shape grid', first.tab === 'Bot' && first.shapes, first);
  check('on the avatar editor only the selected tab, Bot, has tabIndex 0', JSON.stringify(first.stops) === '["Bot"]', first);

  await ev((s) => [...document.querySelectorAll(`${s} [role="tab"]`)].find((t) => t.textContent.trim() === 'Bot')?.focus(), sel);
  await key('ArrowRight');
  const right = await settle((l) => l.tab === 'Generate');
  check('on the avatar editor Right from Bot selects and focuses Generate, the only tab with tabIndex 0',
    right.tab === 'Generate' && right.focus === 'Generate' && !right.shapes && JSON.stringify(right.stops) === '["Generate"]', right);

  await key('ArrowLeft');
  const left = await settle((l) => l.tab === 'Bot');
  check('on the avatar editor Left from Generate brings Bot and its shape grid back, focused',
    left.tab === 'Bot' && left.focus === 'Bot' && left.shapes, left);

  await key('End');
  const end = await settle((l) => l.tab === 'Upload');
  check('on the avatar editor End selects and focuses Upload, the only tab with tabIndex 0',
    end.tab === 'Upload' && end.focus === 'Upload' && JSON.stringify(end.stops) === '["Upload"]', end);

  await key('Home');
  const home = await settle((l) => l.tab === 'Bot');
  check('on the avatar editor Home selects and focuses Bot', home.tab === 'Bot' && home.focus === 'Bot' && home.shapes, home);
}
