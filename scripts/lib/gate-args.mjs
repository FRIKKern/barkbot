// The gates' arguments (scripts/gate.mjs, scripts/gate-b.mjs), read strictly before anything starts.
// A loose read took whatever followed a flag: --only last ran every state and rewrote every record,
// --only --ci dropped --ci, --dump --ci wrote a file named --ci, and a typo like --cii ran a writing run.
// Now an unknown argument, a flag given twice, a value flag with no value (the end, or another --flag
// next) and a number flag whose value is not a whole number each exit 2 with the gate's usage line.
//   gateArgs(argv, { name, flags: ['ci'], values: ['only'], numbers: ['port'] }) -> { has(k), opt(k) }
export function gateArgs(argv, { name, flags = [], values = [], numbers = [] }) {
  const kind = new Map([...flags.map((k) => [k, 'flag']), ...values.map((k) => [k, 'value']), ...numbers.map((k) => [k, 'number'])]);
  const usage = `usage: ${name} ${[...kind].map(([k, t]) => `[--${k}${t === 'flag' ? '' : t === 'number' ? ' <n>' : ' <x>'}]`).join(' ')}`;
  const got = new Map(), bad = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], k = a.startsWith('--') ? a.slice(2) : null, t = k === null ? undefined : kind.get(k);
    if (!t) { bad.push(`unknown argument ${JSON.stringify(a)}`); continue; }
    if (got.has(k)) bad.push(`--${k} given twice`);
    if (t === 'flag') { got.set(k, true); continue; }
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) { bad.push(`--${k} needs a value`); continue; }
    i++;
    if (t === 'number' && !/^\d+$/.test(v)) bad.push(`--${k} takes a whole number, not ${JSON.stringify(v)}`);
    got.set(k, v);
  }
  if (bad.length) { console.error(`${name.replace(/^node scripts\//, '')}: ${bad.join('; ')}\n${usage}`); process.exit(2); }
  return { has: (k) => got.get(k) === true, opt: (k) => (typeof got.get(k) === 'string' ? got.get(k) : null) };
}
