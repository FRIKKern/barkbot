// Share's formatted copy (app/src/chat/share.ts shareHtml) draws a reply's marks as the transcript draws
// them (components/Transcript.tsx Inline). Before, the words of a bold run and of a link were pasted as
// typed, marks and all, though the transcript draws them:
// - "**Run `npm test` first**" pasted bold with the backticks showing, not code.
// - "**see [the docs](https://example.com/docs)**" pasted the brackets and the address as bold words.
// - "[`api.ts`](https://example.com/api.ts)" pasted a link whose words showed the backticks.
// Inside a link's words a link stays text, so no link is pasted inside another (the transcript's inLink).
// Node only: Transcript.tsx's two patterns are read from its source and blocks.ts is the app's own, so no
// React, no browser and no installed packages.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const source = new URL('../app/src/', import.meta.url).href;
// share.ts takes blocks, MARK and MD_LINK from the transcript; the patterns as the transcript has them.
const tsx = readFileSync(new URL('components/Transcript.tsx', source), 'utf8');
const patterns = tsx.split('\n').filter((line) => /^export const (MD_LINK|MARK) = /.test(line));
assert.equal(patterns.length, 2, 'Transcript.tsx exports MD_LINK and MARK on a line each');
const transcript = `${patterns.join('\n')}\nexport {blocks} from ${JSON.stringify(new URL('components/blocks.ts', source).href)};`;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '../components/Transcript') return next(`data:text/javascript,${encodeURIComponent(transcript)}`, context);
    // The app's own imports leave out .ts, as vite reads them.
    if (context.parentURL?.startsWith(source) && specifier.startsWith('.') && !/\.[a-z]+$/.test(specifier)) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});

const { replyHtml, shareHtml, shareText, shareMarkdown } = await import('../app/src/chat/share.ts');
const reply = (text) => shareHtml([{ key: 'r', role: 'assistant', text }], 'Rex').replace('<p><strong>Rex:</strong></p>', '');

test('each warning keeps its own strong run including italic, escaped and code stars', () => {
  assert.equal(reply('**Do *not* delete** the **prod** database'), '<p><strong>Do <em>not</em> delete</strong> the <strong>prod</strong> database</p>');
  assert.equal(reply('***Important***'), '<p><strong><em>Important</em></strong></p>');
  assert.equal(reply('**`*.ts`**'), '<p><strong><code>*.ts</code></strong></p>');
  assert.equal(reply('**See *the guide*: https://example.com/docs**'),
    '<p><strong>See <em>the guide</em>: <a href="https://example.com/docs">https://example.com/docs</a></strong></p>');
  assert.equal(reply('**Use \\* and *"<b>&"* here**'), '<p><strong>Use * and <em>&quot;&lt;b&gt;&amp;&quot;</em> here</strong></p>');
  assert.equal(reply('**a** then **b\nc** and x**2 + y**2'), '<p><strong>a</strong> then <strong>b<br>c</strong> and x<strong>2 + y</strong>2</p>');
  assert.equal(reply('**[x](https://example.com)** snake_case \\*a\\*'), '<p><strong><a href="https://example.com">x</a></strong> snake_case *a*</p>');
});

test('an extra star or a literal tick leaves the complete bold pair in place', () => {
  assert.equal(reply('***open**'), '<p>*<strong>open</strong></p>');
  assert.equal(reply('***Note:** read this*'), '<p>*<strong>Note:</strong> read this*</p>');
  assert.equal(reply('*Never delete **prod***'), '<p>*Never delete <strong>prod</strong>*</p>');
  assert.equal(reply('**Price***'), '<p><strong>Price</strong>*</p>');
  assert.equal(reply('**Press ` to open**'), '<p><strong>Press ` to open</strong></p>');
  assert.equal(reply('**one****two**'), '<p><strong>one</strong><strong>two</strong></p>');
  assert.equal(reply('**Use ``` for code**'), '<p><strong>Use ``` for code</strong></p>');
  assert.equal(reply('***Note:** try ``x``'), '<p>*<strong>Note:</strong> try <code>x</code></p>');
});

