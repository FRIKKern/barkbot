// Settings > Computer says whether the computer is reachable now: with the stand-in computer online
// the Manage devices row reads "Online now" with a green dot; set offline, the page's 5 s ask turns it
// into "Unreachable · Last opened 3 hours ago" (the exact time on hover) with "Start it with npm run
// host" and Copy, with Settings left open. Before this it always read "Computer · Last opened ...".
// Control: the gate scene oracle-settings-computer keeps the captured line, grey dot, no hint.
export async function settingsOnline({ check, precondition, ev, open, base, click, wait, until, stub, host }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const read = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog]');
    const s = d?.querySelector('.set-device-state');
    const dot = s?.querySelector('.set-dot');
    return {
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      device: s ? s.textContent.replace(/\s+/g, ' ').trim() : null,
      dot: dot ? getComputedStyle(dot).backgroundColor : null,
      hover: s?.querySelector('[title]')?.getAttribute('title') ?? null,
      hint: d?.querySelector('.set-device-hint')?.textContent.replace(/\s+/g, ' ').trim() ?? null,
      copy: !!d?.querySelector('.set-device-hint button[aria-label="Copy npm run host"]'),
    };
  });
  const SEEN = new Date(Date.now() - 3 * 3600_000).toISOString();

  stub.hosts = host(true).map((h) => ({ ...h, last_seen_at: SEEN }));
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('button[aria-label^="Open account menu"]') && document.querySelector('.computer-state')?.textContent === 'Asleep')), 30000, 'the live page with its computer').catch(() => {});
  await wait(300);
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  await ev(() => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === 'Computer')?.setAttribute('data-test-tab', 'Computer'));
  await clickOn('.overlay [data-test-tab="Computer"]');
  const on = await read();
  precondition('Settings > Computer opened on the live page with the stand-in computer online', on.head === 'Computer', on);

  stub.hosts = host(false).map((h) => ({ ...h, last_seen_at: SEEN }));
  await until(async () => (await read()).device === 'Unreachable · Last opened 3 hours ago', 7000, 'the row to say Unreachable').catch(() => {});
  const off = await read();

  await open(`${base}/gate/oracle-settings-computer`);
  await until(async () => (await read()).head === 'Computer', 15000, 'the oracle-settings-computer scene').catch(() => {});
  const gate = await read();
  stub.hosts = host(true);

  const green = (c) => /^rgb\(52, 199, 89/.test(c ?? '');
  check("with the stand-in computer online Settings > Computer's device row reads 'Online now' with a green dot and no start hint", on.device === 'Online now' && green(on.dot) && on.hint === null, on);
  check("set offline, within 7 s and with Settings left open, the row reads 'Unreachable · Last opened 3 hours ago' with a grey dot, the exact time on hover, and 'Start it with npm run host' with Copy", off.head === 'Computer' && off.device === 'Unreachable · Last opened 3 hours ago' && !!off.dot && !green(off.dot) && !!off.hover && /^Start it with npm run host\b/.test(off.hint ?? '') && off.copy, off);
  check("control: the oracle-settings-computer scene keeps the captured 'Computer · Last opened 13 minutes ago', grey dot, no hint", gate.device === 'Computer · Last opened 13 minutes ago' && !green(gate.dot) && gate.hint === null, gate);
}
