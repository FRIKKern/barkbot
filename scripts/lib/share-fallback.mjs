// Share copies even where the page has no clipboard API (BarkBot over plain http from another
// computer): with navigator.clipboard removed, it falls back to a hidden textarea and the copy command
// (chat/share.ts copyText) and says Copied.
// Control: with the copy command answering false, it says Could not copy.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, right after shareCopy).
import { waitForStored } from './share-status.mjs';

export async function shareFallback({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'fallback question', inserted_at: '2026-11-30T10:00:00Z' },
    { seq: 2, role: 'assistant', source_markdown: 'fallback answer', inserted_at: '2026-11-30T10:01:00Z' },
  ];
  // No clipboard API; the copy command records the hidden textarea's text and answers `answer`.
  const noClipboard = (answer) => ev((a) => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    document.execCommand = (cmd) => {
      if (cmd !== 'copy') return false;
      const area = [...document.querySelectorAll('body > textarea[readonly]')].pop();
      window.__copied.push(area ? area.value : null);
      return a;
    };
  }, answer);
  const press = () => ev(() => document.querySelector('header.convo-head button.share')?.click());
  const look = () => ev(() => ({
    copied: window.__copied ?? null,
    tip: document.querySelector('.tip[role=tooltip]')?.textContent ?? null,
    left: document.querySelectorAll('body > textarea[readonly]').length,
  }));
  const run = async (answer) => {
    await open(`${base}/`);
    await until(async () => /fallback answer/.test(await ev(() => document.body.innerText)), 30000, 'the stored rows').catch(() => {});
    precondition('the stored rows are on the page', /fallback answer/.test(await ev(() => document.body.innerText)), {});
    await waitForStored(ev, until);
    await noClipboard(answer);
    await press();
    await until(async () => (await look()).tip !== null, 3000, 'the share note').catch(() => {});
    return look();
  };

  const ok = await run(true);
  const text = ok.copied?.[0] ?? '';
  check('with navigator.clipboard removed and execCommand copy stubbed, Share puts the conversation text on the stub and shows Copied',
    ok.copied?.length === 1 && /^You, .+:\nfallback question\n\n.+, .+:\nfallback answer$/.test(text) && ok.tip === 'Copied' && ok.left === 0, ok);

  const refused = await run(false);
  check('control: with execCommand answering false, Share shows Could not copy',
    refused.copied?.length === 1 && refused.tip === 'Could not copy' && refused.left === 0, refused);

  stub.rows = [];
}
