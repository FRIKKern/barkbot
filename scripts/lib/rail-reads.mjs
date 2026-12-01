// A page load with many bots reads their records a few at a time (bots.ts readBots, READ_POOL 8),
// so 50 bots no longer send 50 record reads to Barkpark in one burst that can draw a 429 and the
// "Some of your bots could not be read" line. Before, every record read went out at once.
// The stand-in holds every read `readDelay` ms. A record read starts only when an earlier one has
// answered, so with 8 at a time no 140 ms span sees more than 8 record reads arrive; at once, all
// 40 arrive inside one. Sampled from the stand-in's read keys while the page loads.
// `load(ids)` lists `ids` and loads the live page; `names(i)` is the ith listed bot's tile label.
export async function railReads({ check, precondition, wait, until, live, stub, ids, names, load }) {
  const N = 40, HOLD = 150, SPAN = 140;
  const recordReads = () => stub.readKeys.filter((k) => k.startsWith('barkbot.bot.')).length;
  const samples = [];
  let timer = null;
  try {
    const r0 = recordReads(), t0 = Date.now();
    stub.readDelay = HOLD;
    timer = setInterval(() => samples.push({ t: Date.now() - t0, n: recordReads() - r0 }), 5);
    const loading = load(ids.slice(0, N));
    await until(() => recordReads() - r0 >= N, 10000, `${N} record reads`).catch(() => {});
    const lastAt = samples.find((s) => s.n >= N)?.t ?? Date.now() - t0;
    await loading;
    clearInterval(timer); timer = null;
    stub.readDelay = 0;
    let most = 0;
    for (const a of samples) for (const b of samples) if (b.t > a.t && b.t - a.t <= SPAN) most = Math.max(most, b.n - a.n);
    const ending = samples.at(-1)?.n ?? 0;
    const want = ids.slice(0, N).map((_, i) => names(i));
    const shown = async () => (await live()).tiles.filter((t) => want.includes(t));
    await until(async () => (await shown()).length >= N, 10000, `${N} tiles`).catch(() => {});
    const tiles = await shown();
    precondition(`the stand-in saw the ${N} record reads of one load`, ending >= N && samples.length > 20, { ending, samples: samples.length });
    check(`with ${N} listed bots and every read held ${HOLD} ms, no more than 8 record reads are in flight at once, all ${N} tiles show in rail order, and the load ends within 3 s`,
      most <= 8 && JSON.stringify(tiles) === JSON.stringify(want) && lastAt + HOLD <= 3000,
      { most, lastAt, tiles, want });
  } finally {
    if (timer) clearInterval(timer);
    stub.readDelay = 0;
  }
}
