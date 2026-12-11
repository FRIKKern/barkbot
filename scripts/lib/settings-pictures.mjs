// Settings' General page draws a plain square wherever oracle-settings (Grok Bot 1.3.0) draws a
// picture, and the promo's copy as placeholder words of its captured length, on the scene
// /gate/oracle-settings (Settings.tsx GeneralPage; O2: no picture, no copy of the oracle's):
// - the promo's frame (div 371, 250 x 127) paints nothing itself and cuts one square at its art's box,
//   15.6 left of and 111.8 above it, 348.5 x 249 (img 372);
// - four squares on it, one in each 32 slot (row 51 in and 48 down, 7 apart), at the logos' boxes
//   (img 375, 377, 382, 386);
// - a 43 square 0.5 inside the profile photo's 44 disc (img 398);
// - the copy under the promo's title: 154 placeholder characters in 340 x 54, 4 under the title (p 368).
// Control: the promo's title keeps its own words (no placeholder), and Get started and Copy email
// address hold no square.
const PROMO = [-15.6, -111.8, 348.5, 249];
const LOGOS = [[4, 2.7, 23.5, 26.7], [0, 0, 32, 32], [2.7, 2.7, 26.7, 26.7], [0, 0, 32, 32]];
const SLOTS = [[51, 48], [90, 48], [129, 48], [168, 48]];
const PHOTO = [0.5, 0.5, 43, 43];
const DIALOG = '.overlay [role=dialog][aria-label="Grok Bot settings"]';

export async function settingsPictures({ check, precondition, ev, open, base, until }) {
  const look = () => ev((d) => {
    const s = document.querySelector(d);
    const box = (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
    const rel = (e, of) => { const a = box(e), b = box(of); return [a[0] - b[0], a[1] - b[1], a[2], a[3]]; };
    const painted = (e) => !/^rgba\(.*,\s*0\)$|^transparent$/.test(getComputedStyle(e).backgroundColor);
    const frame = s?.querySelector('.set-promo-art');
    const slots = frame ? [...frame.querySelectorAll('.set-promo-logos > span')] : [];
    const disc = s?.querySelector('button[aria-label="Change profile photo"] .set-avatar');
    const copy = s?.querySelector('.set-promo-copy');
    const title = copy?.previousElementSibling;
    const cta = s?.querySelector('.set-cta');
    const copyEmail = s?.querySelector('button[aria-label="Copy email address"]');
    return {
      current: s?.querySelector('nav[aria-label="Settings sections"] [aria-current=page]')?.textContent.trim() ?? null,
      frame: frame ? {
        box: box(frame), paints: painted(frame), cuts: getComputedStyle(frame).overflow === 'hidden',
        arts: [...frame.children].filter((k) => k.classList.contains('ca-art')).map((a) => ({ at: rel(a, frame), paints: painted(a) })),
      } : null,
      slots: slots.map((slot) => ({ at: rel(slot, frame), arts: [...slot.querySelectorAll('.ca-art')].map((a) => ({ at: rel(a, slot), paints: painted(a) })) })),
      photo: disc ? [...disc.querySelectorAll('.ca-art')].map((a) => ({ at: rel(a, disc), paints: painted(a) })) : null,
      copy: copy ? { box: box(copy), length: copy.textContent.length, placeholder: copy.hasAttribute('data-barkbot-placeholder'), bars: copy.querySelectorAll('.ph').length } : null,
      title: title ? { box: box(title), text: title.textContent, placeholder: title.hasAttribute('data-barkbot-placeholder') } : null,
      controls: { cta: cta ? cta.querySelectorAll('.ca-art').length : null, copyEmail: copyEmail ? copyEmail.querySelectorAll('.ca-art').length : null },
    };
  }, DIALOG);
  await open(`${base}/gate/oracle-settings`);
  await until(async () => (await look()).current === 'General', 15000, 'Settings on General').catch(() => {});
  const l = await look();
  precondition('the Settings scene is open on General with the promo, its copy, its title and the profile photo', l.current === 'General' && !!l.frame && !!l.copy && !!l.title && !!l.photo, l);

  const near = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= 0.5);
  check('the promo\'s frame paints nothing itself and cuts one painted square at its art\'s box (348.5 x 249, 15.6 left and 111.8 above)',
    !l.frame.paints && l.frame.cuts && l.frame.arts.length === 1 && l.frame.arts[0].paints && near(l.frame.arts[0].at, PROMO), l.frame);
  check('four 32 slots on the promo (51 in, 48 down, 7 apart), each with one painted square at its logo\'s box',
    l.slots.length === 4 && l.slots.every((s, i) => near(s.at.slice(0, 2), SLOTS[i]) && s.arts.length === 1 && s.arts[0].paints && near(s.arts[0].at, LOGOS[i])), l.slots);
  check('the profile photo\'s disc holds one painted 43 square 0.5 inside it', l.photo.length === 1 && l.photo[0].paints && near(l.photo[0].at, PHOTO), l.photo);
  check('the promo\'s copy is 154 placeholder characters in 340 x 54, 4 under its title',
    l.copy.length === 154 && l.copy.placeholder && l.copy.bars === 0 && near(l.copy.box.slice(2), [340, 54]) && Math.abs(l.copy.box[1] - (l.title.box[1] + l.title.box[3] + 4)) <= 0.5, { copy: l.copy, title: l.title });
  check('control: the promo\'s title keeps its own words, no placeholder', l.title.text === 'Unlock the ultimate AI subscription' && !l.title.placeholder, l.title);
  check('control: Get started and Copy email address hold no square', l.controls.cta === 0 && l.controls.copyEmail === 0, l.controls);
}
