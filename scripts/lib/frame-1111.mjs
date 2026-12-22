// The rail and the right panel at rest, as Grok 1.11.1 draws them (pictures of the real app at 1042 x 760, 1x,
// 22 December 2026; decision 0014). At that very size: no mark of its own on the main bot, which its tile still
// says in words; no arrow on Create a routine; New Bot 40 above Connect apps, and the account button 44 square;
// the panel's tabs at y 194 and its cards at 268, 366 and 480, their titles above them. Drawn at 2x here, as every
// rule is, a card's edge is half a pixel, so the cards are 1 lower in height and stand at 268, 365 and 478 (panel-cards
// in grok-1.11.1.mjs has the same).
// The message box: the + 8 from its left edge, the microphone and voice chat 8 from its right, at 1x and at 2x (a border
// of half a pixel is a whole one at 1x, which put them 9 in). The icons' outer sizes, line and all.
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

    // An icon's outer size: its drawing's own box and its line, in the size it is drawn at; `x`: its middle against its button's.
    const icons = await ev((all) => Object.fromEntries(Object.entries(all).map(([k, s]) => {
      const g = document.querySelector(s); if (!g) return [k, null];
      const z = g.getBoundingClientRect().width / 16, r = (v) => Math.round(v * 10) / 10, line = parseFloat(getComputedStyle(g).strokeWidth);
      const edges = [...g.querySelectorAll('path')].map((p) => { const b = p.getBBox(), w = getComputedStyle(p).stroke === 'none' ? 0 : line / 2; return [b.x - w, b.y - w, b.x + b.width + w, b.y + b.height + w]; });
      const [x0, y0, x1, y1] = [0, 1, 2, 3].map((i) => Math[i < 2 ? 'min' : 'max'](...edges.map((e) => e[i])));
      return [k, { size: [r((x1 - x0) * z), r((y1 - y0) * z)], line: r(line * z), x: r(((x0 + x1) / 2 - 8) * z) }];
    })), { newBot: '.rail-foot button[aria-label="New Bot"] .icon', apps: '.rail-foot button[aria-label="Connect apps"] .icon', plus: '.composer .round-act .icon', mic: '.composer .round-mic .icon', pencil: '.who-pencil .icon' });
    const drawn = (i, w, h, line, x) => !!i && Math.abs(i.size[0] - w) <= 0.4 && Math.abs(i.size[1] - h) <= 0.4 && Math.abs(i.line - line) <= 0.15 && Math.abs(i.x - x) <= 0.15;
    check('the icons are as large and as heavy as 1.11.1\'s: New Bot and Connect apps half a pixel left of the middle, the + with a line of 2, the microphone, the pencil',
      drawn(icons.newBot, 13.5, 13.5, 1.3, -0.5) && drawn(icons.apps, 14.3, 14.3, 1.3, -0.5) && drawn(icons.plus, 14, 14, 2, 0) && drawn(icons.mic, 9.9, 13.2, 1.1, 0) && drawn(icons.pencil, 12.5, 12.5, 1.2, 0), icons);

    const inBox = () => ev(() => { const b = document.querySelector('.convo .composer').getBoundingClientRect(), at = (s) => document.querySelector(`.convo .composer ${s}`).getBoundingClientRect(), r = (v) => Math.round(v * 100) / 100; return { dpr: devicePixelRatio, box: [r(b.left), r(b.right)], plus: r(at('.round-act').left), words: r(at('.prompt').left), mic: r(at('.round-mic').left), voice: r(at('.round-send').left) }; });
    const seen = [await inBox()];
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1042, height: 760, deviceScaleFactor: 1, mobile: false });
    await until(async () => (await inBox()).dpr === 1, 3000, 'one pixel to a point').catch(() => {});
    seen.push(await inBox());
    const is = (a, b) => Math.abs(a - b) <= 0.1;
    check('in the message box the + starts at 112, the words at 148, the microphone at 634 and voice chat at 670, at 1x as at 2x (control: the box itself is from 104 to 706)',
      seen[0].dpr === 2 && seen[1].dpr === 1 && seen.every((s) => is(s.box[0], 104) && is(s.box[1], 706) && is(s.plus, 112) && is(s.words, 148) && is(s.mic, 634) && is(s.voice, 670)), seen);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
