// Settings > Computer says whether the computer is reachable now, by the same 5 s check as the
// conversation's unreachable line: online, the device row reads "Online now" with a green dot; set
// offline, within 7 s and with Settings still open, it reads "Unreachable · Last opened 3 hours ago"
// (the exact time on hover) and "Start it with npm run host" with a Copy button. Before this the row
// always read Last opened, even for a computer reachable that second. Control: the gate scene
// oracle-settings-computer (no live check) keeps the captured Computer · Last opened line.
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
    return {
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      device: s ? s.textContent.replace(/\s+/g, ' ').trim() : null,
      green: !!s?.querySelector('.set-dot.on'),
      hover: s?.querySelector('[title]')?.getAttribute('title') ?? null,
      start: d?.querySelector('.set-device-start code')?.textContent ?? null,
      copy: !!d?.querySelector('.set-device-start button[aria-label="Copy npm run host"]'),
    };
  });

  stub.hosts = host(true);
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

  stub.hosts = host(false).map((h) => ({ ...h, last_seen_at: new Date(Date.now() - 3 * 3600_000).toISOString() }));
  const t0 = Date.now();
  await until(async () => (await read()).device === 'Unreachable · Last opened 3 hours ago', 7000, 'the row to read Unreachable').catch(() => {});
  const off = { ...(await read()), ms: Date.now() - t0 };
  stub.hosts = host(true);

  await open(`${base}/gate/oracle-settings-computer`);
  await until(async () => (await read()).head === 'Computer', 15000, 'the oracle-settings-computer scene').catch(() => {});
  const gate = await read();

  check("with the stand-in host online the row reads Online now with a green dot; set offline it reads 'Unreachable · Last opened 3 hours ago' (exact time on hover) and shows npm run host with Copy within 7 s, without reopening Settings (control: the gate scene keeps 'Computer · Last opened 13 minutes ago', no start line)",
    on.device === 'Online now' && on.green && on.start === null
      && off.head === 'Computer' && off.device === 'Unreachable · Last opened 3 hours ago' && !off.green && !!off.hover && off.start === 'npm run host' && off.copy
      && gate.device === 'Computer · Last opened 13 minutes ago' && gate.start === null,
    { on, off, gate });
}
