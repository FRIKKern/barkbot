// Get Grok Bot for mobile draws a plain square wherever oracle-get-mobile (Grok Bot 1.3.0) draws a
// picture, on the scene /gate/oracle-get-mobile (overlays/GetMobile.tsx; O2: no picture of the oracle's):
// - the app's mark: one painted 50 square 135 in and 24 down the body (span 333, svg 336), in its top padding;
// - the QR code: one painted 200 square 12 inside the 224 white frame (svg 339 in div 338), no svg.
// Control: the title and the two pills hold no square, and the dialog holds just those two.
const MARK = [135, 24, 50, 50];
const CODE = [12, 12, 200, 200];
const DIALOG = '.overlay [role=dialog].mobile';

export async function mobilePictures({ check, precondition, ev, open, base, until }) {
  const look = () => ev((d) => {
    const s = document.querySelector(d);
    if (!s) return null;
    const box = (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
    const rel = (e, of) => { const a = box(e), b = box(of); return [a[0] - b[0], a[1] - b[1], a[2], a[3]]; };
    const painted = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      && !/^rgba\(.*,\s*0\)$|^transparent$/.test(getComputedStyle(e).backgroundColor);
    const body = s.querySelector('.mobile-body');
    const frame = s.querySelector('.mobile-code');
    const arts = (el) => (el ? [...el.children].filter((k) => k.classList.contains('ca-art')) : []);
    return {
      body: body ? arts(body).map((a) => ({ at: rel(a, body), paints: painted(a) })) : null,
      frame: frame ? { svg: !!frame.querySelector('svg'), arts: arts(frame).map((a) => ({ at: rel(a, frame), paints: painted(a) })) } : null,
      all: s.querySelectorAll('.ca-art').length,
      controls: { title: s.querySelector('.mobile-body h2')?.querySelectorAll('.ca-art').length ?? null, pills: [...s.querySelectorAll('.mobile-pill')].map((p) => p.querySelectorAll('.ca-art').length) },
    };
  }, DIALOG);
  await open(`${base}/gate/oracle-get-mobile`);
  await until(async () => !!(await look())?.frame, 15000, 'the get-mobile scene').catch(() => {});
  const l = await look();
  precondition('the get-mobile scene is open with its body and the code\'s frame', !!l && !!l.body && !!l.frame, l);

  const near = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= 0.5);
  check('the body draws one painted 50 square at the app\'s mark (135 in, 24 down)', l.body.length === 1 && l.body[0].paints && near(l.body[0].at, MARK), l.body);
  check('the white frame holds one painted 200 square 12 inside it, and no code (svg)', !l.frame.svg && l.frame.arts.length === 1 && l.frame.arts[0].paints && near(l.frame.arts[0].at, CODE), l.frame);
  check('control: the title and the two pills hold no square, and the dialog holds just the two', l.controls.title === 0 && l.controls.pills.length === 2 && l.controls.pills.every((n) => n === 0) && l.all === 2, l);
}
