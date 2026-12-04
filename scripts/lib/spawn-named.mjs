// A program the gates start (pnpm for the app, Chrome) that is not there: one line naming it and what to
// do, exit 1. A spawn with no 'error' listener died with an unhandled 'spawn … ENOENT' stack instead
// (CHROME unset off macOS, a moved Chrome, no pnpm on PATH); turn-live.mjs got the same fix.
//   named(child, 'Gate A', 'no Chrome at <path> (set CHROME)')  -> child, for chaining
export function named(child, who, missing) {
  child.on('error', (e) => {
    console.error(e?.code === 'ENOENT' ? `${who}: ${missing}` : `${who}: could not start ${child.spawnfile}: ${e?.message ?? e}`);
    process.exit(1);
  });
  return child;
}
