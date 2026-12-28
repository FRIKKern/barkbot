// On a phone (under 600) the picture viewer's top bar shows the picture's name after its mark, from 52, and stops
// short of the three buttons, cut with an ellipsis. (While it was a pill in the middle it was once 0 wide there.)
// Control: at 1040x760 it stands at the same place in the viewer, whole.
// And on a touch screen the viewer opens with the focus on Back to chat, not in its message box, where it brought the screen's keyboard
// up over the picture (Viewer.tsx byFinger); a press in the box still gives it the focus, and so does the first letter typed. Control: with a mouse the box has it at once.
// Under the picture its name gives way and its place in the message does not, at 320 wide; and after a name in Hebrew the place reads
// from the left. Before, a long name took the place's room, and "2 / 3" was drawn as "3 / 2".
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after viewerCopy).
import { createHash } from 'node:crypto';

const NAME = 'a-picture-with-a-rather-long-name-seen-on-a-phone.png', HEBREW = 'צילום', NAMES = [NAME, HEBREW, 'last.png'];

export async function viewerPhoneName({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const ids = NAMES.map((n) => createHash('sha256').update(`viewer phone name ${n}`).digest('hex'));
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  ids.forEach((id) => stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' }));
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a picture with a long name', attachments: ids.map((id, i) => ({ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAMES[i] })) }];
  // The line under the picture: where its name and each figure of its place are drawn, read from the letters, however many parts it has.
  const line = () => ev(() => {
    const cap = document.querySelector('.viewer-caption'), parts = [], walk = cap && document.createTreeWalker(cap, NodeFilter.SHOW_TEXT);
    while (walk?.nextNode()) parts.push(walk.currentNode);
    if (!cap || !parts.length) return null;
    const text = cap.textContent, place = text.match(/ · (\d+) \/ (\d+)$/);
    if (!place) return { text };
    const box = (from, to) => {
      const spot = (n) => { for (const p of parts) { if (n <= p.length) return [p, n]; n -= p.length; } };
      const r = document.createRange(); r.setStart(...spot(from)); r.setEnd(...spot(to));
      const all = [...r.getClientRects()].filter((x) => x.width > 0); return { left: Math.min(...all.map((x) => x.left)), right: Math.max(...all.map((x) => x.right)), top: Math.min(...all.map((x) => x.top)) };
    };
    const c = cap.getBoundingClientRect(), first = place.index + 3, last = text.length - place[2].length, bdi = cap.querySelector('bdi'), b = (bdi ?? cap).getBoundingClientRect();
    return { text, room: { left: c.left, right: c.right, high: c.height }, first: box(first, first + place[1].length), last: box(last, text.length), name: { ...box(0, place.index), shown: b.right - b.left }, cut: bdi ? bdi.scrollWidth > bdi.clientWidth : false };
  });
  const placed = (l) => !!l?.first && l.first.left >= l.room.left && l.first.right < l.last.left && l.last.right <= l.room.right + 0.5 && Math.abs(l.first.top - l.last.top) < 1 && Math.abs(l.room.high - 32) < 1;
  const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r && r.width > 0 ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  const look = () => ev(() => {
    const box = (el) => { const r = el?.getBoundingClientRect(); return r ? { left: r.left, right: r.right, width: r.width } : null; };
    const d = document.querySelector('[role=dialog].viewer');
    return {
      w: innerWidth, open: !!d, viewer: box(d), text: document.querySelector('#viewer-name')?.textContent ?? null,
      name: box(document.querySelector('#viewer-name')), cut: (({ scrollWidth: s, clientWidth: c } = {}) => s > c)(document.querySelector('#viewer-name') ?? undefined), actions: box(document.querySelector('.viewer-actions')),
    };
  });
  const view = async (width, height) => {
    await size(width, height);
    await open(`${base}/`);
    await until(tile, 30000, 'the tile').catch(() => {});
    const at = await tile();
    if (at) await click(...at);
    await until(async () => (await look()).open, 5000, 'the viewer').catch(() => {});
    return { at, ...(await look()) };
  };
  const touch = (enabled) => page.send('Emulation.setTouchEmulationEnabled', { enabled, maxTouchPoints: enabled ? 5 : 1 });
  // What has the focus in the viewer, whether the main pointer is a finger, and the message box's middle.
  const held = () => ev(() => {
    const p = document.querySelector('.viewer .prompt'), r = p?.getBoundingClientRect(), a = document.activeElement;
    return { on: p && a === p ? 'the box' : a?.closest('.viewer') ? a.getAttribute('aria-label') : 'nothing in it', finger: matchMedia('(pointer: coarse)').matches, box: r && r.width > 0 ? [r.x + r.width / 2, r.y + r.height / 2] : null };
  });
  try {
    await touch(true);
    const phone = await view(390, 844), opened = await held();
    precondition('at 390x844 the stored picture opens in the viewer under its name', phone.w === 390 && !!phone.at && phone.open && phone.text === NAME && !!phone.name && !!phone.actions, phone);
    check('at 390x844 the viewer\'s name starts 52 in, is wider than 150, cut short, and ends left of the three buttons',
      !!phone.name && Math.abs(phone.name.left - 52) <= 1 && phone.name.width > 150 && phone.cut && phone.name.right <= phone.actions.left, phone);
    precondition('the main pointer is a finger, and the viewer has its message box', opened.finger && !!opened.box, opened);
    await click(...opened.box);
    const pressed = await held();
    check('on a touch screen the viewer opens with the focus on Back to chat, not in its message box, so no keyboard comes up; a press in the box puts it there',
      opened.on === 'Back to chat' && pressed.on === 'the box', { opened, pressed });
    // A tablet with a keyboard: letters typed with the focus on Back to chat, twice, so the second must come after the first.
    const typed = [];
    for (const [letter, vk] of [['x', 88], ['y', 89]]) {
      const before = await ev(() => { const b = document.querySelector('.viewer [aria-label="Back to chat"]'); b?.focus(); return !!b && document.activeElement === b; });
      for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: letter, code: `Key${letter.toUpperCase()}`, windowsVirtualKeyCode: vk, ...(type === 'keyDown' && { text: letter }) });
      const words = () => ev(() => document.querySelector('.viewer .prompt')?.innerText.trim() ?? null);
      await until(async () => (await words())?.includes(letter), 3000, 'the letter').catch(() => {});
      typed.push({ before, words: await words(), on: (await held()).on });
    }
    check('on a touch screen with a keyboard, a letter typed at Back to chat goes into the viewer\'s message box, after what is there',
      typed.every((t) => t.before && t.on === 'the box') && typed[0].words === 'x' && typed[1].words === 'xy', typed);
    for (let i = 0; i < 2; i++) for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
    await size(320, 844);
    await until(() => ev(() => innerWidth === 320), 3000, 'the narrow window').catch(() => {});
    const narrow = await line();
    check('at 320 wide the long name under the picture is cut, and its place after it, "1 / 3", stands whole on the same line',
      narrow?.text === `${NAME} · 1 / 3` && narrow.name.right - narrow.name.left > narrow.room.right - narrow.room.left - 40 && placed(narrow) && narrow.cut && narrow.name.shown > 150, narrow);
    await key('Escape');
    await touch(false);

    const wide = await view(1040, 760);
    precondition('at 1040x760 the stored picture opens in the viewer under its name', wide.w === 1040 && !!wide.at && wide.open && wide.text === NAME && !!wide.name && !!wide.viewer, wide);
    check('control: at 1040x760 the name starts 52 into the viewer, whole and clear of the buttons',
      !!wide.name && !!wide.viewer && !!wide.actions && Math.abs(wide.name.left - wide.viewer.left - 52) <= 1 && !wide.cut && wide.name.right <= wide.actions.left, wide);
    const mouse = await held();
    check('control: with no touch screen the viewer opens with the focus in its message box, ready to be written in', !mouse.finger && mouse.on === 'the box', mouse);
    const long = await line();
    await key('ArrowRight');
    await until(async () => (await line())?.text.startsWith(HEBREW), 2000, 'the second picture').catch(() => {});
    const hebrew = await line();
    check('after a name in Hebrew its place reads from the left, "2 / 3", with the name before it; control: with room the long name stands whole',
      hebrew?.text === `${HEBREW} · 2 / 3` && placed(hebrew) && hebrew.name.right <= hebrew.first.left && !hebrew.cut && long?.text === `${NAME} · 1 / 3` && placed(long) && !long.cut, { hebrew, long });
    await key('Escape');
  } finally {
    await touch(false).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride');
    stub.rows = [];
    ids.forEach((id) => stub.pictures.delete(`${session}/${id}`));
  }
}
