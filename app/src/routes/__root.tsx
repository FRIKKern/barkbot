import {useEffect, type ReactNode} from 'react'
import type {QueryClient} from '@tanstack/react-query'
import {HeadContent, Outlet, Scripts, createRootRouteWithContext} from '@tanstack/react-router'
import appCss from '../styles.css?url'
import {THEME_SCRIPT, applyTheme, followTheme, readTheme} from '../chat/theme'
import {TEXT_SCRIPT} from '../chat/text-size'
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
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
