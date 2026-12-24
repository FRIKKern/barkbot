import {useEffect, type ReactNode} from 'react'
import type {QueryClient} from '@tanstack/react-query'
import {HeadContent, Outlet, Scripts, createRootRouteWithContext} from '@tanstack/react-router'
import appCss from '../styles.css?url'
import {THEME_SCRIPT, applyTheme, followTheme, readTheme} from '../chat/theme'
import {TEXT_SCRIPT} from '../chat/text-size'
import {TYPING_SCRIPT} from '../chat/typing-on'
import {TAB_ICON} from '../chat/tab-icon'
import inter from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url'

export const Route = createRootRouteWithContext<{queryClient: QueryClient}>()({
  head: () => ({
    meta: [{charSet: 'utf-8'}, {name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content'}, {title: 'BarkBot'}],
    links: [
      {rel: 'icon', type: 'image/svg+xml', href: TAB_ICON},
      {rel: 'preload', href: inter, as: 'font', type: 'font/woff2', crossOrigin: 'anonymous'},
      {rel: 'stylesheet', href: appCss},
    ],
  }),
  component: () => (
    <Document>
      <Outlet />
    </Document>
  ),
})

// Development only: the build this document was drawn from, as the globals a built app has as constants
// (vite.config.ts). The page keeps them until it is loaded again, so it can tell that the server moved on.
// `<` is escaped: a commit's subject may hold a closing script tag.
const buildScript = () => `window.__BARKBOT_VERSION__=${JSON.stringify(__BARKBOT_VERSION__)};window.__BARKBOT_CHANGES__=${JSON.stringify(__BARKBOT_CHANGES__)};window.__DRAWN_FROM__=${__DRAWN_FROM__}`.replaceAll('<', '\\u003c')
// Development only: says which code this document was drawn from, so a page whose files changed while it was loading is loaded
// again (vite.config.ts loadAgain). A script of its own: it speaks also when the app's code cannot run.
const CODE_SCRIPT = `import {createHotContext} from '/@vite/client'; createHotContext('/document').send('barkbot:drawn', window.__DRAWN_FROM__)`

function Document({children}: {children: ReactNode}) {
  // Follow system keeps following the computer's mode after the first paint; a pick in another tab follows here.
  useEffect(() => {
    applyTheme(readTheme())
    return followTheme()
  }, [])
  return (
    // data-theme and data-text are set by THEME_SCRIPT and TEXT_SCRIPT before React hydrates (Settings > General's Theme and Text size).
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{__html: THEME_SCRIPT + TEXT_SCRIPT}} />
        {import.meta.env.DEV && (
          <>
            <script dangerouslySetInnerHTML={{__html: buildScript()}} />
            <script type="module" dangerouslySetInnerHTML={{__html: CODE_SCRIPT}} />
          </>
        )}
        <HeadContent />
      </head>
      <body>
        {children}
        <script dangerouslySetInnerHTML={{__html: TYPING_SCRIPT}} />
        <Scripts />
      </body>
    </html>
  )
}
