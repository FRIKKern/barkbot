// Seven places that neither light-narrow.mjs nor light-narrow-rest.mjs looks at, looked over with light-narrow's own `look` and
// `measurer`: each in light at 1280, 390 and 320 wide, and in dark at 390. The live page, with made-up words:
//   several      a question where several answers can be picked      picked   the same with two picked     picked-sent  and answered
//   leave        the bot asks leave to use a connected app          change   and to change a file         decided      one allowed, one denied
//   lost         a picture and a file that could not be loaded, in the conversation
//   lost-picture  that picture opened                               lost-file  that file opened
//   no-library   the Library with nothing in it, in the panel       languages  the Language list over the Voice window
//   mark-up      the picture viewer with Mark up on, a line drawn, and the line that says why Done gave no copy
//   accent, language   Settings after a press on each. Neither has a list on the live page (Settings.tsx): the press says so, and that is looked at.
// On each it fails on what light-narrow-rest fails on (cut, sideways, over, past, faint, dim), and on
//   out       words of a question's or a permission's card that stand out over the card's own side
// A place that does not come up, or where fewer words, controls or marks are found than it must have, fails. First a control: a broken
// page, where a pale word, a cut one, two buttons over each other, a pale icon, a pale dot and a word out over its card are each found.
// BARKBOT_SHOTS=<folder> saves 56 pictures, <place>-<theme>-<width>.png.
import { ALLOWED, HEIGHT, drawing, idOf, measurer } from './light-narrow.mjs';

const MORE_ALLOWED = [...ALLOWED,
  { fault: 'cut', sel: '.decided-detail', why: 'the first line of what was allowed or denied, on one line of its card, ends in three dots in both themes (cards.css .decided-detail)' },
  { fault: 'cut', sel: '.viewer-line', why: 'the bot\'s last message under a large picture, on one line, ends in three dots, and the arrow beside it shows it whole (viewer.css .viewer-line)' },
  { fault: 'over', sel: '.markup-tools', why: 'the pens stand over a tall picture, as the zoom\'s pill does, on a ground of their own (viewer.css .markup-tools)' },
];

const ICONS = { sel: 'svg', not: '.mark, .face, .face-picture, .shape, [data-shape], .ca-art, .set-art, .set-promo-art, .set-avatar', ink: 'shapes', hide: 'svg { visibility: hidden !important; }' };
const BLANK = '.ask-letter.picked, .markup-pen > span, .probe-dot { background: transparent !important; }';
/** What is drawn and must be seen. A yellow pen is known by its edge in light, where yellow itself reads 1.3:1; in dark by its colour. */
const marks = (theme) => [ICONS,
  { sel: `.ask-letter.picked, .probe-dot, .markup-pen${theme === 'light' ? ":not([aria-label='Yellow pen'])" : ''} > span`, ink: 'backgroundColor', hide: BLANK },
  { sel: `.markup-pen[aria-pressed='true']${theme === 'light' ? ", .markup-pen[aria-label='Yellow pen'] > span" : ''}`, ink: 'borderLeftColor', hide: '.markup-pen, .markup-pen > span { border-color: transparent !important; }' },
  { sel: '.viewer-thumb.on', ink: 'borderLeftColor', outside: true, hide: '.viewer-thumb { border-color: transparent !important; }' },
];

const COMBOS = [['light', 1280], ['light', 390], ['light', 320], ['dark', 390]];

const TALK = [
  { role: 'user', source_markdown: 'The ground is dry at last. What do I start with?' },
  { role: 'assistant', source_markdown: 'Rake the long bed level, then mark a row with a string so the seeds stand straight.' },
  { role: 'user', source_markdown: 'Done. The string is up.' },
  { role: 'assistant', source_markdown: 'Good. Then we choose what goes where.' },
].map((r, i) => ({ seq: i + 1, ...r }));

