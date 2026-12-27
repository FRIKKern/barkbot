// Settings > General's Text size on the live page (app/src/chat/text-size.ts): Small, Default or
// Large resize the conversation's text and Prompt through --text, kept in this browser
// (barkbot.textSize) and put on <html data-text> before the first paint. Before this every size was
// fixed (a reply 15, Prompt 14) and only browser zoom read larger, which grew the rail too.
// A pick made in another window is on this one too, with no reload, and Settings, open here, says so.
// The control: a fresh browser (nothing kept) has today's sizes and no data-text; the rail's tile
// never changes; the gate scene (/gate/oracle-settings) shows no Text size row.
const SID = '00000000-0000-4000-8000-0000000007a5';
const KEY = 'barkbot.textSize';
const GROUP = '.overlay [role=radiogroup][aria-label="Text size"]';
// Put in before the page's own scripts: what <html data-text> holds at the first frame.
const FIRST = `window.__firstText = null; requestAnimationFrame(() => { window.__firstText = document.documentElement.getAttribute('data-text'); });`;

export async function textSize({ check, precondition, ev, open, base, page, click, wait, until, key, stub, host, session, freshStore }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const settings = async () => {
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
    await until(async () => !!(await ev((s) => document.querySelector(s), GROUP)), 5000, 'the Text size row').catch(() => {});
  };
  const close = () => clickOn('.overlay button[aria-label="Close dialog"]');
  const read = () => ev((g) => {
    const size = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).fontSize : null; };
    const tile = document.querySelector('.rail-tile');
    const r = tile?.getBoundingClientRect();
    return {
      text: document.documentElement.getAttribute('data-text'),
      kept: localStorage.getItem('barkbot.textSize'),
      reply: size('.bubble[data-role="assistant"]'),
      own: size('.bubble[data-role="user"]'),
      heading: size('.bubble[data-role="assistant"] .bubble-text h2'),
      prompt: size('main [role=textbox][aria-label="Prompt"]'),
      tile: tile ? { w: r.width, h: r.height, font: getComputedStyle(tile).fontSize } : null,
      radios: [...document.querySelectorAll(`${g} [role=radio]`)].map((b) => [b.textContent.trim(), b.getAttribute('aria-checked')]),
    };
  }, GROUP);
  const load = async () => {
    stub.opened = [];
    await open(`${base}/`);
    await until(async () => !!(await read()).reply, 15000, 'the stored reply').catch(() => {});
    await wait(300);
  };

  stub.hosts = host(true); stub.fleet = null; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear();
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'make it bigger' }, { seq: 2, role: 'assistant', source_markdown: '## Sizes\n\nA reply to read.' }];
  await ev((k) => localStorage.removeItem(k), KEY).catch(() => {});
  await load();
  const fresh = await read();
  precondition('the live page shows the stored reply, your message, Prompt and a rail tile', !!fresh.reply && !!fresh.own && !!fresh.prompt && !!fresh.tile, fresh);
  check(`control: a fresh browser (no ${KEY}) keeps today's sizes: a reply and your message 15px, its ## heading 18px, Prompt 14px, no data-text`, fresh.text === null && fresh.reply === '15px' && fresh.own === '15px' && fresh.heading === '18px' && fresh.prompt === '14px', fresh);

  await settings();
  const shown = await read();
  check('Settings > General has a Text size radio group of Small, Default and Large, Default picked', JSON.stringify(shown.radios) === JSON.stringify([['Small', 'false'], ['Default', 'true'], ['Large', 'false']]), shown);
  await clickOn(`${GROUP} [role=radio]:nth-child(3)`);
  await close();
  const large = await read();
  check('Large makes a reply and your message 18px, its ## heading a step up (21px), Prompt 17px (one under, as today), and is kept in this browser', large.text === 'large' && large.kept === 'large' && large.reply === '18px' && large.own === '18px' && large.heading === '21px' && large.prompt === '17px', large);
  check("the rail's tile never changes with the text size (control: its size and font under Default)", JSON.stringify(large.tile) === JSON.stringify(fresh.tile), { fresh: fresh.tile, large: large.tile });

  // A reload keeps it, on <html> before the first frame.
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FIRST });
  await load();
  const reloaded = { ...(await read()), first: await ev(() => window.__firstText) };
  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  check('after a reload Large holds (a reply 18px, Prompt 17px), and <html data-text> was large at the first frame', reloaded.first === 'large' && reloaded.reply === '18px' && reloaded.prompt === '17px', reloaded);

  // The arrow keys walk the group: Left from Large picks Default, which puts today's sizes back.
  await settings();
  await ev((g) => document.querySelector(`${g} [role=radio][aria-checked=true]`)?.focus(), GROUP);
  await key('ArrowLeft');
  await wait(200);
  const left = await read();
  const focused = await ev(() => document.activeElement?.textContent.trim() ?? null);

  // Picked in another window: a frame of the same address writes the pick, and this page hears of it as of any other window's.
  const elsewhere = async (size) => {
    await ev(([k, v]) => { let f = document.getElementById('elsewhere'); if (!f) { f = Object.assign(document.createElement('iframe'), { id: 'elsewhere', hidden: true }); document.body.append(f); } f.contentWindow.localStorage.setItem(k, v); }, [KEY, size]);
    await until(async () => (await read()).radios.some(([name, on]) => on === 'true' && name.toLowerCase() === size), 2000, `${size} from the other window`).catch(() => {});
    return read();
  };
  const theirs = { large: await elsewhere('large'), back: await elsewhere('default') };
  await ev(() => document.getElementById('elsewhere')?.remove());
  const picked = (r) => r.radios.filter(([, on]) => on === 'true').map(([name]) => name).join();
  check('Large picked in another window makes a reply 18px and Prompt 17px here with no reload, and Settings, open here, has Large picked; Default there puts both back (control: here it was Default before)',
    picked(left) === 'Default' && theirs.large.kept === 'large' && theirs.large.text === 'large' && theirs.large.reply === '18px' && theirs.large.prompt === '17px' && picked(theirs.large) === 'Large'
    && theirs.back.kept === 'default' && theirs.back.text === null && theirs.back.reply === '15px' && picked(theirs.back) === 'Default', theirs);
  await close();
  const back = await read();
  check('Left Arrow on Large picks Default (focus follows), which takes data-text off and puts 15px back on a reply and 14px on Prompt', JSON.stringify(left.radios) === JSON.stringify([['Small', 'false'], ['Default', 'true'], ['Large', 'false']]) && focused === 'Default' && back.text === null && back.kept === 'default' && back.reply === '15px' && back.prompt === '14px' && JSON.stringify(back.tile) === JSON.stringify(fresh.tile), { left, focused, back });

  // The gate scene keeps the captured rows: no Text size there.
  await ev((k) => localStorage.removeItem(k), KEY);
  await open(`${base}/gate/oracle-settings`);
  await wait(500);
  const gate = await ev((g) => ({ theme: !!document.querySelector('.overlay button[aria-label="Theme"]'), group: !!document.querySelector(g) }), GROUP);
  check('control: the gate scene shows Settings > General with no Text size row', gate.theme && !gate.group, gate);

  stub.rows = []; stub.sessions = []; freshStore();
}
