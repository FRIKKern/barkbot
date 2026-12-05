// Arabic reads right to left where BarkBot shows or takes it: a reply's paragraphs (Transcript.tsx Rich),
// your own message's (OwnText.tsx), Prompt (Composer.tsx) and the hover preview's line (tips.tsx) carry
// dir=auto, so each takes its direction from its own words. Before, nothing set one: an Arabic reply sat
// left to right with its question mark on the wrong side. Read as the computed `direction` of each place.
// Control first: `first`'s English rows, `second`'s English preview and English typed into Prompt stay ltr.
// Then `second`'s stored rows become an Arabic message and reply; `first` is opened again so the preview
// reads them. It leaves `second`'s rows and Prompt as found.
const AR_ASK = 'ما هو الطقس اليوم؟';
const AR_REPLY = 'الطقس مشمس ودافئ اليوم.';

export async function textRtl({ check, precondition, ev, open, base, mouse, wait, until, tileOf, live, stub, page, first, second }) {
  const dirs = () => ev(() => {
    const last = (s) => [...document.querySelectorAll(s)].at(-1);
    const read = (e) => (e ? { text: e.textContent, dir: getComputedStyle(e).direction } : null);
    return { reply: read(last('.bubble-assistant .bubble-text p')), own: read(last('.bubble-user .bubble-text p')), preview: read(document.querySelector('.preview-line')), prompt: read(document.querySelector('.prompt')) };
  });
  const away = async () => { const at = await ev(() => [innerWidth - 40, innerHeight / 2]); await mouse('mouseMoved', ...at); await wait(200); };
  const hover = async (want) => {
    const at = await tileOf(second.name);
    if (at) await mouse('mouseMoved', ...at);
    await until(async () => (await dirs()).preview?.text === want, 8000, `${second.name}'s preview card`).catch(() => {});
    return (await dirs()).preview;
  };
  const typeIn = async (t) => {
    await ev(() => document.querySelector('.prompt')?.focus());
    await page.send('Input.insertText', { text: t });
    await wait(100);
    return (await dirs()).prompt;
  };
  const clear = () => ev(() => { const p = document.querySelector('.prompt'); if (!p) return; p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
  const openFirst = async () => {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name && !!(await dirs()).reply, 15000, `${first.name}'s page`).catch(() => {});
    await wait(300);
  };
  const kept = stub.rowsBy.get(second.session);
  try {
    await openFirst();
    const english = await dirs();
    precondition(`${first.name}'s page shows its English message and reply`, !!english.reply && !!english.own, english);
    check(`control: ${first.name}'s English reply and your English message read ltr`, english.reply?.dir === 'ltr' && english.own?.dir === 'ltr', english);
    const enPreview = await hover(second.line);
    check(`control: ${second.name}'s English preview line reads ltr`, enPreview?.text === second.line && enPreview.dir === 'ltr', enPreview);
    await away();
    const enPrompt = await typeIn('hello there');
    check('control: English typed into Prompt reads ltr', enPrompt?.text.includes('hello there') && enPrompt.dir === 'ltr', enPrompt);
    await clear();

    stub.rowsBy.set(second.session, [{ ...kept[0], source_markdown: AR_ASK }, { ...kept[1], source_markdown: AR_REPLY }]);
    await openFirst();
    const arPreview = await hover(AR_REPLY);
    check(`${second.name}'s stored Arabic reply on the hover preview reads rtl`, arPreview?.text === AR_REPLY && arPreview.dir === 'rtl', arPreview);
    await away();

    await open(`${base}/?bot=${second.id}`);
    await until(async () => (await dirs()).reply?.text === AR_REPLY, 15000, `${second.name}'s Arabic reply`).catch(() => {});
    const arabic = await dirs();
    check(`${second.name}'s stored Arabic reply reads rtl`, arabic.reply?.text === AR_REPLY && arabic.reply.dir === 'rtl', arabic.reply);
    check('an Arabic message of yours reads rtl', arabic.own?.text === AR_ASK && arabic.own.dir === 'rtl', arabic.own);
    const arPrompt = await typeIn(AR_ASK);
    check('Arabic typed into Prompt reads rtl', arPrompt?.text.includes(AR_ASK) && arPrompt.dir === 'rtl', arPrompt);
  } catch (e) {
    check('the text-rtl checks ran to their end', false, String(e));
  } finally {
    await clear().catch(() => {});
    stub.rowsBy.set(second.session, kept);
  }
}
