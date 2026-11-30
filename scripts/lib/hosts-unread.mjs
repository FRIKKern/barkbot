// When Barkpark cannot list the computers, loadChat throws: the page says so in one plain line
// naming Barkpark, with Check again (not the framework's error box). Once the read works again,
// Check again opens the bot (control). Run with the stand-in's computer enrolled.
export async function hostsUnread({ check, ev, open, base, until, wait, stub }) {
  const look = () => ev(() => ({ line: document.querySelector('.load-failed')?.textContent ?? null, again: !!document.querySelector('.load-failed button'), framework: /Something went wrong/.test(document.body.innerText), prompt: !!document.querySelector('.prompt') }));
  stub.failHosts = true;
  await open(`${base}/`);
  await until(async () => (await look()).line !== null, 30000, 'the not-read line').catch(() => {});
  const down = await look();
  stub.failHosts = false;
  check("when Barkpark cannot list the computers, / shows one plain line naming Barkpark with Check again, not the framework's error box", /Barkpark could not be read/.test(down.line ?? '') && down.again && !down.framework && !down.prompt, down);
  await ev(() => document.querySelector('.load-failed button')?.click());
  await until(async () => (await look()).prompt, 15000, 'the bot after Check again').catch(() => {});
  await wait(300);
  const up = await look();
  check('control: once the computers can be read, Check again opens the bot and the line is gone', up.prompt && up.line === null && !up.framework, up);
}
