// A fleet state frame that changes no bot's state (useFleet.ts). Barkpark sends a frame for every
// session in the workspace, and each one made a new Map of states, so the page holding it drew the
// rail again, parsed every reply again and read the Library again, frame after frame (about one React
// commit per frame). Now a frame that repeats a session's state keeps the same Map: nothing is drawn.
// Commits are counted by a stand-in React DevTools hook put in before the page loads; the rule takes off
// the commits an equal wait with no frames makes (the computer poll, a timer). Control: one frame that
// flips Bea to working still commits, and its tile reads Bea, Working.
const HOOK = `(() => {
  window.__commits = 0;
  let n = 0;
  const hook = {
    renderers: new Map(), supportsFiber: true, isDisabled: false,
    inject: (r) => { hook.renderers.set(++n, r); return n; },
    checkDCE() {}, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {},
    onCommitFiberRoot() { window.__commits++; },
  };
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
})();`;
const REPLIES = 300, FRAMES = 200, GAP = 15;

export async function fleetSameState({ check, precondition, stub, ev, open, base, until, wait, page, live, labels, flip, bot: { name, id, sid }, other: { name: otherName, sid: otherSid } }) {
  const rows0 = stub.rowsBy.get(sid);
  stub.rowsBy.set(sid, Array.from({ length: REPLIES * 2 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: i % 2 ? `Reply ${(i + 1) / 2} of ${REPLIES}, with **some** words and a [link](https://example.com/${i}) to parse.` : `Ask ${i / 2 + 1}` })));
  stub.fleet = 'idle'; stub.stateBy.clear();
  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: HOOK });
  const commits = () => ev(() => window.__commits ?? null);
  const replies = () => ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length);
  const otherTile = async () => (await labels()).find((l) => l.split(', ')[0] === otherName) ?? null;
  const working = (t) => t === `${otherName}, Working`;
  // Commits stop for a second (at most 15 s): the page has drawn what it had.
  const settle = async () => { let last = null, now = await commits(); const end = Date.now() + 15000; while (now !== last && Date.now() < end) { last = now; await wait(1000); now = await commits(); } return now; };
  try {
    await open(`${base}/?bot=${id}`);
    await until(async () => (await live()).header === name && stub.fleets.length > 0 && (await replies()) >= REPLIES && !!(await otherTile()), 30000, `${name}'s ${REPLIES}-reply conversation and ${otherName}'s tile`).catch(() => {});
    const start = await settle();
    const shown = { header: (await live()).header, replies: await replies(), other: await otherTile(), streams: stub.fleets.length, commits: start };
    precondition(`${name}'s page shows ${REPLIES} replies, ${otherName}'s tile idle, a fleet stream, and the stand-in hook counted React's commits`, shown.header === name && shown.replies >= REPLIES && shown.other !== null && !working(shown.other) && shown.streams > 0 && typeof start === 'number' && start > 0, shown);

    // The same wait with no frames: what the page commits on its own.
    const span = FRAMES * GAP + 1000;
    const q0 = await commits(); await wait(span); const quiet = (await commits()) - q0;
    // FRAMES frames, each repeating Bea's state (idle, as the snapshot said), a few ms apart.
    const f0 = await commits();
    for (let i = 0; i < FRAMES; i++) { flip(otherSid, 'idle'); await wait(GAP); }
    await wait(1000);
    const framed = (await commits()) - f0, after = await otherTile();
    check(`with a ${REPLIES}-reply conversation open, ${FRAMES} fleet frames repeating ${otherName}'s state cause at most 2 React commits (about one per frame before)`, framed - quiet <= 2 && !working(after), { framed, quiet, tile: after });

    // Control: a frame that changes Bea's state still commits and reaches its tile.
    const c0 = await settle();
    flip(otherSid, 'working');
    await until(async () => working(await otherTile()), 5000, `${otherName}'s Working`).catch(() => {});
    await wait(300);
    const flipped = { commits: (await commits()) - c0, tile: await otherTile() };
    check(`control: one fleet frame flipping ${otherName} to working commits and its tile reads ${otherName}, Working`, flipped.commits >= 1 && working(flipped.tile), flipped);
  } finally {
    flip(otherSid, 'idle');
    await until(async () => !working(await otherTile()), 5000, `${otherName}'s Working to go`).catch(() => {});
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    if (rows0 === undefined) stub.rowsBy.delete(sid); else stub.rowsBy.set(sid, rows0);
  }
}
