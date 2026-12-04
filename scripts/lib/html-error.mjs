// A gateway's own page is named by its status, never a SyntaxError (app/src/server/barkpark.ts bp):
// bp() parsed every body as JSON before it looked at the status, so a proxy's HTML 502 or 504 (or a
// 404 page) threw "Unexpected token '<'": the status was lost, own-session's hostOf could not see a
// 404 and a create or send judged it as no answer. Now a refusal that is not JSON throws
// BarkparkError(status, 'http_<status>') and an ok answer that is not JSON a plain Error, both saying
// 'Barkpark answered <status> <text>, not JSON'. Run inside the stand-in's open conversation
// (behaviour.mjs, beside unreachableLine): `session` is our own, so a first read proves it and the
// read that meets the page is the preview's own row read, which stub.htmlShow answers as HTML.
const PARSE = /Unexpected token|is not valid JSON|SyntaxError|JSON\.parse/;
export async function htmlError({ check, precondition, ev, stub, session }) {
  const read = () => ev(async (id) => { const m = await import('/src/chat/previews.ts'); try { return { line: (await m.lastMessage({ data: { id } })).line }; } catch (e) { return { threw: String(e?.message ?? e) }; } }, session);
  const ctl = await read();
  precondition('control: a hover preview read of our own conversation answers a line when the stand-in answers', typeof ctl.line === 'string', { ctl });
  // Control: Barkpark's own JSON refusal still throws Barkpark's own message, so a message reaches the caller whole.
  stub.failShow.set(session, 502);
  const own = await read();
  stub.failShow.delete(session);
  check('control: a JSON 502 from Barkpark throws its own message, not the not-JSON line', own.threw === 'the stand-in fails this read', { own });
  for (const [status, text] of [[502, 'Bad Gateway'], [504, 'Gateway Timeout'], [404, 'Not Found'], [200, 'OK']]) {
    stub.htmlShow.set(session, status);
    const got = await read();
    stub.htmlShow.delete(session);
    check(`a gateway's HTML ${status} page throws 'Barkpark answered ${status} ${text}, not JSON', never a JSON parse error`,
      got.threw === `Barkpark answered ${status} ${text}, not JSON` && !PARSE.test(got.threw ?? ''), { got });
  }
  const after = await read();
  check('after the pages, the same read answers a line again', typeof after.line === 'string', { after });
}