test('long sequences of single ticks and overlapping star pairs keep their boundaries', () => {
  assert.equal(reply('**' + '`x` '.repeat(3000) + 'end**'), '<p><strong>' + '<code>x</code> '.repeat(3000) + 'end</strong></p>');
  const stars = '*'.repeat(50000);
  assert.equal(reply(stars + '**Note:** ``x``'), '<p>' + stars + '<strong>Note:</strong> <code>x</code></p>');
});

test('operators, padded or unfinished marks and long runs in prose keep their stars', () => {
  for (const text of ['2 ** 3 is 8 and 3 ** 2 is 9', '** padded **', '**a **', '** b**', '**open', 'end**',
    'stars ' + '*'.repeat(50000), '**open *lost '.repeat(4000).trim()]) {
    assert.equal(reply(text), `<p>${text}</p>`);
  }
});

test('Copy and Share keep the two spaces in a formula distinct from the one that replaces them', () => {
  const text = 'Use `=SUBSTITUTE(A1,"  "," ")`.';
  const html = '<p>Use <code style="white-space: pre-wrap">=SUBSTITUTE(A1,&quot;  &quot;,&quot; &quot;)</code>.</p>';
  assert.equal(replyHtml(text), html);
  assert.equal(reply(text), html);
  assert.equal(shareText([{ key: 'r', role: 'assistant', text }], 'Rex'), `Rex:\n${text}`);
});

test('inline code keeps tabs and any spaces left at its edges after paired padding comes off', () => {
  for (const [text, body] of [
    ['` a`', ' a'], ['`b `', 'b '], ['`   `', '   '], ['`  a  `', ' a '], ['`a\tb`', 'a\tb'],
  ]) assert.equal(reply(text), `<p><code style="white-space: pre-wrap">${body}</code></p>`, text);
});

test('only whole matching runs make a code chip, with literal content and paired padding', () => {
  for (const [text, body] of [
    ['` ``` `', '```'], ['`` ` ``', '`'], ['`npm test`', 'npm test'], ['` a\r\nb `', 'a b'], ['``a`b\nc``', 'a`b c'],
    ['`` **hi** [x](https://example.com) <b>"& ` ``', '**hi** [x](https://example.com) &lt;b&gt;&quot;&amp; `'],
  ]) assert.equal(reply(text), `<p><code>${body}</code></p>`, text);
  assert.equal(reply('```npm test``` runs.'), '<p><code>npm test</code> runs.</p>');
  assert.equal(reply('`a`,``b`` [go](https://example.com)'), '<p><code>a</code>,<code>b</code> <a href="https://example.com">go</a></p>');
  assert.equal(reply('**`*.ts`** [`` ` ``](https://example.com)'), '<p><strong><code>*.ts</code></strong> <a href="https://example.com"><code>`</code></a></p>');
  assert.equal(reply('**`` `*.ts` ``**'), '<p><strong><code>`*.ts`</code></strong></p>');
  assert.equal(reply('| head |\n| --- |\n| ``a|<br>``<br>end |'), '<table><thead><tr><th>head</th></tr></thead><tbody><tr><td><code>a|&lt;br&gt;</code><br>end</td></tr></tbody></table>');
  assert.equal(reply('```sh\necho ``x``\n```'), '<pre><code>echo ``x``</code></pre>');
});

test('a failed run has no shorter opener, and neither does an escaped one', () => {
  for (const text of ['``x`', '`x``', '``x```', 'run ' + '`'.repeat(50000) + 'x`']) assert.equal(reply(text), `<p>${text}</p>`);
  assert.equal(reply('\\`x`'), '<p>`x`</p>');
  assert.equal(reply('\\``x`'), '<p>``x`</p>');
  assert.equal(reply('``bad `ok`'), '<p>``bad <code>ok</code></p>');
  const ticks = '`'.repeat(50000);
  assert.equal(reply('run ' + ticks + ' x ' + ticks), '<p>run <code>x</code></p>');
});

