import {defineConfig, loadEnv} from 'vite'
import {tanstackStart} from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import {holdBuild, readBuild, type Build} from './running-build.ts'

// The app's own version and What's new for Settings > Updates (running-build.ts). BARKBOT_VERSION wins as
// the version when set: Gate A and behaviour pin it (scripts/lib/pinned-version.mjs), so a record does not
// move with every commit. A built app says the commit it was built from: both names are constants in it.
// A dev server stays up while git switches the files under it, so there the names are not constants: on the
// server they are read from the commit checked out now, and each page is sent the values its own document was
// drawn with (routes/__root.tsx), which a page keeps until it is loaded again.
const versionOf = (build: Build | null) => process.env.BARKBOT_VERSION || (build?.version ?? null)
const changesOf = (build: Build | null) => build?.changes ?? null

export default defineConfig(({command, isPreview, mode}) => {
  // Server-only settings from the repo-root .env. Not VITE_-prefixed, so they never reach the
  // browser bundle: the Barkpark token lives only in server functions (D1, T1).
  Object.assign(process.env, loadEnv(mode, '..', ['BARKPARK_']))
  const dev = command === 'serve' && !isPreview
  const build = dev ? null : readBuild()
  if (dev) {
    const now = holdBuild(() => readBuild())
    Object.defineProperties(globalThis, {
      __BARKBOT_VERSION__: {configurable: true, get: () => versionOf(now())},
      __BARKBOT_CHANGES__: {configurable: true, get: () => changesOf(now())},
    })
  }
  return {
    // The behaviour run's parallel workers (scripts/lib/behaviour-workers.mjs) each start a dev server: each keeps its
    // pre-bundled dependencies in a folder of its own (under node_modules), so one server's re-bundle never swaps the
    // files another is serving. Unset: Vite's own node_modules/.vite.
    ...(process.env.BARKBOT_VITE_CACHE_DIR ? {cacheDir: process.env.BARKBOT_VITE_CACHE_DIR} : {}),
    server: {port: 3170, strictPort: true},
    define: dev ? {} : {__BARKBOT_VERSION__: JSON.stringify(versionOf(build)), __BARKBOT_CHANGES__: JSON.stringify(changesOf(build))},
    // Server-only modules imported into browser code fail the build instead of leaking.
    plugins: [tanstackStart({importProtection: {behavior: 'error', client: {files: ['**/src/server/**']}}}), viteReact()],
  }
})
