// A sent file opens from its card (A1, task-71ee600273461306). A PDF's card opens the file in a new tab
// at our route; a text file's opens the reader in the page (text-reader.mjs), whose Download opens that tab (app/src/routes/api/chat.$id.attachments.$aid.ts), and the route's headers decide what
// the tab does with it, never the page: a text file and a PDF both download (a PDF is never drawn
// here: Chrome's viewer runs its script under this origin, rev299 on #317), with nosniff and a CSP
// sandbox. Barkpark stores HTML, SVG and script as text/plain; any other type is a 415.
// Run inside the stand-in's open conversation (behaviour.mjs, after the file card's reload rule).
import { createHash } from 'node:crypto';

const sha = (b) => createHash('sha256').update(b).digest('hex');

export async function openFiles({ check, precondition, ev, open, base, until, stub, page, click, session, note, noteId }) {
  const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');
  const HTML = Buffer.from('<!doctype html><title>x</title><script>parent.postMessage("ran", "*")</script>\n');
  const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const [pdfId, htmlId, svgId] = [PDF, HTML, SVG].map(sha);
  const put = (id, bytes, media_type) => stub.pictures.set(`${session}/${id}`, { data: bytes.toString('base64'), media_type });
  put(noteId, note, 'text/plain'); put(pdfId, PDF, 'application/pdf'); put(htmlId, HTML, 'text/plain'); put(svgId, SVG, 'image/svg+xml');
  const ref = (id, media_type, bytes, name) => ({ id, media_type, byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'two files', attachments: [ref(noteId, 'text/plain', note, 'note.txt'), ref(pdfId, 'application/pdf', PDF, 'report.pdf')] }];
  await open(`${base}/`);
  const cards = () => ev(() => [...document.querySelectorAll('.turn-attached .file-card')].map((x) => [x.getAttribute('aria-label'), x.getAttribute('aria-disabled'), x.tabIndex]));
  await until(async () => (await cards()).length === 2, 30000, 'the two file cards').catch(() => {});
  const shown = await cards();
  precondition('the stored row shows its two file cards', shown.length === 2 && shown[0][0] === 'Open note.txt' && shown[1][0] === 'Open report.pdf', { shown });

  // A press on the text file's card opens the reader, never a tab; Enter on the PDF's opens it at our route, with its name.
  await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
  const at = await ev(() => { const r = document.querySelector('.turn-attached .file-card')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (at) await click(...at);
  const readerOf = () => ev(() => document.querySelector('.text-reader #text-reader-name')?.textContent ?? null);
  await until(async () => (await readerOf()) !== null, 5000, 'the reader').catch(() => {});
  const reading = await readerOf();
  for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await until(async () => (await readerOf()) === null, 5000, 'the reader to close').catch(() => {});
  await ev(() => document.querySelectorAll('.turn-attached .file-card')[1]?.focus());
  for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  const opened = await ev(() => window.__opened);
  const url = (id, name) => `/api/chat/${session}/attachments/${id}?name=${encodeURIComponent(name)}`;
  check('a press on a sent text file\'s card opens the reader named note.txt, no tab; Enter on the PDF\'s card opens it in a new tab at our route, by its name and with no opener (both were disabled before)', reading === 'note.txt' && opened.length === 1 && opened[0][0] === url(pdfId, 'report.pdf') && opened.every((o) => o[1] === '_blank' && o[2] === 'noopener,noreferrer') && shown.every((c) => c[1] === null && c[2] === 0), { reading, opened, shown });

  // A held Enter repeats its keydown; the card opens once, as a button does, never a tab per repeat.
  await ev(() => { window.__opened = []; });
  for (const autoRepeat of [false, true, true]) await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, autoRepeat });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  const held = await ev(() => window.__opened);
  check('a held Enter on a file card opens one tab, never one per key repeat', held.length === 1 && held[0][0] === url(pdfId, 'report.pdf'), { held });

  // What each tab gets, read from the route itself.
  const get = (u) => ev(async (x) => { const r = await fetch(x); const b = new Uint8Array(await r.arrayBuffer()); const h = (k) => r.headers.get(k); return { status: r.status, type: h('content-type'), sniff: h('x-content-type-options'), disposition: h('content-disposition'), csp: h('content-security-policy'), size: b.length, text: new TextDecoder().decode(b) }; }, u);
  const txt = await get(url(noteId, 'note.txt'));
  check('a text file opens as a download, never drawn here: text/plain; charset=utf-8, nosniff, attachment by its name, a CSP sandbox, and its own bytes', txt.status === 200 && txt.type === 'text/plain; charset=utf-8' && txt.sniff === 'nosniff' && txt.disposition === 'attachment; filename="note.txt"' && txt.csp === 'sandbox' && txt.text === note.toString(), { txt });
  // The card still names the full report. The first read gets its type but none of its bytes.
  put(pdfId, Buffer.alloc(0), 'application/pdf');
  const empty = await ev(async (x) => {
    const r = await fetch(x, { cache: 'reload' });
    return { status: r.status, cache: r.headers.get('cache-control'), disposition: r.headers.get('content-disposition') };
  }, url(pdfId, 'report.pdf'));
  put(pdfId, PDF, 'application/pdf');
  check('an empty PDF reply offers no download and cannot be cached before a retry at the same address', empty.status === 502 && empty.cache === 'no-store' && empty.disposition === null, { empty });
  const pdf = await get(url(pdfId, 'report.pdf'));
  check('a PDF downloads, never drawn here: application/pdf, nosniff, attachment by its name, a CSP sandbox, and its own bytes', pdf.status === 200 && pdf.type === 'application/pdf' && pdf.sniff === 'nosniff' && pdf.disposition === 'attachment; filename="report.pdf"' && pdf.csp === 'sandbox' && pdf.size === PDF.length, { pdf: { ...pdf, text: undefined } });
  // Barkpark stored an HTML file as text/plain: it stays text, a sandboxed download. A name that is not
  // plainly safe has its quote and line break made _ before it goes in, never written into the header as is.
  const html = await get(url(htmlId, 'page.html'));
  const odd = await get(`/api/chat/${session}/attachments/${htmlId}?name=${encodeURIComponent('a"\r\nx: y.txt')}`);
  check('what Barkpark stored as text stays text when it reads as HTML: a sandboxed download, never text/html; a name holding a quote and a line break goes in with those made _', html.status === 200 && html.type === 'text/plain; charset=utf-8' && html.disposition === 'attachment; filename="page.html"' && html.csp === 'sandbox' && html.sniff === 'nosniff' && odd.status === 200 && odd.disposition === "attachment; filename*=UTF-8''a___x%3A%20y.txt", { html: { ...html, text: undefined }, odd: { ...odd, text: undefined } });
  // A name outside plain ASCII downloads under its own name as an RFC 5987 filename*; one holding a
  // direction override (U+202E) or a quote downloads with that character made _.
  const named = (name) => get(`/api/chat/${session}/attachments/${pdfId}?name=${encodeURIComponent(name)}`);
  const [resume, flipped, quoted] = [await named('résumé.pdf'), await named('invoice‮fdp.exe'), await named('say "hi".pdf')];
  // A text file sent under a 200-character name (200 bytes, within Barkpark's 255) downloads under it
  // too, never as its sha; a name of 256 bytes, more than Barkpark takes, gets none.
  const longName = `${'n'.repeat(196)}.txt`;
  const overName = `${'é'.repeat(126)}.txt`;
  const [long, over] = [await get(url(noteId, longName)), await get(url(noteId, overName))];
  check('a non-ASCII name (résumé.pdf) downloads under its own name as filename*=UTF-8\'\'r%C3%A9sum%C3%A9.pdf, and a text file under a 200-character name downloads under it; a name holding U+202E or a quote has it as _, and one over 255 bytes gets a bare attachment header', [resume, flipped, quoted].every((r) => r.status === 200 && r.type === 'application/pdf') && resume.disposition === "attachment; filename*=UTF-8''r%C3%A9sum%C3%A9.pdf" && flipped.disposition === 'attachment; filename="invoice_fdp.exe"' && quoted.disposition === 'attachment; filename="say _hi_.pdf"' && [long, over].every((r) => r.status === 200 && r.type === 'text/plain; charset=utf-8') && long.disposition === `attachment; filename*=UTF-8''${longName}` && over.disposition === 'attachment', { dispositions: [resume.disposition, flipped.disposition, quoted.disposition, long.disposition, over.disposition] });
  // A type outside pictures, text and PDF, were Barkpark ever to answer one: refused, none of its bytes.
  const svg = await get(`/api/chat/${session}/attachments/${svgId}`);
  check('a type outside pictures, text and PDF (image/svg+xml) is refused with a 415, and none of its bytes come back', svg.status === 415 && !/svg/.test(svg.type ?? '') && !svg.text.includes('<svg'), { svg });
  // Barkpark failing to serve a file is not a missing file: its 500 answers 502 marked no-store, so no
  // cache keeps the failure and a reload fetches it again; only Barkpark's own 404 is a 404, also no-store.
  const [brokenId, missingId] = ['barkpark fails', 'never stored'].map((s) => sha(Buffer.from(s)));
  stub.pictures.set(`${session}/${brokenId}`, { status: 500 });
  const broken = await ev(async (x) => { const r = await fetch(x); return { status: r.status, cache: r.headers.get('cache-control') }; }, `/api/chat/${session}/attachments/${brokenId}`);
  const missing = await ev(async (x) => { const r = await fetch(x); return { status: r.status, cache: r.headers.get('cache-control') }; }, `/api/chat/${session}/attachments/${missingId}`);
  check('a file Barkpark fails to serve (its 500) answers 502 with cache-control no-store, and a file Barkpark does not have (its 404) answers 404, no-store too', broken.status === 502 && broken.cache === 'no-store' && missing.status === 404 && missing.cache === 'no-store', { broken, missing });
  stub.rows = [];
  for (const id of [pdfId, htmlId, svgId, brokenId]) stub.pictures.delete(`${session}/${id}`);
  // A card's size steps from KB to MB at 999,500 bytes, so it never reads 1000KB.
  const sizes = await ev(async () => { const m = await import('/src/chat/useConversation.ts'); return [999, 999_499, 999_500, 1_000_000].map(m.fileSize); });
  check('a file card\'s size reads 999B for 999 bytes, 999KB for 999,499, and 1.0MB from 999,500 on, never 1000KB', JSON.stringify(sizes) === JSON.stringify(['999B', '999KB', '1.0MB', '1.0MB']), { sizes });
}
