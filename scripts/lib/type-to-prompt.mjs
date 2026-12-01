// A letter typed while no field has the focus starts writing in the main Prompt (Composer.tsx typeHere):
// with the focus on the transcript, typing hi puts hi in Prompt, the focus there. Controls: typing in
// Library's search field leaves Prompt empty, and Space on the transcript still scrolls it.
// The live page (/) against the stand-in Barkpark.
const SID = '00000000-0000-4000-8000-0000000005e3';

export async function typeToPrompt({ check, precondition, ev, open, base, page, wait, until, stub, clearPrompt, host, session, freshStore }) {
  // A real key press, as a person gives it: keyDown carries the character, so the page sees a keydown.
  const press = async (ch) => {
    const code = ch === ' ' ? 'Space' : `Key${ch.toUpperCase()}`;
    const vk = ch === ' ' ? 32 : ch.toUpperCase().charCodeAt(0);
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, code, windowsVirtualKeyCode: vk, text: ch, unmodifiedText: ch });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch, code, windowsVirtualKeyCode: vk });
    await wait(40);
  };
  const state = () => ev(() => {
    const b = document.querySelector('main [role=textbox][aria-label="Prompt"]');
    const t = document.querySelector('.transcript[role=log]');
    const f = document.activeElement;
    return {
      prompt: b ? b.innerText.replace(/\n+$/, '').trim() : null,
      focus: f === b ? 'prompt' : f === t ? 'transcript' : f?.getAttribute('aria-label') ?? f?.tagName.toLowerCase() ?? null,
      search: document.querySelector('aside.details .details-head input[aria-label="Search"]')?.value ?? null,
      top: t ? Math.round(t.scrollTop) : null,
    };
  });

  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
  // The transcript made taller than its box, scrolled to the top, holding the focus.
  const ready = await ev(() => {
    const t = document.querySelector('.transcript[role=log]');
    if (!t) return null;
    const tall = document.createElement('div'); tall.className = 'type-to-prompt-tall'; tall.style.height = '4000px'; t.append(tall);
    t.scrollTop = 0; t.focus();
    return { scrolls: t.scrollHeight > t.clientHeight + 100, focused: document.activeElement === t };
  });
  const before = await state();
  precondition('the live page has an empty Prompt and a transcript that scrolls, holding the focus', !!ready?.scrolls && ready.focused && before.prompt === '' && before.top === 0, { ready, before });

  // Control: Space on the transcript scrolls it; Prompt stays empty and the focus stays put.
  await press(' '); await wait(600);
  const spaced = await state();
  check('control: Space on the transcript scrolls it, Prompt stays empty and the focus stays on the transcript', spaced.top > 0 && spaced.prompt === '' && spaced.focus === 'transcript', spaced);

  await press('h'); await press('i'); await wait(200);
  const typed = await state();
  check('with the focus on the transcript, typing hi puts hi in Prompt with the focus there', typed.prompt === 'hi' && typed.focus === 'prompt', typed);
  await clearPrompt();
  await ev(() => document.querySelector('.type-to-prompt-tall')?.remove());

  // Control: typing in Library's search field stays in the field.
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click()); await wait(200);
  await ev(() => document.querySelector('aside.details .details-head button[aria-label="Search"]')?.click());
  await until(async () => (await state()).search !== null, 3000, 'the Library search field').catch(() => {});
  await ev(() => document.querySelector('aside.details .details-head input[aria-label="Search"]')?.focus());
  await press('h'); await press('i'); await wait(200);
  const searched = await state();
  check('control: typing hi in Library search puts hi there and leaves Prompt empty', searched.search === 'hi' && searched.prompt === '' && searched.focus === 'Search', searched);
  await closeSearch(ev);
  await clearPrompt();
  stub.sessions = []; freshStore();
}

// Close search and go back to Activity, so the rules after find the panel as they left it.
const closeSearch = (ev) => ev(() => {
  document.querySelector('aside.details .details-head button[aria-label="Close search"]')?.click();
  [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click();
});