test('a citation or code path is one label, and no inner address becomes a nested anchor', () => {
  const url = 'https://example.com/a';
  assert.equal(reply('[[1]](https://example.com/a)'), '<p><a href="https://example.com/a">[1]</a></p>');
  assert.equal(reply('[`app/[id]/page.tsx`](https://example.com/a)'), '<p><a href="https://example.com/a"><code>app/[id]/page.tsx</code></a></p>');
  assert.equal(reply(`[one](${url} "Title")[[2]](${url})`), `<p><a href="${url}">one</a><a href="${url}">[2]</a></p>`);
  assert.equal(reply(`[a\\]b](${url})`), `<p><a href="${url}">a]b</a></p>`);
  assert.equal(reply(`[<b>"[1]" &</b>](${url}?q="a"&x=2)`), `<p><a href="${url}?q=&quot;a&quot;&amp;x=2">&lt;b&gt;&quot;[1]&quot; &amp;&lt;/b&gt;</a></p>`);
  assert.equal(reply(`[outer [inner](${url})](page)`), `<p>[outer <a href="${url}">inner</a>](page)</p>`);
  assert.equal(reply(`[![cat](${url})](page)`), `<p>[<a href="${url}">cat</a>](page)</p>`);
  for (const text of ['[ ](page)', '[](page)', '[[1]]()', '[x]](page)', '[[[1]]](page)', '[x\n[y]](page)']) {
    assert.equal(reply(text), '<p>' + text.replace('\n', '<br>') + '</p>');
  }
  const broken = '['.repeat(50000) + 'bad] then ';
  assert.equal(reply(broken + `[good](${url})`), `<p>${broken}<a href="${url}">good</a></p>`);
  for (const dest of ['javascript:alert(1)', 'data:text/plain,x', 'mailto:a@example.com', 'file:///a', '//host', './a']) {
    assert.equal(reply(`[[1]](${dest})`), `<p>[[1]](${dest})</p>`);
  }
});

test('Share draws a named link only for the angle addresses the reply accepts', () => {
  assert.equal(reply('[Guide](<https://example.com/a%20b>)'), '<p><a href="https://example.com/a%20b">Guide</a></p>');
  assert.equal(reply('[**Guide**](<http://example.com/F_(b)?a=1&b=2> "Read")'),
    '<p><a href="http://example.com/F_(b)?a=1&amp;b=2"><strong>Guide</strong></a></p>');
  for (const dest of ['<./file>', '<mailto:a@example.com>', '<javascript:alert(1)>', '<https://example.com/a', '<<https://example.com/a>>']) {
    assert.equal(reply(`[Guide](${dest})`), `<p>[Guide](${dest.replaceAll('<', '&lt;').replaceAll('>', '&gt;')})</p>`);
  }
  assert.doesNotMatch(reply('[Guide](<https://example.com/a b>)'), />Guide<\/a>/);
});

test('only paired single escapes in the path of a Markdown web link come off', () => {
  const raw = String.raw`https://example.com/F_\(b\)`;
  const clean = 'https://example.com/F_(b)';
  const draw = (s, expected) => assert.equal(reply(`[x](${s})`), `<p><a href="${expected}">x</a></p>`);
  draw(raw, clean);
  const suffix = String.raw`?q=\(q\)#\(f\)`;
  draw(raw + suffix, clean + suffix);
  draw(String.raw`HTTP://user@example.com/\(a\)/\(b\)`, 'HTTP://user@example.com/(a)/(b)');
  for (const s of [clean, 'https://example.com/%28b%29', String.raw`https://example.com/F_\\(b\\)`, String.raw`https://example.com/F_\(b)`,
    String.raw`https://example.com/F_(b\)`, String.raw`https://example.com\(b\)/file`, String.raw`https://u\(n\)@example.com/path`,
    String.raw`https://example.com/file\_1`, String.raw`https://example.com?q=/\(b\)`]) draw(s, s);
  for (const s of [raw, `<${raw}>`]) assert.equal(reply(s), `<p><a href="${raw}">${raw}</a></p>`);
});

test('a bold run keeps the marks inside it: code and a link', () => {
  assert.equal(reply('**Run `npm test` first**'), '<p><strong>Run <code>npm test</code> first</strong></p>');
  assert.equal(reply('**see [the docs](https://example.com/docs)**'), '<p><strong>see <a href="https://example.com/docs">the docs</a></strong></p>');
});