const QUESTION = 'Which lists should I bring up to date before the sowing starts?';
const FILE = 'sowingCalendarForTheLongBedByTheWall.md', LAST = 'The list of tools in the shed';
const input = { questions: [{ question: QUESTION, header: 'Lists', multiSelect: true, options: [
  { label: FILE, description: 'Its dates are from last year' },
  { label: 'The list of seeds', description: 'The marigolds are missing' },
  { label: LAST }] }] };
const row = (role, tool_name, request_id, approval_status, given, more = {}) => ({ seq: 40, role, source_markdown: tool_name, metadata: { request_id, tool_name, approval_status, input: given, ...more } });
const APP = ['mcp__garden_planner__list_beds_and_sowing_dates', { bed: 'the long bed by the wall', from: 'the last frost', with: ['beans', 'marigolds'] }];
const CHANGE = ['Edit', { file_path: '/garden/beds.txt', old_string: 'beans: the round bed\nchard: by the gate', new_string: 'beans: the long bed by the wall, where it is warm in the evening\nchard: by the gate' }];

const TALL = drawing(300, 900);
// Bytes no other rule has, so that nothing the browser kept can stand in for them.
const LOST_PICTURE = drawing(301, 203), LOST_FILE = Buffer.from('Gate: oil the hinge.\nShed: count the pots.\n');

