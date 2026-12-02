// A picture opened in its own tab saves under its sent name (A2): our route answers a stored PNG
// fetched with ?name=cat.png as image/png, inline, with a disposition naming cat.png, so Save Image As
// offers cat.png, not the attachment's 64-hex id. It still draws inline, never downloads. A quote in the
// name becomes _ (a"b.png saves as a_b.png); no name carries no disposition, as before.
// Fetched from node against the stand-in's stored picture (behaviour.mjs, beside pictureNoName).
import { createHash } from 'node:crypto';

export async function pictureName({ check, base, stub, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = createHash('sha256').update('picture sent name').digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  const get = async (name) => {
    const q = name === null ? '' : `?name=${encodeURIComponent(name)}`;
    try {
      const r = await fetch(`${base}/api/chat/${session}/attachments/${id}${q}`, { headers: { accept: '*/*' } });
      const b = Buffer.from(await r.arrayBuffer());
      return { status: r.status, type: r.headers.get('content-type'), disposition: r.headers.get('content-disposition'), same: b.equals(PNG) };
    } catch (e) {
      return { error: String(e) };
    }
  };
  const [cat, quoted, none] = [await get('cat.png'), await get('a"b.png'), await get(null)];
  check('a stored PNG fetched with ?name=cat.png answers image/png with an inline disposition naming cat.png; one with ?name=a"b.png names a_b.png; no name carries no disposition (a picture saved as its 64-hex id before)',
    [cat, quoted, none].every((r) => r.status === 200 && r.type === 'image/png' && r.same) && cat.disposition === 'inline; filename="cat.png"' && quoted.disposition === 'inline; filename="a_b.png"' && none.disposition === null,
    { cat, quoted, none });
  stub.pictures.delete(`${session}/${id}`);
}
