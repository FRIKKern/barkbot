// A look that fails to save is said in the avatar editor in a low window too (Views.tsx). Its line comes after the editor
// was placed to just fit, so the editor is placed again: in windows 380, 400, 420 and 460 high the whole line and its Try
// again are in view (before, at 400 and 420 they lay under the edge of the editor's own scroll box, with nothing to show it).
// Then a wheel takes the avatar behind the panel's head: the editor stays, under the head, with the line and Undo in view.
// A tab with less in it does not let the editor down again. The save tried again fails in longer words, and the editor is
// closed and opened with them: the whole line and its Try again are in view both times.
// `id`/`name` is a made bot; its saves are made to fail in the stand-in Barkpark. Control: no line before the pick.
const PICKS = [[380, 'Green'], [400, 'Cyan'], [420, 'Violet'], [460, 'Magenta']];

export async function avatarLow({ check, precondition, ev, open, base, until, wait, click, writes, id, name, stub, page, shot = async () => {} }) {
  const key = `barkbot.bot.${id}`;
  const size = async (height) => { await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height, deviceScaleFactor: 1, mobile: false }); await until(() => ev((h) => innerHeight === h, height), 5000, 'the size').catch(() => {}); };
  const look = () => ev(() => {
    const ed = document.querySelector('.avatar-editor'), body = ed?.querySelector('.avatar-body')?.getBoundingClientRect(), p = ed?.querySelector('.avatar-failed'), e = ed?.getBoundingClientRect();
    const seen = (el) => { if (!el) return false; const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!hit && el.contains(hit); };
    const r = p?.getBoundingClientRect(), f = document.querySelector('.who-face').getBoundingClientRect();
    return { open: !!ed, top: e && Math.round(e.top * 10) / 10, foot: e && Math.round((innerHeight - e.bottom) * 10) / 10, line: !!p, whole: !!r && r.top >= body.top - 0.5 && r.bottom <= Math.min(body.bottom, innerHeight) + 0.5, again: seen(p?.querySelector('.look-again')), undo: seen(ed?.querySelector('[aria-label="Undo last avatar change"]')), avatar: Math.round(f.bottom) };
  });
  const got = {}, tabs = {}, twice = {}, reopened = {}; let under = null;
  const face = async () => { await click(...(await ev(() => { const r = document.querySelector('.who-face').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }))); await wait(300); };
  const pick = (tab) => ev((t) => [...document.querySelectorAll('.avatar-tab')].find((b) => b.textContent.trim() === t).click(), tab);
  try {
    for (const [h, colour] of PICKS) {
      await size(h); await open(`${base}/?bot=${id}`);
      await until(() => ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n && !!document.querySelector('.who-face'), name), 15000, `${name}'s page`).catch(() => {});
      await wait(300);
      await face();
      const before = await look(), from = writes().length;
      precondition(`${h} high: ${name}'s avatar editor is open, with no line`, before.open && !before.line, before);
      const stood = [before.top];
      for (const t of ['Generate', 'Upload', 'Bot']) { await pick(t); await wait(150); stood.push((await look()).top); if (t === 'Generate') await shot(`generate-${h}-high`); }
      tabs[h] = stood;
      stub.fail.set(`PATCH ${key}`, 500);
      await ev((c) => document.querySelector(`.avatar-editor [aria-label="${c} character color"]`).click(), colour);
      await until(() => writes().slice(from).some((w) => w.key === key && w.failed), 5000, 'the failed save').catch(() => {});
      await until(async () => (await look()).line, 3000, 'the line').catch(() => {}); await wait(200);
      got[h] = await look();
      if (h === 400) {
        await shot('failed-look-400-high');
        for (let i = 0; i < 2; i++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 1030, y: h - 5, deltaX: 0, deltaY: 100 }); await wait(100); }
        await wait(400); under = await look();
      } else {
        const said = () => ev(() => document.querySelector('.avatar-failed')?.textContent ?? '');
        await ev(() => document.querySelector('.avatar-failed .look-again').click());
        await until(async () => /after 2 tries/.test(await said()), 5000, 'the second failure').catch(() => {}); await wait(200);
        twice[h] = { ...(await look()), words: /after 2 tries/.test(await said()) }; await shot(`failed-twice-${h}-high`);
        for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await until(async () => !(await look()).open, 3000, 'the editor to close').catch(() => {});
        await face(); reopened[h] = await look(); await shot(`opened-again-${h}-high`);
      }
      stub.fail.delete(`PATCH ${key}`);
    }
    check('a look that fails to save, in windows 380, 400, 420 and 460 high: the whole line and its Try again are in view, and the editor inside the window', Object.values(got).every((g) => g.line && g.whole && g.again && g.top >= 7.5 && g.foot >= 7.5), got);
    check('in the same windows, Generate, Upload and Bot again: the editor stands where it stood', Object.values(tabs).length === PICKS.length && Object.values(tabs).every((t) => t.length === 4 && t.every((v) => Math.abs(v - t[0]) <= 0.5)), tabs);
    const shows = (g) => g.open && g.line && g.whole && g.again && g.top >= 7.5 && g.foot >= 7.5;
    check('the save tried again fails in longer words: the whole line and its Try again are in view', Object.values(twice).length === 3 && Object.values(twice).every((g) => g.words && shows(g)), twice);
    check('the editor closed and opened again with that line: it is in view, with its Try again', Object.values(reopened).length === 3 && Object.values(reopened).every(shows), reopened);
    check('a wheel then takes the avatar behind the panel\'s head: the editor stays, with the line, Try again and Undo in view', under.avatar <= 60 && under.open && under.whole && under.again && under.undo, under);
  } finally {
    stub.fail.delete(`PATCH ${key}`);
    await page.send('Emulation.clearDeviceMetricsOverride');
    await open(`${base}/?bot=${id}`);
  }
}
