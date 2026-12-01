// A fleet connect that Barkpark or a gateway answers 200 with a body that is not an event stream
// (a JSON error, an HTML page). The route piped it through ourFleet, which found no frame in it,
// and the page got no snapshot: the open bot read busy. Now the route answers 502 in one plain
// line, useFleet's back-off opens it again, and the next connect brings a snapshot.
// The control that fails before: the route's own answer to such a connect was a 200 event stream.
export async function fleetNotEvents({ check, stub, ev, open, base, until, wait, page, key, live, labels, flip, bot: { name, id }, other: { name: otherName, sid: otherSid } }) {
  stub.fleet = 'idle'; stub.stateBy.clear();
  // The route itself, as the browser's EventSource reads it.
  stub.jsonFleet = 1; const jsoned0 = stub.fleetJsoned;
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 5000);
  const hit = await fetch(`${base}/api/chat/events`, { signal: ac.signal, headers: { accept: 'text/event-stream' } })
    .then(async (r) => ({ status: r.status, type: r.headers.get('content-type'), text: (await r.text()).slice(0, 200) }))
    .catch((e) => ({ threw: String(e?.message ?? e) })).finally(() => clearTimeout(t));
  check('a fleet connect answered 200 with JSON: the route answers 502 in one plain line (control: it was a 200 event stream)', stub.fleetJsoned - jsoned0 === 1 && hit.status === 502 && /^text\/plain/.test(hit.type ?? '') && !hit.text.includes('{'), { jsoned: stub.fleetJsoned - jsoned0, ...hit });
  // The page: its first fleet connect gets JSON, the next a snapshot; no tile stays busy.
  stub.jsonFleet = 1; const jsoned1 = stub.fleetJsoned, opens0 = stub.fleetOpens;
  await open(`${base}/?bot=${id}`);
  await until(async () => (await live()).header === name && stub.fleetJsoned > jsoned1 && stub.fleetOpens > opens0, 15000, 'the fleet stream to open again after JSON').catch(() => {}); await wait(500);
  const again = { jsoned: stub.fleetJsoned - jsoned1, opens: stub.fleetOpens - opens0 };
  const sent0 = stub.sent.length;
  await ev(() => document.querySelector('.prompt')?.focus()); await page.send('Input.insertText', { text: 'after the JSON' }); await key('Enter');
  await until(() => stub.sent.length > sent0, 8000, 'the send after a JSON fleet connect').catch(() => {});
  const took = stub.sent.slice(sent0).map((m) => m?.content ?? m);
  flip(otherSid, 'working');
  await until(async () => (await labels()).includes(`${otherName}, Working`), 5000, `${otherName}'s Working after a JSON connect`).catch(() => {});
  const working = await labels();
  check(`a fleet connect answered 200 with JSON, then the next one: the snapshot comes, ${name}'s Prompt takes a send and a flip marks ${otherName}'s tile Working, with no reload`, again.jsoned === 1 && again.opens === 1 && took.length === 1 && working.includes(`${otherName}, Working`), { ...again, took, labels: working });
  stub.jsonFleet = 0; flip(otherSid, 'idle');
  await until(async () => !(await labels()).includes(`${otherName}, Working`), 5000, `${otherName}'s Working to go`).catch(() => {});
}
