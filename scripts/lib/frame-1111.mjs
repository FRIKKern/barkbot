// The rail and the right panel at rest, as Grok 1.11.1 draws them (pictures of the real app at 1042 x 760, 1x,
// 22 December 2026; decision 0014). At that very size: no mark of its own on the main bot, which its tile still
// says in words; no arrow on Create a routine; New Bot 40 above Connect apps, and the account button 44 square;
// the panel's tabs at y 194 and its cards at 268, 366 and 480, their titles above them. Drawn at 2x here, as every
// rule is, a card's edge is half a pixel, so the cards are 1 lower in height and stand at 268, 365 and 478 (panel-cards
// in grok-1.11.1.mjs has the same).
// Controls: Connect apps stands where it did.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the panel open on Activity.
export async function frame1111({ check, precondition, ev, open, base, until, page }) {
  const look = () => ev(() => {
    const box = (e) => { const r = e?.getBoundingClientRect(); return r && r.width ? [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10) : null; };
    const q = (s) => document.querySelector(s);
    const main = q('.rail-main .rail-tile');
    const sections = [...document.querySelectorAll('aside.details .section')].map((s) => ({ title: s.querySelector('.section-title span')?.textContent, at: box(s.querySelector('.section-title')), card: box(s.querySelector('.card')) }));
    const routine = [...document.querySelectorAll('aside.details button.row')].find((b) => b.textContent.includes('Create a routine'));
    return {
      main: main ? { label: main.getAttribute('aria-label'), marks: main.querySelectorAll('.badge, [aria-label="Main Bot"]').length } : null,
      routine: routine ? { icons: routine.querySelectorAll('svg').length, chevron: !!routine.querySelector('.row-chevron') } : null,
      newBot: box(q('.rail-foot button[aria-label="New Bot"]')),
      connect: box(q('.rail-foot button[aria-label="Connect apps"]')),
      account: box(q('.rail-foot button[aria-label="Open account menu"]')),
      tabs: box(q('aside.details [role=tablist]')),
      sections,
    };
  });
  const near = (a, b) => !!a && b.every((v, i) => v === null || Math.abs(a[i] - v) <= 0.6);
  const middle = (b) => (b ? b[1] + b[3] / 2 : null);

  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1042, height: 760, deviceScaleFactor: 2, mobile: false });
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => (await look()).sections.length >= 3, 15000, 'the oracle scene').catch(() => {});
    const l = await look();
    precondition('the oracle scene is up at 1042 with the rail and the panel\'s three cards', !!l.main && !!l.routine && l.sections.length >= 3 && !!l.newBot, l);

    check('the main bot has no mark of its own, and its tile still ends its name with Main Bot', l.main.marks === 0 && /, Main Bot$/.test(l.main.label), l.main);
    check('Create a routine has its clock and no arrow at its right end', l.routine.icons === 1 && !l.routine.chevron, l.routine);
    check('New Bot is centred at y 638, 40 above Connect apps (control: Connect apps is at 678, as before)', Math.abs(middle(l.newBot) - 638) <= 0.6 && Math.abs(middle(l.connect) - 678) <= 0.6, { newBot: l.newBot, connect: l.connect });
    check('the account button is 44 square, from 22,704', near(l.account, [22, 704, 44, 44]), l.account);
    const [suggested, computer, voice] = l.sections;
    check("the panel's cards start at y 268, 365 and 478 at 2x, the first two 45 and 61 tall, each title's line 29 above its card and the tabs stand at y 194",
      near(suggested.card, [null, 268, null, 45]) && near(computer.card, [null, 365, null, 61]) && near(voice.card, [null, 478]) && l.sections.slice(0, 3).every((s) => Math.abs(s.card[1] - s.at[1] - 29) <= 0.6) && Math.abs(l.tabs[1] - 194) <= 0.6, { tabs: l.tabs, sections: l.sections });
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
