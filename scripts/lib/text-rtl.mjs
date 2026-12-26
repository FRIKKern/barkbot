// Arabic reads right to left where BarkBot shows or takes it: a reply's paragraphs (Transcript.tsx Rich),
// your own message's (OwnText.tsx), Prompt (Composer.tsx) and the hover preview's line (tips.tsx) carry
// dir=auto, so each takes its direction from its own words. Before, nothing set one: an Arabic reply sat
// left to right with its question mark on the wrong side. Read as the computed `direction` of each place.
// Control first: `first`'s English rows, `second`'s English preview and English typed into Prompt stay ltr.
// Then `second`'s stored rows become an Arabic message and reply; `first` is opened again so the preview
// reads them. It leaves `second`'s rows and Prompt as found.
// Last, a reply with a quote and a table in Arabic and the same in English, at 390 in both themes: an Arabic quote's bar and its cells'
// words are at the right, the English ones where they were. BARKBOT_SHOTS=<folder> saves rtl-quote-table-390-<theme>.png.
// Then one with a column marked ":--" in an Arabic table, whose words stand at the left, and lists of both kinds inside each other: each
// level is 22 further in than the last, on the side its own words begin (rtl-left-and-lists-390-<theme>.png), and the words stand by their
// dot or number. Safari's engine gives an item the side of its list, the left, and Chrome does not: so the lists are told "left" here, which
// an item then takes in Chrome too unless it has a side of its own. That a real Safari is right is not shown.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const AR_ASK = 'ما هو الطقس اليوم؟';
const AR_REPLY = 'الطقس مشمس ودافئ اليوم.';
const SIDES = ['> الحديقة خلف المكتبة.', '| المكان | الوقت |\n|---|---|\n| الحديقة القديمة | الصباح |\n| الميناء | المساء |', '> The garden behind the library.', '| Place | Time |\n|---|---|\n| The old garden | Morning |\n| Harbour | Evening |'].join('\n\n');
const MIXED = ['| المكان | الوقت |\n|:---|---|\n| الحديقة القديمة | الصباح والظهيرة |\n| الميناء | المساء |', '- قفازات\n  - With sugar\n    - Slowly\n- Tea\n  - مفاتيح\n    - خريطة\n    - Map', '1. كتاب\n   - Pen\n2. Lamp\n   1. باب'].join('\n\n');
/** Each item's words: the side they begin on, and how many levels deep it lies. */
const LEVELS = { 'قفازات': ['rtl', 1], 'With sugar': ['ltr', 2], Slowly: ['ltr', 3], Tea: ['ltr', 1], 'مفاتيح': ['rtl', 2], 'خريطة': ['rtl', 3], Map: ['ltr', 3], 'كتاب': ['rtl', 1], Pen: ['ltr', 2], Lamp: ['ltr', 1], 'باب': ['rtl', 2] };
const ITEMS = Object.keys(LEVELS).length;

