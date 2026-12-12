import {createFileRoute} from '@tanstack/react-router'

// GET /api/version: the build this server runs ({build}, null when its build had none), for Settings >
// Updates' Check for updates (chat/version.ts). Takes no input and reads nothing from Barkpark: the
// same name every page already shows in Settings > Updates. Never cached, so a deploy shows at once.
export const Route = createFileRoute('/api/version')({
  server: {
    handlers: {
      GET: () => Response.json({build: __BARKBOT_VERSION__ ?? null}, {headers: {'cache-control': 'no-store', 'x-content-type-options': 'nosniff'}}),
    },
  },
})
