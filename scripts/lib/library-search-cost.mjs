// Typing in Library's search reads the conversation's links once, not every reply's links again on
// each letter: Details keeps Library's items until the conversation changes (useMemo on the bubbles).
// Measured by a counting URL subclass put on the page once the 300 replies are listed: linksIn
// (links.ts) makes one URL per link it reads, so before the fix each letter cost about 300.
// Control: the typed word leaves exactly the one matching link listed.
// A red says what happened meanwhile (600 calls once, 22 December 2026, on a hosted Mac; none in 72 tries after): the
// fewest messages on the page and how many left it (a conversation that started over: all of them), when the calls came,
// from the page's start, and what made the first. Calls with no message gone: the messages were copied, not read again.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryLinks).
const REPLIES = 300;
const WORD = 'zebrafinch';
const ODD = 150;

export async function librarySearchCost({ check, precondition, ev, open, base, until, stub, click, page }) {
  const look = () => ev(() => ({
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
    value: document.querySelector('aside.details .details-head input[aria-label="Search"]')?.value ?? null,
  }));

  stub.rows = Array.from({ length: REPLIES }, (_, i) => ({
    seq: i + 1,
    role: 'assistant',
    source_markdown: `Reply ${i + 1}: see https://example.com/${i + 1 === ODD ? WORD : `page-${i + 1}`}.`,
  }));
  await open(`${base}/`);
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => (await look()).names.length === REPLIES, 30000, 'the 300 Library links').catch(() => {});
  const listed = await look();
  precondition('the 300 stored replies are listed in the open Library, one link each', listed.tab === 'Library' && listed.names.length === REPLIES, { tab: listed.tab, count: listed.names.length });

  const search = await ev(() => { const r = document.querySelector('aside.details .details-head button[aria-label="Search"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (search) await click(...search);
  await until(async () => (await look()).value !== null, 3000, 'the search field').catch(() => {});

  // Every new URL from here on is counted; the page's own URL calls run as before.
  await ev(() => {
    if (!window.__urlCounted) {
      const Base = window.URL;
      window.URL = class extends Base {
        constructor(...a) {
          super(...a);
          window.__urlCount++;
          const m = window.__meanwhile;
          m.last = Math.round(performance.now());
          m.first ??= m.last;
          m.by ??= new Error().stack.split('\n').slice(2, 6).map((l) => l.trim().split(/[ (]/)[1]);
        }
      };
      window.__urlCounted = true;
    }
    window.__urlCount = 0;
    const talk = document.querySelector('.transcript'), count = () => talk.querySelectorAll('.turn').length;
    const m = (window.__meanwhile = { from: Math.round(performance.now()), least: count(), left: 0 });
    window.__watch = new MutationObserver((l) => {
      for (const r of l) for (const n of r.removedNodes) if (n instanceof Element) m.left += Number(n.matches('.turn')) + n.querySelectorAll('.turn').length;
      m.least = Math.min(m.least, count());
    });
    window.__watch.observe(talk, { subtree: true, childList: true });
  });
  for (const [i, letter] of [...WORD].entries()) {
    await page.send('Input.insertText', { text: letter });
    await until(async () => (await look()).value?.length === i + 1, 3000, `letter ${i + 1}`).catch(() => {});
  }
  await until(async () => (await look()).names.length === 1, 3000, 'the filter').catch(() => {});
  const typed = await look();
  const made = await ev(() => window.__urlCount);
  const meanwhile = await ev(() => { window.__watch?.disconnect(); return { ...window.__meanwhile, to: Math.round(performance.now()), now: document.querySelectorAll('.transcript .turn').length }; });
  await ev(() => document.querySelector('aside.details .details-head button[aria-label="Close search"]')?.click());
  stub.rows = [];

  check(`300 replies with one web link each: typing ${WORD.length} letters into Library's search makes at most ${WORD.length} new URL calls (about 3,000 before)`, typed.value === WORD && typeof made === 'number' && made <= WORD.length, { value: typed.value, made, meanwhile });
  check(`control: the typed word leaves exactly the one matching link listed`, JSON.stringify(typed.names) === JSON.stringify([`example.com/${WORD}`]), typed);
}
