// Long lines at 390, and as wide as at 1440 (the live page, against the stand-in Barkpark).
//  1. The working line with words of 60 wide letters, alone and with the turn's running time: all of it inside the
//     transcript, the words ending in an ellipsis, the time whole and 8 after them. Before, it ran past the window.
//  2. The red line above the message box: its lines stand as text of its size does (18 for 13; before, 28), and a line that
//     is alone stands where it did, its middle 20 above the box.
// Control: at 1440 the same words are whole, with no ellipsis, 45 into the row and 6 down, as the oracle's; and at 390 the red line is more than one.
// Uses stub.holdSend, and flip (the working line waits for the bot's own state).
const WORDS = 'Working through every measurement'.padEnd(60, 'W');
export async function narrowLines({ check, precondition, ev, open, base, page, key, say, flip, until, wait, stub }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const row = () => ev(() => {
    const r = document.querySelector('.working:not(.leaving)'), l = r?.querySelector('.work-label'), t = r?.querySelector('.work-time'), box = document.querySelector('.transcript').getBoundingClientRect();
    if (!l) return null;
    const a = l.getBoundingClientRect(), b = t?.getBoundingClientRect(), o = r.getBoundingClientRect();
    return { words: l.textContent.length, x: Math.round((a.left - o.left) * 10) / 10, y: Math.round((a.top - o.top) * 10) / 10, right: Math.round(a.right), edge: Math.round(box.right), cut: l.scrollWidth > l.clientWidth, dots: getComputedStyle(l).textOverflow === 'ellipsis', wide: document.querySelector('.transcript').scrollWidth <= document.querySelector('.transcript').clientWidth, time: t && { text: t.textContent, gap: Math.round((b.left - a.right) * 10) / 10, right: Math.round(b.right) } };
  });
  const red = () => ev(() => {
    const e = document.querySelector('.convo > .composer-wrap .picture-refused'); if (!e) return null;
    const range = document.createRange(); range.selectNodeContents(e);
    const mids = [...new Set([...range.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top + r.height / 2)))].sort((a, b) => a - b), box = document.querySelector('.convo > .composer-wrap .composer').getBoundingClientRect();
    return { lines: mids.length, apart: mids.slice(1).map((m, i) => m - mids[i]), above: Math.round(box.top - mids.at(-1)), type: parseFloat(getComputedStyle(e).fontSize) };
  });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'measure it' }];
  let sid = null; const was = new Map(stub.stateBy);
  try {
    const seen = {};
    for (const width of [1440, 390]) {
      await size(width, 800); await open(`${base}/`);
      await until(() => ev(() => document.querySelectorAll('.bubble').length === 1), 15000, 'the stored message').catch(() => {});
      sid = stub.opened.at(-1); await until(() => stub.fleets.length > 0, 5000, 'the states').catch(() => {}); flip(sid, 'working');
      say('turn_started'); say('status', { native: { label: WORDS } });
      await until(async () => (await row())?.words === 60, 5000, 'the working line').catch(() => {}); await wait(400);
      const alone = await row();
      // The turn is a minute older: its time shows at the next tick.
      await ev(() => { const now = Date.now; window.__now = now; Date.now = () => now() + 65_000; });
      await until(async () => !!(await row())?.time, 4000, 'the running time').catch(() => {});
      const timed = await row();
      await ev(() => { Date.now = window.__now; });
      say('turn_completed'); flip(sid, 'idle'); await until(async () => !(await row()), 4000, 'the end of it').catch(() => {});
      seen[width] = { alone, timed };
    }
    const inside = (r) => !!r && r.words === 60 && r.right <= r.edge && r.wide && (!r.time || r.time.right <= r.edge);
    precondition('at both widths the working line has its 60 letters, and then the running time', [1440, 390].every((w) => seen[w].alone?.words === 60 && /^1m/.test(seen[w].timed?.time?.text ?? '')), seen);
    check('at 390 a long working line stays inside the conversation and ends in an ellipsis, also with its running time, whole and 8 after it', [seen[390].alone, seen[390].timed].every((r) => inside(r) && r.cut && r.dots) && seen[390].timed.time.gap === 8, seen[390]);
    check('control: at 1440 the same words are whole, 45 in and 6 down, and the time 8 after them', [seen[1440].alone, seen[1440].timed].every((r) => inside(r) && !r.cut && r.x === 45 && r.y === 6) && seen[1440].timed.time.gap === 8, seen[1440]);

    const lines = {};
    for (const width of [1440, 390]) {
      await size(width, 800); await open(`${base}/`);
      await until(() => ev(() => document.querySelectorAll('.bubble').length === 1), 15000, 'the stored message').catch(() => {});
      stub.holdSend = true;
      await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text: 'a line to read' }); await key('Enter');
      await until(() => stub.heldSends.length > 0, 8000, 'the send').catch(() => {});
      stub.holdSend = false; stub.heldSends.splice(0).forEach((answer) => answer(false));
      await until(async () => !!(await red()), 8000, 'the red line').catch(() => {}); await wait(200);
      lines[width] = await red();
      await ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); }); await wait(200);
    }
    check('the red line above the message box at 390: its lines are 18 apart for text of 13, not 28 (control: there are more than one)', lines[390]?.lines > 1 && lines[390].type === 13 && lines[390].apart.every((d) => Math.abs(d - 18) <= 1), lines[390]);
    check('one line of it stands where it did: its middle 20 above the box, and so does the last of several', lines[1440]?.lines === 1 && Math.abs(lines[1440].above - 20) <= 1 && Math.abs(lines[390].above - 20) <= 1, lines);
  } finally {
    if (sid) was.has(sid) ? stub.stateBy.set(sid, was.get(sid)) : stub.stateBy.delete(sid);
    stub.holdSend = false; stub.heldSends.splice(0).forEach((answer) => answer()); stub.rows = [];
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  }
}
