// Settings > Computer's Update and Reset act on nothing yet (SettingsPages.tsx, ComputerPage): a press
// shows '<control> is not in BarkBot yet' in a polite status line under that row, and Settings stays on
// Computer; a press on the other moves the line, and leaving the page clears it.
// Control: before a press there is no such line.
// The page is the oracle scene /gate/oracle-settings-computer: the real Settings, on its Computer page.

const DIALOG = '.overlay [role=dialog][aria-label="Grok Bot settings"]';

export async function settingsComputerNotYet({ check, precondition, ev, open, base, until, wait }) {
  const look = () => ev((d) => {
    const s = document.querySelector(d);
    return {
      settings: !!s,
      current: s?.querySelector('nav[aria-label="Settings sections"] [aria-current=page]')?.textContent.trim() ?? null,
      notes: [...(s?.querySelectorAll('.set-note') ?? [])].map((n) => ({
        text: n.textContent.trim(),
        role: n.getAttribute('role'),
        live: n.getAttribute('aria-live'),
        after: n.previousElementSibling?.querySelector('button')?.getAttribute('aria-label') ?? null,
      })),
    };
  }, DIALOG);
  const settle = async (want, what) => { await until(async () => want(await look()), 3000, what).catch(() => {}); await wait(100); return look(); };
  const press = (label) => ev(([d, l]) => { const b = document.querySelector(d)?.querySelector(`button[aria-label="${l}"]`); b?.click(); return !!b; }, [DIALOG, label]);
  const tab = (name) => ev((n) => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === n)?.click(), name);
  const said = (l, name) => l.notes.length === 1 && l.notes[0].text === `${name} is not in BarkBot yet` && l.notes[0].role === 'status' && l.notes[0].live === 'polite' && l.notes[0].after === name;

  await open(`${base}/gate/oracle-settings-computer`);
  await until(async () => (await look()).current === 'Computer', 15000, 'Settings on Computer').catch(() => {});
  const start = await look();
  precondition('Settings is open on Computer', start.settings && start.current === 'Computer', start);
  check('control: before a press there is no not-in-BarkBot-yet line on Computer', start.notes.length === 0, start);

  const hadReset = await press("Reset Bot's Computer");
  const reset = await settle((l) => l.notes.length > 0, 'the Reset line');
  check("a press on Reset shows Reset Bot's Computer is not in BarkBot yet under its row and Settings stays on Computer",
    hadReset && reset.settings && reset.current === 'Computer' && said(reset, "Reset Bot's Computer"), reset);

  const hadUpdate = await press("Update Bot's computer");
  const update = await settle((l) => l.notes.some((n) => n.text.startsWith('Update')), 'the Update line');
  check("a press on Update moves the line: Update Bot's computer is not in BarkBot yet under its row, no Reset line",
    hadUpdate && update.current === 'Computer' && said(update, "Update Bot's computer"), update);

  await tab('Permissions');
  await settle((l) => l.current === 'Permissions', 'Permissions');
  await tab('Computer');
  const back = await settle((l) => l.current === 'Computer', 'Computer again');
  check('leaving the page clears the line: Computer opened again shows none', back.current === 'Computer' && back.notes.length === 0, back);
}
