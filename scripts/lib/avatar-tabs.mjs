// Each avatar editor tab shows its own panel: Bot holds the shape and colour groups and Reset;
// Generate and Upload hold one line saying that source is not in BarkBot yet. Tab and panel are
// tied by aria-controls and aria-labelledby. Before, a press on Upload only moved the selected
// look and the shape grid stayed under it.
// Control: the editor opens on Bot with the groups (oracle-edit-avatar is unchanged).
// The page is the oracle scene /gate/oracle-edit-avatar.
export async function avatarTabs({ check, precondition, ev, open, base, until, wait }) {
  const sel = ".overlay[data-overlay='edit-avatar']";
  const look = () => ev((s) => {
    const root = document.querySelector(s);
    const tab = root?.querySelector('[role="tab"][aria-selected="true"]');
    const panel = root?.querySelector('[role="tabpanel"]');
    return {
      tab: tab?.textContent?.trim() ?? null,
      tied: !!tab && !!panel && tab.getAttribute('aria-controls') === panel.id && panel.getAttribute('aria-labelledby') === tab.id,
      shapes: !!root?.querySelector('[aria-label="Character shape"]'),
      colours: !!root?.querySelector('[aria-label="Character color"]'),
      reset: !!root?.querySelector('[aria-label="Reset character to default"]'),
      text: panel?.textContent?.trim() ?? '',
    };
  }, sel);
  const press = async (name) => {
    await ev(([s, n]) => [...document.querySelectorAll(`${s} [role="tab"]`)].find((b) => b.textContent.trim() === n)?.click(), [sel, name]);
    await wait(200);
  };

  await open(`${base}/gate/oracle-edit-avatar`);
  await until(async () => (await ev((s) => !!document.querySelector(`${s} [role="tab"]`), sel)), 15000, 'the avatar editor').catch(() => {});
  const first = await look();
  precondition('the avatar editor is up with its tabs', first.tab !== null, first);
  check('control: the avatar editor opens on Bot with the Character shape and color groups and Reset, its tab tied to its panel',
    first.tab === 'Bot' && first.shapes && first.colours && first.reset && first.tied, first);

  await press('Upload');
  const upload = await look();
  check('in the avatar editor a press on Upload hides the Character shape group and shows the uploading line, tab tied to panel',
    upload.tab === 'Upload' && !upload.shapes && !upload.colours && !upload.reset && upload.tied
      && upload.text === 'Uploading an avatar is not in BarkBot yet', upload);

  await press('Generate');
  const generate = await look();
  check('in the avatar editor a press on Generate shows the generating line and no shapes',
    generate.tab === 'Generate' && !generate.shapes && generate.tied && generate.text === 'Generating an avatar is not in BarkBot yet', generate);

  await press('Bot');
  const back = await look();
  check('in the avatar editor Bot brings the shape and color groups and Reset back', back.tab === 'Bot' && back.shapes && back.colours && back.reset && back.tied, back);
}
