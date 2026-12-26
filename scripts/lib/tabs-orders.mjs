// Made orders of what a person does in two or three tabs of one bot, always the same ones: writes, writes on, empties, sends, closes, loads again, puts a file
// beside it, goes to another bot and back. Each word is written once only, so it is known whose it is, where it stands, and whether its person took it away.
import {OLD, W, close, server, sleep, writer} from './tabs.mjs';
import {dice, full, roomy} from './kept-orders.mjs';

const TAILS = ['', '', ' ok', ' bring the drawings', ' I will be at the station at nine, and bring the drawings with me.'];
export const wordsOf = (text) => (text ?? '').match(/\bw\d+\b/g) ?? [];
/** The words the browser has for the bot, in any place a tab reads them from. */
export const onDisk = () => new Set(Object.entries(W.disk).filter(([k]) => /^barkbot\.(draft|own|out)\.ada(\.|$)/.test(k)).flatMap(([, v]) => wordsOf(v.replaceAll('\\n', ' '))));
export const ROOMS = ['room', 'nearly full', 'full', 'a row, but no id', 'refused', 'a row, but no id'];
/** `old`: with the version before (tabs.mjs OLD). `after`: called with what each step did. Answers the words that are somebody's still, those that were taken away,
 *  and what a new tab with room has in its box. */
export async function tabsOrder(seed, {locks = true, how = ROOMS[seed % ROOMS.length], files = seed % 4 === 3, old = false, after, step} = {}) {
  const d = dice(seed * 7 + 3), pick = (all) => all[Math.floor(d() * all.length)];
  let n = 0, f = 0;
  const word = () => `w${++n}${pick(TAILS)}`, dead = new Set(), deadFiles = new Set(), all = new Set(), sent = [];
  if (!locks) W.nolocks = true;
  let over = false; // whether a tab wrote its own words in the draft all tabs share
  W.disk = new Proxy(W.disk, {set: (o, k, v) => { if (k === 'barkbot.draft.ada' && v) over = true; o[k] = v; return true; }});
  const tabs = [];
  const many = 2 + (seed % 3 === 0), at = how === 'room' ? -1 : seed % 2 ? 0 : 2, room = how === 'refused' ? 0 : how === 'a row, but no id' ? 230 + Math.floor(d() * 300) : how === 'full' ? Math.floor(d() * 700) : 500 + Math.floor(d() * 1200);
  const fill = () => (how === 'refused' ? (W.quota = () => true) : full(room));
  if (at === 0) fill();
  for (let i = 0; i < many; i++) tabs.push(await writer('ada', old));
  const box = (t) => (t.m.bot === 'ada' ? t.m.box : (t.drafts.ada ?? {text: '', files: []})), has = (t) => new Set(wordsOf(box(t).text));
  // Closed with words that its line says are not kept: those are said, and not lost unsaid.
  const said = new Set(), shut = async (t, killed) => {
    const {notKept} = await import(new URL(`own-draft.ts?page=${t.n}`, old ? OLD : new URL('../../app/src/chat/', import.meta.url)).href);
    if (notKept?.('ada')) for (const w of has(t)) said.add(w);
    close(t, killed);
  };
  const act = async (t, what) => {
    const was = has(t), before = onDisk(), names = (x) => box(x).files.map((y) => y.name), had = names(t);
    over = false;
    if (what === 'type') t.write(word(), []);
    else if (what === 'more') t.write(`${t.m.box.text}\n${word()}`.trim());
    else if (what === 'file') t.write(t.m.box.text, [...t.m.box.files, {id: `f${seed}-${++f}`, name: `plan${f}.txt`, size: '3 B', data: 'YWJj'}]);
    else if (what === 'empty') t.write('', []);
    else if (what === 'send' || what === 'refuse') { sent.push(t.m.box.text); await Promise.race([t.send(what === 'send' ? 'ok' : 'refuse'), sleep(60)]); }
    else if (what === 'bot') { await t.show('bo'); t.write('and you'); await sleep(4); await t.show('ada'); }
    await sleep(6);
    for (const w of [...was, ...has(t)]) all.add(w);
    for (const w of was) if (!has(t).has(w) && !tabs.some((x) => x.open && x !== t && has(x).has(w))) dead.add(w);
    for (const x of had) if (!names(t).includes(x) && !tabs.some((y) => y.open && y !== t && names(y).includes(x))) deadFiles.add(x);
    after?.({t, n: tabs.indexOf(t), what, was: before, now: onDisk(), dead, own: has(t), over});
  };
  for (let i = 0; i < 9; i++) {
    if (i === at) fill();
    const open = tabs.filter((t) => t.open);
    step?.(tabs);
    const what = pick(['type', 'type', 'more', 'more', 'more', 'empty', 'send', 'refuse', 'close', 'load', 'bot', ...(files ? ['file', 'file'] : [])]);
    if (what === 'close' && open.length > 1) { await shut(pick(open), d() < 0.5); await sleep(4); }
    else if (what === 'load' || (what === 'close' && open.length < 2)) { const t = pick(open); await shut(t); await sleep(2); tabs[tabs.indexOf(t)] = await writer('ada', old, what === 'load' ? t.ses : undefined); await sleep(6); }
    else await act(pick(open), what);
  }
  step?.(tabs);
  const boxes = tabs.filter((t) => t.open).map((t) => t.m.box.text);
  for (const t of tabs) if (t.open) await shut(t);
  await sleep(4); const disk = onDisk();
  roomy(); const next = await writer('ada', old); await sleep(15);
  return {all, said, dead, deadFiles, disk, boxes, text: next.m.box.text, files: next.m.box.files.map((x) => x.name), line: next.m.box.line, sent, ran: server.ran.length};
}
