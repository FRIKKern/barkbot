// A bot name of only invisible characters counts as empty (app/src/components/parts.tsx blankName).
// trim() keeps U+200B (a zero-width space), so a name of it alone once turned Create on and made a
// bot with no visible name, and a rename to it was saved. The page is the oracle scene
// (/gate/oracle-turn-1040); the characters go in as real typed text (Input.insertText).
const ZWSP = '​';

export async function blankNames({ check, precondition, ev, open, base, click, key, type, wait, until, windowFocus }) {
  console.log('Behaviour · a name of only invisible characters is empty (Create, Bot name)');
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(300);
    return !!at;
  };
  // The field's value, React's own record of it, and the state of the Create button.
  const dialog = () => ev(() => {
    const i = document.querySelector('.new-bot-name');
    const props = i?.[Object.keys(i).find((k) => k.startsWith('__reactProps$'))];
    const b = [...document.querySelectorAll('.dialog.new-bot button')].find((x) => x.textContent.trim() === 'Create');
    return { value: i?.value ?? null, react: props?.value ?? null, disabled: b ? b.disabled : null };
  });

  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => (await ev(() => !!document.querySelector('button[aria-label="New Bot"]'))), 15000, 'the oracle scene').catch(() => {});
  await clickOn('button[aria-label="New Bot"]');
  await until(async () => (await dialog()).disabled !== null, 5000, 'Create new Bot').catch(() => {});
  precondition('Create new Bot is open with an empty name and Create disabled', (await dialog()).value === '' && (await dialog()).disabled === true, await dialog());
  await ev(() => document.querySelector('.new-bot-name').focus()); await type(ZWSP);
  await until(async () => (await dialog()).react === ZWSP, 5000, 'React to hold the typed U+200B').catch(() => {});
  const blank = await dialog();
  await type('Pip');
  await until(async () => (await dialog()).react === `${ZWSP}Pip`, 5000, 'React to hold the typed name').catch(() => {});
  const named = await dialog();
  check('Create new Bot: a name of only U+200B leaves Create disabled (control: with "Pip" typed after it, Create is on)',
    blank.value === ZWSP && blank.react === ZWSP && blank.disabled === true && named.react === `${ZWSP}Pip` && named.disabled === false, { blank, named });

  // The Bot name field: a rename to U+200B alone puts the old name back, as an empty one does.
  const field = () => ev(() => {
    const i = document.querySelector('.who-name'), a = document.activeElement;
    const props = i?.[Object.keys(i).find((k) => k.startsWith('__reactProps$'))];
    return { value: i?.value ?? null, react: props?.value ?? null, header: document.querySelector('.bot-pill [role=heading]')?.textContent ?? null, active: a === document.body ? 'body' : a?.getAttribute('aria-label') || a?.tagName };
  });
  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => (await field()).react === 'Oracle', 15000, 'the Bot name field').catch(() => {});
  precondition('the Bot name field holds "Oracle", as does the header', (await field()).value === 'Oracle' && (await field()).header === 'Oracle', await field());
  await clickOn('.who-name');
  await ev(() => document.querySelector('.who-name').select()); await type(ZWSP);
  await until(async () => (await field()).react === ZWSP, 5000, 'React to hold the typed U+200B').catch(() => {});
  const typed = await field();
  await key('Enter'); await wait(300);
  const after = await field();
  check('Bot name: U+200B alone + Enter keeps the old name in the field and the header, focus on body (control: the field held U+200B)',
    typed.value === ZWSP && typed.react === ZWSP && after.value === 'Oracle' && after.react === 'Oracle' && after.header === 'Oracle' && after.active === 'body', { typed, after });
}
