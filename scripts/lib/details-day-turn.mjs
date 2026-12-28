// A details panel left open past midnight turns its day words (Details.tsx useLocalDay, chat/when.ts
// watchDay): the Turns row of a message sent at 11:58 PM reads "Today 11:58 PM", then "Yesterday 11:58 PM"
// a second after the page's local midnight, with nothing else done, and so does the name a screen reader
// hears of the Library row, which shows the file's name alone. Before,
// only the transcript's time rows turned; the panel kept "Today" until something else drew it.
// The page's clock is set to 20 s before its next local midnight before it loads (new Date() with no
// arguments and Date.now only), so its own midnight timer is the one that fires; no visibilitychange
// is sent, so nothing but that timer draws the panel again. Control: before midnight both read Today.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryWhen).
import { createHash } from 'node:crypto';

const EARLY = 20000;
const FAKE = `(() => {
  const Real = Date;
  const n = new Real();
  const skew = new Real(n.getFullYear(), n.getMonth(), n.getDate() + 1).getTime() - ${EARLY} - n.getTime();
  window.__RealDate = Real;
  window.Date = class extends Real {
    constructor(...a) { super(...(a.length ? a : [Real.now() + skew])); }
    static now() { return Real.now() + skew; }
  };
})();`;

export async function detailsDayTurn({ check, precondition, ev, open, base, until, page, stub, session }) {
  const TXT = Buffer.from('day turn\n');
  const id = createHash('sha256').update('details day turn').digest('hex');
  const ref = { id, media_type: 'text/plain', byte_size: TXT.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'night.txt' };
  stub.pictures.set(`${session}/${id}`, { data: TXT.toString('base64'), media_type: 'text/plain' });

  const look = () => ev(() => ({
    clock: new Date().toDateString(),
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    library: [...document.querySelectorAll('aside.details .library-items .library-item')].map((r) => ({ text: r.textContent, label: r.getAttribute('aria-label') })),
    turns: [...document.querySelectorAll('aside.details button.row.turn .turn-time')].map((t) => t.textContent),
  }));
  const toTab = async (name) => {
    await ev((name) => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === name)?.click(), name);
    await until(async () => (await look()).tab === name, 5000, `the ${name} tab`).catch(() => {});
  };

  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE });
  try {
    // 11:58 PM and 11:58:30 PM on the page's own day, read in its time zone.
    stub.rows = [];
    await open(`${base}/`);
    const [asked, replied] = await ev(() => {
      const n = new Date();
      return [new Date(n.getFullYear(), n.getMonth(), n.getDate(), 23, 58).toISOString(), new Date(n.getFullYear(), n.getMonth(), n.getDate(), 23, 58, 30).toISOString()];
    });
    stub.rows = [
      { seq: 1, role: 'user', source_markdown: 'the night plan', inserted_at: asked, attachments: [ref] },
      { seq: 2, role: 'assistant', source_markdown: 'Read it.', inserted_at: replied },
    ];

    // Each tab on its own load: a tab press draws the panel, which would turn it without the fix.
    for (const [tab, rows, today, yesterday] of [
      ['Library', (s) => s.library, (r) => r.length === 1 && r[0].text === 'night.txt' && r[0].label === 'Open night.txt, Today 11:58 PM', (r) => r.length === 1 && r[0].text === 'night.txt' && r[0].label === 'Open night.txt, Yesterday 11:58 PM'],
      ['Activity', (s) => s.turns, (r) => r.length === 1 && r[0].startsWith('Today 11:58 PM · '), (r) => r.length === 1 && r[0].startsWith('Yesterday 11:58 PM · ')],
    ]) {
      await open(`${base}/`);
      await until(async () => (await ev(() => document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text').length)) > 0, 10000, 'the stored rows').catch(() => {});
      await toTab(tab);
      await until(async () => rows(await look()).length > 0, 5000, `the ${tab} row`).catch(() => {});
      const before = await look();
      precondition(`control: before the page's midnight, the ${tab} row of a message sent at 11:58 PM says Today 11:58 PM`, before.tab === tab && today(rows(before)), before);
      await until(async () => yesterday(rows(await look())), EARLY + 10000, `the ${tab} row to read Yesterday`).catch(() => {});
      const after = await look();
      check(`with the panel left open on ${tab} past the page's local midnight and nothing pressed, its row of 11:58 PM says Yesterday 11:58 PM`,
        after.clock !== before.clock && yesterday(rows(after)), { before, after });
    }
  } finally {
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }).catch(() => {});
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
