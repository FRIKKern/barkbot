// Settings' Accent row reads Bot color: an on switch (and the Voice dialog's Speed fill) draws in the
// open bot's colour. Before, both were a fixed blue whatever the bot. `id`/`name` is a bot whose
// record the caller has set to Red; `plain`/`plainId` one with no colour, which keeps today's blue.
// Send with ⌘↵ is saved on for the account so the switch measured is on; the caller puts it back.
const SEND = 'Send with ⌘↵';
const RED = 'rgb(252, 44, 62)';
const BLUE = 'rgb(17, 109, 210)';

export async function accentColour({ check, precondition, ev, open, base, until, wait, click, key, id, name, plainId, plain }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
  };
  const seen = async (botId, botName) => {
    await open(`${base}/?bot=${botId}`);
    await until(async () => (await ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n, botName)), 15000, `${botName}'s page`).catch(() => {});
    await wait(300);
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
    await until(async () => !!(await ev((l) => document.querySelector(`.overlay [role=switch][aria-label="${l}"]`), SEND)), 5000, 'Settings').catch(() => {});
    const out = await ev(({ l, n }) => {
      const sw = document.querySelector(`.overlay [role=switch][aria-label="${l}"]`);
      return { header: document.querySelector('.bot-pill [role=heading]')?.textContent ?? null, on: sw?.getAttribute('aria-checked') ?? null, bg: sw ? getComputedStyle(sw).backgroundColor : null, want: n };
    }, { l: SEND, n: botName });
    await key('Escape'); await wait(200);
    return out;
  };
  const red = await seen(id, name);
  precondition(`Settings opened on ${name}'s page with ${SEND} on`, red.header === name && red.on === 'true', red);
  check(`with ${name}'s record holding Red, Settings opened on her page draws ${SEND} on in ${RED}`, red.bg === RED, red);
  const blue = await seen(plainId, plain);
  precondition(`Settings opened on ${plain}'s page with ${SEND} on`, blue.header === plain && blue.on === 'true', blue);
  check(`control: on ${plain}'s page, with no colour, the on switch keeps ${BLUE}`, blue.bg === BLUE, blue);
}
