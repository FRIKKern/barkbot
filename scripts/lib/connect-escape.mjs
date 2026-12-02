// Connect apps: Escape in a search with words empties it and brings every app back, the view open;
// Escape on the empty field closes the view as before, the focus back on Connect apps in the rail.
// An input method's Escape drops its word only: the field keeps its words (control).
// The key is built in the page for that one (CDP cannot set isComposing).
// The page is the oracle scene /gate/oracle-turn-1040: the real Shell, Connect apps opened from the rail.
export async function connectEscape({ check, precondition, ev, open, base, click, until, key, type, wait, windowFocus }) {
  const field = 'input[aria-label="Search across apps and skills"]';
  const look = () => ev((f) => {
    const view = document.querySelector('.connect-apps');
    const a = document.activeElement;
    return {
      open: document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null,
      value: view?.querySelector(f)?.value ?? null,
      apps: [...(view?.querySelectorAll('.ca-sections .ca-app .ca-name > span:first-child') ?? [])].map((n) => n.textContent.trim()),
      sections: [...(view?.querySelectorAll('.ca-sections section h3') ?? [])].map((h) => h.textContent.trim()),
      focus: !a || a === document.body ? 'body' : `${a.tagName.toLowerCase()} ${a.getAttribute('aria-label') ?? ''}`.trim(),
    };
  }, field);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const all = ['Google Drive', 'Google Calendar', 'Notion', 'Slack', 'Granola', 'Firecrawl', 'Messages', 'Notes', 'Reminders', 'Calendar', 'Location', 'Contacts', '1Password'];
  const sections = ['Recommended for you', 'This Mac', 'Password managers'];

  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => ev(() => !!document.querySelector('button[aria-label="Connect apps"]')), 15000, 'the oracle scene').catch(() => {});
  const at = await ev(() => { const r = document.querySelector('button[aria-label="Connect apps"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (at) await click(...at);
  await until(async () => (await look()).apps.length > 0, 3000, 'Connect apps').catch(() => {});
  await ev((f) => document.querySelector(`.connect-apps ${f}`)?.focus(), field);
  await type('Notion');
  await until(async () => (await look()).value === 'Notion', 3000, 'the query').catch(() => {});
  const typed = await look();
  precondition('Connect apps is open from the rail with Notion in its search, the list narrowed', typed.open === 'connect-apps' && typed.value === 'Notion' && typed.apps.includes('Notion') && typed.apps.length < all.length, typed);

  await ev((f) => document.querySelector(`.connect-apps ${f}`)?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', isComposing: true, bubbles: true, cancelable: true })), field);
  await wait(300);
  const ime = await look();
  check('control: an input method\'s Escape in the search keeps the words and the view open', ime.open === 'connect-apps' && ime.value === 'Notion' && same(ime.apps, typed.apps), ime);

  await key('Escape');
  await until(async () => (await look()).value === '', 3000, 'the emptied search').catch(() => {});
  await wait(200);
  const emptied = await look();
  check('Escape in Connect apps search holding Notion empties it, the view stays open with every section back and the focus in the field',
    emptied.open === 'connect-apps' && emptied.value === '' && same(emptied.apps, all) && same(emptied.sections, sections) && emptied.focus === 'input Search across apps and skills', emptied);

  await key('Escape');
  await until(async () => (await look()).open === null, 3000, 'the view to close').catch(() => {});
  const shut = await look();
  check('a second Escape, on the empty search, closes Connect apps and gives the focus back to Connect apps (control: the view was open after the first)', emptied.open === 'connect-apps' && shut.open === null && shut.focus === 'button Connect apps', shut);
}
