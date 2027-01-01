// Share puts two forms on the clipboard as one item: the plain text (chat/share.ts shareText) and an
// HTML form in which a reply's markdown is drawn as the transcript draws it, so a paste into Mail or
// Docs keeps its bold, lists and code. A reply holding '<script>' pastes as words, never a tag.
// Control: with no ClipboardItem in the page, Share writes the text alone, the same text.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, right after shareCopy).
import { waitForStored } from './share-status.mjs';

export async function shareRich({ check, precondition, ev, open, base, until, stub }) {
  const guide = '[Guide](<https://example.com/a%20b>)';
  const code = 'def f():\n    return a < b';
  const own = ['**words** <b>literal</b>', '```python', code, '```', '  end'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'rich question', inserted_at: '2026-11-30T10:00:00Z' },
    { seq: 2, role: 'assistant', source_markdown: 'a **b** word\n\n- one\n- two\n- [ ] Pack\n- [x] Leave\n\nrun `c` now\n\nnot a <script>alert(1)</script> tag\n\n' + guide, inserted_at: '2026-11-30T10:01:00Z' },
    { seq: 3, role: 'user', source_markdown: own, inserted_at: '2026-11-30T10:02:00Z' },
  ];
  // A stub clipboard: write() records each item's types and their text; writeText() records the text.
  const stubClipboard = (rich) => ev(async (r) => {
    window.__items = [];
    window.__texts = [];
    if (!r) Object.defineProperty(window, 'ClipboardItem', { configurable: true, writable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      write: async (items) => { window.__items.push(await Promise.all(items.map(async (it) => Object.fromEntries(await Promise.all(it.types.map(async (t) => [t, await (await it.getType(t)).text()])))))); },
      writeText: (t) => { window.__texts.push(t); return Promise.resolve(); },
    } });
    return typeof window.ClipboardItem;
  }, rich);
  const press = () => ev(() => document.querySelector('header.convo-head button.share')?.click());
  const look = () => ev(() => ({ items: window.__items ?? null, texts: window.__texts ?? null, tip: document.querySelector('.tip[role=tooltip]')?.textContent ?? null }));
  const run = async (rich) => {
    await open(`${base}/`);
    const drawn = () => ev((expected) => /not a <script>/.test(document.body.innerText)
      && document.querySelector('.bubble-user pre')?.textContent === expected, code);
    await until(drawn, 30000, 'the stored rows').catch(() => {});
    precondition('the stored reply and your Python block are on the page', await drawn(), {});
    await waitForStored(ev, until);
    const link = await ev(() => {
      const a = document.querySelector('.bubble[data-role="assistant"] .bubble-text a');
      return [a?.textContent, a?.getAttribute('href')];
    });
    precondition('the reply shows Guide as a link', link[0] === 'Guide' && link[1] === 'https://example.com/a%20b', { link });
    const kind = await stubClipboard(rich);
    if (rich) precondition('the page has ClipboardItem', kind === 'function', { kind });
    await press();
    await until(async () => (await look()).tip !== null, 3000, 'the share note').catch(() => {});
    return look();
  };

  const rich = await run(true);
  const plain = await run(false);
  const item = rich.items?.[0]?.[0] ?? {};
  const html = item['text/html'] ?? '';
  const text = plain.texts?.[0] ?? null;
  check('Share writes one item with text/plain equal to the text alone and text/html holding <strong>, <li> and <code>, the names in bold, and no <script> for a reply holding one',
    rich.items?.length === 1 && rich.items[0].length === 1 && rich.texts?.length === 0 && rich.tip === 'Copied'
      && typeof text === 'string' && item['text/plain'] === text
      && html.includes('<strong>b</strong>') && html.includes('<li>one</li>') && html.includes('<code>c</code>')
      && /<strong>You, [^<]+:<\/strong>/.test(html) && !/<script/i.test(html) && html.includes('&lt;script&gt;'),
    { rich, html, text });
  const pasted = await ev((source) => {
    const doc = new DOMParser().parseFromString(source, 'text/html');
    const blocks = [...doc.querySelectorAll('pre > code')];
    const pre = blocks[0]?.parentElement;
    return {
      links: [...doc.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href')]),
      items: [...doc.querySelectorAll('li')].map((li) => [li.textContent, li.style.listStyleType]),
      code: blocks.map((b) => b.textContent),
      before: pre?.previousElementSibling?.textContent,
      after: pre?.nextElementSibling?.textContent,
      fences: doc.body.textContent.includes('```'),
    };
  }, html);
  check('a rich paste keeps the Guide link and the plain copy keeps its Markdown',
    pasted.links.length === 1 && pasted.links[0][0] === 'Guide' && pasted.links[0][1] === 'https://example.com/a%20b'
      && item['text/plain']?.includes(guide), { links: pasted.links, text });
  check('a rich paste turns off the bullet only on rows with a task box',
    JSON.stringify(pasted.items) === JSON.stringify([['one', ''], ['two', ''], ['☐ Pack', 'none'], ['☑ Leave', 'none']]),
    { items: pasted.items });
  check('your rich paste has one Python code block with all four spaces, literal prose and no fence marks',
    pasted.code.length === 1 && pasted.code[0] === code && pasted.before === '**words** <b>literal</b>'
      && pasted.after === '  end' && !pasted.fences && html.includes('return a &lt; b'), { pasted, html });
  check('the plain item and the fallback both keep your typed fences and indentation',
    typeof text === 'string' && text.endsWith(`\n${own}`) && item['text/plain'] === text, { text, item });
  check('control: with no ClipboardItem, Share writes the text alone and shows Copied',
    plain.items?.length === 0 && plain.texts?.length === 1 && /^You, .+:\nrich question\n\n.+, .+:\na \*\*b\*\* word/.test(text ?? '') && plain.tip === 'Copied', plain);

  stub.rows = [];
}