test("a link's words keep their marks, and a link inside them stays text", () => {
  assert.equal(reply('[`api.ts`](https://example.com/api.ts)'), '<p><a href="https://example.com/api.ts"><code>api.ts</code></a></p>');
  assert.equal(reply('[**big** news](https://example.com/n)'), '<p><a href="https://example.com/n"><strong>big</strong> news</a></p>');
  assert.equal(reply('[see https://example.org/x](https://example.com/y)'), '<p><a href="https://example.com/y">see https://example.org/x</a></p>');
  assert.equal(reply('[go <https://example.org/x>](https://example.com/y)'), '<p><a href="https://example.com/y">go &lt;https://example.org/x&gt;</a></p>');
});

test('control: plain marks, a bare link, a picture with no words and escaping read as before', () => {
  assert.equal(reply('**bold** and *it* and ~~gone~~'), '<p><strong>bold</strong> and <em>it</em> and <del>gone</del></p>');
  assert.equal(reply('Go to https://example.com/a now.'), '<p>Go to <a href="https://example.com/a">https://example.com/a</a> now.</p>');
  assert.equal(reply('![](https://example.com/p.png)'), '<p><a href="https://example.com/p.png">image</a></p>');
  assert.equal(reply('**<script>x</script>**'), '<p><strong>&lt;script&gt;x&lt;/script&gt;</strong></p>');
});

test('a task box replaces its bullet in a rich paste, even inside an ordinary list item', () => {
  const text = '- Pack\n  - [x] **Map**\n  - [ ] Water\n  - Spare bag\n- Leave';
  assert.equal(reply(text), '<ul><li>Pack<ul>'
    + '<li style="list-style-type: none">☑ <strong>Map</strong></li>'
    + '<li style="list-style-type: none">☐ Water</li>'
    + '<li>Spare bag</li></ul></li><li>Leave</li></ul>');
  assert.equal(shareText([{ key: 'r', role: 'assistant', text }], 'Rex'), 'Rex:\n' + text);
});

const indented = '    ~~~sh\necho ok\n    ~~~\n**Stop here.**';

test('a reply starting with an indented fence keeps the warning outside the code', () => {
  assert.equal(reply(indented), '<pre><code>echo ok</code></pre><p><strong>Stop here.</strong></p>');
});

test('control: blank lines and indented opening blocks add no extra paragraphs', () => {
  assert.equal(reply('\n \t\nFirst\n\nLast\n  \n'), '<p>First</p><p>Last</p>');
  assert.equal(shareHtml([{ key: 'r', role: 'assistant', text: '    ' }], 'Rex'), '');
  assert.equal(reply('    - one\n      - two'), '<ul><li>one<ul><li>two</li></ul></li></ul>');
  assert.equal(reply('    | Name |\n    | --- |\n    | Rex |'),
    '<table><thead><tr><th>Name</th></tr></thead><tbody><tr><td>Rex</td></tr></tbody></table>');
  assert.equal(reply('    > Wait'), '<blockquote><p>Wait</p></blockquote>');
});

test('control: a file, name and time precede the reply and plain text keeps its usual trim', () => {
  const at = '2001-05-20T12:00:00Z';
  const time = new Date(at).toLocaleString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const file = { key: 'r', role: 'assistant', at, files: [{ name: 'a&b.txt' }], text: '   ' };
  const header = '<p><strong>A &amp; B, ' + time + ':</strong></p><p>[a&amp;b.txt]</p>';
  assert.equal(shareHtml([file], 'A & B'), header);
  assert.equal(shareHtml([{ ...file, text: '\nReady\n' }], 'A & B'), header + '<p>Ready</p>');
  assert.equal(shareText([{ ...file, text: indented }], 'A & B'), 'A & B, ' + time + ':\n[a&b.txt]\n' + indented.trim());
});

const mine = (text) => [{ key: 'u', role: 'user', text }];
const you = '<p><strong>You:</strong></p>';
const prose = (words) => `<p style="white-space: pre-wrap">${words}</p>`;

