// Create new Bot's First message (app/src/components/overlays/NewBotDialog.tsx): words typed there are
// sent to the new bot as it opens, as if typed in its Prompt, so its conversation starts at once.
// Before, the box did not exist and a new bot always opened empty. With the box empty, Create sends
// nothing (the control). Run beside newBotDraft: the dialog is closed and its draft is empty.
export async function createFirst({ check, precondition, ev, page, stub, live, until, wait, openDialog, typeName, press, dialog }) {
  const box = () => ev(() => document.querySelector('.dialog.new-bot .new-bot-first')?.value ?? null);
  const make = async (name, first) => {
    const sent0 = stub.sent.length, made0 = stub.made.length;
    await openDialog();
    const was = await box();
    await typeName(name);
    if (first) { await ev(() => document.querySelector('.new-bot-first').focus()); await page.send('Input.insertText', { text: first }); await wait(30); }
    await press('Create');
    await until(async () => !(await dialog()) && (await live()).header === name, 10000, `${name} to open`).catch(() => {});
    if (first) await until(() => stub.sent.length > sent0, 10000, `${name}'s first message`).catch(() => {});
    else await wait(1500);
    const id = await ev(() => new URLSearchParams(location.search).get('bot'));
    return { was, open: await dialog(), header: (await live()).header, id, sent: stub.sent.slice(sent0).map((m) => m.content), to: stub.to.slice(sent0), made: stub.made.slice(made0), record: stub.prefs.get(`barkbot.bot.${id}`) ?? null, prompt: await ev(() => document.querySelector('.prompt')?.innerText.trim() ?? null) };
  };
  const q = await make('Quill', 'hello quill');
  precondition('Create new Bot opens with an empty First message box under the name', q.was === '', q);
  check('Create with a first message makes the bot, opens it, and sends exactly those words once to its new conversation, which its record keeps; Prompt is left empty',
    !q.open && q.header === 'Quill' && q.made.length === 1 && JSON.stringify(q.sent) === JSON.stringify(['hello quill']) && q.to.join() === q.made[0] && q.record?.session_id === q.made[0] && q.prompt === '', q);
  const r = await make('Rook', '');
  check('control: Create with the First message box empty makes and opens the bot and sends nothing, making no conversation',
    r.was === '' && !r.open && r.header === 'Rook' && r.sent.length === 0 && r.made.length === 0 && r.record?.session_id === null, r);
}
