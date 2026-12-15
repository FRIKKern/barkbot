import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { path } from './lib/data.mjs';

const DIR = 'docs/images/brand';
const SVG = '<svg xmlns="http://www.w3.org/2000/svg"/>';
const DARK = 'mark-dark.svg';
const LIGHT = 'mark-light.svg';
const picture = (dark = DARK, light = LIGHT) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="${DIR}/${dark}"><img alt="Mark" src="${DIR}/${light}"></picture>`;

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'barkbot brand '));
  const readme = join(root, 'README.md');
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, DIR), { recursive: true });
  const write = (name, content = SVG) => writeFileSync(join(root, DIR, name), content);
  write(DARK);
  write(LIGHT);
  const run = (html = picture()) => {
    writeFileSync(readme, html);
    const { count, failures } = JSON.parse(execFileSync('python3', [path('scripts', 'readme-brand.py'), readme], { encoding: 'utf8', timeout: 5000 }));
    return { count, failures };
  };
  return { root, write, run };
}

test('README brand check reads HTML attributes, srcset candidates, and standalone img references', (t) => {
  const { write, run } = fixture(t);
  for (const theme of ['dark', 'light']) {
    write(`wide-${theme}.svg`);
    write(`badge-${theme}.svg`);
  }
  const html = `<PICTURE>
  <source media='(prefers-color-scheme: dark)'
    srcset='${DIR}/${DARK} 1x, ./${DIR}/wide-dark.svg?mark=1 2x' />
  <img alt="A > B" src=${DIR}/${LIGHT} srcset="${DIR}/wide-light.svg 2x">
</PICTURE>
<img src="${DIR}/badge-dark.svg#image"><img src="${DIR}/badge-light.svg">
<!-- <img src="${DIR}/missing-dark.svg"> -->`;
  assert.deepEqual(run(html), { count: 6, failures: [] });
});

test('README brand check counts zero when the README has no brand images', (t) => {
  const { run } = fixture(t);
  assert.deepEqual(run('<!-- picture removed -->'), { count: 0, failures: [] });
});

test('README brand check requires both variants in the same picture even if both are on disk', (t) => {
  const { run } = fixture(t);
  const result = run(`<picture><img src="${DIR}/${DARK}"></picture><img src="${DIR}/${LIGHT}">`);
  assert.equal(result.count, 2);
  assert.deepEqual(result.failures, [
    `${DIR}/${DARK}: missing dark/light counterpart reference ${DIR}/${LIGHT}`,
    `${DIR}/${LIGHT}: missing dark/light counterpart reference ${DIR}/${DARK}`,
    'picture needs a dark source and light fallback',
    'picture needs non-empty alt text',
  ]);
});

test('README brand check reports a missing variant in a later srcset candidate', (t) => {
  const { write, run } = fixture(t);
  write('wide-light.svg');
  const result = run(`<picture>
    <source media="(prefers-color-scheme: dark)" srcset="${DIR}/${DARK} 1x,${DIR}/wide-dark.svg 2x">
    <img alt="Mark" src="${DIR}/${LIGHT}" srcset="${DIR}/wide-light.svg 2x">
  </picture>`);
  assert.deepEqual(result, { count: 4, failures: [`${DIR}/wide-dark.svg: missing brand SVG`] });
});

test('README brand check refuses a symlink outside the brand directory', (t) => {
  const { root, run } = fixture(t);
  const file = join(root, DIR, DARK);
  rmSync(file);
  writeFileSync(join(root, 'elsewhere.svg'), SVG);
  symlinkSync(join(root, 'elsewhere.svg'), file);
  assert.deepEqual(run().failures, [`${DIR}/${DARK}: missing brand SVG`]);
});

for (const [name, body, error] of [
  ['a misleading extension', SVG, /expected a -dark\.svg or -light\.svg filename/],
  ['truncated XML', '<svg', /not well-formed XML/],
  ['unbalanced tags', '<svg><g></svg>', /not well-formed XML/],
  ['a second XML root', SVG + SVG, /not well-formed XML/],
  ['an HTML root containing SVG', `<html>${SVG}</html>`, /must have an <svg> root/],
  ['an SVG root without the SVG namespace', '<svg/>', /must have an <svg> root/],
  ['a local path in a comment', `<!-- /Users/example/asset.svg -->${SVG}`, /contains a \/Users\/ path/],
  ['a character reference in a local path', '<svg xmlns="http://www.w3.org/2000/svg"><image href="&#47;Users/example/asset.svg"/></svg>', /contains a \/Users\/ path/],
]) {
  test(`README brand check rejects ${name}`, (t) => {
    const { write, run } = fixture(t);
    const file = name === 'a misleading extension' ? 'mark-dark.png' : DARK;
    write(file, body);
    assert.ok(run(picture(file)).failures.some((line) => line.startsWith(`${DIR}/${file}: `) && error.test(line)));
  });
}

test('README brand check accepts 300,000 bytes and rejects 300,001 bytes', (t) => {
  const { write, run } = fixture(t);
  const text = '<!--' + 'é'.repeat(149970);
  const svg = text + ' '.repeat(300000 - Buffer.byteLength(text + '-->' + SVG)) + '-->' + SVG;
  assert.equal(Buffer.byteLength(svg), 300000);
  write(DARK, svg);
  assert.deepEqual(run().failures, []);
  write(DARK, svg + '\n');
  assert.deepEqual(run().failures, [`${DIR}/${DARK}: brand SVG exceeds 300,000 bytes`]);
});

test('README resolves image, reference, titled and HTML links and checks headings', (t) => {
  const { run, root } = fixture(t);
  writeFileSync(join(root, 'a b.md'), '## A heading\n');
  const text = `## Run it
