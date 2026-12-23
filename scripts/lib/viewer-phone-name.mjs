// On a phone (under 600) the picture viewer's top bar shows the picture's name after its mark, from 52, and stops
// short of the three buttons, cut with an ellipsis. (While it was a pill in the middle it was once 0 wide there.)
// Control: at 1040x760 it stands at the same place in the viewer, whole.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after viewerCopy).
import { createHash } from 'node:crypto';

const NAME = 'a-picture-with-a-rather-long-name-seen-on-a-phone.png';

export async function viewerPhoneName({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = createHash('sha256').update(`viewer phone name ${NAME}`).digest('hex');
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a picture with a long name', attachments: [{ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAME }] }];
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
  try {
    const phone = await view(390, 844);
    precondition('at 390x844 the stored picture opens in the viewer under its name', phone.w === 390 && !!phone.at && phone.open && phone.text === NAME && !!phone.name && !!phone.actions, phone);
    check('at 390x844 the viewer\'s name starts 52 in, is wider than 150, cut short, and ends left of the three buttons',
      !!phone.name && Math.abs(phone.name.left - 52) <= 1 && phone.name.width > 150 && phone.cut && phone.name.right <= phone.actions.left, phone);
    await key('Escape');

    const wide = await view(1040, 760);
    precondition('at 1040x760 the stored picture opens in the viewer under its name', wide.w === 1040 && !!wide.at && wide.open && wide.text === NAME && !!wide.name && !!wide.viewer, wide);
    check('control: at 1040x760 the name starts 52 into the viewer, whole and clear of the buttons',
      !!wide.name && !!wide.viewer && !!wide.actions && Math.abs(wide.name.left - wide.viewer.left - 52) <= 1 && !wide.cut && wide.name.right <= wide.actions.left, wide);
    await key('Escape');
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
