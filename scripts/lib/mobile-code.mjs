// Get mobile draws a real code (app/src/components/overlays/GetMobile.tsx, qr.ts): on the live page
// (/) account menu > Get Grok Bot for mobile shows a QR code of the page's own origin and Copy link
// copies it. Read back from the drawn path, the code has its three finder squares (7 x 7, a light
// ring inside, a 3 x 3 core, light separators), timing rows of alternating modules on row and
// column 6, and both copies of its format bits are one valid BCH(15,5) word of level M.
// Control: the get-mobile gate scene gives no address and keeps the plain frame and its pill.
// The centre of the first visible element matching sel whose label or text starts with name (null: none).
const centre = ([sel, name]) => {
  const e = [...document.querySelectorAll(sel)].find((x) => x.checkVisibility() && (x.getAttribute('aria-label') ?? x.textContent).trim().startsWith(name));
  if (!e) return null;
  const r = e.getBoundingClientRect();
  return [r.x + r.width / 2, r.y + r.height / 2];
};

// The modules, from the svg's one path of runs ("M x y h len v1 h-len z" a run).
function modules(read) {
  const n = read.n;
  const m = Array.from({ length: n }, () => Array(n).fill(false));
  for (const [, x, y, len] of read.d.matchAll(/M(\d+) (\d+)h(\d+)/g)) for (let i = 0; i < +len; i++) m[+y][+x + i] = true;
  return m;
}
const finder = (m, x0, y0) => {
  for (let dy = -1; dy <= 7; dy++) for (let dx = -1; dx <= 7; dx++) {
    const x = x0 + dx, y = y0 + dy;
    if (x < 0 || y < 0 || x >= m.length || y >= m.length) continue;
    const d = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
    if (m[y][x] !== (d !== 2 && d !== 4)) return false;
  }
  return true;
};
const timing = (m) => { for (let i = 8; i < m.length - 8; i++) if (m[6][i] !== (i % 2 === 0) || m[i][6] !== (i % 2 === 0)) return false; return true; };
// Both copies of the format bits, as numbers (bit 0 first), and whether they make one BCH word of level M.
function format(m) {
  const n = m.length, b = (x, y) => (m[y][x] ? 1 : 0);
  const one = [0, 1, 2, 3, 4, 5, 7, 8].map((y) => b(8, y)).concat([7, 5, 4, 3, 2, 1, 0].map((x) => b(x, 8)));
  const two = Array.from({ length: 8 }, (_, i) => b(n - 1 - i, 8)).concat(Array.from({ length: 7 }, (_, i) => b(8, n - 7 + i)));
  const num = (a) => a.reduce((s, v, i) => s | (v << i), 0);
  const raw = num(one) ^ 0x5412, data = raw >>> 10;
  let r = data;
  for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
  return { one: num(one), two: num(two), level: data >>> 3, bch: ((data << 10) | r) === raw, dark: b(8, n - 8) === 1 };
}

export async function mobileCode({ check, precondition, ev, open, base, until, click }) {
  const press = async (sel, name) => {
    const c = await ev(centre, [sel, name]);
    if (c) await click(...c);
    return !!c;
  };
  const read = () => ev(() => {
    const d = document.querySelector('.mobile');
    const svg = d?.querySelector('.mobile-code svg');
    return { up: !!d, n: Number(svg?.getAttribute('data-modules') ?? 0), d: svg?.querySelector('path')?.getAttribute('d') ?? '',
      line: d?.querySelector('.mobile-body p')?.textContent, note: d?.querySelector('.mobile-note')?.textContent,
      pills: d ? [...d.querySelectorAll('.mobile-pill')].map((p) => p.textContent) : [], origin: location.origin };
  });

  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('button[aria-label^="Open account menu"]')), 30000, 'the account menu button').catch(() => {});
  await press('button', 'Open account menu');
  await until(async () => !!(await ev(centre, ['[role=menuitem]', 'Get Grok Bot for mobile'])), 5000, 'the account menu').catch(() => {});
  await press('[role=menuitem]', 'Get Grok Bot for mobile');
  await until(async () => (await read()).n > 0, 5000, 'the Get mobile code').catch(() => {});
  const live = await read();
  precondition('the live page opens Get mobile from the account menu', live.up, { live });
  const m = live.n ? modules(live) : [];
  const n = m.length;
  const f = n ? format(m) : {};
  check('on the live page the Get mobile code is a QR symbol of a version 1-10 size (21-57 modules, 4v + 17)', n >= 21 && n <= 57 && (n - 17) % 4 === 0, { n });
  check('its three finder squares stand at three corners', n > 0 && finder(m, 0, 0) && finder(m, n - 7, 0) && finder(m, 0, n - 7), { n });
  check('its timing rows (row and column 6) alternate dark and light', n > 0 && timing(m), { n });
  check('its format bits are a valid BCH word of level M, the same in both copies, with the dark module', n > 0 && f.bch && f.level === 0 && f.one === f.two && f.dark, { f });
  check("the line under it reads 'Scan with your camera to open BarkBot', the pill Copy link", live.line === 'Scan with your camera to open BarkBot' && live.pills[0] === 'Copy link', { live });
  check('on localhost a quiet line says the address only works on this computer', live.note === 'This address only works on this computer' || !/^https?:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(live.origin), { live });

  await ev(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); } } });
  });
  await press('.mobile-pill', 'Copy link');
  await until(async () => (await read()).note === 'Copied', 3000, 'Copied').catch(() => {});
  const copied = await ev(() => window.__copied);
  const after = await read();
  check("Copy link writes the page's origin to a stub clipboard and the line reads Copied", JSON.stringify(copied) === JSON.stringify([after.origin]) && after.note === 'Copied', { copied, after });

  await open(`${base}/gate/oracle-get-mobile`);
  await until(async () => (await read()).up, 15000, 'the get-mobile scene').catch(() => {});
  const gate = await read();
  const plain = await ev(() => { const c = document.querySelector('.mobile .mobile-code'); return c ? c.children.length : -1; });
  precondition('the get-mobile gate scene shows the dialog', gate.up, { gate });
  check('control: the get-mobile overlay scene keeps the plain frame, its line and Open App Store', plain === 0 && gate.line === 'Scan with your camera to get the app' && gate.pills[0] === 'Open App Store', { gate, plain });
}
