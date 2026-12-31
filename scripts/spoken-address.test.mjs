// Voice chat reads an address as its site, "a link to example.com", in a reply and in a question, also with marks around it
// (app/src/chat/speak.ts speak and askWords). Words with a space between them and an address are read as before.
// Node only: the speech is a stand-in, so what a real voice sounds like is not tested here.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const source = new URL('../app/src/', import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    // The app's own imports leave out .ts, as vite reads them.
    if (context.parentURL?.startsWith(source) && specifier.startsWith('.') && !/\.[a-z]+$/.test(specifier)) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});
globalThis.document = { documentElement: { lang: 'en' } };
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.lang = ''; this.voice = null; } };
const app = await import('../app/src/chat/speak.ts');

/** What the voice is handed for `text`, sentence by sentence. */
const read = (text, lang, voice) => {
  const said = [];
  const speechSynthesis = { speak: (u) => said.push(u), cancel() {}, getVoices: () => [['Alpha', 'en-US'], ['Nora', 'nb-NO']].map(([name, tag]) => ({ name, lang: tag, voiceURI: name })) };
  globalThis.window = { speechSynthesis, SpeechSynthesisUtterance: globalThis.SpeechSynthesisUtterance };
  app.speak(text, 1, lang, voice);
  return said;
};
/** The same words with and without a picked language and a picked voice, as the page may ask for them. */
const same = (text, words) => {
  for (const [lang, voice] of [[undefined, undefined], ['en-US', undefined], [undefined, 'Helix'], ['en-US', 'Helix']])
    assert.equal(read(text, lang, voice).map((u) => u.text).join(' '), words, `${lang} ${voice}`);
};
const card = (question, ...labels) => ({ what: 'ask you something', questions: [{ question, options: labels.map((label) => ({ label })) }] });

const A = 'https://example.com/path', B = 'https://example.org/path';

// ── In a reply (a failed run's words are read the same way) ──
for (const [where, reply, words] of [
  ['in double underscores', `See __${A}__ now.`, 'See a link to example.com now.'],
  ['in double underscores, with a www.', 'See __https://www.example.com/path__ now.', 'See a link to example.com now.'],
  ['in double underscores, without its scheme', 'See __www.example.com/path__ now.', 'See a link to example.com now.'],
  ['in single underscores, with its own', 'See _https://example.com/a_b_ now.', 'See _ a link to example.com now.'],
  ['without its scheme, behind an underscore', 'See _www.example.com/a_b_ now.', 'See _ a link to example.com now.'],
  ['in inline code, behind an underscore', 'See `_https://example.com/path` now.', 'See _ a link to example.com now.'],
  ['in a table cell, marked', `| __${A}__ | b |`, 'a link to example.com, b.'],
  ['in a list, marked', `- __${A}__\n- other`, 'a link to example.com other'],
  ['twice, each marked', `See __${A}__ or __${B}__.`, 'See a link to example.com or a link to example.org.'],
  ['twice inside one pair of marks', `See __${A} or ${B}__.`, 'See __ a link to example.com or a link to example.org.'],
  ['parted by an escaped colon', 'See https\\://example.com/path now.', 'See a link to example.com now.'],
  ['parted by a joiner', 'See https:\u200d//example.com/path now.', 'See a link to example.com now.'],
  ['with an escaped slash behind the site', 'See https://example.com\\/path now.', 'See a link to example.com now.'],
  ['with an escaped @', 'See https://ada:word\\@example.com/path now.', 'See a link to example.com now.'],
  ['right behind a letter', 'See xhttps://example.com/path now.', 'See x a link to example.com now.'],
  ['with a bracket in it', 'See https://ada:a(b@example.com/path now.', 'See a link to example.com now.'],
  ['with an escaped underscore and a bracket in it', 'See https://a\\_b:a(b@example.com/path now.', 'See a link to example.com now.'],
  ['with a backtick in it', 'See https://ada:a`b@example.com/path now.', 'See a link to example.com now.'],
  ['with a curly quote in it', 'See https://ada:a\u201db@example.com/path now.', 'See a link to example.com now.'],
  ['with a long dash in it', 'See https://ada:a\u2014b@example.com/path now.', 'See a link to example.com now.'],
  ['with a bar in it, in a table', '| https://ada:a|b@example.com/path | b |', 'a link to example.com, b.'],
  ['with brackets inside brackets', 'See https://example.com/a_(b_(c))/path now.', 'See a link to example.com now.'],
  ['of another kind', 'See postgres://ada:word@db.example.com:5432/path now.', 'See a link to db.example.com now.'],
  ['of another kind, in bold', 'See **postgres://ada:word@db.example.com/path** now.', 'See a link to db.example.com now.'],
]) test(`an address ${where} is read as its site`, () => same(reply, words));

