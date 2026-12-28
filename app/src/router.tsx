import {QueryClient} from '@tanstack/react-query'
import {createRouter} from '@tanstack/react-router'
import {NotFound} from './components/NotFound'
import {routeTree} from './routeTree.gen'

export function getRouter() {
  const queryClient = new QueryClient({defaultOptions: {queries: {refetchOnWindowFocus: false}}})
  return createRouter({routeTree, context: {queryClient}, scrollRestoration: true, defaultPreload: 'intent', defaultNotFoundComponent: NotFound})
}
