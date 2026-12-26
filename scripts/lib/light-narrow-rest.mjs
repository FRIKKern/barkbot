// The screens light-narrow.mjs leaves out, looked over with its own `look` and `measurer`: in light at 1280 and 390 wide, in dark
// at 390, and the likeliest to break in light at 320 too. The live page, with made-up words:
//   question  a question card before an answer     answered  and after it         away      the While you were away card
//   new-bot   the New Bot window                   mobile    Get BarkBot for mobile
//   jump      Jump to latest with its dot          connect   Connect apps         library   the Library with things in it
//   voice     the Voice window                     viewer    the picture viewer   reader    a file opened for reading
//   set-list  the Theme list in Settings           whats-new What's new in Settings
//   on-message, on-picture, on-bot                 what shows under the pointer only
//   connect-mac  This Mac in Connect apps, scrolled to, at 390 and in light at 760, where there are two narrow columns
//   computer  Bot's computer in a narrow panel, light at 700         files  sent files with long names, light at 700
// On each it fails on what light-narrow fails on (cut, sideways, over, past, faint), and on
//   dim       an icon, a dot or an edge a person needs to see, under 3:1 on the ground really behind it (WCAG 1.4.11)
// A screen that does not come up, or where fewer words, controls or marks are found than it must have, fails; and first a
// control: a pale icon, a pale dot, a pale edge and a pale edge round a picture put on the page are each found, and clear ones are not.
// BARKBOT_SHOTS=<folder> saves 46 pictures, <screen>-<theme>-<width>.png.
import { ALLOWED, HARBOR, HEIGHT, JUNIPER, NOTES, PICTURE, SH, SJ, idOf, measurer, rows } from './light-narrow.mjs';

const REST_ALLOWED = [...ALLOWED,
  { fault: 'cut', sel: '.away-line, .preview-line, .viewer-line', why: 'a bot\'s last message, shown short on purpose: it ends in three dots, in both themes (convo.css .away-line, base.css .preview-line, viewer.css .viewer-line)' },
  { fault: 'cut', sel: '.voice-line', why: 'what a voice is like, on one line of its card, ends in three dots in both themes, as captured (voice.css .voice-line)' },
  { fault: 'cut', sel: '.reader-name', why: 'a file\'s name longer than the room beside the buttons ends in three dots (cards.css .reader-name); that "garden notes.txt" is whole is asked of the reader itself, below' },
  { fault: 'faint', sel: '.ca-day > span:first-child', why: 'the weekday on the Calendar app\'s icon, in the icon\'s own red: a drawing, as captured, and the app\'s name stands beside it (views.css .ca-day)' },
  { fault: 'over', sel: '.voice-top', why: 'a voice\'s preview button stands in the corner of its card, as in the real app (voice.css .voice-top)' },
  { fault: 'over', sel: '.pic-actions', why: 'a sent picture\'s two buttons stand on the picture, as in the real app (transcript.css .pic-actions, 1.11.1)' },
];

/** What is drawn and must be seen. Left out: pictures (a bot's face, an app's picture, the QR code), and the quiet line round a field
 *  or a card, which is as faint in dark on purpose, as captured (base.css --wash-06, --wash-10). */
const MARKS = [
  { sel: 'svg', not: '.mark, .face, .face-picture, .shape, [data-shape], .ca-glyph, .ca-tile, .ca-stack, .ca-art, .mobile-code, .set-promo-art, .shape-btn, .swatch', ink: 'shapes', hide: 'svg { visibility: hidden !important; }' },
  { sel: '.msg-action', ink: 'color', hide: '.msg-action::before { background: transparent !important; }' },
  { sel: '.jump-dot, .unread, .bots-dot, .slider-fill, .slider-stop:not([data-past]), .probe-dot', ink: 'backgroundColor', hide: '.jump-dot, .unread, .bots-dot, .slider-fill, .slider-stop, .probe-dot { background: transparent !important; }' },
  { sel: ".voice-card[aria-checked='true'], .probe-edge", ink: 'borderLeftColor', hide: '.voice-card, .probe-edge { border-color: transparent !important; }' },
  { sel: '.viewer-thumb.on, .probe-ring', ink: 'borderLeftColor', outside: true, hide: '.viewer-thumb, .probe-ring { border-color: transparent !important; }' },
];