// ── In a question, a choice and Allow or Deny ──
for (const [where, ask, words] of [
  ['in single underscores, with its own', card('Open _https://example.com/a_b_ now?'), 'Ada asks: Open _ a link to example.com now?'],
  ['in double underscores, with a www.', card('Open __https://www.example.com/path__ now?'), 'Ada asks: Open a link to example.com now?'],
  ['in inline code, behind an underscore', card('Is it `_https://example.com/path`?'), 'Ada asks: Is it _ a link to example.com?'],
  ['twice inside one pair of marks', card(`Is it __${A} or ${B}__?`), 'Ada asks: Is it __ a link to example.com or a link to example.org?'],
  ['with an escaped slash behind the site', card('Open https://example.com\\/path now?'), 'Ada asks: Open a link to example.com now?'],
  ['in a choice, behind an underscore', card('Which one?', '`_https://example.com/path`', 'other'), 'Ada asks: Which one? A, _ a link to example.com. B, other.'],
  ['in Allow or Deny, in single underscores', { what: 'read _https://example.com/a_b_' }, 'Ada asks to read _ a link to example.com.'],
]) test(`an address ${where} is read as its site in a question`, () => same(app.askWords('Ada', ask), words));

for (const [where, ask, words] of [
  ['in double underscores', card(`Open __${A}__ now?`), 'Ada asks: Open a link to example.com now?'],
  ['in a table cell', card(`Which row?\n\n| __${A}__ | b |`), 'Ada asks: Which row? a link to example.com, b.'],
  ['in a link cut in half', card(`Is it [this page](${A} or not?`), 'Ada asks: Is it [this page](a link to example.com or not?'],
  ['cut short', card('Open https://ada:word@ now?'), 'Ada asks: Open a link to now?'],
  ['in a choice', card('Which one?', `__${A}__`, 'other'), 'Ada asks: Which one? A, a link to example.com. B, other.'],
  ['in Allow or Deny', { what: `read __${A}__` }, 'Ada asks to read a link to example.com.'],
]) test(`control: an address ${where} is read as its site in a question, as before`, () => same(app.askWords('Ada', ask), words));

// ── The words around it are read as before ──
for (const [what, reply, words] of [
  ['an address with no marks', `See ${A} now.`, 'See a link to example.com now.'],
  ['the words of a link', 'See [the page](https://example.com/path) now.', 'See the page now.'],
  ['code with "https:" in it', 'Use `"https:" + host`, or `url.startsWith("https://")`.', 'Use "https:" + host, or url.startsWith("https://").'],
  ['a file path', 'Open `app/src/chat/speak.ts` and /home/user/www/index.html.', 'Open app/src/chat/speak.ts and /home/user/www/index.html.'],
  ['a host and its port', 'Run it on localhost:5173.', 'Run it on localhost:5173.'],
  ['a word right before an address', 'Page:https://example.com/path is up.', 'Page:a link to example.com is up.'],
  ['a bracket right before an address', 'See (https://example.com/path) first.', 'See (a link to example.com) first.'],
  ['a port and a mail address with only a bar between', '|http://localhost:3000|user@example.com|', 'a link to localhost, user@example.com.'],
  ['a table', '| Name | Page |\n|---|---|\n| User | https://example.com/path |', 'Name, Page. User, a link to example.com.'],
  ['numbers', 'It took 3:10, 2 * 3 is 6, and 1.5 is 50%.', 'It took 3:10, 2 * 3 is 6, and 1.5 is 50%.'],
  ['Norwegian words', 'Se på https://example.com/path, så går det bra.', 'Se på a link to example.com, så går det bra.'],
  ['Russian words', 'Смотрите https://example.com/path, потом ещё.', 'Смотрите a link to example.com, потом ещё.'],
  ['Chinese words with no space between', '打开http://localhost:端口，然后写信给user@example.com。', '打开a link to localhost，然后写信给user@example.com。'],
]) test(`control: ${what}: read as before`, () => same(reply, words));

// ── The language is told from the words that are read ──
test('an address read as its site does not turn a Russian reply into another language', () => {
  const said = read(`Какую страницу нам лучше открыть сейчас? __https://example.com/path/to/the/page/about/names__`);
  assert.deepEqual([...new Set(said.map((u) => u.lang))], ['ru-RU']);
});

test('control: a Norwegian reply with an address in it is still Norwegian', () => {
  const said = read(`Jeg har sett på __${A}__, og alt ser bra ut.`);
  assert.deepEqual(said.map((u) => u.lang), ['nb-NO']);
});

