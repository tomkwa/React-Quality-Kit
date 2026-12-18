import { useQuery } from '@tanstack/react-query'
import type { Product } from '../domain/product'

function isProduct(row: unknown): row is Product {
  return (
    typeof row === 'object' &&
    row !== null &&
    'id' in row &&
    typeof row.id === 'string' &&
    'name' in row &&
    typeof row.name === 'string'
  )
}

async function loadCatalog(url: string, signal: AbortSignal): Promise<Product[]> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Błąd pobierania katalogu')
  const rows: unknown = await response.json()
  if (!Array.isArray(rows) || !rows.every(isProduct)) throw new Error('Niepoprawne dane')
  return rows
}

export function useCatalog(url: string) {
  return useQuery({
    queryKey: ['catalog', url],
    queryFn: ({ signal }) => loadCatalog(url, signal),
  })
}
