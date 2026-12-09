// A fleet frame for a session that is not ours still moves the page's cursor (server/fleet.ts).
// Before, the whole frame, id and all, was dropped, so a reconnect resumed after our last frame and
// Barkpark replayed every foreign frame since. Now it goes out as one `id:` line with no data: the
// page's Last-Event-ID moves and nothing is dispatched. Control: our own next frame still arrives.
import { fleetSnapshotRows } from './fleet-frames.mjs';

export async function fleetCursor({ check, precondition, base, stub, session }) {
  const STRANGER = '00000000-0000-4000-8000-000000000177';
  const mine = stub.sessions.find((x) => x.id === session);
  precondition('our own conversation is in the stand-in fleet (fleet cursor)', !!mine, { session });
  const f0 = stub.fleet; stub.fleet = 'idle';
  const ac = new AbortController(); let text = '', at = 0;
  try {
    const r = await fetch(`${base}/api/chat/events`, { signal: ac.signal });
    const rd = r.body.getReader();
    const readUntil = async (done, ms) => {
      const end = Date.now() + ms;
      while (!done() && Date.now() < end) {
        const x = await Promise.race([rd.read(), new Promise((ok) => setTimeout(() => ok({ late: true }), end - Date.now()))]);
        if (x.late || x.done) break;
        text += Buffer.from(x.value).toString();
      }
    };
    await readUntil(() => fleetSnapshotRows(text) !== null, 8000);
    at = text.length;
    const send = (s) => stub.fleets.forEach((res) => res.write(s));
    send(`id: 1:77\nevent: state\ndata: ${JSON.stringify({ session_id: STRANGER, agent_state: 'working', ts: null, title: null })}\n\n`);
    send(`id: 1:78\nevent: state\ndata: ${JSON.stringify({ session_id: session, agent_state: 'idle', ts: null, title: null })}\n\n`);
    await readUntil(() => text.includes('1:78'), 8000);
  } catch (e) { text += `\n[read failed: ${e}]`; } finally { ac.abort(); stub.fleet = f0; }
  const got = text.slice(at);
  check("a state frame with id 1:77 for a session that is not ours reaches the page's fleet stream as an id-only block, never as an event: state, and our own next frame still arrives",
    /(^|\n)id: 1:77\n\n/.test(got) && !/1:77\nevent/.test(got) && !got.includes(STRANGER)
      && /id: 1:78\nevent: state\ndata: \{"session_id":"[^"]+","agent_state":"idle"\}\n\n/.test(got),
    { got: got.slice(0, 400) });
}
