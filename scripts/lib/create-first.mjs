// Create new Bot's First message (app/src/components/overlays/NewBotDialog.tsx `first`): words in it go
// to the new bot as it opens, as if typed in its Prompt, so the conversation starts at once. Before,
// a new bot opened empty and the same words were typed a second time. Empty, Create only makes the
// bot (control). Run beside quietStream on the live page: its stand-in sends answer at once.
export async function createFirst({ check, precondition, ev, stub, page, live, until, wait, openDialog, typeName, press, dialog }) {
  const setFirst = (t) => ev((t) => {
    const a = document.querySelector('.new-bot-first');
    if (!a) return false;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(a, '');
    a.dispatchEvent(new Event('input', { bubbles: true }));
    a.focus();
    return true;
  }, t).then(async (ok) => { if (ok && t) await page.send('Input.insertText', { text: t }); await wait(30); return ok; });
  const botId = () => ev(() => new URLSearchParams(location.search).get('bot'));
  const make = async (name, first) => {
    const sent0 = stub.sent.length, to0 = stub.to.length, made0 = stub.made.length;
    await openDialog(); await typeName(name);
    const box = await setFirst(first);
    await press('Create');
    await until(async () => (await live()).header === name, 10000, `${name} to open`).catch(() => {});
    if (first) await until(() => stub.sent.length > sent0, 14000, `${name}'s first message`).catch(() => {});
    await wait(first ? 500 : 1500);
    const id = await botId();
    return {
      box, header: (await live()).header, open: await dialog(),
      sent: stub.sent.slice(sent0).map((m) => m.content), to: stub.to.slice(to0), made: stub.made.slice(made0),
      record: stub.prefs.get(`barkbot.bot.${id}`)?.session_id ?? null,
      prompt: await ev(() => document.querySelector('.prompt')?.innerText.trim() ?? null),
      line: await ev(() => document.querySelector('.composer-refused')?.textContent ?? null),
    };
  };
  const ada = await make('Ada', 'hello ada, start here');
  precondition('Create new Bot on the live page shows a First message box', ada.box, ada);
  check("Create with a first message makes the bot, opens it, and the stand-in gets exactly those words once, on the new bot's one new conversation (saved in its record); Prompt is empty, no line",
    ada.header === 'Ada' && !ada.open && JSON.stringify(ada.sent) === JSON.stringify(['hello ada, start here']) && ada.made.length === 1 && JSON.stringify(ada.to) === JSON.stringify(ada.made) && ada.record === ada.made[0] && ada.prompt === '' && ada.line === null, ada);
  const bea = await make('Bea', '');
  check('control: Create with the First message box empty makes and opens the bot and sends nothing, makes no conversation',
    bea.box && bea.header === 'Bea' && !bea.open && bea.sent.length === 0 && bea.to.length === 0 && bea.made.length === 0 && bea.record === null && bea.prompt === '', bea);
}
