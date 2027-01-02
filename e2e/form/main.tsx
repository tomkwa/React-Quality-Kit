import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { createRoot } from 'react-dom/client'
import '@/index.css'
import { startLanguage } from '@/integrations/language'
import { Form } from './Form'

const router = createRouter({ routeTree: createRootRoute({ component: Form }), history: createMemoryHistory() })

startLanguage()
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <RouterProvider router={router as never} />
  </QueryClientProvider>,
)
