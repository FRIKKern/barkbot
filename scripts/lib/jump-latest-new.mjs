// Jump to latest tells a screen reader a new reply is below (app/src/components/Transcript.tsx): its dot
// is drawn only (aria-hidden), so while it shows the button's aria-description reads New reply below,
// its name staying Jump to latest. Thirty stored rows scrolled to the top, a reply lands live: the
// description reads New reply below; after the jump, scrolled up again, there is none. Control:
// scrolled up with no new reply there is no description. Run inside the stand-in's open conversation (behaviour.mjs).
export async function jumpLatestNew({ check, precondition, ev, open, base, until, wait, stub, say }) {
  stub.fleet = null;
  stub.rows = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so thirty of them overflow the transcript by far.` }));
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 30 && stub.streams.length > 0, 30000, 'the stored rows').catch(() => {});
  await wait(300);
  const read = () => ev(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.querySelector('.transcript');
    const b = document.querySelector('.jump-latest');
    ok(el ? {
      gap: el.scrollHeight - el.scrollTop - el.clientHeight,
      button: !!b,
      name: b?.getAttribute('aria-label') ?? null,
      description: b?.getAttribute('aria-description') ?? null,
      dot: !!b?.querySelector('.jump-dot'),
    } : null);
  }))));
  const top = () => ev(() => { const el = document.querySelector('.transcript'); el.scrollTop = 0; el.dispatchEvent(new Event('scroll')); });

  await top();
  await until(async () => (await read())?.button, 3000, 'Jump to latest').catch(() => {});
  const up = await read();
  precondition('thirty stored rows scrolled to the top show Jump to latest, with the stand-in stream open', !!up && up.button && up.gap > 400 && stub.streams.length > 0, { up, streams: stub.streams.length });
  check('control: scrolled up with no new reply, Jump to latest has no description and no dot', !!up && up.name === 'Jump to latest' && up.description === null && !up.dot, { up });

  say('turn_started'); say('text_delta', { native: { delta: 'A new reply while scrolled up.' } }); say('turn_completed');
  await until(async () => (await read())?.dot, 5000, 'the dot').catch(() => {});
  const fresh = await read();
  check('scrolled up, a reply lands: Jump to latest is described as New reply below, its name unchanged',
    !!fresh && fresh.button && fresh.dot && fresh.name === 'Jump to latest' && fresh.description === 'New reply below', { fresh });

  await ev(() => document.querySelector('.jump-latest')?.click());
  await until(async () => { const r = await read(); return !!r && r.gap < 1 && !r.button; }, 5000, 'the transcript at its end').catch(() => {});
  await wait(300);
  await top();
  await until(async () => (await read())?.button, 3000, 'Jump to latest again').catch(() => {});
  const again = await read();
  check('after the jump, scrolled up again: the description is gone with the dot', !!again && again.button && !again.dot && again.description === null, { again });
  stub.rows = [];
}
