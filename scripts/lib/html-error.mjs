// bp() reports a gateway's HTML page as Bad Gateway and preserves the status on HTTP failures.
// The stand-in's open conversation is already proven to be ours, so stub.htmlShow answers the
// preview's own row read as HTML.
export async function htmlError({ check, precondition, ev, stub, session }) {
  const read = () => ev(async (id) => { const m = await import('/src/chat/previews.ts'); try { return { line: (await m.lastMessage({ data: { id } })).line }; } catch (e) { return { threw: String(e?.message ?? e) }; } }, session);
  const ctl = await read();
  precondition('control: a hover preview read of our own conversation answers a line when the stand-in answers', typeof ctl.line === 'string', { ctl });
  // A Barkpark JSON refusal passes its message through to the caller.
  stub.failShow.set(session, 502);
  const own = await read();
  stub.failShow.delete(session);
  check('control: a JSON 502 from Barkpark throws its own message', own.threw === 'the stand-in fails this read', { own });
  for (const status of [502, 504, 404, 200]) {
    stub.htmlShow.set(session, status);
    const got = await read();
    stub.htmlShow.delete(session);
    check(`a gateway's HTML ${status} page throws 'Bad Gateway'`, got.threw === 'Bad Gateway', { got });
  }
  const after = await read();
  check('after the pages, the same read answers a line again', typeof after.line === 'string', { after });
}
