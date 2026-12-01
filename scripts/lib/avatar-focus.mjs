// Enter on Edit Bot avatar opens the avatar editor with the focus on the shape the bot has (its
// pressed button), so the editor's keys work at once; Escape closes it and gives the focus back to
// Edit Bot avatar. The editor is a non-modal dialog that sits last in the page's order: without
// this the focus stays on the avatar and Tab walks the whole panel before it reaches the editor.
// Control: before Enter, no editor is open and the focus is on the avatar.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the panel open.
export async function avatarFocus({ check, precondition, ev, open, base, until, key }) {
  const look = () => ev(() => {
    const f = document.activeElement;
    const ed = document.querySelector(".overlay[data-overlay='edit-avatar'] [role=dialog]");
    return {
      editor: !!ed,
      focus: f?.getAttribute('aria-label') ?? null,
      inEditor: !!ed && ed.contains(f),
      pressed: f?.getAttribute('aria-pressed') ?? null,
      picked: ed?.querySelector('.shape-btn[aria-pressed=true]')?.getAttribute('aria-label') ?? null,
    };
  });
  const focusFace = () => ev(() => document.querySelector('button[aria-label="Edit Bot avatar"]')?.focus());

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => !!(await ev(() => !!document.querySelector('button[aria-label="Edit Bot avatar"]'))), 15000, 'the oracle scene').catch(() => {});
  await focusFace();
  const before = await look();
  precondition('the oracle scene is up with the focus on Edit Bot avatar and no editor open', !before.editor && before.focus === 'Edit Bot avatar', before);

  await key('Enter');
  await until(async () => (await look()).inEditor, 3000, 'the editor takes the focus').catch(() => {});
  const opened = await look();
  check('Enter on Edit Bot avatar opens the avatar editor with the focus on its pressed shape button', opened.editor && opened.inEditor && opened.pressed === 'true' && !!opened.picked && opened.focus === opened.picked, opened);

  await key('Escape');
  await until(async () => !(await look()).editor, 3000, 'Escape closes the editor').catch(() => {});
  const closed = await look();
  check('Escape closes the avatar editor and gives the focus back to Edit Bot avatar', !closed.editor && closed.focus === 'Edit Bot avatar', closed);
}