test('a rich paste keeps the four spaces in your Python and the literal words around it', () => {
  const text = ['  **words** <b>&</b>', '    next', '```python', 'def f():', '    return a < b', '```', 'end  '].join('\r\n');
  assert.equal(shareHtml(mine(text), 'Rex'), you + prose('  **words** &lt;b&gt;&amp;&lt;/b&gt;<br>    next')
    + '<pre><code>def f():\n    return a &lt; b</code></pre>' + prose('end  '));
  // Plain text and Save still use the typed fences, line endings and their usual outer trim.
  assert.equal(shareText(mine(text), 'Rex'), `You:\n${text.trim()}`);
  assert.equal(shareMarkdown(mine(text), 'Rex'), `**You**\n\n${text.trim()}`);
});

test('your longer outer fence holds the shorter one, a second block closes and an unfinished one stays literal', () => {
  const text = ['````md', '```html', '  <script>', '```', '````', '```', '  a & b', '```', '```no end', '  **plain**'].join('\n');
  assert.equal(shareHtml(mine(text), 'Rex'), you + '<pre><code>```html\n  &lt;script&gt;\n```</code></pre><pre><code>  a &amp; b</code></pre>'
    + prose('```no end<br>  **plain**'));
});

test('control: blank words add no paragraph, and names and answered cards keep their own lines', () => {
  const blank = mine('  \n\t');
  assert.equal(shareHtml(blank, 'Rex'), '');
  const file = { ...blank[0], images: ['one'], imageNames: ['pic.png'], files: [{ name: 'a&b.txt' }] };
  const card = { key: 'q', role: 'assistant', text: '', answered: { question: 'Tea or coffee?', letter: 'B', label: 'Coffee' } };
  assert.equal(shareHtml([file, card], 'A & B'), you + '<p>[pic.png]<br>[a&amp;b.txt]</p>'
    + '<p><strong>A &amp; B:</strong></p><p>Tea or coffee?</p>' + you + '<p>B. Coffee</p>');
});

// ── The pieces a line comes apart into ──
// Words and marks turn about, the marks at the odd places: as the reply takes a line apart (Transcript.tsx Inline) and as Share
// does (share.ts inline), each by its own expression, read from its source.
const { MARK } = await import('../components/Transcript');
const { inlineSpans } = await import('../app/src/chat/inline-spans.ts');
const inReply = [...tsx.matchAll(/^  const parts = (.*\bMARK\b.*)$/gm)].map((m) => m[1]);
assert.equal(inReply.length, 1, 'Transcript.tsx Inline takes a line apart in one place');
const inShare = [...readFileSync(new URL('chat/share.ts', source), 'utf8').matchAll(/^  return (.*\bMARK\b.*)$/gm)].map((m) => m[1]);
assert.equal(inShare.length, 1, 'share.ts inline takes a line apart in one place');
const apartBy = (code) => new Function('inlineSpans', 'MARK', `return (text) => ${code}`)(inlineSpans, MARK);
const READERS = {
  'the reply': apartBy(inReply[0]),
  Share: apartBy(inShare[0]),
};

// A long line, and the most milliseconds one reading of it may take, with room for a slow machine.
const TIMES = 20_000, LIMIT = 2000;
for (const [name, piece, mark] of [
  ['open bold marks with code in italics', '**a _\\`x`_ ', '_\\`x`_'],
  ['open bold marks with a tick of its own', '**a \\`` ', '\\`'],
  ['open bold marks with code in struck words', '**a ~~\\`x`~~ ', '~~\\`x`~~'],
  ['open bold marks with code in the words of a link', '**a [\\`x`](https://e.org) ', '[\\`x`](https://e.org)'],
  ['open brackets with an address in each', '[a https://e.org/\\', 'https://e.org/\\'],
]) test(`a long line of ${name} is read at once`, () => {
  const text = piece.repeat(TIMES);
  for (const [who, read] of Object.entries(READERS)) {
    const from = performance.now(), parts = read(text), took = performance.now() - from;
    assert.equal(parts.length, 2 * TIMES + 1, `${who}: one mark in each piece`);
    assert.equal(parts.filter((part, j) => j % 2 && part === mark).length, TIMES, `${who}: and it is ${mark}`);
    assert.ok(parts.join('') === text, `${who}: no character is lost`);
    assert.ok(took < LIMIT, `${who}: ${text.length} characters took ${Math.round(took)} ms`);
  }
});

