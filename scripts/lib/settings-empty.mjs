// Settings' Vault and Usage & billing have no page of their own (never captured, O2): a press on
// either tab shows that section's name as the heading and one plain line that it is not in BarkBot
// yet, and none of General's groups. Control: a press back on General shows its Account group.
// The page is the oracle scene (/gate/oracle-turn-1040); Command+comma opens Settings on General.

const META = 4;
const COMMA = { key: ',', code: 'Comma', windowsVirtualKeyCode: 188 };
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
const LOG = '[role=log][aria-label="Conversation transcript"]';

export async function settingsEmpty({ check, precondition, ev, open, base, until, key, wait, page }) {
  const look = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]');
    return {
      open: !!d,
      current: d?.querySelector('nav[aria-label="Settings sections"] [aria-current=page]')?.textContent.trim() ?? null,
      heading: d?.querySelector('.set-head h2')?.textContent.trim() ?? null,
      empty: d?.querySelector('.set-body .set-empty')?.textContent.trim() ?? null,
      groups: d ? [...d.querySelectorAll('.set-body .set-group-head h3')].map((h) => h.textContent.trim()) : [],
    };
  });
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'Settings').catch(() => {}); await wait(100); return look(); };
  const tab = (name) => ev((n) => { const b = [...document.querySelectorAll('.overlay nav[aria-label="Settings sections"] button')].find((x) => x.textContent.trim() === n); b?.click(); return !!b; }, name);
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => !!(await ev((s) => !!document.querySelector(s), LOG)), 15000, 'the oracle scene').catch(() => {});
  await ev((s) => document.querySelector(s)?.focus(), LOG);
  await send('keyDown', CMD, META); await send('rawKeyDown', COMMA, META); await send('keyUp', COMMA, META); await send('keyUp', CMD, 0);
  const start = await settle((l) => l.open);
  precondition('Settings is open on General with its Account group', start.open && start.heading === 'General' && start.groups.includes('Account'), start);

  for (const name of ['Vault', 'Usage & billing']) {
    const found = await tab(name);
    const shown = await settle((l) => l.current === name);
    check(`a press on ${name} in Settings shows the heading ${name} and the not-in-BarkBot-yet line and no Account group`,
      found && shown.current === name && shown.heading === name && shown.empty === `${name} is not in BarkBot yet` && !shown.groups.includes('Account'), shown);
  }

  await tab('General');
  const back = await settle((l) => l.current === 'General');
  check('control: General still shows its Account group and no not-in-BarkBot-yet line', back.heading === 'General' && back.groups.includes('Account') && back.empty === null, back);

  await key('Escape');
  await settle((l) => !l.open);
}
