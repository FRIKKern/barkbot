// Every open fleet stream shares one read of the bots (server/fleet.ts keeps one ourSessions judge
// for the whole server). Before, each stream made its own judge, so each tab's fleet connect, and
// each reconnect, read the computers and every bot record again on its first frame. Now two streams
// opened together read the bot list once between them, and a third opened 2 s later reads it not
// at all. Run with the judge stale (no fleet frame judged for 10 s): it waits that out first.
import { fleetSnapshotRows } from './fleet-frames.mjs';

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

export async function fleetOneRead({ check, precondition, base, stub, session }) {
  const mine = stub.sessions.find((x) => x.id === session);
  precondition('our own conversation is in the stand-in fleet (one read)', !!mine, { session });
  const f0 = stub.fleet; stub.fleet = 'idle';
  const acs = [];
  const open = async () => {
    const ac = new AbortController(); acs.push(ac);
    const r = await fetch(`${base}/api/chat/events`, { signal: ac.signal });
    const rd = r.body.getReader(); let text = '';
    const end = Date.now() + 8000;
    while (fleetSnapshotRows(text) === null && Date.now() < end) {
      const x = await Promise.race([rd.read(), pause(end - Date.now()).then(() => ({ late: true }))]);
      if (x.late || x.done) break;
      text += Buffer.from(x.value).toString();
    }
    return text;
  };
  const listReads = (from) => stub.readKeys.slice(from).filter((k) => k === 'barkbot.bots').length;
  let two = -1, third = -1, texts = [];
  try {
    await pause(10500);
    const r0 = stub.readKeys.length;
    texts = await Promise.all([open(), open()]);
    two = listReads(r0);
    await pause(2000);
    const r1 = stub.readKeys.length;
    texts.push(await open());
    third = listReads(r1);
  } catch (e) { texts.push(`[read failed: ${e}]`); } finally { acs.forEach((ac) => ac.abort()); stub.fleet = f0; }
  // Each stream's snapshot names our conversation, so each one was judged (no skip-pass).
  const judged = texts.length === 3 && texts.every((t) => fleetSnapshotRows(t)?.some((row) => row.session_id === session));
  check('two fleet streams opened together make one read of the bot list between them, and a third opened 2 s later makes none', judged && two === 1 && third === 0, { two, third, judged, texts: texts.map((t) => t.slice(0, 200)) });
}
