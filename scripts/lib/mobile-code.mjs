// Get mobile draws a real QR code of the page's own address (overlays/GetMobile.tsx, qr.ts): on the
// live page, account menu > Get Grok Bot for mobile shows an SVG code whose modules (read back from
// its path) hold three finder squares with their light separators, timing rows of alternating
// modules, and format bits that are a valid BCH word at level M, written the same in both copies;
// the line says 'Scan with your camera to open BarkBot'; Copy link writes location.origin and says
// Copied; on localhost a quiet line says the address opens on this computer only.
// Control: the get-mobile gate scene (no address) keeps the plain frame, its line and Open App Store.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside Save as Markdown).
const DIALOG = '.overlay [role=dialog].mobile';

export async function mobileCode({ check, precondition, ev, open, base, until }) {
  const look = () => ev((dlg) => {
    const d = document.querySelector(dlg);
    if (!d) return null;
    const svg = d.querySelector('.mobile-code svg');
    return {
      svg: svg ? { box: svg.getAttribute('viewBox'), path: svg.querySelector('path')?.getAttribute('d') ?? '' } : null,
      line: d.querySelector('.mobile-body p')?.textContent.trim() ?? null,
      note: d.querySelector('.mobile-note')?.textContent.trim() ?? null,
      pills: [...d.querySelectorAll('.mobile-pill')].map((p) => p.textContent.trim()),
      origin: location.origin,
      host: location.hostname,
      copied: window.__copied ?? null,
    };
  }, DIALOG);

  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('button[aria-label^="Open account menu"]')), 30000, 'the account menu button').catch(() => {});
  await ev(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } } });
    document.querySelector('button[aria-label^="Open account menu"]')?.click();
  });
  await until(() => ev(() => !!document.querySelector('.overlay[data-overlay="account-menu"] [role=menuitem]')), 3000, 'the account menu').catch(() => {});
  await ev(() => [...document.querySelectorAll('.overlay[data-overlay="account-menu"] [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Get Grok Bot for mobile'))?.click());
  await until(async () => !!(await look())?.svg, 3000, 'the Get mobile code').catch(() => {});
  const got = await look();
  precondition('the live page opens Get mobile from the account menu', !!got, got);

  // The modules, back from the path's 'M<x> <y>h1v1h-1z' squares; the viewBox adds a 4-module quiet zone.
  const n = Number(got?.svg?.box.split(' ')[2]) - 8;
  const dark = new Set([...(got?.svg?.path ?? '').matchAll(/M(\d+) (\d+)h1v1h-1z/g)].map((x) => `${x[1]},${x[2]}`));
  const at = (x, y) => dark.has(`${x},${y}`);
  const v = (n - 17) / 4;
  const finder = (ox, oy) => {
    for (let y = -1; y <= 7; y++) for (let x = -1; x <= 7; x++) {
      const X = ox + x, Y = oy + y;
      if (X < 0 || Y < 0 || X >= n || Y >= n) continue;
      const d = Math.max(Math.abs(x - 3), Math.abs(y - 3));
      if (at(X, Y) !== (d !== 2 && d !== 4)) return false;
    }
    return true;
  };
  const finders = n > 0 ? [finder(0, 0), finder(n - 7, 0), finder(0, n - 7)] : [];
  let timing = n > 16;
  for (let i = 8; i < n - 8; i++) if (at(i, 6) !== (i % 2 === 0) || at(6, i) !== (i % 2 === 0)) timing = false;
  const word = (cells) => cells.reduce((f, [x, y], i) => f | ((at(x, y) ? 1 : 0) << i), 0);
  const first = [0, 1, 2, 3, 4, 5, 7, 8].map((y) => [8, y]).concat([[7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]]);
  const second = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [n - 1 - i, 8]).concat([8, 9, 10, 11, 12, 13, 14].map((i) => [8, n - 15 + i]));
  const f = word(first) ^ 0x5412;
  let r = f >> 10;
  for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
  const format = { bits: f, valid: ((f >> 10) << 10 | r) === f, levelM: f >> 13 === 0, same: word(second) === word(first), dark: at(8, n - 8) };
  check('on the live page the Get mobile dialog draws a QR code: version 1-10, three finder squares with light separators, alternating timing rows, format bits a valid BCH word at level M in both copies',
    Number.isInteger(v) && v >= 1 && v <= 10 && finders.length === 3 && finders.every(Boolean) && timing && format.valid && format.levelM && format.same && format.dark,
    { n, v, modules: dark.size, finders, timing, format });

  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(got?.host ?? '');
  check(`Get mobile says 'Scan with your camera to open BarkBot', offers Copy link, and its note ${local ? 'says the address opens on this computer only (localhost)' : 'is the plain one'}`,
    got?.line === 'Scan with your camera to open BarkBot' && JSON.stringify(got?.pills) === '["Copy link","Done"]' && got?.note === (local ? 'This address opens on this computer only' : 'Works on iPhone and Android'), got);

  await ev((dlg) => [...document.querySelectorAll(`${dlg} .mobile-pill`)].find((p) => p.textContent.trim() === 'Copy link')?.click(), DIALOG);
  await until(async () => (await look())?.note === 'Copied', 3000, 'the Copied line').catch(() => {});
  const copied = await look();
  check("Copy link writes the page's origin to the clipboard and the note says Copied",
    JSON.stringify(copied?.copied) === JSON.stringify([copied?.origin]) && copied?.note === 'Copied', copied);

  // Control: the gate scene passes no address, so the frame stays plain.
  await open(`${base}/gate/oracle-get-mobile`);
  await until(async () => !!(await look()), 15000, 'the get-mobile scene').catch(() => {});
  const plain = await look();
  check("control: the get-mobile gate scene keeps the plain frame (no code), 'Scan with your camera to get the app' and Open App Store",
    !!plain && !plain.svg && plain.line === 'Scan with your camera to get the app' && JSON.stringify(plain.pills) === '["Open App Store","Done"]', plain);
}