test('control: ordinary marks, marks inside marks, escaped ones and open ones come apart as before', () => {
  for (const [text, ...marks] of [
    ['**bold** and *it* and _so_ and ~~gone~~ and `code`', '**bold**', '*it*', '_so_', '~~gone~~', '`code`'],
    ['**one\ntwo** and snake_case_name and 2 ** 3 ** 4', '**one\ntwo**'],
    ['**Do *not* `rm **` it** now', '**Do *not* `rm **` it**'],
    ['**use `a**b` and `c**d`**', '**use `a**b` and `c**d`**'],
    ['***both*** and ***Note:** x*', '***both***', '**Note:**'],
    ['``a`b`` and **see ``c**`` it**', '``a`b``', '**see ``c**`` it**'],
    ['**a _\\`x`_ **b** `', '_\\`x`_', '**b**'], // the first ** reads the second one as code, and the second is bold all the same
    ['Use \\*stars\\* and \\[x\\](y) and \\**b**', '\\*', '\\*', '\\[', '\\]', '\\*'],
    // As a reply comes in.
    ['**Run `npm te'],
    ['**Run `npm test` fir', '`npm test`'],
    ['**b** [the docs](https://e.or', '**b**', 'https://e.or'],
    // Links, and brackets that open none.
    ['**b** [the docs](https://e.org/a_(b) "Docs"), <https://e.org/c> and https://e.org/d.', '**b**', '[the docs](https://e.org/a_(b) "Docs")', '<https://e.org/c>', 'https://e.org/d'],
    ['**b** [a ![b](https://e.org/p.png)', '**b**', '![b](https://e.org/p.png)'],
    ['**b** [a [b](https://e.org/b) [ ](https://e.org/c)', '**b**', '[b](https://e.org/b)', 'https://e.org/c'],
    ['[a [b] c](https://e.org/c) and [a \\[ b](https://e.org/d)', '[a [b] c](https://e.org/c)', '[a \\[ b](https://e.org/d)'],
    ['https://e.org/\\[x y](https://e.org/z)', 'https://e.org/\\', '[x y](https://e.org/z)'],
    ['[o https://e.org/\\[x y](https://e.org/z)', '[o https://e.org/\\[x y](https://e.org/z)'],
    ['[o https://e.org/\\[x y] z [w](https://e.org/z)', 'https://e.org/\\', '[w](https://e.org/z)'],
  ]) for (const [who, read] of Object.entries(READERS)) {
    const parts = read(text);
    assert.deepEqual(parts.filter((_, j) => j % 2), marks, `${who}: ${text}`);
    assert.equal(parts.join(''), text, who);
  }
});

