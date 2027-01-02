import { StrictMode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRouter, RouterProvider, stringifySearchWith } from '@tanstack/react-router'
import { createRoot } from 'react-dom/client'
import { ScreenProblem, ScreenWait } from './components/ScreenState'
import './index.css'
import { startLanguage } from './integrations/language'
import { routeTree } from './routeTree.gen'

const client = new QueryClient({
  defaultOptions: {
    queries: { networkMode: 'always', retry: false, staleTime: 30_000, gcTime: 30 * 60_000 },
    mutations: { networkMode: 'always' },
  },
})
const router = createRouter({
  routeTree,
  context: { client },
  parseSearch: (text) => Object.fromEntries(new URLSearchParams(text)),
  stringifySearch: stringifySearchWith(JSON.stringify),
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
  defaultPendingMs: 200,
  defaultPendingMinMs: 0,
  defaultPendingComponent: ScreenWait,
  defaultErrorComponent: ScreenProblem,
  scrollRestoration: true,
  scrollToTopSelectors: ['[data-scroll-restoration-id]'],
})

declare module '@tanstack/react-router' {
  interface HistoryState {
    listBefore?: string
  }
  interface Register {
    router: typeof router
  }
}

startLanguage()

const root = document.getElementById('root')
if (root)
  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  )
