// Settings shows the live page's own facts, not the capture's (task-e222689d60f2564b): Computer
// says when Barkpark last heard from the bot's computer (its last_seen_at), Updates says the app's
// own build, and a flipped switch that steers something (Automatic updates) stays flipped across a tab change. Before this, the page read
// "Last opened 13 minutes ago" and "Version 1.2.3" whatever the computer and build were.
// The live page (/) against the stand-in Barkpark; Settings is opened from the account menu.
import { PINNED_VERSION } from './pinned-version.mjs';

export async function settingsLive({ check, precondition, ev, open, base, click, wait, until, stub, host }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const tab = async (name) => {
    await ev((n) => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === n)?.setAttribute('data-test-tab', n), name);
    await clickOn(`.overlay [data-test-tab="${name}"]`);
  };
  const settings = async () => {
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
  };
  const read = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog]');
    return {
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      device: d?.querySelector('.set-device-state')?.textContent.trim() ?? null,
      title: d?.querySelector('.set-device-state')?.getAttribute('title') ?? null,
      version: d?.querySelector('.set-label bdi')?.textContent ?? null,
      status: d?.querySelector('.set-uptodate')?.textContent ?? null,
      auto: d?.querySelector('[role=switch][aria-label="Automatic updates"]')?.getAttribute('aria-checked') ?? null,
    };
  });
  // The computer is off, so its row says when it was last opened (an online one reads Online now,
  // settings-online.mjs).
  const page = async (seen) => {
    stub.hosts = host(false).map((h) => ({ ...h, last_seen_at: seen }));
    await open(`${base}/`);
    await until(async () => (await ev(() => !!document.querySelector('button[aria-label^="Open account menu"]') && document.querySelector('.computer-state')?.textContent === 'Unreachable')), 30000, 'the live page with its computer off').catch(() => {});
    await wait(300);
    await settings(); await tab('Computer');
    return read();
  };

  // Last heard from 2 hours ago.
  const two = await page(new Date(Date.now() - 2 * 3600_000).toISOString());
  precondition('Settings opened on the live page and its Computer tab is up', two.head === 'Computer', two);
  check("Settings > Computer on the live page says when Barkpark last heard from the computer: last_seen_at 2 hours ago reads 'Unreachable · Last opened 2 hours ago', never the capture's 13 minutes", two.device === 'Unreachable · Last opened 2 hours ago', two);

  // A flipped switch stays flipped when its page is left and opened again.
  const AUTO = '.overlay [role=switch][aria-label="Automatic updates"]';
  await tab('Updates');
  const updates = await read(), before = updates.auto;
  await clickOn(AUTO);
  const flipped = (await read()).auto;
  await tab('Computer');
  await tab('Updates');
  const back = (await read()).auto;
  await clickOn(AUTO); // as it was, for what comes after
  check('a switch flipped on one Settings page is still flipped after another tab and back (control: Automatic updates was on and the click turned it off)', before === 'true' && flipped === 'false' && back === 'false', { before, flipped, back });

  // Updates shows this build, and claims nothing it cannot know.
  // The app runs with BARKBOT_VERSION pinned (behaviour.mjs), so the page must show that value.
  const build = PINNED_VERSION;
  check("Settings > Updates on the live page shows the app's own build as its version (BARKBOT_VERSION, pinned here to 0000000), not Grok's 1.2.3, and does not say \"You're up to date\" before Check for updates is pressed (updates-check.mjs)", updates.head === 'Updates' && updates.version === build && !/up to date/i.test(updates.status ?? ''), { ...updates, build });

  // A computer Barkpark never heard from: no time is made up.
  const never = await page(null);
  check("Settings > Computer with no last_seen_at reads 'Unreachable' and no time (control: the same page said 2 hours above)", never.head === 'Computer' && never.device === 'Unreachable' && !never.title && two.device !== never.device, never);

  // The computer comes back while Settings is open: the row follows the page's check (every 5 s) and
  // Barkpark's last_seen_at with no reload: Computer · Online now, and the hover time moves on.
  stub.hosts = host(false).map((h) => ({ ...h, last_seen_at: new Date(Date.now() - 3 * 3600_000).toISOString() }));
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('button[aria-label^="Open account menu"]') && document.querySelector('.computer-state')?.textContent === 'Unreachable')), 30000, 'the live page with its computer off').catch(() => {});
  await wait(300);
  await settings(); await tab('Computer');
  const stale = await read();
  precondition('Settings > Computer opened with the computer off, last heard from 3 hours ago', stale.head === 'Computer' && stale.device === 'Unreachable · Last opened 3 hours ago', stale);
  stub.hosts = host(true).map((h) => ({ ...h, last_seen_at: new Date().toISOString() }));
  await until(async () => (await read()).device === 'Computer · Online now', 15000, 'Settings to follow the computer').catch(() => {});
  const fresh = { ...(await read()), state: await ev(() => document.querySelector('.computer-state')?.textContent ?? null) };
  check("the computer comes back while Settings is open (last_seen_at 3 hours ago, then now): within 15 s and with no reload, Settings > Computer reads 'Computer · Online now' and its hover time moves on (control: it read 3 hours before, and the header now says Asleep)", fresh.head === 'Computer' && fresh.device === 'Computer · Online now' && !!fresh.title && fresh.title !== stale.title && fresh.state === 'Asleep', { stale, fresh });

  // A switch whose save Barkpark refuses says so under its row and in the conversation's one line, and goes on saying so while another
  // switch is flipped and saved. Before, that took the line away, which lay behind Settings all the while. Try again under the row saves it.
  const cmd = '.overlay [role=switch][aria-label="Send with ⌘↵"]', spell = '.overlay [role=switch][aria-label="Check spelling while typing"]';
  const lines = () => ev((cmd) => {
    const sw = document.querySelector(cmd), under = sw?.closest('.set-prow')?.nextElementSibling;
    return { on: sw?.getAttribute('aria-checked') ?? null, under: under?.matches('.set-note[role=alert]') ? under.textContent : null, again: !!under?.querySelector('button.setting-again'), all: document.querySelectorAll('.overlay .set-note.kept-note').length, behind: document.querySelector('.chat-error')?.textContent ?? null, focus: !!sw && document.activeElement === sw };
  }, cmd);
  const NOT = /^The “Send with ⌘↵” setting may not have been saved, so a reload may not keep it: /;
  const kept = () => stub.prefs.get('barkbot.settings') ?? {};
  await tab('General');
  const quiet = await lines(), spelling = await ev((s) => document.querySelector(s)?.getAttribute('aria-checked') === 'true', spell);
  stub.fail.set('PATCH barkbot.settings', 500);
  await clickOn(cmd);
  await until(async () => NOT.test((await lines()).behind ?? ''), 5000, 'the not-saved line').catch(() => {});
  const refused = await lines();
  stub.fail.delete('PATCH barkbot.settings');
  await clickOn(spell);
  await until(() => kept().spellCheck === !spelling, 5000, 'the other switch to be saved').catch(() => {});
  await wait(300);
  const other = { ...(await lines()), kept: { ...kept() } };
  await ev(() => { const b = document.querySelector('.overlay .set-note button.setting-again'); b?.focus(); b?.click(); });
  await until(async () => kept().sendWithCmdEnter === true && (await lines()).all === 0, 5000, 'the Try again').catch(() => {});
  const saved = { ...(await lines()), kept: { ...kept() } };
  check("a Settings switch whose save the stand-in refuses says so under its row, with Try again, and in the conversation, and still does after another switch was saved; Try again there saves it as it stands, both lines go and the switch has the focus (control: before, and once it is saved, neither place says anything)",
    quiet.under === null && !/saved/.test(quiet.behind ?? '') && refused.on === 'true' && NOT.test(refused.under ?? '') && refused.again && NOT.test(refused.behind ?? '') &&
    quiet.on === 'false' && other.kept.spellCheck === !spelling && other.kept.sendWithCmdEnter !== true && other.all === 1 && NOT.test(other.under ?? '') && NOT.test(other.behind ?? '') &&
    saved.kept.sendWithCmdEnter === true && saved.on === 'true' && saved.all === 0 && !/saved/.test(saved.behind ?? '') && saved.focus, { quiet, refused, other, saved });
  // As they were, for what comes after.
  await clickOn(cmd);
  await clickOn(spell);
  await until(() => kept().sendWithCmdEnter === false && kept().spellCheck === spelling, 5000, 'the switches as they were').catch(() => {});

  stub.hosts = host(true);
}
