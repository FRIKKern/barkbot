// bp() uses Bad Gateway for a gateway's HTTP 200 HTML page and keeps the status and reason on HTTP errors.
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
  for (const [status, message] of [[502, 'Bad Gateway'], [504, 'Gateway Timeout'], [404, 'Not Found'], [200, 'Bad Gateway']]) {
    stub.htmlShow.set(session, status);
    const got = await read();
    stub.htmlShow.delete(session);
    check(`a gateway's HTML ${status} page throws '${message}'`, got.threw === message, { got });
  }
  const after = await read();
  check('after the pages, the same read answers a line again', typeof after.line === 'string', { after });
}