export async function textRtl({ check, precondition, ev, open, base, mouse, wait, until, tileOf, live, stub, page, first, second }) {
  const dirs = () => ev(() => {
    const last = (s) => [...document.querySelectorAll(s)].at(-1);
    const read = (e) => (e ? { text: e.textContent, dir: getComputedStyle(e).direction } : null);
    return { reply: read(last('.bubble-assistant .bubble-text p')), own: read(last('.bubble-user .bubble-text p')), preview: read(document.querySelector('.preview-line')), prompt: read(document.querySelector('.prompt')) };
  });
  const away = async () => { const at = await ev(() => [innerWidth - 40, innerHeight / 2]); await mouse('mouseMoved', ...at); await wait(200); };
  const hover = async (want) => {
    const at = await tileOf(second.name);
    if (at) await mouse('mouseMoved', ...at);
    await until(async () => (await dirs()).preview?.text === want, 8000, `${second.name}'s preview card`).catch(() => {});
    return (await dirs()).preview;
  };
  const typeIn = async (t) => {
    await ev(() => document.querySelector('.prompt')?.focus());
    await page.send('Input.insertText', { text: t });
    await wait(100);
    return (await dirs()).prompt;
  };
  const clear = () => ev(() => { const p = document.querySelector('.prompt'); if (!p) return; p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
  const openFirst = async () => {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name && !!(await dirs()).reply, 15000, `${first.name}'s page`).catch(() => {});
    await wait(300);
  };
  const kept = stub.rowsBy.get(second.session);
  try {
    await openFirst();
    const english = await dirs();
    precondition(`${first.name}'s page shows its English message and reply`, !!english.reply && !!english.own, english);
    check(`control: ${first.name}'s English reply and your English message read ltr`, english.reply?.dir === 'ltr' && english.own?.dir === 'ltr', english);
    const enPreview = await hover(second.line);
    check(`control: ${second.name}'s English preview line reads ltr`, enPreview?.text === second.line && enPreview.dir === 'ltr', enPreview);
    await away();
    const enPrompt = await typeIn('hello there');
    check('control: English typed into Prompt reads ltr', enPrompt?.text.includes('hello there') && enPrompt.dir === 'ltr', enPrompt);
    await clear();

    stub.rowsBy.set(second.session, [{ ...kept[0], source_markdown: AR_ASK }, { ...kept[1], source_markdown: AR_REPLY }]);
    await openFirst();
    const arPreview = await hover(AR_REPLY);
    check(`${second.name}'s stored Arabic reply on the hover preview reads rtl`, arPreview?.text === AR_REPLY && arPreview.dir === 'rtl', arPreview);
    await away();

    await open(`${base}/?bot=${second.id}`);
    await until(async () => (await dirs()).reply?.text === AR_REPLY, 15000, `${second.name}'s Arabic reply`).catch(() => {});
    const arabic = await dirs();
    check(`${second.name}'s stored Arabic reply reads rtl`, arabic.reply?.text === AR_REPLY && arabic.reply.dir === 'rtl', arabic.reply);
    check('an Arabic message of yours reads rtl', arabic.own?.text === AR_ASK && arabic.own.dir === 'rtl', arabic.own);
    const arPrompt = await typeIn(AR_ASK);
    check('Arabic typed into Prompt reads rtl', arPrompt?.text.includes(AR_ASK) && arPrompt.dir === 'rtl', arPrompt);
    await clear();

    stub.rowsBy.set(second.session, [kept[0], { ...kept[1], source_markdown: SIDES }]);
    for (const theme of ['light', 'dark']) {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 760, deviceScaleFactor: 2, mobile: false });
      await open(`${base}/?bot=${second.id}`);
      await until(() => ev(() => document.querySelectorAll('.bubble-assistant .bubble-text blockquote').length === 2), 15000, 'the quotes').catch(() => {});
      await ev((t) => { document.documentElement.dataset.theme = t; }, theme); await wait(400);
      const sides = await ev(() => {
        // A colour as the four numbers it is drawn with, whichever way it is written.
        const paint = (c) => { const x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; };
        const inside = (e) => { const r = document.createRange(); r.selectNodeContents(e); const w = r.getBoundingClientRect(), b = e.getBoundingClientRect(); return { left: Math.round(10 * (w.left - b.left)) / 10, right: Math.round(10 * (b.right - w.right)) / 10, wide: b.width - w.width }; };
        const quote = (q) => { const c = getComputedStyle(q); return { bar: [c.borderLeftWidth, c.borderRightWidth], room: [c.paddingLeft, c.paddingRight], left: paint(c.borderLeftColor), right: paint(c.borderRightColor), words: inside(q.querySelector('p')) }; };
        const at = document.querySelectorAll('.bubble-assistant .bubble-text');
        const last = [...at].at(-1);
        return { quotes: [...last.querySelectorAll('blockquote')].map(quote), tables: [...last.querySelectorAll('table')].map((t) => [...t.querySelectorAll('th, td')].map((c) => ({ text: c.textContent, dir: getComputedStyle(c).direction, ...inside(c) }))) };
      });
      if (process.env.BARKBOT_SHOTS) { const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(process.env.BARKBOT_SHOTS, `rtl-quote-table-390-${theme}.png`), Buffer.from(data, 'base64')); }
      const [arQuote, enQuote] = sides.quotes, [arTable, enTable] = sides.tables;
      precondition(`${theme}: two quotes and two tables of six cells, some with room beside their words`, sides.quotes.length === 2 && sides.tables.length === 2 && sides.tables.every((t) => t.length === 6 && t.some((c) => c.wide > 25)), sides);
      check(`${theme}: an Arabic quote has its bar at the right, in the same ink as the English one's`, arQuote?.bar.join() === '0px,2px' && arQuote.room.join() === '0px,10px' && arQuote.words.right <= 1 && arQuote.right.every((n, i) => Math.abs(n - enQuote.left[i]) <= 4), sides.quotes);
      check(`${theme}: the words of an Arabic table's cells stand at the right of them`, !!arTable?.length && arTable.every((c) => c.dir === 'rtl' && c.right >= 9 && c.right <= 12), arTable);
      check(`control, ${theme}: an English quote's bar and an English table's words are at the left, as before`, enQuote?.bar.join() === '2px,0px' && enQuote.room.join() === '10px,0px' && !!enTable?.length && enTable.every((c) => c.dir === 'ltr' && c.left >= 9 && c.left <= 12), { enQuote, enTable });
    }

    stub.rowsBy.set(second.session, [kept[0], { ...kept[1], source_markdown: MIXED }]);
    for (const theme of ['light', 'dark']) {
      await open(`${base}/?bot=${second.id}`);
      await until(() => ev((n) => document.querySelectorAll('.bubble-assistant .bubble-text li').length === n, ITEMS), 15000, 'the lists').catch(() => {});
      await ev((t) => { document.documentElement.dataset.theme = t; }, theme); await wait(400);
      const { columns, items } = await ev(() => {
        const last = [...document.querySelectorAll('.bubble-assistant .bubble-text')].at(-1), r1 = (n) => Math.round(10 * n) / 10;
        const inside = (e) => { const r = document.createRange(); r.selectNodeContents(e); const w = r.getBoundingClientRect(), b = e.getBoundingClientRect(); return { text: e.textContent, dir: getComputedStyle(e).direction, left: r1(w.left - b.left), right: r1(b.right - w.right), wide: r1(b.width - w.width) }; };
        const list = last.querySelector(':scope > ul')?.getBoundingClientRect();
        return {
          columns: [1, 2].map((n) => [...last.querySelectorAll(`tr > :nth-child(${n})`)].map(inside)),
          items: list ? [...last.querySelectorAll('li')].map((li) => {
            const b = li.getBoundingClientRect(), dir = getComputedStyle(li).direction;
            return { words: [...li.childNodes].filter((n) => !(n instanceof Element && n.matches('ul, ol'))).map((n) => n.textContent).join('').trim(), dir, room: r1(dir === 'rtl' ? list.right - b.right : b.left - list.left) };
          }) : [],
        };
      });
      if (process.env.BARKBOT_SHOTS) { const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(process.env.BARKBOT_SHOTS, `rtl-left-and-lists-390-${theme}.png`), Buffer.from(data, 'base64')); }
      precondition(`${theme}: an Arabic table of two columns, each with room beside some of its words, and ${ITEMS} items`, columns.every((c) => c.length === 3 && c.every((x) => x.dir === 'rtl') && c.some((x) => x.wide > 25)) && items.length === ITEMS && items.every((i) => LEVELS[i.words]?.[0] === i.dir), { columns, items });
      check(`${theme}: the words of an Arabic column marked :-- stand at the left of its cells, its head too (control: those of the plain column beside it at the right)`, columns[0].every((c) => c.left >= 9 && c.left <= 12) && columns[1].every((c) => c.right >= 9 && c.right <= 12), columns);
      check(`${theme}: an English list inside an Arabic item, and an Arabic one inside an English item, stand 22 further in for each level, on their own side`, items.every((i) => Math.abs(i.room - 22 * LEVELS[i.words][1]) <= 0.5), items);
      // How far an item's own words, not those of a list in it, lie from the edge its dot or number stands at. `side`: what the lists are told.
      const near = (side) => ev((side) => {
        const last = [...document.querySelectorAll('.bubble-assistant .bubble-text')].at(-1), r1 = (n) => Math.round(10 * n) / 10;
        for (const l of last.querySelectorAll('ul, ol')) l.style.textAlign = side;
        return [...last.querySelectorAll('li')].map((li) => {
          const r = document.createRange(), under = li.querySelector(':scope > :is(ul, ol)');
          r.selectNodeContents(li);
          if (under) r.setEndBefore(under);
          const w = r.getBoundingClientRect(), b = li.getBoundingClientRect(), rtl = getComputedStyle(li).direction === 'rtl';
          return { words: r.toString().trim(), from: r1(rtl ? b.right - w.right : w.left - b.left), room: r1(b.width - w.width) };
        });
      }, side);
      const own = await near(''), told = await near('left');
      precondition(`${theme}: each item has room beside its words, so the side they stand on can be told`, own.length === ITEMS && own.every((i) => i.room > 25), own);
      check(`${theme}: an item's words stand by its dot or number, on the side they begin`, own.length === ITEMS && own.every((i) => Math.abs(i.from) <= 1), own);
      check(`${theme}: and with the lists told "left", as Safari's engine reckons it for every item`, told.length === ITEMS && told.every((i) => Math.abs(i.from) <= 1), told);
    }
  } catch (e) {
    check('the text-rtl checks ran to their end', false, String(e));
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await ev(() => { delete document.documentElement.dataset.theme; }).catch(() => {});
    await clear().catch(() => {});
    stub.rowsBy.set(second.session, kept);
  }
}