const COMBOS = [['light', 1280], ['light', 390], ['light', 320], ['dark', 390]];
const AT_320 = ['question', 'reader', 'new-bot', 'connect', 'voice', 'whats-new'];
/** The screens of dark at 390 that are laid out otherwise than dark at 1280, and so are pictured, and the Voice window for Speed's blue on
 *  its track; the others are measured there. */
const DARK = ['question', 'connect', 'library', 'voice'];
export const restPictured = (screen, theme, width) => (theme === 'dark' ? DARK.includes(screen) : width !== 320 || AT_320.includes(screen));

const QUESTION = 'Which bed should get the beans this year, now that the wall keeps the evening warm?';
const input = { questions: [{ question: QUESTION, header: 'Beds', multiSelect: false, options: [
  { label: 'The long bed by the wall', description: 'Warm, but the marigolds are there already' },
  { label: 'The round bed', description: 'Full sun from ten to four' },
  { label: 'Neither: sow them in pots' }] }] };
const asked = (status, answers) => ({ seq: 40, role: 'question', source_markdown: 'AskUserQuestion', metadata: { request_id: `rest-${status}`, tool_name: 'AskUserQuestion', approval_status: status, input, ...(answers ? { answers } : {}) } });

export async function lightNarrowRest({ check, ev, open, base, until, wait, click, key, stub, page, session, host, say, flip, windowFocus }) {
  const measure = measurer({ ev, page, shots: process.env.BARKBOT_SHOTS, allowed: REST_ALLOWED, marks: MARKS });
  const shown = (sel) => ev((s) => [...document.querySelectorAll(s)].some((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 1), sel);
  const comes = async (what) => { await until(what, 8000, 'it').catch(() => {}); await wait(350); };
  /** The middle of the first visible `sel` whose words start with `text`, brought into view; null when there is none. */
  const middle = (sel, text = '', block = 'nearest') => ev((s, t, b) => { const e = [...document.querySelectorAll(s)].find((x) => x.checkVisibility({ visibilityProperty: true }) && x.textContent.trim().startsWith(t)); if (!e) return null; e.scrollIntoView({ block: b }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel, text, block);
  const press = async (sel, text) => { const at = await middle(sel, text); if (at) await click(...at); return !!at; };
  const move = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  const scrollTo = (where) => ev((w) => { const el = document.querySelector('.transcript'); el.scrollTop = w === 'end' ? el.scrollHeight : w; el.dispatchEvent(new Event('scroll')); }, where);
  const size = async (width) => { await page.send('Emulation.setDeviceMetricsOverride', { width, height: HEIGHT[width], deviceScaleFactor: width < 600 ? 2 : 1, mobile: false }); await until(() => ev((w) => innerWidth === w, width), 5000, 'the size').catch(() => {}); };
  const talk = rows(session);
  /** Whether the open bot waits for an answer. A question read back from Barkpark is shown only while its state says so, as after a reload. */
  const waits = (on) => { stub.fleet = on ? 'idle' : null; if (on) stub.stateBy.set(session, 'blocked'); else stub.stateBy.delete(session); };
  /** The live page with `more` under the conversation. */
  const live = async (more = []) => {
    stub.rows = [...talk, ...more];
    await open(`${base}/`);
    await until(async () => (await ev(() => document.querySelectorAll('.transcript .bubble').length)) >= 16, 30000, 'the conversation').catch(() => {});
    await until(() => ev(() => { const i = document.querySelector('.tile-open img'); return !!i?.complete && i.naturalWidth > 0; }), 8000, 'the picture').catch(() => {});
    await scrollTo('end'); await wait(300);
  };

  /** One screen. `need`: the fewest words, controls and marks it must have, and by name a mark that must be among the measured. `under`: the
   *  pointer stays where it is. */
  const screen = async (name, [t, width], roots, there, need, under = false) => {
    if (width === 320 && !AT_320.includes(name)) return;
    if (!under) { await move(width - 2, HEIGHT[width] - 2); await wait(120); }
    const up = await there().catch((e) => String(e)), got = await measure(roots, width, restPictured(name, t, width) ? `${name}-${t}-${width}` : null);
    const whole = up === true && got.theme === t && got.width === width && got.words >= need[0] && got.controls >= need[1] && got.marks >= need[2] && (!need[3] || got.asked.some((m) => m.startsWith(`${need[3]} in `)));
    check(`${t}, ${width} wide, ${name}: it is up, no words are cut off or faint, no icon, dot or edge is hard to see, nothing moves sideways and no two controls lie over each other`,
      whole && !got.cut.length && !got.sideways.length && !got.over.length && !got.past.length && !got.faint.length && !got.dim.length, { up, need, ...got });
  };
  /** The file reader: the name of "garden notes.txt" is whole, and Copy, Download and Close are whole, 36 high at least, and what a press there meets. */
  const readerUp = async () => (await shown('.text-reader .reader-line')) && ev(() => {
    const n = document.querySelector('.text-reader .reader-name'), buttons = [...document.querySelectorAll('.text-reader .reader-top button')];
    if (!n || n.scrollWidth > n.clientWidth) return `the name "${n?.textContent}" is cut`;
    const bad = buttons.filter((b) => { const r = b.getBoundingClientRect(), h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.height < 35.9 || r.width < 35.9 || b.scrollWidth > b.clientWidth || r.right > innerWidth || !(h && b.contains(h)); });
    return (buttons.length === 3 && !bad.length) || `${buttons.length} buttons; not whole or not to be pressed: ${bad.map((b) => b.textContent || b.getAttribute('aria-label')).join(', ')}`;
  });
  /** This Mac in Connect apps, scrolled to: its six apps are all in sight, and what each does is read whole. */
  const MAC = '.connect-apps section:has(.ca-open-mac)';
  const mac = async (at) => {
    await ev((s) => document.querySelector(s)?.scrollIntoView({ block: 'start' }), MAC); await wait(250);
    await screen('connect-mac', at, [MAC], () => ev((s) => {
      const list = document.querySelector('.connect-apps .view-scroll')?.getBoundingClientRect(), apps = [...document.querySelectorAll(`${s} .ca-app`)];
      const out = apps.filter((a) => { const r = a.getBoundingClientRect(); return !list || r.top < list.top - 1 || r.bottom > list.bottom + 1; }).length;
      const cut = apps.flatMap((a) => [...a.querySelectorAll('.ca-name > span')]).filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent);
      return (apps.length === 6 && !out && !cut.length) || `${apps.length} apps, ${out} out of sight, cut: ${cut.join(', ')}`;
    }, MAC), [16, 12, 0]);
  };

  const kept = { rows: stub.rows, fleet: stub.fleet, hosts: stub.hosts, sessions: stub.sessions, prefs: new Map(stub.prefs), state: stub.stateBy.get(session) };
  try {
    waits(false);
    stub.hosts = host(true);
    stub.pictures.set(`${session}/${idOf(PICTURE)}`, { data: PICTURE.toString('base64'), media_type: 'image/png' });
    stub.pictures.set(`${session}/${idOf(NOTES)}`, { data: NOTES.toString('base64'), media_type: 'text/plain' });
    const own = (id) => ({ id, execution_target: 'registered_host', execution_host_id: stub.hosts[0].id, inserted_at: '2026-11-15T09:00:00Z', status: 'active' });
    stub.sessions = [...stub.sessions, own(SH), own(SJ)];
    stub.prefs.set('barkbot.bots', { ids: [...(kept.prefs.get('barkbot.bots')?.ids ?? []), HARBOR, JUNIPER] });
    for (const [id, name, session_id] of [[HARBOR, 'Harbor', SH], [JUNIPER, 'Juniper', SJ]]) stub.prefs.set(`barkbot.bot.${id}`, { name, host_id: stub.hosts[0].id, session_id, created_at: '2026-11-15T09:00:00Z' });
    for (const [id, text] of [[SH, 'The boats are in, and the nets hang by the long wall to dry until the morning.'], [SJ, 'The hedge is cut.']]) stub.rowsBy.set(id, [{ seq: 1, role: 'user', source_markdown: 'How is it going?' }, { seq: 2, role: 'assistant', source_markdown: text }]);
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

    let first = true;
    for (const at of COMBOS) {
      const [t, width] = at, phone = width < 600;
      await size(width);
      await ev((v) => localStorage.setItem('barkbot.theme', v), t);

      waits(true);
      await live([asked('pending')]);
      await windowFocus(true);
      if (first) {
        first = false;
        await ev(() => {
          const d = document.createElement('div'); d.id = 'light-narrow-probe';
          d.style.cssText = 'position:fixed;left:20px;top:100px;width:300px;height:200px;z-index:99;background:rgb(255,255,255);color:rgb(17,17,17)';
          const icon = (c, x) => `<svg viewBox="0 0 16 16" width="16" height="16" style="position:absolute;left:${x}px;top:10px;color:${c}"><path d="M2 8h12" stroke="currentColor" fill="none"/></svg>`;
          const box = (cls, css, x) => `<span class="${cls}" style="position:absolute;top:60px;left:${x}px;${css}"></span>`;
          d.innerHTML = icon('rgb(200,200,200)', 10) + icon('rgb(60,60,60)', 50)
            + box('probe-dot', 'width:8px;height:8px;background:rgb(180,210,255)', 10) + box('probe-dot', 'width:8px;height:8px;background:rgb(10,80,200)', 50)
            + box('probe-edge', 'width:40px;height:40px;border:1px solid rgb(230,230,230)', 90) + box('probe-edge', 'width:40px;height:40px;border:1px solid rgb(90,90,90)', 150)
            + box('probe-ring', 'width:40px;height:40px;border:1px solid rgb(230,230,230);background:rgb(30,30,30)', 205) + box('probe-ring', 'width:40px;height:40px;border:1px solid rgb(90,90,90);background:rgb(100,100,100)', 252);
          document.body.append(d);
        });
        const p = await measure(['#light-narrow-probe'], width, null);
        await ev(() => document.getElementById('light-narrow-probe')?.remove());
        check('control: a pale icon, a pale dot, a pale edge and a pale edge round a picture are each found, and the clear ones beside them are not',
          p.marks === 8 && p.dim.length === 4 && ['svg', 'probe-dot', 'probe-edge', 'probe-ring'].every((x) => p.dim.some((d) => d.includes(x))), p);
      }

      await comes(() => shown('.ask .ask-choice')); await scrollTo('end'); await wait(200);
      await screen('question', at, ['main.convo'], () => ev(() => document.querySelectorAll('.ask .ask-choice').length >= 3), [7, 6, 2]);
      waits(false);
      if (width !== 320) {
        await live([asked('allowed', { [QUESTION]: 'The round bed' })]);
        await comes(() => shown('.qcard .ask-letter.picked')); await scrollTo('end'); await wait(200);
        await screen('answered', at, ['main.convo'], () => shown('.qcard .ask-letter.picked'), [5, 4, 2]);

        // Under the pointer: a message's buttons, then a sent picture's.
        const mine = await middle('.turn-user.has-actions:not(.turn-attached) > .bubble', '', 'center'); await wait(250);
        if (mine) { const again = await middle('.turn-user.has-actions:not(.turn-attached) > .bubble', ''); await move(...again); await wait(350); }
        await screen('on-message', at, ['main.convo'], () => shown('.msg-actions:not(.pic-actions) .msg-action'), [4, 5, 3], true);
        const tile = await middle('.transcript .tile-open', '', 'center'); await wait(250);
        if (tile) { await move(...(await middle('.transcript .tile-open'))); await wait(350); }
        await screen('on-picture', at, ['main.convo'], () => shown('.pic-actions .msg-action'), [2, 5, 3], true);

        await press('.transcript .tile-open'); await comes(() => shown('.viewer .viewer-stage img'));
        await screen('viewer', at, ['.viewer'], () => ev(() => !!document.querySelector('.viewer .viewer-stage img')?.naturalWidth), [2, 4, 3, 'button.viewer-thumb.on']);
        await key('Escape'); await wait(250);
        await press('.transcript .file-card'); await comes(() => shown('.text-reader .reader-line'));
        await screen('reader', at, ['.text-reader'], readerUp, [4, 3, 1]);
        await key('Escape'); await wait(250);

        // A reply lands under what is read: the dot on Jump to latest.
        await scrollTo(0); await comes(() => shown('.jump-latest'));
        say('turn_started'); say('text_delta', { native: { delta: 'One more thing: the chard can go in the shade.' } }); say('turn_completed');
        await comes(() => shown('.jump-dot'));
        await screen('jump', at, ['main.convo'], () => shown('.jump-dot'), [3, 4, 4]);
        await live();
      } else {
        await live();
        const card = await middle('.transcript .file-card', '', 'center'); await wait(250);
        if (card) { await click(...(await middle('.transcript .file-card'))); await comes(() => shown('.text-reader .reader-line')); }
        await screen('reader', at, ['.text-reader'], readerUp, [4, 3, 1]);
        await key('Escape'); await wait(250);
      }

      // The panel: the Library, then the Voice window over Activity.
      if (!(await shown('aside.details .close'))) await press('button[aria-label="View conversation details"]');
      await comes(() => shown('aside.details [role=tab]'));
      if (width !== 320) {
        await press('aside.details [role=tab]', 'Library'); await comes(() => shown('aside.details .library-item'));
        await screen('library', at, ['aside.details'], () => ev(() => document.querySelectorAll('aside.details .library-item').length >= 2), [5, 5, 2]);
        await press('aside.details [role=tab]', 'Activity'); await wait(300);
      }
      await press('aside.details [data-picker="voice-picker"]'); await comes(() => shown('.voice-dialog .voice-card'));
      await screen('voice', at, ['.voice-dialog'], async () => (await shown(".voice-card[aria-checked='true']")) && (await shown('.slider-fill')), [8, 6, 3]);
      await key('Escape'); await wait(250);

      // From the list of bots, which is a drawer on a phone.
      const drawer = async () => { await live(); if (phone) { await press('.rail-toggle'); await comes(() => shown('.app[data-rail-open] aside.rail .rail-me')); } };
      await drawer();
      if (width !== 320) {
        const bot = await middle('.rail-tile[aria-label^="Harbor"]');
        if (bot) { await move(...bot); await comes(() => shown('.preview')); }
        await screen('on-bot', at, ['.preview'], () => shown('.preview .preview-line'), [2, 0, 0], true);
      }
      await press('.rail-icon[aria-label="New Bot"]'); await comes(() => shown('.dialog.new-bot'));
      await screen('new-bot', at, ['.dialog.new-bot'], () => shown('.dialog.new-bot .new-bot-name'), [3, 8, 1]);
      await drawer();
      await press('.rail-icon[aria-label="Connect apps"]'); await comes(() => shown('.connect-apps .ca-app'));
      await screen('connect', at, ['.connect-apps'], () => shown('.connect-apps .ca-app'), [10, 10, 4]);
      if (width === 390) await mac(at);
      if (width !== 320) {
        await drawer();
        await press('button[aria-label^="Open account menu"]'); await comes(() => shown('.account-menu'));
        await press('.account-menu [role=menuitem]', 'Get BarkBot for mobile'); await comes(() => shown('.mobile .mobile-code svg'));
        await screen('mobile', at, ['.mobile'], () => shown('.mobile .mobile-code svg'), [4, 3, 1]);
      }

      await drawer();
      await press('button[aria-label^="Open account menu"]'); await comes(() => shown('.account-menu'));
      await press('.account-menu [role=menuitem]', 'Settings'); await comes(() => shown('.set-body'));
      if (width !== 320) {
        // The first list on the page is Theme's. Only the list is read: what it hangs over is behind it on purpose.
        await press('.set-body .set-select-wrap .set-select'); await comes(() => shown('.set-list .option'));
        await ev(() => document.querySelector('.set-list')?.scrollIntoView({ block: 'nearest' })); await wait(150);
        await screen('set-list', at, ['.set-list'], () => shown('.set-list .option'), [2, 2, 0]);
        await key('Escape'); await wait(250);
        if (!(await shown('.set-body'))) { await drawer(); await press('button[aria-label^="Open account menu"]'); await comes(() => shown('.account-menu')); await press('.account-menu [role=menuitem]', 'Settings'); await comes(() => shown('.set-body')); }
      }
      await press('.set-tab', 'Updates'); await comes(() => shown('button.set-notes'));
      await press('button.set-notes'); await comes(() => shown('.set-whatsnew-list li'));
      await screen('whats-new', at, ['.set-whatsnew-list'], () => shown('.set-whatsnew-list li'), [2, 0, 0]);

      if (width !== 320) {
        // Two minutes away, while Harbor finishes a turn (away-card.mjs has the rule itself).
        await live();
        await until(() => stub.fleets.length > 0, 8000, 'the list of bots to listen').catch(() => {});
        await ev(() => { window.__here = true; document.hasFocus = () => window.__here; const now = Date.now.bind(Date); window.__skew = 0; Date.now = () => now() + window.__skew; window.dispatchEvent(new Event('focus')); });
        await ev(() => { window.__here = false; window.dispatchEvent(new Event('blur')); });
        const working = () => ev(() => !!document.querySelector('.rail-tile[aria-label^="Harbor, Working"]'));
        flip(SH, 'working'); await until(working, 5000, 'Working').catch(() => {});
        flip(SH, 'idle'); await until(async () => !(await working()), 5000, 'the turn to end').catch(() => {}); await wait(300);
        await ev(() => { window.__skew = 130000; window.__here = true; window.dispatchEvent(new Event('focus')); });
        await comes(() => shown('.away .away-bot'));
        await screen('away', at, ['.away'], () => shown('.away .away-bot'), [4, 2, 0]);
      }
    }

    // Between a phone and a wide window, in light.
    // Bot's computer in the narrow panel: its picture keeps 64 by 40 and its words are whole, at 700, and at 620, where the panel is 148.
    await size(700);
    await ev(() => localStorage.setItem('barkbot.theme', 'light'));
    await live();
    const panel = async () => { if (!(await shown('aside.details .close'))) await press('button[aria-label="View conversation details"]'); await comes(() => shown('aside.details .computer .thumb')); };
    const computer = () => ev(() => {
      const row = document.querySelector('aside.details .computer'), pic = row?.querySelector('.thumb').getBoundingClientRect(), own = row?.getBoundingClientRect(), words = row?.querySelector('.computer-text');
      if (!row) return 'no computer';
      const inside = pic.left >= own.left && pic.right <= own.right && pic.top >= own.top && pic.bottom <= own.bottom;
      return (Math.abs(pic.width - 64) < 0.6 && Math.abs(pic.height - 40) < 0.6 && inside && words.scrollWidth <= words.clientWidth && words.scrollHeight <= words.clientHeight + 1)
        || `the picture is ${pic.width} by ${pic.height}, ${inside ? 'inside' : 'outside'} its row; the words need ${words.scrollWidth} by ${words.scrollHeight} of ${words.clientWidth} by ${words.clientHeight}`;
    });
    await panel();
    await screen('computer', ['light', 700], ['aside.details .section:has(.computer)'], computer, [3, 1, 0]);
    await size(620); await panel();
    const least = await computer();
    check("620 wide, where the panel is at its narrowest: the picture of the bot's computer is 64 by 40 inside its row, and the words are whole", least === true, { least });

    // Sent files at 700: a name that fits is whole, and one that does not has no hole between its dots and its kind.
    await size(700);
    const long = ['where every bed of beans goes this year.txt', 'marigolds by the old mill wall.txt', 'water and shade in week twelve.txt'];
    await live([{ seq: 40, role: 'user', source_markdown: 'Three more lists.', attachments: long.map((name) => { const id = idOf(Buffer.from(name)); return { id, media_type: 'text/plain', byte_size: name.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name }; }) }]);
    /** Each file's name: whether it is whole, and how much is left between its last letter's dots and its kind; `bare`: the same without our width. */
    const names = () => ev(() => [...document.querySelectorAll('.transcript .file-card .file-base')].map((e) => {
      const pen = document.createElement('canvas').getContext('2d'), s = getComputedStyle(e), kept = e.style.cssText;
      pen.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      const dots = pen.measureText('…').width, range = document.createRange(), text = e.firstChild, whole = e.scrollWidth <= e.clientWidth;
      const left = () => {
        e.style.textOverflow = 'clip';
        const room = e.getBoundingClientRect().width;
        for (let n = text.data.length; n >= 0; n--) { range.setStart(text, 0); range.setEnd(text, n); const is = range.getBoundingClientRect().width + dots; if (is <= room) return Math.round((room - is) * 10) / 10; }
        return room;
      };
      const hole = whole ? 0 : left();
      e.style.maxWidth = '';
      const bare = whole ? 0 : left();
      e.style.cssText = kept;
      return { name: e.textContent, whole, hole, bare };
    }));
    await comes(async () => (await names()).length >= 4);
    const seen = await names(), cut = seen.filter((n) => !n.whole);
    check('control: without our width at least one of the names cut short has a hole over 2 px before its kind', cut.some((n) => n.bare > 2), seen);
    await screen('files', ['light', 700], ['main.convo'], async () => (seen.find((n) => n.name === 'garden notes')?.whole === true && cut.length === 3 && cut.every((n) => n.hole <= 2)) || JSON.stringify(seen), [6, 6, 2]);

    // Connect apps with two narrow columns.
    await size(760); await live();
    await press('.rail-icon[aria-label="Connect apps"]'); await comes(() => shown('.connect-apps .ca-app'));
    await mac(['light', 760]);
  } finally {
    await ev(() => localStorage.removeItem('barkbot.theme')).catch(() => {});
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [] }).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    stub.rows = []; stub.fleet = kept.fleet; stub.hosts = kept.hosts; stub.sessions = kept.sessions;
    stub.prefs.clear(); for (const [k, v] of kept.prefs) stub.prefs.set(k, v);
    for (const id of [SH, SJ]) { stub.rowsBy.delete(id); stub.stateBy.delete(id); }
    if (kept.state === undefined) stub.stateBy.delete(session); else stub.stateBy.set(session, kept.state);
    for (const b of [PICTURE, NOTES]) stub.pictures.delete(`${session}/${idOf(b)}`);
    await open(`${base}/`).catch(() => {}); // the theme and the page's own clock go too
  }
}
