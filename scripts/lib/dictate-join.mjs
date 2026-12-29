// Composer.tsx and dictation-words.ts: only the box's own gap before the first mark may go.
import assert from 'node:assert/strict';
import { voicePage } from './voice-page.mjs';

const BOX = 'main [role=textbox][aria-label="Prompt"]';
const MIC = 'main button[aria-label="Start voice input"]';

export async function dictateJoin(runner) {
  const { check, stub, until } = runner;
  for (const [language, tag] of [['English', 'en-US'], ['Danish', 'da-DK']]) {
    await voicePage(runner, language + ' dictation starts and stops once per sample without sending', language, async ({ ev, page }) => {
      const sent = stub.sent.length, posts = stub.keyed.length;
      const listen = async (seed, sample) => {
        // Seed exactly, including a trailing space. Chrome can turn one entered alone into a hard space.
        const id = await ev((box, mic, text) => {
          const { one, mics } = window.__voiceProbe, p = one(box), button = one(mic);
          if (button.hasAttribute('aria-pressed') || button.disabled || button.closest('[inert]')) throw Error('mic unavailable');
          p.focus();
          const line = document.createElement('p');
          line.textContent = text;
          p.replaceChildren(line);
          p.dispatchEvent(new InputEvent('input', { bubbles: true }));
          if (p.textContent !== text) throw Error('wrong seed');
          const next = mics.length;
          button.click();
          return next;
        }, BOX, MIC, seed);
        const state = () => ev((box, mic, id) => {
          const { one, mics } = window.__voiceProbe, m = mics[id], p = one(box);
          return { count: mics.length, lang: m?.lang, calls: m?.calls, pressed: one(mic).getAttribute('aria-pressed'),
            focused: document.activeElement === p, text: p.textContent };
        }, BOX, MIC, id);
        await until(async () => (await state()).pressed === 'true', 10000, 'mic pressed');
        assert.deepEqual(await state(), { count: id + 1, lang: tag, calls: ['start'], pressed: 'true', focused: true, text: seed });
        // onresult writes synchronously. Read the actual nodes before any further result can replace them.
        const hear = async (words, expected, final = true, earlier = []) => {
          const got = await ev((box, id, words, final, earlier) => {
            const { one, mics } = window.__voiceProbe, m = mics[id];
            if (mics.length !== id + 1 || m.calls.join() !== 'start') throw Error('wrong mic');
            const results = [...earlier, words].map((transcript, i) =>
              Object.assign([{ transcript }], { isFinal: i < earlier.length || final }));
            m.onresult({ results });
            const p = one(box);
            return { text: p.textContent, lines: [...p.children].map((c) => c.textContent) };
          }, BOX, id, words, final, earlier);
          const lines = Array.isArray(expected) ? expected : [expected];
          check(language + ' ' + JSON.stringify(words) + ' gives ' + JSON.stringify(expected),
            got.text === lines.join('') && JSON.stringify(got.lines) === JSON.stringify(lines), { seed, got, final, id });
        };
        try { await sample(hear); }
        finally {
          await ev((mic, id) => {
            const { one, mics } = window.__voiceProbe, m = mics[id];
            if (m.calls.join() !== 'start') throw Error('mic stopped early');
            one(mic).click();
            if (m.calls.join() !== 'start,stop') throw Error('missing stop');
            m.end();
          }, MIC, id);
          await until(async () => (await state()).pressed === null, 10000, 'mic released');
          const end = await state();
          assert.deepEqual([end.count, end.calls], [id + 1, ['start', 'stop', 'end']]);
        }
      };
      const once = (seed, words, expected) => listen(seed, (hear) => hear(words, expected));
      if (language === 'Danish') {
        await once('Bob', 'comma', 'Bob comma');
        await once('Bob', ', hello', 'Bob , hello');
      } else {
        await once('Hello Bob', 'comma how are you', 'Hello Bob, how are you');
        await once('Hello Bob', 'question mark yes', 'Hello Bob? Yes');
        await once('Hello Bob', ', hello', 'Hello Bob, hello');
        await listen('Hello Bob', async (hear) => {
          await hear('come', 'Hello Bob come', false);
          await hear('comma', 'Hello Bob,', false);
          await hear('come back', 'Hello Bob come back');
        });
        await listen('', async (hear) => {
          await hear('Hello', 'Hello');
          await page.send('Input.insertText', { text: ' Bob' });
          assert.equal(await ev((s) => window.__voiceProbe.one(s).textContent, BOX), 'Hello Bob');
          await hear(' comma', 'Hello Bob,', true, ['Hello']);
        });
        await once('Bob', 'close quote yes', 'Bob" yes');
        await once('Bob', 'open quote hello', 'Bob "hello');
        await once('Bob', 'dash yes', 'Bob - yes');
        await once('Bob ', 'comma', 'Bob ,');
        await once('Bob', '.5', 'Bob .5');
        await once('Bob', '.env', 'Bob .env');
        await once('Bob', 'new paragraph hello', ['Bob', '', 'Hello']);
      }
      assert.deepEqual([stub.sent.length, stub.keyed.length], [sent, posts]);
    });
  }
}
