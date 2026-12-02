import {createFileRoute} from '@tanstack/react-router'
import {bpStream, StreamOpenTimeout} from '../../server/barkpark'
import {ourFleet} from '../../server/fleet'

const RETRY = new TextEncoder().encode('retry: 1000\n\n')

// GET /api/chat/events: Barkpark's fleet stream, read with the server's token and cut to our own
// sessions' {session_id, agent_state}: a snapshot (event: snapshot), then each flip (event: state).
// Barkpark's carries every session the token sees, with titles; none of that goes out
// (server/fleet.ts). The working row and the rail's Working follow it.
export const Route = createFileRoute('/api/chat/events')({
  server: {
    handlers: {
      GET: async ({request}) => {
        // A refused or dropped link throws: 502 in one plain line, as the file route answers, not a 500 page.
        let up: Response
        try {
          up = await bpStream('/v1/chat/events', request.signal, request.headers.get('last-event-id'))
        } catch (e) {
          // No headers within READ_MS: 504, and the page opens it again.
          if (e instanceof StreamOpenTimeout) return new Response('Barkpark did not open the fleet stream in time', {status: 504, headers: {'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff'}})
          return new Response('Barkpark could not open the fleet stream just now', {status: 502, headers: {'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff'}})
        }
        // Refused (401, 403, 429…): the same status in one plain line; Barkpark's own body stays here.
        if (!up.ok || !up.body) { await up.body?.cancel(); return new Response('Barkpark did not open the fleet stream', {status: up.status, headers: {'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff'}}) }
        // 200 with a body that is not an event stream (a JSON error, a gateway's HTML page): ourFleet finds no
        // frame in it and the page never gets a snapshot. 502 in one plain line, and the page opens it again.
        if (!(up.headers.get('content-type') ?? '').toLowerCase().trimStart().startsWith('text/event-stream')) { await up.body.cancel(); return new Response('Barkpark sent something other than the fleet stream', {status: 502, headers: {'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff'}}) }
        // Barkpark drops the stream now and then; the browser's own reconnect waited its default, about
        // 3 s in Chrome, with Working tiles stale meanwhile. 'retry: 1000' first makes it about 1 s.
        const body = ourFleet(up.body).pipeThrough(new TransformStream<Uint8Array, Uint8Array>({start: (c) => c.enqueue(RETRY)}))
        return new Response(body, {headers: {'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive'}})
      },
    },
  },
})