// ── The words right behind an address, other ways to write one, and a site said once ──
for (const [where, reply, words] of [
  ['in code, right before Chinese words', '把`ssh://git@example.com/path`写进配置。', '把a link to example.com写进配置。'],
  ['of another kind, right before Chinese words', '用ssh://git@example.com/path克隆。', '用a link to example.com克隆。'],
  ['in double underscores, right before Chinese words', '看__https://example.com/path__然后重启。', '看a link to example.com然后重启。'],
  ['in code, right before a hyphen', 'Åpne `ssh://git@example.com/path`-lenken nå.', 'Åpne a link to example.com-lenken nå.'],
  ['in code, as JSON writes it', 'See `https:\\/\\/ada:word@example.com\\/path` now.', 'See a link to example.com now.'],
  ['with two @ and a bracket in it', 'See https://ada:a@b(c@example.com/path now.', 'See a link to example.com now.'],
  ['with an @ on each side of a colon', 'See https://ada@example.org:a(b@example.com/path now.', 'See a link to example.com now.'],
  ['with an escaped # in it', 'See https://ada:a\\#b@example.com/path now.', 'See a link to example.com now.'],
  ['with www. as its second part', 'See https://dev.www.example.com/path now.', 'See a link to dev.www.example.com now.'],
  ['with www. behind a hyphen', 'See https://docs-www.example.com/path now.', 'See a link to docs-www.example.com now.'],
  ['with www. as its second part, in double underscores', 'See __https://dev.www.example.com/path__ now.', 'See a link to dev.www.example.com now.'],
  ['with www. twice, in double underscores', 'See __https://www.www.example.com/path__ now.', 'See a link to example.com now.'],
  ['of another kind, with www. as its second part', 'See ssh://git@dev.www.example.com/path now.', 'See a link to dev.www.example.com now.'],
]) test(`an address ${where} is read as its site, once, and the words around it stay`, () => same(reply, words));

for (const [where, ask, words] of [
  ['with www. as its second part', card('Open https://dev.www.example.com/path now?'), 'Ada asks: Open a link to dev.www.example.com now?'],
  ['in code, right before a hyphen', card('Open `ssh://git@example.com/path`-lenken?'), 'Ada asks: Open a link to example.com-lenken?'],
]) test(`an address ${where} is read as its site, once, in a question`, () => same(app.askWords('Ada', ask), words));

for (const [what, reply, words] of [
  ['a name behind s3://', 'Copy it to `s3://name/path` now.', 'Copy it to s3://name/path now.'],
  ['a word for the port', 'Open http://localhost:PORT now.', 'Open a link to localhost now.'],
  ['a pattern in code', 'Use `/^https:\\/\\/example\\.com\\/path/` or `/^https:\\/\\/[^@]+@/` here.', 'Use /^https:\\/\\/example\\.com\\/path/ or /^https:\\/\\/[^@]+@/ here.'],
  ['a site that starts with www2.', 'See https://www2.example.com/path now.', 'See a link to www2.example.com now.'],
]) test(`control: ${what}: read as before`, () => same(reply, words));

