/** The app's own build: the short git commit it was built from (vite.config.ts), or null when the
 *  build could not read one. Settings > Updates shows it as the version. */
declare const __BARKBOT_VERSION__: string | null

/** What's new in this build: the subjects of its last 12 commits, newest first (vite.config.ts), or
 *  null when the build could not read them. Settings > Updates' notes mark lists them. */
declare const __BARKBOT_CHANGES__: string[] | null
