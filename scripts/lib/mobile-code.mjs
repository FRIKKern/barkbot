// Get mobile on the live page draws a real code of the page's own address (GetMobile.tsx, qr.ts), read
// off the SVG as a scanner would: three finder squares, timing rows, and format bits that are a valid
// BCH(15,5) word at level M in both copies. Copy link writes location.origin and says Copied.
// Control: the gate's get-mobile scene keeps the plain white frame. The live page against the stand-in.
const bch = (data) => {
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) & 0x7fff;
};
const press = (ev, click) => async (sel) => {
  const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
  if (at) await click(...at);
  return !!at;
};

export async function mobileCode({ check, precondition, ev, open, base, click, until, wait }) {
  const clickOn = press(ev, click);
  const read = () => ev(() => {
    const d = document.querySelector('.overlay[data-overlay="get-mobile"] [role=dialog]');
    return d && {
      svg: !!d.querySelector('.mobile-code svg'),
      path: d.querySelector('.mobile-code svg path')?.getAttribute('d') ?? null,
      label: d.querySelector('.mobile-code')?.getAttribute('aria-label') ?? null,
      line: d.querySelector('.mobile-body p')?.textContent ?? null,
      note: d.querySelector('.mobile-note')?.textContent ?? null,
      pills: [...d.querySelectorAll('.mobile-pill')].map((b) => b.textContent.trim()),
      origin: location.origin,
      local: ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname),
      copied: window.__copied ?? null,
    };
  });

  // Control: the gate scene holds the dialog open with no address.
  await open(`${base}/gate/oracle-get-mobile`);
  await until(async () => !!(await read()), 15000, 'the gate get-mobile dialog').catch(() => {});
  const gate = await read();
  check('control: the get-mobile overlay scene keeps the plain white frame (no code), "Scan with your camera to get the app" and Open App Store',
    !!gate && !gate.svg && gate.line === 'Scan with your camera to get the app' && gate.pills[0] === 'Open App Store', gate);

  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('button[aria-label^="Open account menu"]')), 30000, 'the live page').catch(() => {});
  await wait(300);
  await clickOn('button[aria-label^="Open account menu"]');
  await until(() => ev(() => !!document.querySelector('.overlay [role=menuitem]')), 5000, 'the account menu').catch(() => {});
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Get ') && r.textContent.includes('for mobile'))?.setAttribute('data-test-mobile', ''));
  const row = await clickOn('.overlay [data-test-mobile]');
  await until(async () => !!(await read())?.path, 5000, 'the code').catch(() => {});
  const s = await read();
  precondition('the live page opened Get mobile from the account menu', row && !!s, { row, s });

  // The drawn modules: one "Mx yh1v1h-1z" square per dark module.
  const on = new Set();
  let n = 0;
  for (const m of (s?.path ?? '').matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    on.add(`${m[1]},${m[2]}`), (n = Math.max(n, +m[1] + 1, +m[2] + 1));
  }
  const at = (x, y) => on.has(`${x},${y}`);
  const version = (n - 17) / 4;
  // A finder and its light separator: dark where its distance from the centre is 0, 1 or 3.
  const finder = (ox, oy) => [...Array(81).keys()].every((k) => {
    const x = (k % 9) - 1, y = Math.floor(k / 9) - 1, gx = ox + x, gy = oy + y, d = Math.max(Math.abs(x - 3), Math.abs(y - 3));
    return gx < 0 || gy < 0 || gx >= n || gy >= n || at(gx, gy) === (d !== 2 && d !== 4);
  });
  let timing = n > 16;
  for (let i = 8; i < n - 8; i++) if (at(i, 6) !== (i % 2 === 0) || at(6, i) !== (i % 2 === 0)) timing = false;
  // Format bits, bit 0 first: the copy round the top-left finder, and the split one by the other two.
  let a = 0, b = 0;
  const first = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  first.forEach(([x, y], i) => { if (at(x, y)) a |= 1 << i; });
  for (let i = 0; i < 8; i++) if (at(n - 1 - i, 8)) b |= 1 << i;
  for (let i = 8; i < 15; i++) if (at(8, n - 15 + i)) b |= 1 << i;
  const word = a ^ 0x5412;
  const fmt = { version, size: n, a, b, level: word >>> 13, mask: (word >>> 10) & 7, valid: bch(word >>> 10) === word };
  check('on the live page the Get mobile dialog draws a code of versions 1-10 with three finder squares and their separators, timing rows of alternating modules, and the dark module',
    Number.isInteger(version) && version >= 1 && version <= 10 && finder(0, 0) && finder(n - 7, 0) && finder(0, n - 7) && timing && at(8, n - 8), { fmt, timing });
  check('its format bits are a valid BCH word at level M, the same in both copies', fmt.valid && fmt.level === 0 && a === b, fmt);
  check('the dialog names the page\'s address and reads "Scan with your camera to open BarkBot", with Copy link beside Done; on localhost the note says the address only works on this computer',
    !!s && s.label === `QR code that opens ${s.origin}` && s.line === 'Scan with your camera to open BarkBot' && s.pills[0] === 'Copy link'
      && (s.note === 'This address only works on this computer') === s.local, s);

  // Copy link: a stub clipboard catches what it writes.
  await ev(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } } });
    [...document.querySelectorAll('.overlay .mobile-pill')].find((p) => p.textContent.trim() === 'Copy link')?.setAttribute('data-test-copy', '');
  });
  await clickOn('.overlay [data-test-copy]');
  await until(async () => (await read())?.note === 'Copied', 3000, 'the Copied line').catch(() => {});
  const c = await read();
  check('Copy link writes the page\'s origin to the clipboard and says Copied', c?.copied?.length === 1 && c.copied[0] === c.origin && c.note === 'Copied', c);
}
