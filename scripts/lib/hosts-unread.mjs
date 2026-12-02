// When Barkpark cannot list the computers, loadChat throws: the page says so in one plain line
// naming Barkpark, with Check again (not the framework's error box). Once the read works again,
// Check again opens the bot (control). Run with the stand-in's computer enrolled.
// The failed page has no .app, so open()'s ready wait never ends: this navigates itself and waits
// for the line, hydrated. It never throws out of the script, and leaves the computers readable.
export async function hostsUnread({ check, ev, base, until, wait, stub, page }) {
  const look = () => ev(() => { const l = document.querySelector('.load-failed'); return { line: l?.textContent ?? null, again: !!l?.querySelector('button'), live: !!l && Object.keys(l).some((k) => k.startsWith('__reactFiber$')), framework: /Something went wrong/.test(document.body.innerText), prompt: !!document.querySelector('.prompt') }; });
  try {
    stub.failHosts = true;
    await page.send('Page.navigate', { url: `${base}/` });
    await until(async () => { const l = await look(); return l.line !== null && l.live; }, 30000, 'the not-read line').catch(() => {});
    await wait(300);
    const down = await look().catch((e) => ({ error: String(e) }));
    stub.failHosts = false;
    check("when Barkpark cannot list the computers, / shows one plain line naming Barkpark with Check again, not the framework's error box", /Barkpark could not be read/.test(down.line ?? '') && down.again && !down.framework && !down.prompt, down);
    await ev(() => document.querySelector('.load-failed button')?.click()).catch(() => {});
    await until(async () => (await look()).prompt, 15000, 'the bot after Check again').catch(() => {});
    await wait(300);
    const up = await look().catch((e) => ({ error: String(e) }));
    check('control: once the computers can be read, Check again opens the bot and the line is gone', up.prompt && up.line === null && !up.framework, up);
  } catch (e) {
    check('the failed-hosts checks ran to their end', false, String(e));
  } finally {
    stub.failHosts = false;
  }
}
