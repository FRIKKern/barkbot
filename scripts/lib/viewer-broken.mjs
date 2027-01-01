// A picture whose bytes cannot be loaded says why in the viewer, and offers Try again when the failure
// may pass (Viewer.tsx, app/src/components/pictureFailure.ts). A stored message with three pictures:
// the first missing at the stand-in (its route answers 404), the second held, the third failing just now
// (the stand-in answers 500, so our route answers 502). Opened on the first: the stage says the picture
// is no longer there, with no <img> and nothing to press (a lasting failure), the viewer's own polite
// status says the same once, and Download is disabled. Right shows the second, loaded, Download enabled
// (the control). Right again, from the picture itself: the third says it could not be loaded just now, with Try again, and
// the focus is on its thumb in the strip; Left from Try again puts it on the second's. From Download the focus stays there, and
// a press on it saves nothing while the picture is lost (all three fell to the page before). The
// stand-in then holds it; Enter on the focused Try again loads it in place (no reload, the viewer
// stays), the focus comes back into the viewer, and Download is enabled.
// Before: every failure read "This picture could not be loaded", with nothing to press and nothing said,
// and a picture failing just now could only come back by closing the viewer and opening it again.
// Then the tiles, at 390 in both themes: the one that could not be loaded has its struck-through mark, and shows the picture when Try again
// has worked in the viewer, with no new page. Controls: the one that is gone for good keeps its mark, and the one that is well was asked
// for once. Before: the mark stayed till the page was drawn anew.
// BARKBOT_SHOTS=<folder> saves tile-lost-<theme>-390.png and tile-back-<theme>-390.png.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after pictureViewer).
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';

const NAMES = ['gone.png', 'here.png', 'later.png'];
const GONE = 'This picture is no longer there';
const LATER = 'This picture could not be loaded just now';

/** A made-up picture, 96 square: two colours in steps, so that a tile with it is not taken for an empty one. */
function drawn([r, g, b]) {
  const part = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(96, 0); head.writeUInt32BE(96, 4); head[8] = 8; head[9] = 2;
  const rows = Buffer.concat(Array.from({ length: 96 }, (_, y) => Buffer.from([0, ...Array.from({ length: 96 }, (_, x) => ((x >> 4) + (y >> 4)) % 2 ? [r, g, b] : [r >> 1, g >> 1, b >> 1]).flat()])));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(rows)), part('IEND', Buffer.alloc(0))]);
}

