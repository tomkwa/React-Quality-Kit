import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Catalog } from './features/Catalog'
import { useCatalog } from './queries/products'

function App() {
  const result = useCatalog('/products.json')
  if (result.isPending) return <p role="status">Ładowanie…</p>
  if (result.isError) return <p role="alert">Nie udało się pobrać produktów.</p>
  return <Catalog rows={result.data} />
}

const root = document.getElementById('root')
const client = new QueryClient()
if (root)
  createRoot(root).render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  )