test('control: short lines of every mix of marks come apart as MARK alone takes them apart', () => {
  const pieces = ['**', '**', '**', '*', '_', '~~', '`', '`', '\\', '\\', '[', '[', ']', '](https://e.org)', '!', '<https://e.org>', 'https://e.org/', 'a', 'a', ' ', ' ', '\n', '(', ')'];
  let seed = 1, read = 0, bold = 0, links = 0;
  const next = () => pieces[(seed = (seed * 48271) % 2147483647) % pieces.length]; // the same lines each time
  for (let i = 0; i < 30_000; i++) {
    const text = Array.from({ length: 2 + (i % 13) }, next).join('');
    if (text.includes('``')) continue; // MARK alone does not know a wider run of ticks
    const want = text.split(MARK), marks = want.filter((_, j) => j % 2);
    for (const [who, apart] of Object.entries(READERS)) assert.deepEqual(apart(text), want, `${who}: ${JSON.stringify(text)}`);
    read++;
    if (marks.some((part) => part.startsWith('**'))) bold++;
    if (marks.some((part) => /^!?\[/.test(part))) links++;
  }
  assert.ok(read > 20_000 && bold > 1000 && links > 200, `${read} lines, ${bold} with bold words and ${links} with a link's`);
});

const bot = (text) => ({ key: 'r', role: 'assistant', text });
const fenced = '    ```sh\necho hi\n    ```\n**Done**';

test('Save puts both fences flush left so the bold line and the next message are outside the code', async () => {
  const saved = shareMarkdown([bot(fenced), ...mine('Next')], 'Rex');
  assert.equal(saved, '**Rex**\n\n```sh\necho hi\n```\n**Done**\n\n**You**\n\nNext');
  const { blocks } = await import('../app/src/components/blocks.ts');
  assert.deepEqual(blocks(saved), [
    { kind: 'p', text: '**Rex**' }, { kind: 'pre', text: 'echo hi', lang: 'sh' },
    { kind: 'p', text: '**Done**' }, { kind: 'p', text: '**You**' }, { kind: 'p', text: 'Next' },
  ]);
});

test('Save drops blank lines around a tab-indented tilde fence and keeps its CRLF breaks', () => {
  const body = '\t~~~js\r\nx()\r\n\t~~~\r\n**Done**';
  assert.equal(shareMarkdown([bot(' \r\n\t\r\n' + body + '  \r\n \r\n')], 'Rex'), '**Rex**\n\n~~~js\r\nx()\r\n~~~\r\n**Done**');
});

test('Save pairs an indented opener with a flush closer before the next message', () => {
  const saved = shareMarkdown([bot('    ```sh\necho hi\n```'), ...mine('Next')], 'Rex');
  assert.equal(saved, '**Rex**\n\n```sh\necho hi\n```\n\n**You**\n\nNext');
});

test('Save keeps code indentation and shorter or different marks inside the first block', () => {
  const code = '    ```\n\t~~~~\n  example  ';
  const saved = shareMarkdown([bot('  ````md\n' + code + '\n    `````\nDone')], 'Rex');
  assert.equal(saved, '**Rex**\n\n````md\n' + code + '\n`````\nDone');
});

test('control: four spaces keep a matching fence inside a flush-left example', () => {
  const body = '```md\n    ```\n    still code\n```\nDone';
  assert.equal(shareMarkdown([bot('\r\n' + body)], 'Rex'), '**Rex**\n\n' + body);
});

test('control: plain text and your saved words still lose the outer whitespace even on a fence', () => {
  const words = '\n' + fenced + ' \n';
  assert.equal(shareText([bot(words), ...mine(words)], 'Rex'), `Rex:\n${fenced.trim()}\n\nYou:\n${fenced.trim()}`);
  assert.equal(shareMarkdown(mine(words), 'Rex'), `**You**\n\n${fenced.trim()}`);
});

test('control: Save keeps prose, inline code, lists and tables clear of four-space code indentation', () => {
  const save = (text) => shareMarkdown([bot(text)], 'Rex');
  assert.equal(save('    '), '');
  assert.equal(save(' \r\n    **Done** \r\n\t'), '**Rex**\n\n**Done**');
  assert.equal(save('    ```npm test``` runs.'), '**Rex**\n\n```npm test``` runs.');
  assert.equal(save('    - one\n- two'), '**Rex**\n\n- one\n- two');
  assert.equal(save('\t| A |\n| --- |\n| B |'), '**Rex**\n\n| A |\n| --- |\n| B |');
  assert.equal(save(' \n```sh\necho hi\n```\n\n'), '**Rex**\n\n```sh\necho hi\n```');
});

test('control: Save leaves one gap between the heading, names, question, words and answer', () => {
  const at = '2001-01-02T12:30:00Z';
  const time = new Date(at).toLocaleString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const card = { ...bot('\n  Ready  \n'), at, images: ['one'], imageNames: ['pic.png'], files: [{ name: 'a.txt' }],
    answered: { question: 'Tea or coffee?', letter: 'B', label: 'Coffee' } };
  assert.equal(shareMarkdown([card], 'Rex'),
    `**Rex**, ${time}\n\n[pic.png]\n\n[a.txt]\n\nTea or coffee?\n\nReady\n\n**You**, ${time}\n\nB. Coffee`);
});