// ── More ways to write one, each in a reply and in a question ──
for (const [where, written, words] of [
  ['of another kind, with a slash in it', 'postgres://ada:wo/rd@db.example.com/path', 'a link to db.example.com'],
  ['of another kind, with a question mark in it', 'postgres://ada:wo?rd@db.example.com:5432/path', 'a link to db.example.com'],
  ['of another kind, with a # in it, in code', '`redis://:wo#rd@db.example.com`', 'a link to db.example.com'],
  ['of another kind, with a slash and two @', 'postgres://ada:wo/r@d@db.example.com/path', 'a link to db.example.com'],
  ['in % codes', 'https%3A%2F%2Fada%3Aword%40example.com%2Fpath', 'a link to example.com'],
  ['in % codes, in code', '`https%3a%2f%2fada%3aword%40www.example.com%3a8080%2fpath`', 'a link to example.com'],
  ['of another kind, in % codes', 'postgres%3A%2F%2Fada%3Aword%40db.example.com%3A5432%2Fpath', 'a link to db.example.com'],
  ['in % codes, but for its slashes', 'https%3A//ada%3Aword%40example.com/path', 'a link to example.com'],
  ['in % codes, but for its colons', 'https:%2F%2Fada:word%40example.com%2Fpath', 'a link to example.com'],
  ['with a name in angle brackets, in code', '`https://<user>:word@example.com/path`', 'a link to example.com'],
  ['with a name in angle brackets and a number, in code', '`https://<user name>:12345@example.com/path`', 'a link to example.com'],
  ['of another kind, with a name in angle brackets, in code', '`postgres://<user>:wo/rd@db.example.com/path`', 'a link to db.example.com'],
  ['with settings behind its site', 'jdbc:sqlserver://db.example.com:1433;user=ada@host;area=word', 'jdbc:a link to db.example.com'],
  ['with settings behind its site, in code', '`jdbc:sqlserver://db.example.com;user=ada@host;area=wo@rd`', 'jdbc:a link to db.example.com'],
  ['with settings and a bracket behind its site', 'jdbc:sqlserver://db.example.com:1433;area=a(b/c;user=ada@host', 'jdbc:a link to db.example.com'],
  ['with settings behind its site, in bold', '**jdbc:sqlserver://db.example.com:1433;user=ada@host;area=word**', 'jdbc:a link to db.example.com'],
  ['with settings behind a path', 'jdbc:postgresql://db.example.com:5432/name?user=ada@host&area=word', 'jdbc:a link to db.example.com'],
  ['with settings and a semicolon behind a path', 'jdbc:jtds:sqlserver://db.example.com:1433/name;user=ada@host;area=word', 'jdbc:jtds:a link to db.example.com'],
  ['with a short list of settings behind its site','jdbc:sqlserver://db.example.com:1433;user=ada;password=word', 'jdbc:a link to db.example.com'],
  ['with a short list of settings behind a path, in code','`jdbc:postgresql://db.example.com:5432/name?user=ada&pwd=word`', 'jdbc:a link to db.example.com'],
  ['with an escaped dot behind its www', 'https://www\\.example.com/path', 'a link to example.com'],
  ['with a backslash before a dot, in code', '`https://example\\.com/path`', 'a link to example.com'],
  ['with a www and a backslash before each dot, in code', '`https://www\\.example\\.com/path`', 'a link to example.com'],
]) {
  test(`an address ${where} is read as its site, once`, () => same(`See ${written} now.`, `See ${words} now.`));
  test(`an address ${where} is read as its site, once, in a question`, () => same(app.askWords('Ada', card(`Open ${written} now?`)), `Ada asks: Open ${words} now?`));
}

for (const [where, written] of [
  ['with a mail address in it', 'otpauth://totp/Name:ada@example.com?id=word&issuer=Name'],
  ['with a mail address in it, in code', '`otpauth://totp/ada@example.com?id=word`'],
  ['in % codes', 'otpauth%3A%2F%2Ftotp%2Fada%40example.com%3Fid%3Dword'],
  ['with a name in angle brackets, in code', '`otpauth://totp/Name:<email>?id=word`'],
  ['with a lone bracket in it', 'otpauth://totp/Name(work:ada?id=word'],
  ['with a long dash in it', 'otpauth://totp/Name\u2014work:ada?id=word'],
  ['with full-width brackets in it', 'otpauth://totp/名前（仕事）?id=word'],
]) {
  test(`an otpauth:// address ${where} is read as its first word`, () => same(`See ${written} now.`, 'See a link to totp now.'));
  test(`an otpauth:// address ${where} is read as its first word in a question`, () => same(app.askWords('Ada', card(`Open ${written} now?`)), 'Ada asks: Open a link to totp now?'));
}

for (const [where, reply, words] of [
  ['with Chinese letters first, in double underscores', 'See __https://用户:word@example.com/path__ now.', 'See a link to example.com now.'],
  ['with Chinese letters first, in single underscores, with its own', 'See _https://用户:word@example.com/a_b_ now.', 'See _ a link to example.com now.'],
  ['with a Japanese site, in double underscores', 'See __https://例え.jp/path__ now.', 'See a link to 例え.jp now.'],
  ['with a Japanese site and no scheme, in double underscores', 'See __www.例え.jp/path__ now.', 'See a link to 例え.jp now.'],
  ['with a Japanese site, right behind a letter', 'See xhttps://例え.jp/path now.', 'See x a link to 例え.jp now.'],
]) test(`an address ${where} is read as its site, once`, () => same(reply, words));

