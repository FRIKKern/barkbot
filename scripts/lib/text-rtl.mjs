// Arabic reads right to left where BarkBot shows or takes it: a reply's paragraphs (Transcript.tsx Rich),
// your own message's (OwnText.tsx), Prompt (Composer.tsx) and the hover preview's line (tips.tsx) carry
// dir=auto, so each takes its direction from its own words. Before, nothing set one: an Arabic reply sat
// left to right with its question mark on the wrong side. Read as the computed `direction` of each place.
// Control first: `first`'s English rows, `second`'s English preview and English typed into Prompt stay ltr.
// Then `second`'s stored rows become an Arabic message and reply; `first` is opened again so the preview
// reads them. It leaves `second`'s rows and Prompt as found.
// Last, a reply with a quote and a table in Arabic and the same in English, at 390 in both themes: an Arabic quote's bar and its cells'
// words are at the right, the English ones where they were. BARKBOT_SHOTS=<folder> saves rtl-quote-table-390-<theme>.png.
// Before those in the same reply, code in an Arabic line and in an Arabic step reads from the left (where its first and last letter are
// drawn), a line that begins with code goes by the words after it, and a step's words stand at the side of its number; the same in English.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const AR_ASK = 'ما هو الطقس اليوم؟';
const AR_REPLY = 'الطقس مشمس ودافئ اليوم.';
const STEP = '\n   ```\n   ./water --all;\n   ```';
const CODE = ['شغّل `./water.sh` الآن.', '`rake --all` يسوّي الحوض.', `1. نفّذ:${STEP}`, 'Run `./water.sh` now.', `1. Do it:${STEP}`];
const SIDES = [...CODE, '> الحديقة خلف المكتبة.', '| المكان | الوقت |\n|---|---|\n| الحديقة القديمة | الصباح |\n| الميناء | المساء |', '> The garden behind the library.', '| Place | Time |\n|---|---|\n| The old garden | Morning |\n| Harbour | Evening |'].join('\n\n');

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
        // How far right of a code's first letter its last one is drawn (below 0: it reads from the right), and whether on one line.
        const reads = (e) => {
          const letter = (i) => { const r = document.createRange(), n = e.firstChild; r.setStart(n, i < 0 ? n.length + i : i); r.setEnd(n, i < 0 ? n.length + i + 1 : i + 1); return r.getBoundingClientRect(); };
          const a = letter(0), z = letter(-1);
          return { text: e.textContent, forward: Math.round(z.left - a.left), line: Math.abs(z.top - a.top) < 3 };
        };
        const line = (p) => ({ dir: getComputedStyle(p).direction, code: reads(p.querySelector('code')) });
        const step = (li) => { const r = document.createRange(); r.selectNodeContents(li.firstChild); const w = r.getBoundingClientRect(), b = li.getBoundingClientRect(); return { ...line(li), left: Math.round(w.left - b.left), right: Math.round(b.right - w.right), wide: b.width - w.width }; };
        return { lines: [...last.querySelectorAll(':scope > p')].map(line), steps: [...last.querySelectorAll(':scope > ol > li')].map(step), quotes: [...last.querySelectorAll('blockquote')].map(quote), tables: [...last.querySelectorAll('table')].map((t) => [...t.querySelectorAll('th, td')].map((c) => ({ text: c.textContent, dir: getComputedStyle(c).direction, ...inside(c) }))) };
      });
      if (process.env.BARKBOT_SHOTS) { const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(process.env.BARKBOT_SHOTS, `rtl-quote-table-390-${theme}.png`), Buffer.from(data, 'base64')); }
      const [arQuote, enQuote] = sides.quotes, [arTable, enTable] = sides.tables;
      precondition(`${theme}: two quotes and two tables of six cells, some with room beside their words`, sides.quotes.length === 2 && sides.tables.length === 2 && sides.tables.every((t) => t.length === 6 && t.some((c) => c.wide > 25)), sides);
      const { lines, steps } = sides, whole = (c) => c.line && c.forward > 40;
      precondition(`${theme}: three lines with code and two steps with a code block, with room beside the steps' words`, lines.map((l) => l.code.text).join() === './water.sh,rake --all,./water.sh' && steps.length === 2 && steps.every((s) => s.code.text === './water --all;' && s.wide > 25), { lines, steps });
      check(`${theme}: code in an Arabic line and in an Arabic step's code block reads from the left`, lines[0]?.dir === 'rtl' && whole(lines[0].code) && steps[0]?.dir === 'rtl' && whole(steps[0].code), { lines, steps });
      check(`${theme}: a line that begins with code goes by the Arabic words after it`, lines[1]?.dir === 'rtl' && whole(lines[1].code), lines);
      check(`${theme}: an Arabic step's words stand at the right, beside its number`, steps[0]?.right <= 2, steps);
      check(`control, ${theme}: an English line and step with code read as before`, lines[2]?.dir === 'ltr' && whole(lines[2].code) && steps[1]?.dir === 'ltr' && whole(steps[1].code) && steps[1].left <= 2, { lines, steps });
      check(`${theme}: an Arabic quote has its bar at the right, in the same ink as the English one's`, arQuote?.bar.join() === '0px,2px' && arQuote.room.join() === '0px,10px' && arQuote.words.right <= 1 && arQuote.right.every((n, i) => Math.abs(n - enQuote.left[i]) <= 4), sides.quotes);
      check(`${theme}: the words of an Arabic table's cells stand at the right of them`, !!arTable?.length && arTable.every((c) => c.dir === 'rtl' && c.right >= 9 && c.right <= 12), arTable);
      check(`control, ${theme}: an English quote's bar and an English table's words are at the left, as before`, enQuote?.bar.join() === '2px,0px' && enQuote.room.join() === '10px,0px' && !!enTable?.length && enTable.every((c) => c.dir === 'ltr' && c.left >= 9 && c.left <= 12), { enQuote, enTable });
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
