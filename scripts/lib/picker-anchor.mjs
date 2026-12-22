// The Voice dialog and the Language list open against their own rows (overlays/Pickers.tsx useRowFoot):
// each overlay's foot sits 4 above its row's top. Before, both feet were the 1040 x 760 capture's
// numbers, so once Hide on the Suggested card lifted the Voice chat rows the
// dialog landed on its own row. Control: on the oracle scene (/gate/oracle-turn-1040, Suggested
// shown) both feet are 4 above their rows too, wherever the cards over them put the rows. Then the live page (/), Suggested hidden.
const VOICE = 'button[data-picker="voice-picker"]';
const LANGUAGE = '.pick [role=combobox][aria-label="Language"]';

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
  // Opens the row's overlay, reads it, and closes it again.
  const pick = async (row, pop) => {
    await press(row);
    await until(async () => (await read(row, pop)).foot !== null, 3000, `the ${pop} overlay`).catch(() => {});
    await wait(200);
    const got = await read(row, pop);
    await key('Escape'); await wait(200);
    return got;
  };
  const both = async () => ({ voice: await pick(VOICE, '.voice-picker'), language: await pick(LANGUAGE, '.language-picker') });
  const near = (a, b) => a !== null && b !== null && Math.abs(a - b) <= 0.5;
  const anchored = (s) => near(s.voice.foot, s.voice.row - 4) && near(s.language.foot, s.language.row - 4);

  // Control: the oracle scene, its rows where the cards put them.
  await open(`${base}/gate/oracle-turn-1040`);
  await until(() => ev((s) => !!document.querySelector(s), VOICE), 15000, 'the oracle scene').catch(() => {});
  await wait(200);
  const captured = await both();
  precondition('the oracle scene shows the Voice and Language rows with Suggested over them', captured.voice.row !== null && captured.language.row !== null && captured.voice.suggested, captured);
  check('control: on the oracle scene the Voice dialog\'s foot and the Language list\'s are 4 above their rows, 30 apart', anchored(captured) && near(captured.language.foot - captured.voice.foot, 30), captured);

  // The live page: Hide on Suggested lifts the rows; each overlay follows its row.
  stub.hosts = host(true); stub.sessions = []; stub.rows = []; freshStore();
  await open(`${base}/`);
  await until(() => ev((s) => !!document.querySelector(s), VOICE), 30000, 'the live page with its Voice chat card').catch(() => {});
  await wait(300);
  const shown = await both();
  precondition('the live page shows the Voice and Language rows with Suggested over them', shown.voice.row !== null && shown.language.row !== null && shown.voice.suggested, shown);
  await press('aside.details .section-hide');
  await until(async () => !(await read(VOICE, '.voice-picker')).suggested, 5000, 'the Suggested card to go').catch(() => {});
  await wait(300);
  const hidden = await both();
  precondition('Hide removed Suggested and the Voice row moved up', !hidden.voice.suggested && hidden.voice.row !== null && hidden.voice.row < shown.voice.row - 1, { shown, hidden });
  check('with Suggested shown on the live page, the Voice dialog\'s and Language list\'s feet are 4 above their rows', anchored(shown), shown);
  check('after Hide on Suggested, the Voice dialog\'s and Language list\'s feet are 4 above their raised rows, the dialog inside the window', anchored(hidden) && hidden.voice.top >= -0.5, hidden);

  freshStore();
}
