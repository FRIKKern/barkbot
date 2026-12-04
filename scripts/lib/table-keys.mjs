// A reply's table wider than the bubble (app/src/components/Transcript.tsx TableBox) takes the keyboard
// focus: Tab reaches its box (tabindex 0, a region named by its header cells) and ArrowRight scrolls it
// sideways. Control: a table that fits stays out of the tab order, unlabelled, so Tab passes it by.
// Run inside the stand-in's open conversation (behaviour.mjs, after copyCode).
const TAB = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 };

export async function tableKeys({ check, precondition, ev, open, base, until, wait, key, stub, page }) {
  const cell = 'a_very_long_cell_that_will_not_wrap_'.repeat(4);
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'two tables' },
    { seq: 2, role: 'assistant', source_markdown: [
      '| Name | Size |', '|---|---|', '| a | 1 |',
      '',
      'And the wide one:',
      '',
      '| One | Two | Three |', '|---|---|---|', `| ${cell} | ${cell} | ${cell} |`,
    ].join('\n') },
  ];
  await open(`${base}/`);
  const boxes = () => ev(() => [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text .table-box')].map((b) => ({
    tab: b.getAttribute('tabindex'), role: b.getAttribute('role'), label: b.getAttribute('aria-label'), wide: b.scrollWidth > b.clientWidth,
  })));
  await until(async () => { const b = await boxes(); return b.length === 2 && b[1].tab === '0'; }, 30000, 'the wide table').catch(() => {});
  const before = await boxes();
  precondition('the live page shows the stored reply with a narrow and a wide table', before.length === 2 && !before[0].wide && before[1].wide, { before });
  // A stand-in focus point just before the narrow table: one Tab from it skips the narrow box and lands on the wide one.
  await ev(() => {
    const narrow = document.querySelector('.bubble[data-role="assistant"] .bubble-text .table-box');
    const b = document.createElement('button');
    b.id = '__tableKeysFrom';
    narrow.before(b);
    b.focus();
  });
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...TAB });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...TAB });
  await wait(60);
  const tabbed = await ev(() => {
    const [narrow, wide] = document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text .table-box');
    document.getElementById('__tableKeysFrom')?.remove();
    return { onWide: document.activeElement === wide, onNarrow: document.activeElement === narrow, left: wide.scrollLeft };
  });
  await key('ArrowRight');
  await until(async () => (await ev(() => document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text .table-box')[1]?.scrollLeft)) > 0, 2000, 'scrolled').catch(() => {});
  const moved = await ev(() => { const w = document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text .table-box')[1]; return { focused: document.activeElement === w, left: w.scrollLeft }; });
  check("a wide 3-column table: Tab reaches its box (tabindex 0, a region labelled 'Table: One, Two, Three') and ArrowRight moves scrollLeft above 0",
    before[1].tab === '0' && before[1].role === 'region' && before[1].label === 'Table: One, Two, Three'
      && tabbed.onWide && tabbed.left === 0 && moved.focused && moved.left > 0, { before, tabbed, moved });
  check('control: a narrow table is not in the tab order (no tabindex, role or label) and Tab passes it by',
    before[0].tab === null && before[0].role === null && before[0].label === null && !tabbed.onNarrow, { before, tabbed });
  stub.rows = [];
}
