// The Voice window opens against its own row (overlays/Pickers.tsx useRowFoot), and the Language list
// against the Language row inside it: each foot sits 4 above its row's value. Before, the feet were the
// 1040 x 760 capture's numbers, so once Hide on the Suggested card lifted the Voice chat rows the
// dialog landed on its own row. Control: on the oracle scene (/gate/oracle-turn-1040, Suggested
// shown) both feet are 4 above their rows too, wherever the cards over them put the row, and the list's is 36 over the
// window's (its row is the window's last: 24 high, 8 over the foot). Then the live page (/), Suggested hidden.
const VOICE = 'button[data-picker="voice-picker"]';
const LANGUAGE = '.voice-dialog [role=combobox][aria-label="Language"]';

export async function pickerAnchor({ check, precondition, ev, open, base, click, key, wait, until, stub, host, freshStore }) {
  const read = (row, pop) => ev(([row, pop]) => {
    const r = document.querySelector(row)?.getBoundingClientRect();
    const p = document.querySelector(pop)?.getBoundingClientRect();
    return { row: r ? r.top : null, foot: p ? p.bottom : null, top: p ? p.top : null, suggested: !!document.querySelector('aside.details .section-hide') };
  }, [row, pop]);
  const press = async (sel) => {
    const at = await ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
    if (at) await click(...at);
  };
  // Opens the window, then the list in it, reads each, and closes both again (Escape twice).
  const pick = async (row, pop) => {
    await press(row);
    await until(async () => (await read(row, pop)).foot !== null, 3000, `the ${pop} overlay`).catch(() => {});
    await wait(200);
    return read(row, pop);
  };
  const both = async () => {
    const got = { voice: await pick(VOICE, '.voice-picker'), language: await pick(LANGUAGE, '.language-picker') };
    await key('Escape'); await wait(200); await key('Escape'); await wait(200);
    return got;
  };
  const near = (a, b) => a !== null && b !== null && Math.abs(a - b) <= 0.5;
  const anchored = (s) => near(s.voice.foot, s.voice.row - 4) && near(s.language.foot, s.language.row - 4);

  // Control: the oracle scene, its rows where the cards put them.
  await open(`${base}/gate/oracle-turn-1040`);
  await until(() => ev((s) => !!document.querySelector(s), VOICE), 15000, 'the oracle scene').catch(() => {});
  await wait(200);
  const captured = await both();
  precondition('the oracle scene shows the Voice row, and Language in its window, with Suggested over the row', captured.voice.row !== null && captured.language.row !== null && captured.voice.suggested, captured);
  check('control: on the oracle scene the Voice window\'s foot and the Language list\'s are 4 above their rows, the list\'s 36 over the window\'s', anchored(captured) && near(captured.voice.foot - captured.language.foot, 36), captured);

  // The live page: Hide on Suggested lifts the rows; each overlay follows its row.
  stub.hosts = host(true); stub.sessions = []; stub.rows = []; freshStore();
  await open(`${base}/`);
  await until(() => ev((s) => !!document.querySelector(s), VOICE), 30000, 'the live page with its Voice chat card').catch(() => {});
  await wait(300);
  const shown = await both();
  precondition('the live page shows the Voice row, and Language in its window, with Suggested over the row', shown.voice.row !== null && shown.language.row !== null && shown.voice.suggested, shown);
  await press('aside.details .section-hide');
  await until(async () => !(await read(VOICE, '.voice-picker')).suggested, 5000, 'the Suggested card to go').catch(() => {});
  await wait(300);
  const hidden = await both();
  precondition('Hide removed Suggested and the Voice row moved up', !hidden.voice.suggested && hidden.voice.row !== null && hidden.voice.row < shown.voice.row - 1, { shown, hidden });
  check('with Suggested shown on the live page, the Voice dialog\'s and Language list\'s feet are 4 above their rows', anchored(shown), shown);
  check('after Hide on Suggested, the Voice dialog\'s and Language list\'s feet are 4 above their raised rows, both inside the page', anchored(hidden) && hidden.voice.top >= -0.5 && hidden.language.top >= -0.5, hidden);

  freshStore();
}
