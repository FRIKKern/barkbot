// A Barkpark that cannot be reached is named in one plain line (app/src/server/barkpark.ts bp):
// a connection that fails before any answer threw undici's bare 'fetch failed', which reached the
// page as a new conversation's line, an upload's refusal and the hover preview's warning. Now it
// reads 'Barkpark could not be reached (<cause code>)'. Run inside the stand-in's open conversation
// (behaviour.mjs, beside fnShapes): `session` is our own, so a first read proves it and the held
// read is the preview's own row read, which the stand-in drops by destroying its socket.
export async function unreachableLine({ check, precondition, ev, stub, session }) {
  const read = () => ev(async (id) => { const m = await import('/src/chat/previews.ts'); try { return { line: (await m.lastMessage({ data: { id } })).line }; } catch (e) { return { threw: String(e?.message ?? e) }; } }, session);
  const ctl = await read();
  precondition('control: a hover preview read of our own conversation answers a line when the stand-in answers', typeof ctl.line === 'string', { ctl });
  const held0 = stub.heldShows.length;
  stub.holdShow.add(session);
  const pending = read();
  const t0 = Date.now();
  while (stub.heldShows.length === held0 && Date.now() - t0 < 5000) await new Promise((r) => setTimeout(r, 50));
  const caught = stub.heldShows.length > held0;
  stub.holdShow.delete(session);
  stub.heldShows.splice(0).forEach((r) => r.destroy());
  const got = await pending;
  check('a hover preview read whose socket the stand-in drops throws a line saying Barkpark could not be reached, never fetch failed',
    caught && /^Barkpark could not be reached \([A-Z_]+\)$/.test(got.threw ?? '') && !/fetch failed|terminated/.test(got.threw ?? ''), { caught, got });
}
