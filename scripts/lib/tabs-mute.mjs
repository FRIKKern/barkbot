// A bot's desktop alerts switched off in one tab (chat/mute.ts) are off in the other open tabs at
// once: each tab drops its copy of barkbot.mutedBots on the storage event. Two tabs as
// fleet-tabs.mjs opens them: this page is A, a second tab B from CDP Target.createTarget on the
// browser's own connection. Control: B shows the switch on before A's press.
const SWITCH = '.set-switch[aria-label="Desktop alerts for this bot"]';
const state = (s) => document.querySelector(s)?.getAttribute('aria-checked') ?? null;

export async function tabsMute({ check, precondition, connect, port, ev, open, base, until, wait, bot: { name, id } }) {
  const url = `${base}/?bot=${id}`;
  await open(url);
  await ev(() => localStorage.removeItem('barkbot.mutedBots'));
  await open(url);
  await until(async () => (await ev(state, SWITCH)) === 'true', 15000, `${name}'s Desktop alerts switch in A`).catch(() => {});
  const browser = await connect({ webSocketDebuggerUrl: (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl }, port);
  const { targetId } = await browser.send('Target.createTarget', { url });
  const t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.id === targetId);
  const b = await connect(t, port);
  const inB = () => b.evaluate(state, SWITCH).catch(() => null);
  try {
    await until(async () => (await inB()) === 'true', 20000, `${name}'s Desktop alerts switch in B`).catch(() => {});
    const before = { a: await ev(state, SWITCH), b: await inB() };
    precondition(`${name}'s page is open in two tabs, Desktop alerts for this bot on in both`, before.a === 'true' && before.b === 'true', before);
    await ev((s) => document.querySelector(s)?.click(), SWITCH);
    await until(async () => (await inB()) === 'false', 3000, "B's switch to turn off").catch(() => {});
    const after = { a: await ev(state, SWITCH), b: await inB(), kept: await b.evaluate(() => localStorage.getItem('barkbot.mutedBots')).catch(() => null) };
    check(`switching Desktop alerts for ${name} off in tab A flips tab B's switch to off without a reload (control: B showed on before)`,
      before.b === 'true' && after.a === 'false' && after.b === 'false' && JSON.parse(after.kept ?? '[]').includes(id), { before, after });
  } finally {
    await ev(() => localStorage.removeItem('barkbot.mutedBots')).catch(() => {});
    await wait(200);
    await browser.send('Target.closeTarget', { targetId }).catch(() => {});
    b.close(); browser.close();
  }
}
