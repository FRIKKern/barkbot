// Where a bare address in a reply ends (app/src/components/Transcript.tsx MARK, which draws the link and which Share's formatted copy,
// chat/share.ts, reads too) and in Library's list of links (chat/links.ts). Before, only . , ; : ! ? ' " were taken off its end: a long
// dash, a closing “ or ], an Arabic comma or a Chinese full stop right behind it went into the link, which then opened the wrong place.
// Node only, as share-nested-marks.test.mjs: no React, no browser. In the page: scripts/lib/reply-link-parens.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const source = new URL('../app/src/', import.meta.url).href;
const patterns = readFileSync(new URL('components/Transcript.tsx', source), 'utf8').split('\n').filter((line) => /^export const (MD_LINK|MARK) = /.test(line));
assert.equal(patterns.length, 2, 'Transcript.tsx exports MD_LINK and MARK on a line each');
const transcript = `${patterns.join('\n')}\nexport {blocks} from ${JSON.stringify(new URL('components/blocks.ts', source).href)};`;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '../components/Transcript') return next(`data:text/javascript,${encodeURIComponent(transcript)}`, context);
    if (context.parentURL?.startsWith(source) && specifier.startsWith('.') && !/\.[a-z]+$/.test(specifier)) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});
const { shareHtml } = await import('../app/src/chat/share.ts');
const { linksIn } = await import('../app/src/chat/links.ts');
const { ownSpans } = await import('../app/src/components/ownParts.ts');

