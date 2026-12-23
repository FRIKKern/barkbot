// A look that fails to save is said in the avatar editor in a low window too (Views.tsx). Its line comes after the editor
// was placed to just fit, so the editor is placed again: in windows 380, 400, 420 and 460 high the whole line and its Try
// again are in view (before, at 400 and 420 they lay under the edge of the editor's own scroll box, with nothing to show it).
// Then a wheel takes the avatar behind the panel's head: the editor stays, under the head, with the line and Undo in view.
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
  const got = {}; let under = null;
  try {
    for (const [h, colour] of PICKS) {
      await size(h); await open(`${base}/?bot=${id}`);
      await until(() => ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n && !!document.querySelector('.who-face'), name), 15000, `${name}'s page`).catch(() => {});
      await wait(300);
      await click(...(await ev(() => { const r = document.querySelector('.who-face').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }))); await wait(300);
      const before = await look(), from = writes().length;
      precondition(`${h} high: ${name}'s avatar editor is open, with no line`, before.open && !before.line, before);
      stub.fail.set(`PATCH ${key}`, 500);
      await ev((c) => document.querySelector(`.avatar-editor [aria-label="${c} character color"]`).click(), colour);
      await until(() => writes().slice(from).some((w) => w.key === key && w.failed), 5000, 'the failed save').catch(() => {});
      await until(async () => (await look()).line, 3000, 'the line').catch(() => {}); await wait(200);
      got[h] = await look();
      if (h === 400) {
        await shot('failed-look-400-high');
        for (let i = 0; i < 2; i++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 1030, y: h - 5, deltaX: 0, deltaY: 100 }); await wait(100); }
        await wait(400); under = await look();
      }
      stub.fail.delete(`PATCH ${key}`);
    }
    check('a look that fails to save, in windows 380, 400, 420 and 460 high: the whole line and its Try again are in view, and the editor inside the window', Object.values(got).every((g) => g.line && g.whole && g.again && g.top >= 7.5 && g.foot >= 7.5), got);
    check('a wheel then takes the avatar behind the panel\'s head: the editor stays, with the line, Try again and Undo in view', under.avatar <= 60 && under.open && under.whole && under.again && under.undo, under);
  } finally {
    stub.fail.delete(`PATCH ${key}`);
    await page.send('Emulation.clearDeviceMetricsOverride');
    await open(`${base}/?bot=${id}`);
  }
}