export async function lightNarrowMore({ check, ev, open, base, until, wait, click, key, stub, page, session, host, windowFocus }) {
  const of = (theme) => measurer({ ev, page, shots: process.env.BARKBOT_SHOTS, allowed: MORE_ALLOWED, marks: marks(theme) });
  const measure = { light: of('light'), dark: of('dark') };
  const shown = (sel) => ev((s) => [...document.querySelectorAll(s)].some((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 1), sel);
  const comes = async (what) => { await until(what, 8000, 'it').catch(() => {}); await wait(350); };
  /** Presses the first visible `sel` whose words start with `text`, brought into view; false when there is none. */
  const press = async (sel, text = '') => {
    const at = await ev((s, t) => { const e = [...document.querySelectorAll(s)].find((x) => x.checkVisibility({ visibilityProperty: true }) && x.textContent.trim().startsWith(t)); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel, text);
    if (at) await click(...at);
    return !!at;
  };
  const mouse = (kind, x, y) => page.send('Input.dispatchMouseEvent', kind === 'mouseMoved' ? { type: kind, x, y } : { type: kind, x, y, button: 'left', buttons: kind === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const toEnd = async () => { await ev(() => { const el = document.querySelector('.transcript'); el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event('scroll')); }); await wait(250); };
  const size = async (width) => { await page.send('Emulation.setDeviceMetricsOverride', { width, height: HEIGHT[width], deviceScaleFactor: width < 600 ? 2 : 1, mobile: false }); await until(() => ev((w) => innerWidth === w, width), 5000, 'the size').catch(() => {}); };
  const held = (bytes, media_type, name) => ({ id: idOf(bytes), media_type, byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${idOf(bytes)}`, name });
  /** Whether the open bot waits for an answer: what is asked, read back from Barkpark, is shown only while its state says so. */
  const waits = (on) => { stub.fleet = on ? 'idle' : null; if (on) stub.stateBy.set(session, 'blocked'); else stub.stateBy.delete(session); };
  /** The live page with `more` under the conversation. */
  const live = async (more = []) => {
    waits(more.some((r) => r.metadata?.approval_status === 'pending'));
    stub.rows = [...TALK, ...more.map((r, i) => ({ ...r, seq: 40 + i }))];
    await open(`${base}/`);
    await until(() => ev((n) => document.querySelectorAll('.transcript .bubble').length >= n, TALK.length), 30000, 'the conversation').catch(() => {});
    await windowFocus(true);
  };
  /** Whether every word of the cards `sel` stands inside its card; else the first that does not, and by how much. */
  const inside = (sel) => ev((s) => {
    const cards = [...document.querySelectorAll(s)].filter((e) => e.checkVisibility());
    if (!cards.length) return `no ${s}`;
    for (const card of cards) {
      const box = card.getBoundingClientRect(), walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        // These two hold what is longer than they are: one ends in three dots, the other scrolls.
        if (!n.data.trim() || n.parentElement.closest('.decided-detail, .ask-detail')) continue;
        const range = document.createRange(); range.selectNodeContents(n);
        for (const r of range.getClientRects()) { const by = Math.max(r.right - box.right, box.left - r.left); if (by > 0) return `"${n.data.trim().slice(0, 50)}" stands ${Math.ceil(by)} px out over the card's side`; }
      }
    }
    return true;
  }, sel);

  /** What is wrong when the word on the button `sel` stands on more than one line; '' when it does not. */
  const broken = (sel) => ev((q) => {
    const e = document.querySelector(q); if (!e) return `no ${q}`;
    const range = document.createRange(); range.selectNodeContents(e);
    const tops = [...range.getClientRects()].filter((r) => r.width > 0).map((r) => r.top);
    return !tops.length || Math.max(...tops) - Math.min(...tops) > 8 ? `"${e.textContent}" is broken over lines` : '';
  }, sel);

  /** One place. `there`: true when it is up, else what is missing. `need`: the fewest words, controls and marks it must have. */
  const place = async (name, [t, width], roots, there, need) => {
    await mouse('mouseMoved', width - 2, HEIGHT[width] - 2); await wait(120); // nothing is lit under the pointer
    const up = await there().catch((e) => String(e)), got = await measure[t](roots, width, `${name}-${t}-${width}`);
    const whole = up === true && got.theme === t && got.width === width && got.words >= need[0] && got.controls >= need[1] && got.marks >= need[2];
    check(`${t}, ${width} wide, ${name}: it is up, no words are cut off, faint or out over their card, no icon, dot or edge is hard to see, nothing moves sideways and no two controls lie over each other`,
      whole && !got.cut.length && !got.sideways.length && !got.over.length && !got.past.length && !got.faint.length && !got.dim.length, { up, need, ...got });
  };

  const keep = { rows: stub.rows, fleet: stub.fleet, hosts: stub.hosts, state: stub.stateBy.get(session) };
  const run = Date.now().toString(36); // picks are kept by the ask's id: a second try begins with none
  try {
    stub.hosts = host(true);
    stub.pictures.set(`${session}/${idOf(TALL)}`, { data: TALL.toString('base64'), media_type: 'image/png' });
    for (const b of [LOST_PICTURE, LOST_FILE]) stub.pictures.set(`${session}/${idOf(b)}`, { status: 500 });
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

    let first = true;
    for (const at of COMBOS) {
      const [t, width] = at, phone = width < 600, id = (what) => `more-${what}-${t}-${width}-${run}`;
      await size(width);
      await ev((v) => localStorage.setItem('barkbot.theme', v), t);

      // 1. A question where several can be picked.
      await live([row('question', 'AskUserQuestion', id('several'), 'pending', input)]);
      if (first) {
        first = false;
        await ev(() => {
          const d = document.createElement('div'); d.id = 'light-narrow-probe';
          d.style.cssText = 'position:fixed;left:20px;top:100px;width:300px;height:260px;z-index:99;background:rgb(255,255,255);color:rgb(17,17,17);font-size:14px';
          const icon = (c, x) => `<svg viewBox="0 0 16 16" width="16" height="16" style="position:absolute;left:${x}px;top:10px;color:${c}"><path d="M2 8h12" stroke="currentColor" fill="none"/></svg>`;
          const dot = (c, x) => `<span class="probe-dot" style="position:absolute;top:10px;left:${x}px;width:12px;height:12px;background:${c}"></span>`;
          const line = (top, css, words) => `<p style="position:absolute;margin:0;left:10px;top:${top}px;${css}">${words}</p>`;
          const button = (x, words) => `<button style="position:absolute;left:${x}px;top:120px;width:60px;height:24px">${words}</button>`;
          const card = (top, name, words) => `<div class="${name}" style="position:absolute;left:10px;top:${top}px;width:90px">${words}</div>`;
          d.innerHTML = icon('rgb(200,200,200)', 10) + icon('rgb(60,60,60)', 50) + dot('rgb(255,204,0)', 90) + dot('rgb(140,100,0)', 130)
            + line(40, 'color:rgb(150,150,150)', 'pale words') + line(65, 'width:60px;overflow:hidden;white-space:nowrap', 'words cut short here') + line(90, '', 'good words')
            + button(10, 'one') + button(50, 'two') + card(160, 'probe-wide', 'aWordThatIsMuchWiderThanItsCard') + card(200, 'probe-good', 'words that break');
          document.body.append(d);
        });
        const p = await measure[t](['#light-narrow-probe'], width, null), wide = await inside('.probe-wide'), good = await inside('.probe-good');
        await ev(() => document.getElementById('light-narrow-probe')?.remove());
        check('control: pale words, words cut short, two buttons over each other, a pale icon, a yellow dot on white and a word out over its card are each found, and the good ones beside them are not',
          p.faint.length === 1 && p.faint[0].includes('pale words') && p.cut.length === 1 && p.cut[0].includes('cut short') && p.over.length === 1
          && p.marks === 4 && p.dim.length === 2 && ['svg', 'probe-dot'].every((x) => p.dim.some((d) => d.includes(x))) && /stands \d+ px out/.test(String(wide)) && good === true, { ...p, wide, good });
      }
      const pressed = () => ev(() => document.querySelectorAll(".ask .ask-choice[aria-pressed='true'] .ask-letter.picked").length);
      await comes(() => shown('.ask .ask-choice')); await toEnd();
      await place('several', at, ['main.convo'], async () => ((await ev(() => document.querySelectorAll('.ask .ask-choice').length)) === 3 && (await pressed()) === 0 && (await shown('.ask .ask-missing')) ? (await broken('.ask .ask-allow')) || inside('.ask.qcard') : 'no card with three choices, none picked'), [8, 5, 2]);
      for (const label of [FILE, LAST]) { await ev((l) => [...document.querySelectorAll('.ask .ask-choice')].find((b) => b.textContent.includes(l))?.scrollIntoView({ block: 'center' }), label); await wait(120); await press('.ask .ask-choice', `${label === FILE ? 'A' : 'C'}${label}`); await wait(150); }
      await toEnd();
      await place('picked', at, ['main.convo'], async () => ((await pressed()) === 2 && (await ev(() => document.querySelector('.ask .ask-allow')?.disabled === false)) ? inside('.ask.qcard') : 'not two picked, with Send on'), [8, 5, 3]);
      await live([row('question', 'AskUserQuestion', id('answered'), 'allowed', input, { answers: { [QUESTION]: `${FILE}, ${LAST}` } })]);
      await comes(() => shown('.qcard-rows.several .ask-letter.picked')); await toEnd();
      await place('picked-sent', at, ['main.convo'], async () => ((await ev(() => document.querySelectorAll('.qcard-rows.several .ask-letter.picked').length)) === 2 ? inside('.qcard') : 'no answered card with two rows'), [4, 3, 4]);

      // 2. The bot asks leave: for a connected app, whose name is one long word, and for a change to a file. Then both, answered.
      await live([row('approval', APP[0], id('app'), 'pending', APP[1])]);
      await comes(() => shown('.ask-leave .ask-allow')); await toEnd();
      await place('leave', at, ['main.convo'], async () => ((await shown('.ask-leave .ask-deny')) && (await shown('.ask-leave .ask-detail')) ? inside('.ask-leave') : 'no card with Deny, Allow and what it is about'), [5, 5, 2]);
      await live([row('approval', CHANGE[0], id('change'), 'pending', CHANGE[1])]);
      await comes(() => shown('.ask-leave .diff-add')); await toEnd();
      await place('change', at, ['main.convo'], async () => ((await shown('.ask-leave .diff-del')) && (await shown('.ask-leave .diff-add')) ? inside('.ask-leave') : 'no card with lines out and in'), [6, 5, 2]);
      await live([row('approval', APP[0], id('yes'), 'allowed', APP[1]), row('approval', CHANGE[0], id('no'), 'denied', CHANGE[1])]);
      await comes(() => shown('.decided .decided-what')); await toEnd();
      await place('decided', at, ['main.convo'], async () => ((await ev(() => [...document.querySelectorAll('.decided .decided-what')].map((p) => p.textContent.split(':')[0]).join())) === 'You allowed,You denied' ? inside('.decided') : 'not one allowed and one denied'), [4, 3, 2]);

      // 3. A picture and a file Barkpark fails to give: in the conversation, then each opened.
      await live([{ role: 'user', source_markdown: 'Here is the gate, and my list.', attachments: [held(LOST_PICTURE, 'image/png', 'the gate.png'), held(LOST_FILE, 'text/plain', 'gate list.txt')] }]);
      await toEnd();
      const tile = () => ev(() => {
        const el = document.querySelector('.transcript .tile'), img = el?.querySelector('img');
        if (!el || !document.querySelector('.transcript .file-card')) return 'no picture and file in the conversation';
        if (img && !(img.complete && !img.naturalWidth)) return 'the picture is not lost, or is still being read';
        return [...el.querySelectorAll('.tile-broken svg')].some((e) => e.checkVisibility()) || 'the picture that could not be loaded is an empty square';
      });
      await comes(async () => { const s = await tile(); return s === true || /empty/.test(s); });
      await place('lost', at, ['main.convo'], tile, [3, 5, 3]);
      await press('.transcript .tile-open'); await comes(() => shown('.viewer .viewer-retry'));
      await place('lost-picture', at, ['.viewer'], () => shown('.viewer .viewer-retry'), [4, 4, 2]);
      await key('Escape'); await wait(250);
      await press('.transcript .file-card'); await comes(() => shown('.text-reader .reader-retry'));
      await place('lost-file', at, ['.text-reader'], async () => (await shown('.text-reader .reader-retry')) && ev(() => { const n = document.querySelector('.text-reader .reader-name'); return (!!n && n.scrollWidth <= n.clientWidth) || `the name "${n?.textContent}" is cut`; }), [4, 3, 1]);
      await key('Escape'); await wait(250);

      // 4 and 5. The panel: a Library with nothing in it, then the Voice window's Language list.
      await live();
      if (!(await shown('aside.details .close'))) await press('button[aria-label="View conversation details"]');
      await comes(() => shown('aside.details [role=tab]'));
      await press('aside.details [role=tab]', 'Library'); await comes(() => shown('aside.details .library-empty p'));
      await place('no-library', at, ['aside.details'], async () => (await shown('aside.details .library-empty p')) && ev(() => (!document.querySelector('aside.details .library-item') && document.querySelector('aside.details .library-empty p').textContent.startsWith('Pages, files')) || 'the Library has something in it'), [3, 3, 1]);
      await press('aside.details [role=tab]', 'Activity'); await wait(300);
      await press('aside.details [data-picker="voice-picker"]'); await comes(() => shown('.voice-dialog .voice-language .pick-value'));
      await press('.voice-dialog .voice-language .pick-value'); await comes(() => shown('.language-picker .option'));
      // Only the list is read: what it hangs over is behind it on purpose.
      await place('languages', at, ['.language-picker'], async () => (await shown(".language-picker .option[aria-selected='true']")) && shown('.voice-dialog'), [6, 6, 1]);

      // 6. Mark up on a tall picture, which goes up behind the pens and the line under them. The browser is made to give no copy, so that line has its words.
      await live([{ role: 'user', source_markdown: 'The hill from the path.', attachments: [held(TALL, 'image/png', 'the hill.png')] }]);
      await toEnd();
      await comes(() => ev(() => { const i = document.querySelector('.transcript .tile-open img'); return !!i?.complete && i.naturalWidth > 0; }));
      await press('.transcript .tile-open'); await comes(() => ev(() => !!document.querySelector('.viewer .viewer-stage img')?.naturalWidth));
      await press('.viewer [aria-label="Mark up image"]'); await comes(() => shown('.markup-tools'));
      const paper = await ev(() => { const r = document.querySelector('.markup-canvas')?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; });
      if (paper) {
        const y = paper.y + paper.h * 0.6;
        await mouse('mouseMoved', paper.x + paper.w * 0.2, y); await mouse('mousePressed', paper.x + paper.w * 0.2, y);
        for (let i = 1; i <= 6; i++) await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: paper.x + paper.w * (0.2 + 0.1 * i), y, button: 'left', buttons: 1 });
        await mouse('mouseReleased', paper.x + paper.w * 0.8, y); await wait(150);
      }
      await ev(() => { HTMLCanvasElement.prototype.toBlob = (done) => done(null); }); // the page is opened anew after this
      await press('.markup-word', 'Done'); await comes(() => ev(() => !!document.querySelector('.markup-said')?.textContent));
      await place('mark-up', at, ['.viewer'], () => ev((light) => {
        const said = document.querySelector('.markup-said'), yellow = document.querySelector(".markup-pen[aria-label='Yellow pen'] > span"), over = document.querySelector('.markup-canvas')?.getBoundingClientRect();
        if (!said?.textContent || !yellow || !over) return 'no pens, or no line under them';
        if (over.top > said.getBoundingClientRect().top) return 'the picture does not reach up behind the line';
        if ([...document.querySelectorAll('.markup-word')].filter((b) => !b.disabled && b.getAttribute('aria-disabled') !== 'true').map((b) => b.textContent).join() !== 'Undo,Done') return 'Undo and Done are not on';
        return !light || parseFloat(getComputedStyle(yellow).borderLeftWidth) >= 1 || 'the yellow pen has no edge, and yellow is hardly seen here';
      }, t === 'light'), [4, 7, 6]);

      // 7. Settings, from the list of bots, which is a drawer on a phone.
      await live();
      if (phone) { await press('.rail-toggle'); await comes(() => shown('.app[data-rail-open] aside.rail .rail-me')); }
      await press('button[aria-label^="Open account menu"]'); await comes(() => shown('.account-menu'));
      await press('.account-menu [role=menuitem]', 'Settings'); await comes(() => shown('.set-body'));
      for (const [name, sel, words] of [['accent', 'button.set-select[aria-label="Accent"]', 'Choosing an accent is not in BarkBot yet'], ['language', 'button.set-select[aria-label^="Language"]', "Choosing the app's language is not in BarkBot yet"]]) {
        const says = () => ev((w) => [...document.querySelectorAll('.set-note')].some((n) => n.textContent === w && n.checkVisibility()) || 'the press says nothing', words);
        await press(sel); await comes(async () => (await says()) === true);
        await place(name, at, ['[role=dialog][aria-label="BarkBot settings"]'], says, [5, 5, 3]);
      }
    }
  } finally {
    await ev(() => localStorage.removeItem('barkbot.theme')).catch(() => {});
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [] }).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    stub.rows = []; stub.fleet = keep.fleet; stub.hosts = keep.hosts;
    if (keep.state === undefined) stub.stateBy.delete(session); else stub.stateBy.set(session, keep.state);
    for (const b of [TALL, LOST_PICTURE, LOST_FILE]) stub.pictures.delete(`${session}/${idOf(b)}`);
    await open(`${base}/`).catch(() => {}); // the theme and the page's own toBlob go too
  }
}