const plain = (s) => s.replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
/** The links of a reply, and all its words. */
const drawn = (text) => {
  const html = shareHtml([{ key: 'r', role: 'assistant', text }], 'Rex').replace('<p><strong>Rex:</strong></p>', '');
  return { links: [...html.matchAll(/<a href="([^"]*)">([^<]*)<\/a>/g)].map((m) => [plain(m[1]), plain(m[2])]), words: plain(html.replace(/<[^>]*>/g, '')) };
};
const DOCS = 'https://example.com/docs';

const guide = 'https://example.com/guide';
function samePage(text, url = guide) {
  assert.deepEqual(drawn(text).links, [[url, url]], text);
  assert.deepEqual(linksIn(text), [{ key: url, name: url.slice('https://'.length), href: url }], text);
}

for (const mark of ['**', '*', '***', '_', '~~']) {
  test(`Library stops at ${mark} closing the sentence after the link`, () => samePage(`${mark}Read ${guide}${mark}`));
  test(`Library leaves out the full stop just inside ${mark}`, () => samePage(`${mark}Read ${guide}.${mark}`));
  test(`a link alone, first or in the middle of ${mark} keeps its destination`, () => {
    samePage(`${mark}${guide}${mark}`);
    samePage(`${mark}${guide} comes first${mark}`);
    samePage(`${mark}Read ${guide} first${mark}`);
  });
}

test('the innermost closing mark ends the address, also before prose or after a soft break', () => {
  samePage(`**Read *${guide}***`);
  samePage(`**Read ${guide}**—now`);
  samePage(`**Read\n${guide}**`);
  samePage(`- **Read\n  ${guide}**`);
  samePage(`**Read "${guide}."**!`);
  samePage(`**Read ${guide}**then`);
});

test('literal final stars, underscores and tildes belong to the page', () => {
  for (const tail of ['*', '**', '_', '~', '~~']) samePage(`Read ${guide}${tail}`, guide + tail);
  samePage(`**Read** ${guide}**`, guide + '**');
  samePage(`\\*Read ${guide}*`, guide + '*');
  samePage(`**unfinished\n\n${guide}**`, guide + '**');
  samePage(`> **unfinished\n${guide}**`, guide + '**');
  samePage(`**unfinished\n> ${guide}**`, guide + '**');
  samePage(`- **unfinished\n- ${guide}**`, guide + '**');
  samePage(`- **unfinished\n${guide}**`, guide + '**');
  samePage(`## **unfinished\n${guide}**`, guide + '**');
  samePage(`| **unfinished | ${guide}** |\n| --- | --- |`, guide + '**');
});

test('a literal final mark just inside a different closing mark stays', () => {
  samePage(`**Read ${guide}_**`, guide + '_');
  samePage(`*Read ${guide}~*`, guide + '~');
  samePage(`~~Read ${guide}*~~`, guide + '*');
});

test('a closing mark only changes its own bare link, preserving names, order and code boundaries', () => {
  const text = [
    '`**Read https://example.com/hidden**`',
    '[Guide](https://example.com/named**)',
    '> **Read https://example.com/quoted**',
    '- *Read https://example.com/item*',
    '| First | Second |',
    '| --- | --- |',
    '| **Read https://example.com/cell** | https://example.com/literal* |',
    '**First https://example.com/one and https://example.com/two.**',
  ].join('\n');
  const paths = ['named**', 'quoted', 'item', 'cell', 'literal*', 'one', 'two'];
  const want = paths.map((path) => `https://example.com/${path}`);
  assert.deepEqual(drawn(text).links.map(([href]) => href), want);
  assert.deepEqual(linksIn(text), want.map((href, i) => ({ key: href, href, name: i ? `example.com/${paths[i]}` : 'Guide' })));
});

test('a long line of stars before a marked instruction leaves one clean link', () => {
  const text = `${'*'.repeat(60_000)} Read **here: ${guide}**`;
  const start = process.cpuUsage();
  assert.deepEqual(linksIn(text).map((l) => l.href), [guide]);
  const { user, system } = process.cpuUsage(start);
  assert.ok(user + system < 2_000_000, '60,000 stars took over two CPU seconds');
});

// Your own prose shares only the bare address cases. All the marks stay visible.
function own(text, ...links) {
  const spans = ownSpans(text);
  assert.deepEqual(spans.filter((s) => s.kind === 'link').map((s) => s.text), links, text);
  assert.equal(spans.map((s) => s.text).join(''), text);
}

test('a mark right behind a bare address is no part of the link, here and in Library, and no word is lost', () => {
  for (const text of [
    `It is in ${DOCS}—read it first.`, `See ${DOCS}… and wait.`, `Look at “${DOCS}”.`, `Look at “${DOCS}.”`, `Look at ‘${DOCS}’.`, `Schau „${DOCS}“ an.`, `Voir «${DOCS}».`,
    `[Source: ${DOCS}]`, `[Source: ${DOCS}].`,
    `زر ${DOCS}، ثم عد.`, `هل قرأت ${DOCS}؟`, `زر ${DOCS}؛ ثم عد.`, `دیکھیں ${DOCS}۔`,
    `请看${DOCS}。然后点击“开始”。`, `请看${DOCS}，然后点击。`, `资料（${DOCS}）在这里`, `「${DOCS}」を見る`, `【${DOCS}】`, `看${DOCS}！`, `看${DOCS}？`, `${DOCS}：说明`, `${DOCS}；说明`, `${DOCS}、说明`,
  ]) {
    const { links, words } = drawn(text);
    assert.deepEqual(links, [[DOCS, DOCS]], text);
    assert.equal(words, text);
    assert.deepEqual(linksIn(text).map((l) => l.href), [DOCS], `Library: ${text}`);
    own(text, DOCS);
  }
});

test('control: what belongs to an address stays in it', () => {
  for (const url of [
    'https://en.wikipedia.org/wiki/Bash_(Unix_shell)', 'https://en.wikipedia.org/wiki/Murphy’s_law', "https://en.wikipedia.org/wiki/Murphy's_law",
    'https://en.wikipedia.org/wiki/Michelson–Morley_experiment', 'https://ar.wikipedia.org/wiki/حديقة', 'https://zh.wikipedia.org/wiki/花園', 'https://blåbær.example/syltetøy',
    'https://example.com/a?b=1&c=2#d', 'https://example.com/a,b;c:d!e', 'https://example.com/a-b--c_d~e*f',
    // [...] pairs, one in another too: a path as Next.js names it, a list in a query, an address of numbers.
    'https://example.com/app/[id]/page.tsx', 'https://example.com/app/[[...slug]]', 'https://example.com/a?b[]=1&b[]=2', 'http://[::1]:3000/a', 'https://example.com/a[1]',
  ]) {
    const text = `Read ${url}, then go on.`;
    assert.deepEqual(drawn(text), { links: [[url, url]], words: text }, url);
    own(text, url);
  }
});

test('your own links leave backticks and paired marks in the prose, and keep a lone underscore', () => {
  own('`https://example.com/a` “https://example.com/b” https://example.com/c。下一句 https://example.com/d—more **https://example.com/e**',
    ...['a', 'b', 'c', 'd', 'e'].map((p) => `https://example.com/${p}`));
  for (const text of [`(see ${DOCS})`, `**"${DOCS}."**,`, `_${DOCS}_`, `~~${DOCS}~~!`, `**_${DOCS}_**`]) own(text, DOCS);
  own('HTTP://example.com/snake_case Https://example.com/end_.', 'HTTP://example.com/snake_case', 'Https://example.com/end_');
});

test('a long run of marks before your link takes less than a second and breaks into the same spans as a short one', () => {
  const check = (before, after = '') => {
    const text = before + DOCS + after;
    const start = performance.now();
    const spans = ownSpans(text);
    const ms = performance.now() - start;
    assert.ok(ms < 1000, `${before.length} characters starting with ${before[0]} took ${ms} ms`);
    const want = [{ kind: 'text', text: before }, { kind: 'link', text: DOCS }];
    if (after) want.push({ kind: 'text', text: after });
    assert.deepEqual(spans, want);
  };
  for (const n of [2, 50_000]) {
    for (const mark of ['*', '_', '~']) check(mark.repeat(n) + ' ');
    const stars = '*'.repeat(n);
    check(`${stars}_~'"`, `."'~_${stars},`);
  }
});

test('control: an address in brackets, in quotes, in bold and one a [words](address) link holds read as before', () => {
  assert.deepEqual(drawn(`(see ${DOCS})`).links, [[DOCS, DOCS]]);
  assert.deepEqual(drawn(`"${DOCS}".`).links, [[DOCS, DOCS]]);
  assert.deepEqual(drawn(`**${DOCS}**`).links, [[DOCS, DOCS]]);
  assert.deepEqual(drawn(`<${DOCS}>`).links, [[DOCS, DOCS]]);
  assert.deepEqual(drawn(`[${DOCS}](${DOCS}/a)`).links, [[`${DOCS}/a`, DOCS]]);
  assert.deepEqual(drawn('[the docs](https://example.com/モーニング娘。)').links, [['https://example.com/モーニング娘。', 'the docs']]);
});

test('words that only begin as an address are no link, and none is lost', () => {
  for (const text of ['https://—', 'https://… is the start of the address, then the name', 'https://[your domain]/admin opens the page', 'https:// is how it begins', 'https://<your-domain>/x is the page']) {
    assert.deepEqual(drawn(text), { links: [], words: text }, text);
    own(text);
  }
});