[here](#run-it) [there](a%20b.md?x=1#a-heading "help") [empty](#absent)
[![chart](missing.png)](lost.md "details")
[read][guide]
[guide]: <missing guide.md>
<a href="other.md">Extra</a><img src="icon.png" srcset="small.png 1x, large.png 2x">
<!-- [draft](draft.md) -->`;
  assert.deepEqual(run(text).failures, [
    'broken link icon.png', 'broken link large.png', 'broken link lost.md', 'broken link missing guide.md',
    'broken link missing.png', 'broken link other.md', 'broken link small.png', 'missing heading #absent',
  ]);
});

test('README requires dark media, a light fallback and descriptive alt text', (t) => {
  const { run } = fixture(t);
  const swapped = picture(LIGHT, DARK).replace('alt="Mark"', 'alt="  "');
  assert.deepEqual(run(swapped).failures, [
    'picture needs a dark source and light fallback', 'picture needs non-empty alt text',
  ]);
  assert.deepEqual(run(picture().replace('scheme: dark', 'scheme: light')).failures,
    ['picture needs a dark source and light fallback']);
});

test('README rejects each placeholder, model name and local path without repeating the line', (t) => {
  const { run } = fixture(t);
  const words = ['TBD', 'TODO', 'FIXME', 'Claude', 'gpt-4', 'Gemini', 'Astra', 'Opus', 'Fable', 'Neon', '/Users/example'];
  const { failures } = run(words.join('\n'));
  assert.equal(failures.length, words.length);
  assert.ok(failures.every((line) => /^line \d+: placeholder, model name or local path$/.test(line)));
});

test('README checks auto hero quality and SVG safety beyond brand pictures', (t) => {
  const { run, root, write } = fixture(t);
  const hero = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 830 540">
    <title>Turn</title><desc>A reply</desc><style>
    @media (prefers-color-scheme:dark){svg{fill:white}}
    @media (prefers-reduced-motion:reduce){.turn{animation:none!important}}
    </style></svg>`;
  const body = '[hero](docs/images/hero.svg)';
  writeFileSync(join(root, 'docs/images/hero.svg'), hero);
  assert.deepEqual(run(body).failures, []);
  writeFileSync(join(root, 'docs/images/hero.svg'), hero.replace('reduce)', 'no-preference)'));
  assert.match(run(body).failures[0], /prefers-reduced-motion/);
  const cases = [
    ['<script/>', /script/], ['<foreignObject/>', /foreignobject/],
    ['<image href="outside.png"/>', /external SVG reference/],
    ['<style>g{fill:url(//example.org/a)}</style>', /external SVG URL/],
    ['<style>@import "other.css"</style>', /external CSS import/],
    ['<style>g{animation:a 2s steps(2.5,end)}</style>', /whole stitches/],
  ];
  const html = cases.map(([part], i) => {
    write(`extra-${i}.svg`, hero.replace('</svg>', part + '</svg>'));
    return `![bad](${DIR}/extra-${i}.svg)`;
  }).join('\n');
  const { failures } = run(html);
  assert.equal(failures.length, cases.length);
  cases.forEach(([, error], i) => assert.match(failures[i], error));
});

test('README checks the board count and next slice in both themes, the copy and the ten links', async () => {
  const { checkCopy } = await import('./check-readme.mjs');
  const { read } = await import('./lib/data.mjs');
  const footer = read('README.md').split('\n').find((line) => line.startsWith('**Barkpark ecosystem**'));
  const markdown = `## Where we are\n1 of 2 slices complete. Talk is next.\n${footer}`;
  const strip = { labels: ['1 / 2'], description: '1 of 2 slices delivered. S0 Harness (done), S1 Talk (in motion).' };
  const strips = { alt: '1 of 2 slices complete. Talk is next.', 'milestones-dark.svg': strip, 'milestones-light.svg': strip };
  const check = (text, art) => checkCopy(text, art, [{ id: 'S0', name: 'Harness' }, { id: 'S1', name: 'Talk' }],
    { S0: { state: 'done' }, S1: { state: 'now' } });
  assert.deepEqual(check(markdown, strips), []);
  assert.equal(check(markdown.replace('Talk', 'Ask').replace('/minmacs)', '/wrong)'), {
    ...strips, alt: '0 of 2 slices complete.', 'milestones-dark.svg': { ...strip, labels: ['0 / 2'] },
    'milestones-light.svg': { ...strip, description: '0 of 2 slices delivered.' },
  }).length, 5);
});