export async function viewerBroken({ check, precondition, ev, open, base, until, wait, key, stub, click, session, page }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const held = { data: PNG.toString('base64'), media_type: 'image/png' };
  const ids = NAMES.map((n) => createHash('sha256').update(`viewer broken ${n}`).digest('hex'));
  // The first answers 404; the second is held; the third fails with Barkpark's 500 until it is held.
  stub.pictures.delete(`${session}/${ids[0]}`);
  stub.pictures.set(`${session}/${ids[1]}`, held);
  stub.pictures.set(`${session}/${ids[2]}`, { status: 500 });
  const made = [], run = Date.now().toString(36);
  const row = (its) => ({ seq: 1, role: 'user', source_markdown: 'a missing, a held and a failing picture', attachments: its.map((id, i) => ({ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAMES[i] })) });
  stub.rows = [row(ids)];
  try {
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tiles').catch(() => {});
    const at = await tile();
    precondition('the stored row with three pictures shows its tiles', !!at, { at });
    if (at) await click(...at);
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      if (!d) return { open: false };
      const img = d.querySelector('.viewer-stage img');
      const dl = d.querySelector('[aria-label="Download media"]');
      const on = document.activeElement;
      return {
        open: true,
        caption: d.querySelector('.viewer-caption')?.textContent,
        line: d.querySelector('.viewer-broken p')?.textContent ?? null,
        buttons: [...d.querySelectorAll('.viewer-broken button')].map((b) => b.textContent.trim()),
        img: img ? { alt: img.alt, loaded: img.complete && img.naturalWidth > 0 } : null,
        download: dl ? { disabled: dl.matches(':disabled, [aria-disabled=true]') } : null,
        thumbs: d.querySelectorAll('.viewer-thumb').length,
        // The polite status inside the dialog (aria-modal hides any region outside it), no-break space aside.
        said: d.querySelector('.viewer-said[role=status]')?.textContent.replace(/ /g, '').trim() ?? null,
        focus: on && on !== document.body && d.contains(on) ? on.className || on.tagName : on === document.body ? 'body' : 'outside',
      };
    });
    await until(async () => (await seen()).line === GONE, 8000, 'the no-longer-there line').catch(() => {});
    const first = await seen();
    check(`a picture whose route answers 404 (gone for good), opened in the viewer: the stage says "${GONE}" with no picture and nothing to press, the viewer's polite status says it, the caption and strip stay, and Download is disabled (one "could not be loaded" line for every failure, said to no one, before)`,
      first.open && first.line === GONE && first.buttons.length === 0 && first.said === GONE && first.img === null && first.caption === `${NAMES[0]} · 1 / 3` && first.thumbs === 3 && first.download?.disabled === true, { first });
    await key('ArrowRight');
    await until(async () => (await seen()).img?.loaded, 5000, 'the second picture').catch(() => {});
    const second = await seen();
    check('control: Right shows the second picture, loaded, no failure line, and Download enabled',
      second.open && second.img?.alt === NAMES[1] && second.img.loaded && second.line === null && second.caption === `${NAMES[1]} · 2 / 3` && second.download?.disabled === false, { second });
    const holder = () => ev(() => { const on = document.activeElement; return on && on !== document.body ? on.getAttribute('aria-label') ?? on.textContent.trim() : null; });
    await ev(() => document.querySelector('.viewer-stage img')?.focus());
    const from = await holder();
    await key('ArrowRight');
    await until(async () => (await seen()).line === LATER, 8000, 'the could-not-be-loaded-just-now line').catch(() => {});
    const third = await seen(), onLost = await holder();
    check(`a picture Barkpark fails just now (our route answers 502): the stage says "${LATER}" with a Try again button, and the polite status says it`,
      third.open && third.line === LATER && third.buttons.join('|') === 'Try again' && third.said === LATER && third.img === null && third.download?.disabled === true, { third });
    // The keyboard's place, from the picture, from Try again and from Download, and a press on Download while the picture is lost.
    await ev(() => { window.__savedOf = []; const real = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__savedOf.push(this.download); else real.call(this); }; document.querySelector('.viewer-broken button')?.focus(); });
    const retry = await holder();
    await key('ArrowLeft');
    await until(async () => (await seen()).img?.loaded, 5000, 'the second picture again').catch(() => {});
    const onLeft = await holder();
    await ev(() => document.querySelector('[aria-label="Download media"]')?.focus());
    await key('Enter');
    const savedWell = await ev(() => window.__savedOf.join());
    await key('ArrowRight');
    await until(async () => (await seen()).line === LATER && (await seen()).buttons.length === 1, 8000, 'the line and Try again once more').catch(() => {});
    const onDownload = await holder();
    await key('Enter');
    const savedLost = await ev(() => window.__savedOf.join()), still3 = await seen();
    precondition('the focus was on the picture, then on Try again, each in the stage', from === 'Zoom in' && retry === 'Try again', { from, retry });
    check('Right from the picture to one that cannot be loaded puts the focus on that one\'s thumb, and Left from Try again on the second\'s: never on the page behind',
      onLost === 'View media 3 of 3' && onLeft === 'View media 2 of 3', { onLost, onLeft });
    check('Right from Download keeps the focus on Download, which saves nothing while the picture is lost (control: Enter on it saved the second picture)',
      onDownload === 'Download media' && savedWell === NAMES[1] && savedLost === NAMES[1] && still3.line === LATER && still3.download?.disabled === true, { onDownload, savedWell, savedLost, still3 });
    // The retry's image request still fails, but the very next request (the viewer's check) gets a good PNG.
    const path = `${session}/${ids[2]}`;
    let served = 0;
    const recovered = { data: drawn([70, 130, 110]).toString('base64'), media_type: 'image/png', wait: async () => { served++; } };
    stub.pictures.set(path, { get status() { stub.pictures.set(path, recovered); return 500; } });
    await ev(() => document.querySelector('.viewer-retry')?.click());
    await until(async () => served && (await seen()).buttons?.[0] !== 'Trying again…', 8000, 'the check after the failed retry').catch(() => {});
    const again = await seen();
    check('a good picture fetched just after a failed load leaves Try again available, with the same line spoken',
      served === 1 && again.line === LATER && again.said === LATER && again.buttons.join('|') === 'Try again', { served, again });
    // Enter on the focused Try again loads it where it is.
    await ev(() => document.querySelector('.viewer-broken button')?.focus());
    await key('Enter');
    await until(async () => (await seen()).img?.loaded, 8000, 'the third picture after Try again').catch(() => {});
    const back = await seen();
    check('Try again, once the picture can be had: it shows in the viewer, which stays open on it (no reload), Download is enabled, the status says it loaded, and the focus is back in the viewer, not on the page',
      back.open && back.img?.alt === NAMES[2] && back.img.loaded && back.line === null && back.caption === `${NAMES[2]} · 3 / 3` && back.download?.disabled === false && back.said === `${NAMES[2]} loaded` && back.focus !== 'body' && back.focus !== 'outside', { back });
    await key('Escape');

    // The tiles.
    const shot = async (name) => { if (!process.env.BARKBOT_SHOTS) return; const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(process.env.BARKBOT_SHOTS, `${name}.png`), Buffer.from(data, 'base64')); };
    const tiles = () => ev(() => [...document.querySelectorAll('.turn-attached .picture-tiles .tile')].map((el) => {
      const img = el.querySelector('img'), mark = el.querySelector('.tile-broken'), r = el.getBoundingClientRect();
      return { mark: !!mark?.checkVisibility(), loaded: !!img && img.complete && img.naturalWidth > 0, at: [r.x + r.width / 2, r.y + r.height / 2], src: img?.getAttribute('src') ?? null };
    }));
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 2, mobile: false });
    for (const theme of ['dark', 'light']) {
      // Pictures of their own, so that nothing the browser kept from before answers for them.
      const own = NAMES.map((n) => createHash('sha256').update(`viewer broken tile ${n} ${theme} ${run}`).digest('hex')); made.push(...own);
      stub.rows = [row(own)];
      const asked = [0, 0], picture = (n, colour) => ({ data: drawn(colour).toString('base64'), media_type: 'image/png', wait: async () => { asked[n]++; } });
      stub.pictures.set(`${session}/${own[1]}`, picture(0, [70, 130, 110]));
      stub.pictures.set(`${session}/${own[2]}`, { status: 500 });
      await ev((t) => localStorage.setItem('barkbot.theme', t), theme);
      await open(`${base}/`);
      await until(async () => { const t = await tiles(); return t.length === 3 && t[0].mark && t[1].loaded && t[2].mark; }, 30000, 'two lost tiles and one that is well').catch(() => {});
      await wait(300);
      const before = await tiles(), once = asked[0];
      await shot(`tile-lost-${theme}-390`);
      precondition(`${theme}, 390 wide: of three tiles the second shows its picture, and the first and the third have the mark of one that could not be loaded`, before.length === 3 && before[0].mark && !before[0].loaded && before[1].loaded && !before[1].mark && before[2].mark && !before[2].loaded, { before });
      check(`${theme}: a tile that is well asked for its picture once`, once === 1, { asked });
      await click(...before[2].at);
      await until(async () => (await seen()).line === LATER, 8000, 'the could-not-be-loaded-just-now line').catch(() => {});
      const still = await tiles();
      stub.pictures.set(`${session}/${own[2]}`, picture(1, [190, 120, 60]));
      await ev(() => document.querySelector('.viewer-broken button')?.click());
      await until(async () => (await seen()).img?.loaded, 8000, 'the third picture after Try again').catch(() => {});
      const inViewer = await seen();
      await key('Escape');
      await until(async () => !(await seen()).open, 3000, 'the viewer to close').catch(() => {});
      await until(async () => (await tiles())[2]?.loaded, 3000, 'the tile').catch(() => {});
      await wait(300);
      const after = await tiles();
      await shot(`tile-back-${theme}-390`);
      precondition(`${theme}: Try again worked in the viewer, and the mark was there till then`, still[2]?.mark && inViewer.img?.loaded === true, { still, inViewer });
      check(`${theme}: when Try again has worked in the viewer, the tile in the conversation shows the picture, with no mark`, after[2]?.loaded && !after[2].mark, { after, asked });
      check(`control, ${theme}: the picture that is gone for good keeps its mark, and the one that was well stands as it did`, after[0]?.mark && !after[0].loaded && after[1]?.loaded && !after[1].mark && after[1].src === before[1].src, { before, after });
    }
  } finally {
    await ev(() => localStorage.removeItem('barkbot.theme')).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    stub.rows = [];
    [...ids, ...made].forEach((id) => stub.pictures.delete(`${session}/${id}`));
  }
}
