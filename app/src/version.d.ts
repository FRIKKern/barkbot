/** The app's own build: BARKBOT_VERSION when set, else the short git commit it was built from, or null when git
 *  could not say. On a dev server, the commit checked out when the page was loaded (vite.config.ts). Settings >
 *  Updates shows it as the version. */
declare const __BARKBOT_VERSION__: string | null
/** The subjects of the newest commits in this build (up to 12, newest first), or null when git could not
 *  say (vite.config.ts). Settings > Updates lists them as What's new. */
declare const __BARKBOT_CHANGES__: string[] | null
/** Development only: the number of the code this document was drawn from (vite.config.ts loadAgain). It grows with every
 *  change of a file, so the server can tell a page with old code. */
declare const __DRAWN_FROM__: number
