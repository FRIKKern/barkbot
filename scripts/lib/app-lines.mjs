// The sentences of the app as they stand in its source (app/src), so that a test reads what a person reads.
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';

const files = (dir) => readdirSync(dir, {withFileTypes: true}).flatMap((f) => (f.isDirectory() ? files(new URL(`${f.name}/`, dir)) : /\.tsx?$/.test(f.name) ? [new URL(f.name, dir)] : []));
// A regular expression is passed over whole: a quote or a ` inside one opens no string, or the code behind it was taken for a sentence.
const strings = (source) => [...source.matchAll(/\/\*[^]*?\*\/|(?<![:'"`\w])\/\/[^\n]*|(?<=[(,=:[!&|?{;]\s*|=>\s*|\breturn\s+)\/(?![*\/])(?:[^\\\/[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[a-z]*|'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:(?<=\.replace\()\/(?:[^\\\/[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/|[^`\\]|\\.)*)`/g)].flatMap(([, a, b, c]) => a ?? b ?? c ?? []).map((x) => x.replace(/\\(.)/g, '$1'));
const SOURCES = files(new URL('../../app/src/', import.meta.url)).map((f) => ({name: f.pathname.split('/app/src/')[1], source: readFileSync(f, 'utf8')}));
/** Every string of more than one word, with the file it is in. */
export const SAID = SOURCES.flatMap(({name, source}) => strings(source).filter((l) => / /.test(l)).map((line) => ({name, line})));
/** The sentence a constant holds, with the constants it is made of. */
export function named(name) {
  const found = SOURCES.flatMap(({source}) => new RegExp(`^(?:export )?const ${name} = (['"\`])(.*)\\1$`, 'm').exec(source)?.[2] ?? []);
  assert.equal(found.length, 1, `${name}: ${found.length} found`);
  return found[0].replace(/\\(.)/g, '$1').replace(/\$\{(\w+)\}/g, (_, n) => named(n));
}
