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
  `<picture><source media="(prefers-color-scheme: dark)" srcset="${DIR}/${dark}"><img src="${DIR}/${light}"></picture>`;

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
    return JSON.parse(execFileSync('python3', [path('scripts', 'readme-brand.py'), readme], { encoding: 'utf8', timeout: 5000 }));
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
  ]);
});

test('README brand check reports a missing variant in a later srcset candidate', (t) => {
  const { write, run } = fixture(t);
  write('wide-light.svg');
  const result = run(`<picture>
    <source srcset="${DIR}/${DARK} 1x,${DIR}/wide-dark.svg 2x">
    <img src="${DIR}/${LIGHT}" srcset="${DIR}/wide-light.svg 2x">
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
