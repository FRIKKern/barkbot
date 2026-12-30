// The empty Composer in Viewer.tsx shares routes/index.tsx's switch and hush path.
// Each direction gets a fresh tab. Send runtime events only to its own conversation.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { voicePage } from './voice-page.mjs';

const TILE = '.transcript .turn-attached .picture-tiles .tile-open[aria-label="Open image full screen"]';
const VIEW = '[role=dialog].viewer .viewer-compose';
const CHAT = 'button[aria-label="Start voice chat"]';
const PROMPT = '[role=textbox][aria-label="Prompt"]';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const id = createHash('sha256').update(PNG).digest('hex');
function attach(sid, pictures) {
  pictures.set(sid + '/' + id, { data: PNG.toString('base64'), media_type: 'image/png' });
  return [{ id, name: 'sample.png', byte_size: PNG.length, media_type: 'image/png', url: '/v1/chat/sessions/' + sid + '/attachments/' + id }];
}

export async function viewerVoice(runner) {
  const { stub, check, until } = runner;
  for (const [action, name] of [
    ['start', 'Start voice chat under a sent picture'],
    ['stop', 'Stop the open bot’s voice chat under a sent picture'],
    ['send', 'With words in the viewer, the same button sends about the picture once'],
    ['dictate', 'The picture microphone starts dictation in the viewer on click'],
  ]) {
    await voicePage(runner, name, 'English', async ({ ev, page, stream, sid }) => {
      const state = () => ev((view, prompt, chat, tile) => {
        const { one, mics, events } = window.__voiceProbe;
        const box = (scope) => {
          const p = one(scope + ' ' + prompt), b = one(scope + ' ' + chat);
          const inert = !!b.closest('[inert]');
          if (!!p.closest('[inert]') !== inert || (!inert && !p.isContentEditable) || p.textContent !== '' || b.disabled || !b.getClientRects().length) {
            throw Error('expected an empty box and voice button in ' + scope);
          }
          return { pressed: b.getAttribute('aria-pressed'), inert, focused: p === document.activeElement };
        };
        return {
          main: box('main'), viewer: document.querySelector('.viewer') ? box(view) : null,
          tile: one(tile) === document.activeElement, events, mics: mics.length, speaking: speechSynthesis.speaking,
          replies: [...document.querySelectorAll('.transcript .bubble-assistant .bubble-text')].map((p) => p.textContent),
        };
      }, VIEW, PROMPT, CHAT, TILE);
      const click = (selector) => ev((s) => {
        const { one, events } = window.__voiceProbe, b = one(s);
        if (b.disabled || b.closest('[inert]') || !b.getClientRects().length) throw Error('cannot press ' + s);
        const at = events.length;
        b.click();
        return at;
      }, selector);
      const show = async () => {
        await click(TILE);
        await until(() => ev((view, prompt, src) => {
          const d = document.querySelector('[role=dialog].viewer');
          const image = d?.querySelector('.viewer-stage img');
          return d?.querySelector('#viewer-name')?.textContent === 'sample.png' && image?.getAttribute('src') === src &&
            image.naturalWidth > 0 && document.querySelector(view + ' ' + prompt) === document.activeElement;
        }, VIEW, PROMPT, '/api/chat/' + sid + '/attachments/' + id), 15000, 'the sent picture and its focused Prompt');
        const s = await state();
        assert.ok(s.viewer.focused && !s.viewer.inert && s.main.inert);
        return s;
      };
      const close = async () => {
        const key = { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 };
        try { await page.send('Input.dispatchKeyEvent', { ...key, type: 'rawKeyDown' }); }
        finally { await page.send('Input.dispatchKeyEvent', { ...key, type: 'keyUp' }); }
        await until(async () => {
          const s = await state();
          return !s.viewer && s.tile && !s.main.inert;
        }, 10000, 'Escape to return focus to the sent tile');
      };
      const toggle = async (scope, on) => {
        const before = await state();
        assert.equal(before.main.pressed, on ? null : 'true');
        const at = await click(scope + ' ' + CHAT);
        const pressed = on ? 'true' : null;
        const label = scope + (on ? ' turns voice chat on' : ' turns voice chat off');
        const switched = (s) => s.main.pressed === pressed && (scope !== VIEW || s.viewer?.pressed === pressed);
        // Continue to the independent speech evidence even if the two buttons disagree.
        let error;
        try { await until(async () => switched(await state()), 10000, label); }
        catch (e) { error = String(e); }
        const s = await state();
        check(label, !error && switched(s), { error, before, after: s });
        assert.deepEqual(s.events.slice(at), on ? [] : [null], 'only stopping cancels, exactly once');
        if (!on) assert.equal(s.speaking, false);
        return at;
      };
      const reply = async (words, spoken) => {
        const before = await state(), at = before.events.length;
        assert.ok(!before.replies.includes(words) && !stream.destroyed && !stream.writableEnded);
        const item = { params: { item: { type: 'text' } } };
        const say = (kind, native) => stream.write('event: runtime\ndata: ' + JSON.stringify({ kind, native }) + '\n\n');
        say('turn_started');
        say('item_started', item);
        say('text_delta', { delta: words });
        say('item_completed', item);
        say('turn_completed');
        await until(async () => {
          const s = await state();
          return s.replies.includes(words) && (!spoken || s.events.slice(at).includes(words));
        }, 15000, words + (spoken ? ' on screen and spoken' : ' on screen'));
        const s = await state();
        assert.deepEqual(s.replies, [...before.replies, words]);
        if (spoken) assert.deepEqual(s.events.slice(at), [words]);
      };

      try {
        const first = await state(), sent = stub.sent.length, posts = stub.keyed.length;
        assert.deepEqual([first.viewer, first.main.pressed, first.main.inert, first.mics, first.replies], [null, null, false, 0, []]);
        if (action === 'dictate') {
          const mic = ' button[aria-label="Start voice input"]';
          const move = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
          const away = async () => {
            await move(1, 1);
            await until(() => ev(() => !document.querySelector('[role=tooltip]')), 5000, 'no previous tip');
          };
          const hint = async (scope) => {
            const at = await ev((s) => {
              const b = window.__voiceProbe.one(s), r = b.getBoundingClientRect();
              if (!document.hasFocus() || b.disabled || b.closest('[inert]') || b.matches(':hover, [aria-pressed=true]')) throw Error(s);
              return [r.x + r.width / 2, r.y + r.height / 2];
            }, scope + mic);
            await move(...at);
            await until(() => ev((s) => document.querySelector(s)?.matches(':hover') &&
              document.querySelector('[role=tooltip]')?.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
            scope + mic), 5000, scope + ' microphone tip');
            return ev(() => {
              const t = window.__voiceProbe.one('[role=tooltip]');
              return { text: t.textContent, keys: [...t.querySelectorAll('.tip-key')].map((k) => k.textContent) };
            });
          };
          await away();
          const main = await hint('main');
          check('control: the main microphone still shows ⌘D', main.text === 'Click or hold ⌘D to dictate' && main.keys.join() === '⌘,D', main);
          await away();
          assert.equal((await state()).viewer, null);
          const opened = await show();
          assert.equal(opened.mics, 0);
          await away();
          const viewer = await hint(VIEW);
          check('the picture microphone offers a click alone', viewer.text === 'Click to dictate' && viewer.keys.length === 0, viewer);
          assert.deepEqual(await ev((s) => {
            const { one, mics } = window.__voiceProbe;
            return [mics.length, one(s).getAttribute('aria-pressed'), one(s).matches(':hover')];
          }, VIEW + mic), [0, null, true]);
          await click(VIEW + mic);
          await until(() => ev((s) => document.querySelector(s)?.getAttribute('aria-pressed') === 'true', VIEW + mic), 5000, 'viewer listening');
          assert.deepEqual(await ev((mic, prompt) => {
            const { one, mics } = window.__voiceProbe;
            return [mics.map((m) => m.calls), one('main' + mic).getAttribute('aria-pressed'), one(prompt) === document.activeElement];
          }, mic, VIEW + ' ' + PROMPT), [[['start']], null, true]);
          return;
        }
        if (action === 'send') {
          await toggle('main', true);
          await show();
          const text = 'Describe this sample.', send = VIEW + ' button[aria-label="Send message"]';
          await page.send('Input.insertText', { text });
          await until(() => ev((s, box, text) => !!document.querySelector(s) && document.querySelector(box)?.textContent === text,
            send, VIEW + ' ' + PROMPT, text), 10000, 'Send message in the filled viewer');
          const count = stub.sent.length, requests = stub.keyed.length;
          assert.deepEqual([count, requests], [sent, posts]);
          const at = await click(send);
          await until(() => stub.sent.length > count && ev((words) => !document.querySelector('.viewer') &&
            [...document.querySelectorAll('.transcript .bubble-user:not([data-sending]) .bubble-text')].some((p) => p.textContent === words),
          text), 20000, 'the picture message to be accepted and the viewer to close');
          assert.deepEqual(stub.sent.slice(count).map((m) => [m.content, m.attachments]), [[text, [{ id, name: 'sample.png' }]]]);
          assert.deepEqual(stub.keyed.slice(requests).map((m) => m.to), [sid]);
          assert.deepEqual(await ev((s, at) => {
            const { one, events, mics } = window.__voiceProbe;
            return [one(s).getAttribute('aria-pressed'), events.slice(at), mics.length];
          }, 'main ' + CHAT, at), ['true', [], 0]);
          return;
        }
        if (action === 'start') {
          const off = await show();
          assert.deepEqual([off.main.pressed, off.viewer.pressed], [null, null]);
          const at = await toggle(VIEW, true);
          await reply('The picture is open.', true);
          await close();
          const back = await state();
          assert.equal(back.main.pressed, 'true');
          assert.deepEqual(back.events.slice(at), ['The picture is open.']);
        } else {
          const start = await toggle('main', true);
          await reply('Reading in the conversation.', true);
          const opened = await show();
          check('the viewer reflects the main switch', opened.viewer.pressed === 'true' && opened.main.pressed === 'true', opened);
          await close();
          const kept = await state();
          assert.equal(kept.main.pressed, 'true');
          assert.deepEqual(kept.events.slice(start), ['Reading in the conversation.']);
          const again = await show();
          assert.ok(again.speaking && again.main.pressed === 'true');
          check('voice chat is still pressed on reopening', again.viewer.pressed === 'true', again);
          const stop = await toggle(VIEW, false);
          await close();
          assert.equal((await state()).main.pressed, null);
          await reply('This reply stays quiet.', false);
          await toggle('main', true);
          await reply('Reading again.', true);
          // The off reply has landed and the following on reply has reached the same synth.
          assert.deepEqual((await state()).events.slice(stop), [null, 'Reading again.']);
        }
        assert.deepEqual([stub.sent.length, stub.keyed.length, (await state()).mics], [sent, posts, first.mics]);
      } finally {
        await ev(() => document.querySelector('.viewer button[aria-label="Back to chat"]')?.click());
      }
    }, attach);
  }
}