for (const [what, written, words] of [
  ['https:// in code, right before a hyphen', '`http://`-lenker til `https://`-lenker', 'http://-lenker til https://-lenker'],
  ['https:// in bold, right before a hyphen', '**https://**-lenker', 'https://-lenker'],
  ['www. in code, right before a hyphen', '`www.`-prefiks', 'www.-prefiks'],
  ['http:// and https:// with an arrow between', '`http://`→`https://`', 'http://→https://'],
  ['a file name with _www. in it', '`nginx_www.conf` og test_www.py', 'nginx_www.conf og test_www.py'],
  ['a file name that starts with _www.', '`conf/_www.conf`', 'conf/_www.conf'],
  ['a file:// path with an @ in it', 'file://C:/app/node_modules/@scope/x.js', 'file://C:/app/node_modules/@scope/x.js'],
]) {
  test(`${what} is read as written`, () => same(`Bytt ${written} her.`, `Bytt ${words} her.`));
  test(`${what} is read as written in a question`, () => same(app.askWords('Ada', card(`Bytt ${written} her?`)), `Ada asks: Bytt ${words} her?`));
}
for (const [what, reply, words] of [
  ['https:// and http:// in code, with a slash between', 'Both `http://`/`https://` work.', 'Both http:///https:// work.'],
  ['https:// in code, right before Chinese words', '地址以`https://`开头。', '地址以https://开头。'],
  ['https:// in code, right before Japanese words', '`https://`で始まるページです。', 'https://で始まるページです。'],
  ['a file name with _www. in it, last in a sentence', 'Open `_www.conf`.', 'Open _www.conf.'],
  ['https:// in code, right before Chinese words with a site behind a comma', '以`https://`开头的地址，例如example.com。', '以https://开头的地址，例如example.com。'],
]) test(`${what} is read as written`, () => same(reply, words));
test('Chinese words right behind an otpauth:// address stay', () => same('扫描otpauth://totp/Name?id=word，然后重启。', '扫描a link to totp，然后重启。'));

for (const [what, reply, words] of [
  ['a path behind s3://','Copy it to s3://name/ada@example.com now.', 'Copy it to s3://name/ada@example.com now.'],
  ['a port, a path and a mail address with only a comma between', 'Use redis://localhost:6379/0,ada@example.com now.', 'Use redis://localhost:6379/0,ada@example.com now.'],
  ['a mail address behind an address', `See ${A}, or write to ada@example.com.`, 'See a link to example.com, or write to ada@example.com.'],
  ['a mail address right behind cc:', 'Meet at 3:10, cc:ada@example.com.', 'Meet at 3:10, cc:ada@example.com.'],
  ['Chinese words for the port of another kind', '打开redis://localhost:端口/0，写信给user@example.com。', '打开redis://localhost:端口/0，写信给user@example.com。'],
  ['an address in % codes, with a site alone', 'It is `https%3A%2F%2Fexample.com%2Fpath` there.', 'It is https%3A%2F%2Fexample.com%2Fpath there.'],
  ['a setting behind a site', 'Use jdbc:sqlserver://host:1433;databaseName=name now.', 'Use jdbc:sqlserver://host:1433;databaseName=name now.'],
  ['a setting behind a path', 'Use postgresql://localhost:5432/name?schema=public now.', 'Use postgresql://localhost:5432/name?schema=public now.'],
  ['the words of a link with a mail address behind its ?', 'See [the page](https://example.com/path?to=ada@example.org), then go.', 'See the page, then go.'],
  ['a host in angle brackets and its port', 'Open `http://<host>:3000/path` now.', 'Open http:// host :3000/path now.'],
  ['a host in angle brackets and a mail address, as JSON writes them', 'Use `{"url":"http://<host>:PORT","mail":"ada@example.com"}` now.', 'Use {"url":"http:// host :PORT","mail":"ada@example.com"} now.'],
  ['a Japanese site', 'See https://例え.jp/path now.', 'See a link to 例え.jp now.'],
]) test(`control: ${what}: read as before`, () => same(reply, words));

test('control: a long line of many kinds of addresses is read in good time', () => {
  const from = performance.now();
  const said = read(`See ${'postgres://ada:a/b,https%3A%2F%2Fada,sqlserver://h;k=v,https://<a>:b,otpauth://(,_www.a,www.-'.repeat(4000)} now.`);
  assert.match(said.at(-1).text, /now\.$/);
  assert.ok(performance.now() - from < 5000);
});

test('control: a long line of more kinds of addresses is read in good time', () => {
  const from = performance.now();
  const said = read(`See ${'otpauth://a?b=(,otpauth%3A//<,https%3A//ada,https:%2F%2Fada,https://用,file://C:/a,x://h/p?k=v&pwd=,'.repeat(4000)} now.`);
  assert.match(said.at(-1).text, /now\.$/);
  assert.ok(performance.now() - from < 5000);
});

test('control: one long line is read in good time', () => {
  const from = performance.now();
  const said = read(`See ${'https://ada:a(b,https:\\/\\/ada:a(b,dev.www.'.repeat(4000)} now.`);
  assert.match(said.at(-1).text, /now\.$/);
  assert.ok(performance.now() - from < 5000);
});
