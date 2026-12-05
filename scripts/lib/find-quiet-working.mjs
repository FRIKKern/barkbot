// With the find bar open, the working line's words (a step's label, its seconds counter) change in the
// transcript every step and every second. Find looks only in bubbles' text and cards, so those changes
// do not search the whole conversation again (app/src/components/FindBar.tsx). Before, each one did:
// about 20 searches for 20 steps, over 300 replies. Control: a reply holding the word lands and the
// count goes from 1 of 1 to 1 of 2. Run on the live page against the stand-in Barkpark.
export async function findQuietWorking({ check, precondition, ev, open, base, until, wait, stub, page, say }) {
  const textItem = { native: { params: { item: { type: 'text' } } } };
  const tool = (i) => ({ native: { params: { item: { type: 'tool', name: 'Bash', input: { description: `Checking part ${i} of the notes`, command: 'ls' } } } } });
  stub.rows = Array.from({ length: 300 }, (_, i) => ({
    seq: i + 1,
    role: i % 2 ? 'assistant' : 'user',
    source_markdown: i === 299 ? 'The floor is oak, and it lasts.' : `Row ${i + 1}: words about the weather and the tides.`,
  }));
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 300, 30000, 'the 300 stored rows').catch(() => {});

  const count = () => ev(() => document.querySelector('.find-count')?.textContent ?? null);
  const label = () => ev(() => document.querySelector('.working:not(.leaving) .work-label')?.textContent ?? null);
  const mac = await ev(() => /Mac|iPhone|iPad/.test(navigator.platform));
  const modifiers = mac ? 4 : 2;
  await ev(() => document.querySelector('.transcript')?.focus());
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
  await until(() => ev(() => document.activeElement?.classList.contains('find-field') ?? false), 3000, 'the find field').catch(() => {});
  await page.send('Input.insertText', { text: 'oak' });
  await until(async () => (await count()) === '1 of 1', 5000, '1 of 1').catch(() => {});

  // Each search that finds something puts a new 'find' highlight in the page's registry: counted.
  const counted = await ev(() => {
    const reg = globalThis.CSS?.highlights;
    if (!reg) return false;
    if (!reg.__counted) {
      const set = reg.set.bind(reg);
      reg.set = (name, h) => { if (name === 'find') window.__findSets = (window.__findSets ?? 0) + 1; return set(name, h); };
      reg.__counted = true;
    }
    return true;
  });
  say('turn_started');
  await until(async () => (await label()) !== null, 5000, 'the working line').catch(() => {});
  await wait(500);
  const start = { rows: await ev(() => document.querySelectorAll('.bubble').length), count: await count(), line: await label() };
  precondition('300 stored rows, the find bar open on oak at 1 of 1, the working line shown and the page counting searches',
    counted && start.rows === 300 && start.count === '1 of 1' && start.line !== null, { counted, ...start });
  await ev(() => { window.__findSets = 0; });

  const labels = [];
  for (let i = 1; i <= 20; i++) {
    say('item_started', tool(i));
    await until(async () => ((await label()) ?? '').includes(`part ${i} of`), 3000, `step ${i}'s label`).catch(() => {});
    labels.push(await label());
    await wait(100);
  }
  await wait(400);
  const quiet = { sets: await ev(() => window.__findSets ?? 0), count: await count(), changed: new Set(labels).size };
  check('find bar open on oak over 300 replies, 20 tool steps that each change the working label: no search again (0, about 20 before), still 1 of 1',
    quiet.changed === 20 && quiet.sets === 0 && quiet.count === '1 of 1', { quiet, labels });

  say('item_started', textItem); say('text_delta', { native: { delta: 'An oak table too.' } }); say('item_completed', textItem);
  await until(async () => (await count()) === '1 of 2', 5000, '1 of 2').catch(() => {});
  const landed = { sets: await ev(() => window.__findSets ?? 0), count: await count() };
  check('control: a reply holding oak lands and the count goes from 1 of 1 to 1 of 2', landed.count === '1 of 2' && landed.sets > 0, landed);

  say('turn_completed');
  await until(async () => (await label()) === null, 3000, 'the line to go').catch(() => {});
  await ev(() => document.querySelector('.find-close')?.click());
  stub.rows = [];
}
