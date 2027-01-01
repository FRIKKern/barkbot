import {useEffect, type ReactNode} from 'react'
import type {QueryClient} from '@tanstack/react-query'
import {HeadContent, Outlet, Scripts, createRootRouteWithContext} from '@tanstack/react-router'
import appCss from '../styles.css?url'
import {THEME_SCRIPT, applyTheme, followTheme, readTheme} from '../chat/theme'
import {TEXT_SCRIPT, followTextSize} from '../chat/text-size'
import {TYPING_SCRIPT} from '../chat/typing-on'
import {COMPOSED_SCRIPT} from '../chat/composed-keys'
import {ACCOUNT_META, PLACE_SCRIPT} from '../chat/account'
import {HIDDEN_KEY} from '../chat/hidden'
import {TAB_ICON} from '../chat/tab-icon'
import inter from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url'

export const Route = createRootRouteWithContext<{queryClient: QueryClient}>()({
  head: () => ({
    meta: [{charSet: 'utf-8'}, {name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content'}, {title: 'BarkBot'}],
    links: [
      {rel: 'icon', type: 'image/svg+xml', href: TAB_ICON},
      // BarkBot in a window of its own (Install in Chrome and Edge, Add to Dock in Safari): its name and icons, app/public/, drawn by
      // scripts/generate-app-icons.mjs. Asked for with the browser's sign-in: without it, a sign-in in front of BarkBot answers with
      // its own page. No service worker: nothing is kept, so an old copy is never shown.
      {rel: 'manifest', href: '/barkbot.webmanifest', crossOrigin: 'use-credentials'},
      {rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png'},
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

// Only a plain start needs the last bot, and only that of the account this document came with. With no mark of one, or in an older document that
// Back brings (chat/account.ts loads it anew), it could be another account's: nothing is read. Keep the rest of the address byte for byte.
const LAST_OPEN_SCRIPT = `try{
if(location.pathname==='/'&&!new URLSearchParams(location.search).has('bot')){
  const mark=document.querySelector('meta[name=${ACCOUNT_META}]')?.content
  const old=performance.getEntriesByType('navigation')[0]?.type==='back_forward'&&JSON.parse(localStorage.getItem('barkbot.account'))?.now!==mark
  const id=mark&&!old&&localStorage.getItem('barkbot'+${PLACE_SCRIPT}+'.lastBot')
  if(id)location.replace('/'+(location.search?location.search+'&':'?')+'bot='+encodeURIComponent(id)+location.hash)
}
}catch{}`

// The frame of that window is the app's own ground (--bg, styles/base.css and light.css) in the theme now on <html data-theme>,
// also when it is picked anew or the computer's mode turns. The manifest holds one colour only, the dark one.
const FRAME_SCRIPT = `try{(function(){var r=document.documentElement,m=document.createElement('meta');m.name='theme-color';function s(){m.content=r.getAttribute('data-theme')==='light'?'#ffffff':'#121212'}s();document.head.appendChild(m);new MutationObserver(s).observe(r,{attributes:true,attributeFilter:['data-theme']})})()}catch(e){}`

// Development only: the build this document was drawn from, as the globals a built app has as constants
// (vite.config.ts). The page keeps them until it is loaded again, so it can tell that the server moved on.
// `<` is escaped: a commit's subject may hold a closing script tag.
const buildScript = () => `window.__BARKBOT_VERSION__=${JSON.stringify(__BARKBOT_VERSION__)};window.__BARKBOT_CHANGES__=${JSON.stringify(__BARKBOT_CHANGES__)};window.__DRAWN_FROM__=${__DRAWN_FROM__}`.replaceAll('<', '\\u003c')
// Development only: says which code this document was drawn from, so a page whose files changed while it was loading is loaded
// again (vite.config.ts loadAgain). A script of its own: it speaks also when the app's code cannot run.
const CODE_SCRIPT = `import {createHotContext} from '/@vite/client'; createHotContext('/document').send('barkbot:drawn', window.__DRAWN_FROM__)`

// A button's Enter also makes a click. Take it before React's root can hydrate and handle the same click.
// The server draws even the bots hidden in this browser. Only the last visible choice waits for Rail.
const PICK_SCRIPT = `if(location.pathname==='/')(function(){
var id;
function clear(){id=undefined}
function press(e){
if(e.defaultPrevented||e.button!==0||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
var t=e.target.closest?.('.rail button[data-pick-bot]');
if(!t)return;
if(t.hasAttribute('aria-current'))return clear();
try{var h=JSON.parse(localStorage.getItem('${HIDDEN_KEY}'));if(Array.isArray(h)&&h.includes(t.dataset.pickBot))return}catch{}
e.stopPropagation();id=t.dataset.pickBot
}
addEventListener('click',press,true);
addEventListener('popstate',clear);
window.barkbotTakePick=function(){
removeEventListener('click',press,true);removeEventListener('popstate',clear);
delete window.barkbotTakePick;return id
}
})()`

function Document({children}: {children: ReactNode}) {
  // Follow system keeps following the computer's mode after the first paint; a pick in another tab follows here.
  useEffect(() => {
    applyTheme(readTheme())
    return followTheme()
  }, [])
  // So does a Text size picked in another window.
  useEffect(() => followTextSize(), [])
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
        <script dangerouslySetInnerHTML={{__html: FRAME_SCRIPT}} />
        <script dangerouslySetInnerHTML={{__html: COMPOSED_SCRIPT}} />
        <script dangerouslySetInnerHTML={{__html: PICK_SCRIPT}} />
        <HeadContent />
        <script dangerouslySetInnerHTML={{__html: LAST_OPEN_SCRIPT}} />
      </head>
      <body>
        {children}
        <script dangerouslySetInnerHTML={{__html: TYPING_SCRIPT}} />
        <Scripts />
      </body>
    </html>
  )
}
