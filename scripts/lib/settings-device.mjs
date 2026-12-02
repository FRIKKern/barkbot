// Settings > Computer names the bot's computer in its Manage devices row: on the live page the row
// reads the name Barkpark lists for the computer (the stand-in's 'BarkBot Mac'). Before this it was
// always a grey placeholder bar, though the page held the name. Control: the gate scene
// oracle-settings-computer gives no name (the captures redact it), so it keeps its bar.
export async function settingsDevice({ check, precondition, ev, open, base, click, wait, until, stub, host }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const read = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog]');
    const n = d?.querySelector('.set-device-name > span');
    return { head: d?.querySelector('.set-head h2')?.textContent ?? null, name: n ? n.textContent.trim() : null, bar: !!n?.querySelector('.ph') };
  });

  stub.hosts = host(true);
  const named = host(true)[0].name;
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('button[aria-label^="Open account menu"]') && document.querySelector('.computer-state')?.textContent === 'Asleep')), 30000, 'the live page with its computer').catch(() => {});
  await wait(300);
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  await ev(() => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === 'Computer')?.setAttribute('data-test-tab', 'Computer'));
  await clickOn('.overlay [data-test-tab="Computer"]');
  const live = await read();

  await open(`${base}/gate/oracle-settings-computer`);
  await until(async () => (await read()).head === 'Computer', 15000, 'the oracle-settings-computer scene').catch(() => {});
  const gate = await read();

  precondition('Settings > Computer opened on the live page and in the oracle-settings-computer scene', live.head === 'Computer' && gate.head === 'Computer', { live, gate });
  check(`on the live page Settings > Computer shows the stand-in computer's name ('${named}') in the device row, no placeholder bar; control: the oracle-settings-computer scene still shows the placeholder bar and no name`, live.name === named && !live.bar && gate.bar && gate.name === '', { live, gate, named });
}
