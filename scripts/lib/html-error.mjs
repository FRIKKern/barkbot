// bp() uses Bad Gateway for a gateway's HTTP 200 HTML page and keeps the status and reason on HTTP errors.
// The stand-in answers the preview's row read as HTML while the ownership check reads metadata.
export async function htmlError({ check, precondition, ev, stub, session }) {
  const read = () => ev(async (id) => { const m = await import('/src/chat/previews.ts'); try { return { line: (await m.lastMessage({ data: { id } })).line }; } catch (e) { return { threw: String(e?.message ?? e) }; } }, session);
  const ctl = await read();
  precondition('control: a hover preview read of our own conversation answers a line when the stand-in answers', typeof ctl.line === 'string', { ctl });
  // A Barkpark JSON refusal passes its message through to the caller.
  const rows = `rows:${session}`;
  stub.failShow.set(rows, 502);
  const own = await read();
  stub.failShow.delete(rows);
  check('control: a JSON 502 from Barkpark throws its own message', own.threw === 'the stand-in fails this read', { own });
  for (const [status, message] of [[502, 'Bad Gateway'], [504, 'Gateway Timeout'], [404, 'Not Found'], [200, 'Bad Gateway']]) {
    stub.htmlShow.set(rows, status);
    const got = await read();
    stub.htmlShow.delete(rows);
    check(`a gateway's HTML ${status} page throws '${message}'`, got.threw === message, { got });
  }
  const after = await read();
  check('after the pages, the same read answers a line again', typeof after.line === 'string', { after });
}
